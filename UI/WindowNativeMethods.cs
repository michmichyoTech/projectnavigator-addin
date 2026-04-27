using System;
using System.Drawing;
using System.Runtime.InteropServices;

namespace ProjectNavigatorAddin.UI
{
    internal static class WindowNativeMethods
    {
        private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);

        [DllImport("user32.dll")]
        private static extern bool IsIconic(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool IsWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool SetWindowPos(
            IntPtr hWnd,
            IntPtr hWndInsertAfter,
            int X,
            int Y,
            int cx,
            int cy,
            uint uFlags
        );

        private const uint SwpNoSize = 0x0001;
        private const uint SwpNoMove = 0x0002;
        private const uint SwpNoActivate = 0x0010;
        private static readonly IntPtr HwndTopMost = new IntPtr(-1);
        private static readonly IntPtr HwndNoTopMost = new IntPtr(-2);

        internal static bool IsWindowAvailable(IntPtr handle)
        {
            return handle != IntPtr.Zero && IsWindow(handle);
        }

        internal static bool IsWindowMinimized(IntPtr handle)
        {
            return IsWindowAvailable(handle) && IsIconic(handle);
        }

        internal static bool IsWindowShown(IntPtr handle)
        {
            return IsWindowAvailable(handle) && IsWindowVisible(handle);
        }

        internal static bool IsForegroundWindow(IntPtr handle)
        {
            return IsWindowAvailable(handle) && GetForegroundWindow() == handle;
        }

        internal static bool TryFindLargestVisibleProcessWindow(
            int processId,
            IntPtr excludedHandle,
            out IntPtr windowHandle
        )
        {
            windowHandle = IntPtr.Zero;
            IntPtr selectedWindowHandle = IntPtr.Zero;
            long largestArea = 0;

            try
            {
                EnumWindows((handle, parameter) =>
                {
                    if (handle == IntPtr.Zero || handle == excludedHandle || !IsWindowVisible(handle))
                    {
                        return true;
                    }

                    GetWindowThreadProcessId(handle, out uint candidateProcessId);
                    if (candidateProcessId != (uint)processId)
                    {
                        return true;
                    }

                    if (!TryGetWindowBounds(handle, out Rectangle bounds))
                    {
                        return true;
                    }

                    long area = (long)bounds.Width * bounds.Height;
                    if (area > largestArea)
                    {
                        largestArea = area;
                        selectedWindowHandle = handle;
                    }

                    return true;
                }, IntPtr.Zero);
            }
            catch
            {
                windowHandle = IntPtr.Zero;
                return false;
            }

            windowHandle = selectedWindowHandle;
            return windowHandle != IntPtr.Zero;
        }

        internal static void PromoteWindowWithoutActivation(IntPtr handle)
        {
            if (!IsWindowAvailable(handle))
            {
                return;
            }

            const uint flags = SwpNoMove | SwpNoSize | SwpNoActivate;
            SetWindowPos(handle, HwndTopMost, 0, 0, 0, 0, flags);
            SetWindowPos(handle, HwndNoTopMost, 0, 0, 0, 0, flags);
        }

        internal static bool TryGetWindowBounds(IntPtr handle, out Rectangle bounds)
        {
            bounds = Rectangle.Empty;

            if (!IsWindowAvailable(handle) || !GetWindowRect(handle, out RECT rect))
            {
                return false;
            }

            bounds = Rectangle.FromLTRB(rect.Left, rect.Top, rect.Right, rect.Bottom);
            return bounds.Width > 0 && bounds.Height > 0;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct RECT
        {
            public int Left;
            public int Top;
            public int Right;
            public int Bottom;
        }
    }
}
