using System;
using System.Text.Json;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.WinForms;

namespace ProjectAddin.UI
{
    /// <summary>
    /// Thin JSON bridge between WebView2 and the host.
    /// Emits MessageReceived for incoming JSON and exposes SendMessageAsync for outgoing messages.
    /// </summary>
    public class WebViewBridge : IDisposable
    {
        private readonly WebView2 _webView;

        public event EventHandler<string> MessageReceived;

        public WebViewBridge(WebView2 webView)
        {
            _webView = webView ?? throw new ArgumentNullException(nameof(webView));
            _webView.CoreWebView2InitializationCompleted += WebView_CoreWebView2InitializationCompleted;
        }

        private void WebView_CoreWebView2InitializationCompleted(object sender, Microsoft.Web.WebView2.Core.CoreWebView2InitializationCompletedEventArgs e)
        {
            if (e.IsSuccess)
            {
                _webView.CoreWebView2.WebMessageReceived += CoreWebView2_WebMessageReceived;
            }
        }

        private void CoreWebView2_WebMessageReceived(object sender, Microsoft.Web.WebView2.Core.CoreWebView2WebMessageReceivedEventArgs e)
        {
            try
            {
                string json = e.WebMessageAsJson;
                MessageReceived?.Invoke(this, json);
            }
            catch
            {
                // ignore malformed messages; consider logging
            }
        }

        public Task SendMessageAsync(object payload)
        {
            string json = JsonSerializer.Serialize(payload);
            try
            {
                _webView.CoreWebView2.PostWebMessageAsJson(json);
            }
            catch
            {
                // consider retry or logging if CoreWebView2 not ready
            }

            return Task.CompletedTask;
        }

        public void Dispose()
        {
            try
            {
                if (_webView?.CoreWebView2 != null)
                    _webView.CoreWebView2.WebMessageReceived -= CoreWebView2_WebMessageReceived;
            }
            catch
            {
                // ignore disposal exceptions
            }
        }
    }
}