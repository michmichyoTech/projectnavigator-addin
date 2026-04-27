using System;
using System.Web.Script.Serialization;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.WinForms;

namespace ProjectNavigatorAddin.UI
{
    public class WebViewBridge : IDisposable
    {
        private static readonly JavaScriptSerializer JsonSerializer = new JavaScriptSerializer();
        private readonly WebView2 _webView;
        private bool _messageSubscriptionAttached;

        public event EventHandler<string> MessageReceived;

        public WebViewBridge(WebView2 webView)
        {
            _webView = webView ?? throw new ArgumentNullException(nameof(webView));
            _webView.CoreWebView2InitializationCompleted += OnInitializationCompleted;
            AttachMessageSubscriptionIfReady();
        }

        private void OnInitializationCompleted(object sender, Microsoft.Web.WebView2.Core.CoreWebView2InitializationCompletedEventArgs e)
        {
            if (e.IsSuccess)
            {
                AttachMessageSubscriptionIfReady();
            }
        }

        private void AttachMessageSubscriptionIfReady()
        {
            if (_messageSubscriptionAttached || _webView.CoreWebView2 == null)
            {
                return;
            }

            _webView.CoreWebView2.WebMessageReceived += OnWebMessageReceived;
            _messageSubscriptionAttached = true;
        }

        private void OnWebMessageReceived(object sender, Microsoft.Web.WebView2.Core.CoreWebView2WebMessageReceivedEventArgs e)
        {
            try
            {
                MessageReceived?.Invoke(this, e.WebMessageAsJson);
            }
            catch
            {
            }
        }

        public Task SendMessageAsync(object payload)
        {
            if (_webView.CoreWebView2 == null)
            {
                return Task.CompletedTask;
            }

            string json = JsonSerializer.Serialize(payload);
            _webView.CoreWebView2.PostWebMessageAsJson(json);
            return Task.CompletedTask;
        }

        public void Dispose()
        {
            try
            {
                if (_webView?.CoreWebView2 != null)
                {
                    _webView.CoreWebView2.WebMessageReceived -= OnWebMessageReceived;
                }
            }
            catch
            {
            }
            finally
            {
                _messageSubscriptionAttached = false;
            }
        }
    }
}
