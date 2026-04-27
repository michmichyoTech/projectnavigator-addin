using System;
using System.Windows.Forms;

namespace ProjectNavigatorAddin.UI
{
    internal sealed class WindowHandleWrapper : IWin32Window
    {
        internal WindowHandleWrapper(IntPtr handle)
        {
            if (handle == IntPtr.Zero)
            {
                throw new ArgumentException("Window handle is required.", nameof(handle));
            }

            Handle = handle;
        }

        public IntPtr Handle { get; }
    }
}
