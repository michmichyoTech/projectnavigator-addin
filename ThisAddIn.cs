using System;
using System.Diagnostics;
using System.Globalization;
using ProjectNavigatorAddin.Licensing;
using ProjectNavigatorAddin.UI;
using MSProject = Microsoft.Office.Interop.MSProject;
using Office = Microsoft.Office.Core;

namespace ProjectNavigatorAddin
{
    public partial class ThisAddIn
    {
        private ProjectNavigatorShellForm _projectNavigatorShellForm;
        private readonly object _shellLock = new object();
        private ProjectNavigatorRibbon _projectNavigatorRibbon;
        private IntPtr _projectMainWindowHandle;
        private LicenseLocalStore _licenseLocalStore;

        private void ThisAddIn_Startup(object sender, EventArgs e)
        {
            _licenseLocalStore = new LicenseLocalStore();
            _licenseLocalStore.EnsureInitialized();

            try
            {
                Application.WindowSelectionChange += HandleWindowSelectionChange;
                PaneDiagnostics.Log("WindowSelectionChange subscribed");
            }
            catch (Exception error)
            {
                PaneDiagnostics.Log($"WindowSelectionChange subscription failed {error}");
            }
        }

        private void ThisAddIn_Shutdown(object sender, EventArgs e)
        {
            try
            {
                try
                {
                    Application.WindowSelectionChange -= HandleWindowSelectionChange;
                    PaneDiagnostics.Log("WindowSelectionChange unsubscribed");
                }
                catch
                {
                }

                if (_projectNavigatorShellForm != null)
                {
                    _projectNavigatorShellForm.FormClosed -= HandleShellFormClosed;
                    _projectNavigatorShellForm.VisibleChanged -= HandleShellFormVisibleChanged;
                    _projectNavigatorShellForm.RequestHostShutdown();
                    _projectNavigatorShellForm = null;
                }
            }
            catch
            {
            }
        }

        protected override Office.IRibbonExtensibility CreateRibbonExtensibilityObject()
        {
            return _projectNavigatorRibbon ?? (_projectNavigatorRibbon = new ProjectNavigatorRibbon());
        }

        public bool IsProjectNavigatorShellVisible
        {
            get
            {
                lock (_shellLock)
                {
                    return IsProjectNavigatorShellVisibleCore();
                }
            }
        }

        public void SetProjectNavigatorShellVisible(bool visible)
        {
            lock (_shellLock)
            {
                bool beforeVisible = IsProjectNavigatorShellVisibleCore();
                PaneDiagnostics.Log($"SetProjectNavigatorShellVisible visible={visible} before={beforeVisible}");

                try
                {
                    if (!visible)
                    {
                        if (_projectNavigatorShellForm != null && !_projectNavigatorShellForm.IsDisposed)
                        {
                            _projectNavigatorShellForm.Hide();
                        }

                        _projectNavigatorRibbon?.Invalidate();
                        return;
                    }

                    if (_projectNavigatorShellForm == null || _projectNavigatorShellForm.IsDisposed)
                    {
                        _projectNavigatorShellForm = new ProjectNavigatorShellForm(
                            () => ResolveOrRememberProjectMainWindowHandle(ResolveShellFormHandleOrZero())
                        );
                        _projectNavigatorShellForm.FormClosed += HandleShellFormClosed;
                        _projectNavigatorShellForm.VisibleChanged += HandleShellFormVisibleChanged;
                    }

                    if (!_projectNavigatorShellForm.Visible)
                    {
                        ShowShellForm();
                        _projectNavigatorShellForm.EnsureDocked();
                        NotifyCurrentProjectTaskSelection();
                        _projectNavigatorRibbon?.Invalidate();
                        return;
                    }

                    if (_projectNavigatorShellForm.WindowState == System.Windows.Forms.FormWindowState.Minimized)
                    {
                        _projectNavigatorShellForm.WindowState = System.Windows.Forms.FormWindowState.Normal;
                    }

                    _projectNavigatorShellForm.EnsureDocked();
                    _projectNavigatorShellForm.BringToFront();
                    _projectNavigatorShellForm.Activate();
                    NotifyCurrentProjectTaskSelection();
                    _projectNavigatorRibbon?.Invalidate();
                }
                finally
                {
                    PaneDiagnostics.Log($"SetProjectNavigatorShellVisible visible={visible} after={IsProjectNavigatorShellVisibleCore()}");
                }
            }
        }

