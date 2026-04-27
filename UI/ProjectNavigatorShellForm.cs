using System;
using System.ComponentModel;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace ProjectNavigatorAddin.UI
{
    public class ProjectNavigatorShellForm : Form
    {
        private const int WmEnterSizeMove = 0x0231;
        private const int WmExitSizeMove = 0x0232;
        private const int WmSysCommand = 0x0112;
        private const int ScSize = 0xF000;
        private const int ScMove = 0xF010;
        private const int ScMaximize = 0xF030;
        private const int ScRestore = 0xF120;
        private const int DockSnapThreshold = 24;
        private const int DockResumeGracePeriodMs = 600;
        private const int DefaultInitialPanelWidth = 520;
        private const double InitialDockedScreenWidthRatio = 0.5;

        private enum UserMoveOrSizeKind
        {
            None,
            Move,
            Resize
        }

        private readonly TaskPaneHostControl _hostControl;
        private readonly Func<IntPtr> _resolveHostWindowHandle;
        private readonly Timer _dockTimer;
        private readonly Timer _dockResumeTimer;
        private bool _allowClose;
        private bool _initializationStarted;
        private bool _initialized;
        private bool _isDocked;
        private bool _applyingDockLayout;
        private bool _userMoveOrSizeInProgress;
        private bool _wasDockedBeforeUserMoveOrSize;
        private bool _wasDockedBeforeMaximize;
        private bool _hostZOrderPinned;
        private bool _shellInteractionActive;
        private int _preferredPanelWidth;
        private Rectangle _boundsBeforeUserMoveOrSize;
        private UserMoveOrSizeKind _pendingUserMoveOrSizeKind;
        private UserMoveOrSizeKind _activeUserMoveOrSizeKind;

        public ProjectNavigatorShellForm(Func<IntPtr> resolveHostWindowHandle)
        {
            if (resolveHostWindowHandle == null)
            {
                throw new ArgumentNullException(nameof(resolveHostWindowHandle));
            }

            _resolveHostWindowHandle = resolveHostWindowHandle;

            Text = "Project Navigator";
            Width = ResolveInitialDockedPanelWidth();
            Height = 920;
            MinimumSize = new Size(420, 640);
            StartPosition = FormStartPosition.Manual;
            ShowInTaskbar = false;
            FormBorderStyle = FormBorderStyle.Sizable;
            MaximizeBox = true;
            MinimizeBox = false;

            _isDocked = true;
            _preferredPanelWidth = Width;
            _dockTimer = new Timer
            {
                Interval = 250
            };
            _dockResumeTimer = new Timer
            {
                Interval = DockResumeGracePeriodMs
            };

            _hostControl = new TaskPaneHostControl
            {
                Dock = DockStyle.Fill
            };

            Controls.Add(_hostControl);
            _dockTimer.Tick += HandleDockTimerTick;
            _dockResumeTimer.Tick += HandleDockResumeTimerTick;
            Activated += HandleActivated;
            Deactivate += HandleDeactivated;
            FormClosing += HandleFormClosing;
            Shown += HandleShown;
            VisibleChanged += HandleVisibleChanged;
        }

        private static int ResolveInitialDockedPanelWidth()
        {
            Rectangle workArea = Screen.PrimaryScreen?.WorkingArea ?? Rectangle.Empty;
            if (workArea.Width <= 0)
            {
                return DefaultInitialPanelWidth;
            }

            return Math.Max(DefaultInitialPanelWidth, (int)Math.Round(workArea.Width * InitialDockedScreenWidthRatio));
        }

        public void RequestHostShutdown()
        {
            _allowClose = true;
            Close();
        }

        public void EnsureDocked()
        {
            _isDocked = true;
            _preferredPanelWidth = WindowDockLayout.NormalizePanelWidth(Width, MinimumSize.Width);
            TrySynchronizeDockLayout(force: true);
        }

        public async Task InitializeAsync()
        {
            if (_initialized || _initializationStarted)
            {
                return;
            }

            _initializationStarted = true;

            try
            {
                await _hostControl.InitializeAsync().ConfigureAwait(true);
                _initialized = true;
            }
            catch (Exception error)
            {
                _initializationStarted = false;

                MessageBox.Show(
                    this,
                    $"Project Navigator could not load the embedded interface.\r\n\r\n{error.Message}",
                    "Project Navigator",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );

                throw;
            }
        }

        public void NotifyProjectTaskSelection(string taskId, string uniqueId)
        {
            _hostControl.NotifyProjectTaskSelection(taskId, uniqueId);
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                _dockTimer.Stop();
                _dockTimer.Tick -= HandleDockTimerTick;
                _dockResumeTimer.Stop();
                _dockResumeTimer.Tick -= HandleDockResumeTimerTick;
                Activated -= HandleActivated;
                Deactivate -= HandleDeactivated;
                FormClosing -= HandleFormClosing;
                Shown -= HandleShown;
                VisibleChanged -= HandleVisibleChanged;
                _dockTimer.Dispose();
                _dockResumeTimer.Dispose();
                _hostControl.Dispose();
            }

            base.Dispose(disposing);
        }

        private async void HandleShown(object sender, EventArgs e)
        {
            PaneDiagnostics.Log("HandleShown start");
            TrySynchronizeDockLayout(force: true);

            try
            {
                await InitializeAsync().ConfigureAwait(true);
                PaneDiagnostics.Log("HandleShown end");
            }
            catch (Exception error)
            {
                PaneDiagnostics.Log($"HandleShown catch {error}");
            }
        }

        private void HandleVisibleChanged(object sender, EventArgs e)
        {
            PaneDiagnostics.Log($"VisibleChanged Visible={Visible} WindowState={WindowState}");

            if (!Visible)
            {
                _dockTimer.Stop();
                return;
            }

            if (_isDocked)
            {
                TrySynchronizeDockLayout(force: true);
                UpdateDockTimerState();
            }
        }

        private void HandleDockTimerTick(object sender, EventArgs e)
        {
            TrySynchronizeDockLayout(force: false);
        }

        private void HandleActivated(object sender, EventArgs e)
        {
            _shellInteractionActive = true;
            _dockResumeTimer.Stop();
            _dockTimer.Stop();
        }

        private void HandleDeactivated(object sender, EventArgs e)
        {
            _dockTimer.Stop();
            _dockResumeTimer.Stop();
            _dockResumeTimer.Start();
        }

        private void HandleDockResumeTimerTick(object sender, EventArgs e)
        {
            _dockResumeTimer.Stop();
            _shellInteractionActive = false;
            UpdateDockTimerState();
        }

        private void HandleFormClosing(object sender, FormClosingEventArgs e)
        {
            if (!_allowClose && e.CloseReason == CloseReason.UserClosing)
            {
                e.Cancel = true;
                Hide();
            }

            PaneDiagnostics.Log($"FormClosing reason={e.CloseReason} cancel={e.Cancel}");
        }

        protected override void WndProc(ref Message message)
        {
            bool shouldRestoreDockAfterSystemCommand = false;

            if (message.Msg == WmSysCommand)
            {
                int command = message.WParam.ToInt32() & 0xFFF0;

                if (command == ScMove)
                {
                    _pendingUserMoveOrSizeKind = UserMoveOrSizeKind.Move;
                }
                else if (command == ScSize)
                {
                    _pendingUserMoveOrSizeKind = UserMoveOrSizeKind.Resize;
                }
                else if (command == ScMaximize)
                {
                    BeginUserMaximize();
                }
                else if (command == ScRestore)
                {
                    shouldRestoreDockAfterSystemCommand = _wasDockedBeforeMaximize || _isDocked;
                }
            }

            if (message.Msg == WmEnterSizeMove)
            {
                BeginUserMoveOrSize();
            }

            base.WndProc(ref message);

            if (message.Msg == WmExitSizeMove)
            {
                CompleteUserMoveOrSize();
            }

            if (shouldRestoreDockAfterSystemCommand && WindowState == FormWindowState.Normal)
            {
                RestoreDockAfterMaximize();
            }
        }

        private void BeginUserMaximize()
        {
            if (_applyingDockLayout)
            {
                return;
            }

            _wasDockedBeforeMaximize = _isDocked;
            _isDocked = false;
            _hostZOrderPinned = false;
            _userMoveOrSizeInProgress = false;
            _pendingUserMoveOrSizeKind = UserMoveOrSizeKind.None;
            _activeUserMoveOrSizeKind = UserMoveOrSizeKind.None;
            _dockResumeTimer.Stop();
            _dockTimer.Stop();
        }

        private void RestoreDockAfterMaximize()
        {
            _wasDockedBeforeMaximize = false;
            _isDocked = true;
            _hostZOrderPinned = false;
            TrySynchronizeDockLayout(force: true);
            UpdateDockTimerState();
        }

        private void BeginUserMoveOrSize()
        {
            if (_applyingDockLayout || WindowState != FormWindowState.Normal)
            {
                return;
            }

            _userMoveOrSizeInProgress = true;
            _wasDockedBeforeUserMoveOrSize = _isDocked;
            _boundsBeforeUserMoveOrSize = Bounds;
            _activeUserMoveOrSizeKind = _pendingUserMoveOrSizeKind;
            _pendingUserMoveOrSizeKind = UserMoveOrSizeKind.None;
            _dockTimer.Stop();

            if (_activeUserMoveOrSizeKind == UserMoveOrSizeKind.Move && _wasDockedBeforeUserMoveOrSize)
            {
                _isDocked = false;
                _hostZOrderPinned = false;
            }
        }

        private void CompleteUserMoveOrSize()
        {
            if (!_userMoveOrSizeInProgress)
            {
                return;
            }

            _userMoveOrSizeInProgress = false;

            if (_applyingDockLayout || WindowState != FormWindowState.Normal)
            {
                _activeUserMoveOrSizeKind = UserMoveOrSizeKind.None;
                return;
            }

            IntPtr hostWindowHandle = _resolveHostWindowHandle();
            if (!WindowNativeMethods.IsWindowAvailable(hostWindowHandle) ||
                !WindowNativeMethods.TryGetWindowBounds(hostWindowHandle, out Rectangle hostBounds))
            {
                _dockTimer.Stop();
                return;
            }

            Rectangle workArea = Screen.FromHandle(hostWindowHandle).WorkingArea;
            int resizedPanelWidth = WindowDockLayout.NormalizePanelWidth(Width, MinimumSize.Width);
            Rectangle candidateDockBounds = WindowDockLayout.CalculateDockBounds(
                hostBounds,
                workArea,
                resizedPanelWidth,
                MinimumSize
            );

            bool sizeChanged =
                Math.Abs(Width - _boundsBeforeUserMoveOrSize.Width) > 4 ||
                Math.Abs(Height - _boundsBeforeUserMoveOrSize.Height) > 4;
            bool releasedNearDock = IsNearDockBounds(Bounds, candidateDockBounds);

            bool shouldStayDocked =
                (_activeUserMoveOrSizeKind == UserMoveOrSizeKind.Resize && _wasDockedBeforeUserMoveOrSize && sizeChanged) ||
                releasedNearDock;

            _activeUserMoveOrSizeKind = UserMoveOrSizeKind.None;

            if (shouldStayDocked)
            {
                _isDocked = true;
                _preferredPanelWidth = resizedPanelWidth;
                TrySynchronizeDockLayout(force: true);
                UpdateDockTimerState();
                return;
            }

            _isDocked = false;
            _hostZOrderPinned = false;
            _dockTimer.Stop();
        }

        private static bool IsNearDockBounds(Rectangle currentBounds, Rectangle dockBounds)
        {
            return
                Math.Abs(currentBounds.Left - dockBounds.Left) <= DockSnapThreshold &&
                currentBounds.Bottom > dockBounds.Top + DockSnapThreshold &&
                currentBounds.Top < dockBounds.Bottom - DockSnapThreshold;
        }

        private void TrySynchronizeDockLayout(bool force)
        {
            try
            {
                PaneDiagnostics.Log($"TrySynchronizeDockLayout start force={force} visible={Visible} windowState={WindowState} bounds={Bounds}");
                SynchronizeDockLayout(force);
                PaneDiagnostics.Log($"TrySynchronizeDockLayout end force={force} visible={Visible} windowState={WindowState} bounds={Bounds}");
            }
            catch (Win32Exception error)
            {
                PaneDiagnostics.Log($"TrySynchronizeDockLayout Win32Exception {error}");
                StopDockingAfterInvalidHandle();
            }
            catch (ArgumentException error)
            {
                PaneDiagnostics.Log($"TrySynchronizeDockLayout ArgumentException {error}");
                StopDockingAfterInvalidHandle();
            }
            catch (InvalidOperationException error)
            {
                PaneDiagnostics.Log($"TrySynchronizeDockLayout InvalidOperationException {error}");
                StopDockingAfterInvalidHandle();
            }
        }

        private void StopDockingAfterInvalidHandle()
        {
            PaneDiagnostics.Log($"StopDockingAfterInvalidHandle visible={Visible} windowState={WindowState} bounds={Bounds}");
            _applyingDockLayout = false;
            _hostZOrderPinned = false;
            _dockTimer.Stop();
        }

        private void SynchronizeDockLayout(bool force)
        {
            if (!_isDocked || _userMoveOrSizeInProgress || WindowState != FormWindowState.Normal)
            {
                return;
            }

            IntPtr hostWindowHandle = _resolveHostWindowHandle();
            PaneDiagnostics.Log($"SynchronizeDockLayout hostHandle={hostWindowHandle}");
            if (!WindowNativeMethods.IsWindowAvailable(hostWindowHandle))
            {
                PaneDiagnostics.Log("SynchronizeDockLayout host unavailable");
                StopDockingAfterInvalidHandle();
                return;
            }

            if (!WindowNativeMethods.IsWindowShown(hostWindowHandle) || WindowNativeMethods.IsWindowMinimized(hostWindowHandle))
            {
                PaneDiagnostics.Log("SynchronizeDockLayout host hidden or minimized");
                StopDockingAfterInvalidHandle();
                return;
            }

            if (Visible && WindowState == FormWindowState.Minimized)
            {
                _applyingDockLayout = true;
                WindowState = FormWindowState.Normal;
                _applyingDockLayout = false;
                force = true;
                _hostZOrderPinned = false;
            }

            if (!WindowNativeMethods.TryGetWindowBounds(hostWindowHandle, out Rectangle hostBounds))
            {
                PaneDiagnostics.Log("SynchronizeDockLayout host bounds unavailable");
                StopDockingAfterInvalidHandle();
                return;
            }

            Rectangle workArea = Screen.FromHandle(hostWindowHandle).WorkingArea;
            Rectangle dockBounds = WindowDockLayout.CalculateDockBounds(
                hostBounds,
                workArea,
                _preferredPanelWidth,
                MinimumSize
            );
            PaneDiagnostics.Log($"SynchronizeDockLayout hostBounds={hostBounds} workArea={workArea} dockBounds={dockBounds}");

            bool hostOrShellForeground =
                WindowNativeMethods.IsForegroundWindow(hostWindowHandle) ||
                WindowNativeMethods.IsForegroundWindow(Handle);
            PaneDiagnostics.Log($"SynchronizeDockLayout hostOrShellForeground={hostOrShellForeground} force={force} currentBounds={Bounds}");

            if (force || Bounds != dockBounds)
            {
                try
                {
                    _applyingDockLayout = true;
                    PaneDiagnostics.Log($"SynchronizeDockLayout set Bounds start {dockBounds}");
                    Bounds = dockBounds;
                    PaneDiagnostics.Log($"SynchronizeDockLayout set Bounds end {Bounds}");
                }
                finally
                {
                    _applyingDockLayout = false;
                }
            }

            if ((hostOrShellForeground || force || !_hostZOrderPinned) &&
                !WindowNativeMethods.IsForegroundWindow(Handle))
            {
                PaneDiagnostics.Log("SynchronizeDockLayout promote start");
                WindowNativeMethods.PromoteWindowWithoutActivation(Handle);
                _hostZOrderPinned = true;
                PaneDiagnostics.Log("SynchronizeDockLayout promote end");
            }
        }

        private void UpdateDockTimerState()
        {
            if (!_isDocked || !Visible || WindowState != FormWindowState.Normal || _userMoveOrSizeInProgress || _shellInteractionActive)
            {
                _dockResumeTimer.Stop();
                _dockTimer.Stop();
                return;
            }

            if (!_dockTimer.Enabled)
            {
                _dockTimer.Start();
            }
        }
    }
}
