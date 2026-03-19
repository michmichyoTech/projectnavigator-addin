using System;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace ProjectAddin.UI
{
    /// <summary>
    /// WinForms UserControl that hosts a WebView2 control and exposes initialization and incoming message handling.
    /// </summary>
    public class TaskPaneHostControl : UserControl, IDisposable
    {
        private WebView2 _webView;
        private WebViewBridge _bridge;
        private bool _initialized;

        public TaskPaneHostControl()
        {
            InitializeComponents();
        }

        private void InitializeComponents()
        {
            SuspendLayout();

            _webView = new WebView2
            {
                Dock = DockStyle.Fill
            };

            Controls.Add(_webView);
            ResumeLayout(false);
        }

        /// <summary>
        /// Initialize WebView2 and the JSON bridge. Safe to call multiple times.
        /// </summary>
        public async Task InitializeAsync()
        {
            if (_initialized)
                return;

            string indexPath = GetLocalIndexPath();

            var env = await CoreWebView2Environment.CreateAsync().ConfigureAwait(false);

            // Ensure initialization happens on the UI thread
            if (_webView.CoreWebView2 == null)
            {
                await _webView.EnsureCoreWebView2Async(env).ConfigureAwait(true);
            }

            _bridge = new WebViewBridge(_webView);
            _bridge.MessageReceived += OnHostMessageReceived;

            if (File.Exists(indexPath))
            {
                // Map a virtual host name to the folder containing index.html so modern APIs work
                _webView.CoreWebView2.SetVirtualHostNameToFolderMapping(
                    "app.local",
                    Path.GetDirectoryName(indexPath),
                    CoreWebView2HostResourceAccessKind.Allow);
                _webView.CoreWebView2.Navigate("https://app.local/" + Path.GetFileName(indexPath));
            }
            else
            {
                // Fallback: navigate to local file path (may have restrictions)
                _webView.CoreWebView2.Navigate(new Uri(indexPath).AbsoluteUri);
            }

            _initialized = true;
        }

        private string GetLocalIndexPath()
        {
            // Production packaging should place WebApp next to assembly output or embed resources.
            // Use assembly base directory + WebApp/index.html by default.
            string assemblyFolder = AppDomain.CurrentDomain.BaseDirectory ?? Environment.CurrentDirectory;
            return Path.Combine(assemblyFolder, "WebApp", "index.html");
        }

        private void OnHostMessageReceived(object sender, string json)
        {
            // TODO: parse incoming messages and dispatch to ProjectService or EventRouter.
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                if (_bridge != null)
                {
                    _bridge.MessageReceived -= OnHostMessageReceived;
                    _bridge.Dispose();
                    _bridge = null;
                }

                _webView?.Dispose();
                _webView = null;
            }

            base.Dispose(disposing);
        }
    }
}