        private void HandleShellFormClosed(object sender, System.Windows.Forms.FormClosedEventArgs e)
        {
            lock (_shellLock)
            {
                _projectNavigatorShellForm = null;
            }

            _projectNavigatorRibbon?.Invalidate();
        }

        private void HandleShellFormVisibleChanged(object sender, EventArgs e)
        {
            _projectNavigatorRibbon?.Invalidate();
        }

        private void HandleWindowSelectionChange(MSProject.Window window, MSProject.Selection selection, object selectionType)
        {
            try
            {
                if (!IsTaskSelection(selectionType))
                {
                    return;
                }

                ProjectTaskSelection selectedTask = ResolveSelectedProjectTask(selection);
                PaneDiagnostics.Log($"WindowSelectionChange taskId={selectedTask?.TaskId ?? string.Empty} uniqueId={selectedTask?.UniqueId ?? string.Empty}");

                if (selectedTask == null)
                {
                    return;
                }

                ProjectNavigatorShellForm shellForm;
                lock (_shellLock)
                {
                    shellForm = _projectNavigatorShellForm;
                }

                shellForm?.NotifyProjectTaskSelection(selectedTask.TaskId, selectedTask.UniqueId);
            }
            catch (Exception error)
            {
                PaneDiagnostics.Log($"WindowSelectionChange failed {error}");
            }
        }

        private void NotifyCurrentProjectTaskSelection()
        {
            ProjectTaskSelection selectedTask = ResolveSelectedProjectTask(null);
            if (selectedTask == null || _projectNavigatorShellForm == null || _projectNavigatorShellForm.IsDisposed)
            {
                return;
            }

            _projectNavigatorShellForm.NotifyProjectTaskSelection(selectedTask.TaskId, selectedTask.UniqueId);
        }

        private static bool IsTaskSelection(object selectionType)
        {
            try
            {
                return Convert.ToInt32(selectionType, CultureInfo.InvariantCulture) == (int)MSProject.PjItemType.pjTaskItem;
            }
            catch
            {
                return false;
            }
        }

        private ProjectTaskSelection ResolveSelectedProjectTask(MSProject.Selection selection)
        {
            MSProject.Task task = TryGetFirstSelectedTask(selection) ?? TryGetActiveCellTask();
            if (task == null)
            {
                return null;
            }

            string taskId = TrimOrEmpty(task.ID);
            string uniqueId = TrimOrEmpty(task.UniqueID);

            if (taskId == string.Empty && uniqueId == string.Empty)
            {
                return null;
            }

            return new ProjectTaskSelection(taskId, uniqueId);
        }

        private static MSProject.Task TryGetFirstSelectedTask(MSProject.Selection selection)
        {
            try
            {
                MSProject.Tasks tasks = selection?.Tasks;
                if (tasks == null)
                {
                    return null;
                }

                foreach (MSProject.Task task in tasks)
                {
                    if (task != null && TrimOrEmpty(task.Name) != string.Empty)
                    {
                        return task;
                    }
                }
            }
            catch
            {
            }

            return null;
        }

        private MSProject.Task TryGetActiveCellTask()
        {
            try
            {
                return Application?.ActiveCell?.Task;
            }
            catch
            {
                return null;
            }
        }

        private static string TrimOrEmpty(object value)
        {
            return value == null ? string.Empty : Convert.ToString(value, CultureInfo.InvariantCulture).Trim();
        }

