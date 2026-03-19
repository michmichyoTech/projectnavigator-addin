using System;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Office.Tools;
using ProjectAddin.UI;

namespace ProjectAddin
{
    // Minimal partial ThisAddIn for lifecycle and a single entry point for the task pane.
    public partial class ThisAddIn
    {
        private CustomTaskPane _advancedTaskPane;
        private TaskPaneHostControl _taskPaneControl;
        private readonly object _taskPaneLock = new object();

        private void ThisAddIn_Startup(object sender, EventArgs e)
        {
            // TODO: wire Ribbon and Project event subscriptions here (designer file normally contains wiring).
        }

        private void ThisAddIn_Shutdown(object sender, EventArgs e)
        {
            // Cleanup task pane and host control
            try
            {
                if (_advancedTaskPane != null)
                {
                    Globals.ThisAddIn.CustomTaskPanes.Remove(_advancedTaskPane);
                    _advancedTaskPane = null;
                }

                _taskPaneControl?.Dispose();
                _taskPaneControl = null;
            }
            catch
            {
                // swallow cleanup exceptions, consider logging
            }
        }

        /// <summary>
        /// Centralized method to ensure the advanced view task pane is visible.
        /// Use this from Ribbon or view-change event handlers.
        /// </summary>
        public void EnsureAdvancedViewWindowVisible(string triggerSource = null)
        {
            lock (_taskPaneLock)
            {
                if (_advancedTaskPane == null || _taskPaneControl == null)
                {
                    _taskPaneControl = new TaskPaneHostControl();
                    _advancedTaskPane = Globals.ThisAddIn.CustomTaskPanes.Add(_taskPaneControl, "Project Navigator");
                    _advancedTaskPane.VisibleChanged += AdvancedTaskPane_VisibleChanged;

                    // Initialize the control (async). Continue on UI sync context.
                    _ = InitializeTaskPaneAsync();
                }

                if (!_advancedTaskPane.Visible)
                {
                    _advancedTaskPane.Visible = true;
                }

                _advancedTaskPane.Control?.Focus();
            }
        }

        private async Task InitializeTaskPaneAsync()
        {
            try
            {
                await _taskPaneControl.InitializeAsync().ConfigureAwait(false);
                // TODO: send initial project state to the web UI via _taskPaneControl/bridge
            }
            catch
            {
                // TODO: surface initialization errors to the user or log them.
            }
        }

        private void AdvancedTaskPane_VisibleChanged(object sender, EventArgs e)
        {
            // Handle manual close or hide; keep reference to allow fast re-open.
            if (_advancedTaskPane != null && !_advancedTaskPane.Visible)
            {
                // Optionally mark closed flag or dispose here.
            }
        }
    }
}