        private void ShowShellForm()
        {
            IntPtr projectMainWindowHandle = ResolveOrRememberProjectMainWindowHandle(
                ResolveShellFormHandleOrZero()
            );

            PaneDiagnostics.Log($"ShowShellForm ownerHandle={projectMainWindowHandle}");

            if (projectMainWindowHandle != IntPtr.Zero)
            {
                _projectNavigatorShellForm.Show(new WindowHandleWrapper(projectMainWindowHandle));
                return;
            }

            _projectNavigatorShellForm.Show();
        }

        private bool IsProjectNavigatorShellVisibleCore()
        {
            return _projectNavigatorShellForm != null &&
                   !_projectNavigatorShellForm.IsDisposed &&
                   _projectNavigatorShellForm.Visible;
        }

        private IntPtr ResolveShellFormHandleOrZero()
        {
            try
            {
                if (_projectNavigatorShellForm == null ||
                    _projectNavigatorShellForm.IsDisposed ||
                    !_projectNavigatorShellForm.IsHandleCreated)
                {
                    return IntPtr.Zero;
                }

                return _projectNavigatorShellForm.Handle;
            }
            catch
            {
                return IntPtr.Zero;
            }
        }

        private IntPtr ResolveOrRememberProjectMainWindowHandle(IntPtr excludedHandle = default)
        {
            IntPtr resolvedHandle = ResolveProjectMainWindowHandle(excludedHandle);
            if (resolvedHandle != IntPtr.Zero && resolvedHandle != excludedHandle)
            {
                _projectMainWindowHandle = resolvedHandle;
                return _projectMainWindowHandle;
            }

            if (_projectMainWindowHandle != IntPtr.Zero)
            {
                if (!WindowNativeMethods.IsWindowAvailable(_projectMainWindowHandle))
                {
                    _projectMainWindowHandle = IntPtr.Zero;
                }
                else if (_projectMainWindowHandle != excludedHandle)
                {
                    return _projectMainWindowHandle;
                }
            }

            return _projectMainWindowHandle != excludedHandle ? _projectMainWindowHandle : IntPtr.Zero;
        }

        private static IntPtr ResolveProjectMainWindowHandle(IntPtr excludedHandle)
        {
            try
            {
                Process currentProcess = Process.GetCurrentProcess();
                if (WindowNativeMethods.TryFindLargestVisibleProcessWindow(
                    currentProcess.Id,
                    excludedHandle,
                    out IntPtr visibleProcessWindowHandle
                ))
                {
                    PaneDiagnostics.Log($"ResolveProjectMainWindowHandle largestVisible={visibleProcessWindowHandle}");
                    return visibleProcessWindowHandle;
                }

                IntPtr mainWindowHandle = currentProcess.MainWindowHandle;
                PaneDiagnostics.Log($"ResolveProjectMainWindowHandle fallbackMainWindow={mainWindowHandle}");
                return mainWindowHandle;
            }
            catch (Exception error)
            {
                PaneDiagnostics.Log($"ResolveProjectMainWindowHandle catch {error}");
                return IntPtr.Zero;
            }
        }

        internal LicenseLocalStore LicenseLocalStore => _licenseLocalStore;

        private sealed class ProjectTaskSelection
        {
            public ProjectTaskSelection(string taskId, string uniqueId)
            {
                TaskId = taskId;
                UniqueId = uniqueId;
            }

            public string TaskId { get; }

            public string UniqueId { get; }
        }

        #region VSTO generated code

        /// <summary>
        /// Required method for Designer support - do not modify
        /// the contents of this method with the code editor.
        /// </summary>
        private void InternalStartup()
        {
            this.Startup += new System.EventHandler(ThisAddIn_Startup);
            this.Shutdown += new System.EventHandler(ThisAddIn_Shutdown);
        }

        #endregion
    }
}
