using System;
using System.Drawing;

namespace ProjectNavigatorAddin.UI
{
    internal static class WindowDockLayout
    {
        private const int MinimumPanelWidth = 320;

        internal static int NormalizePanelWidth(int preferredWidth, int minimumWidth)
        {
            int normalizedMinimumWidth = Math.Max(MinimumPanelWidth, minimumWidth);
            return Math.Max(preferredWidth, normalizedMinimumWidth);
        }

        internal static Rectangle CalculateDockBounds(
            Rectangle hostBounds,
            Rectangle workArea,
            int preferredWidth,
            Size minimumSize
        )
        {
            int width = Math.Min(
                NormalizePanelWidth(preferredWidth, minimumSize.Width),
                Math.Max(minimumSize.Width, workArea.Width)
            );
            int height = Math.Min(
                Math.Max(hostBounds.Height, minimumSize.Height),
                workArea.Height
            );
            int top = Math.Max(
                workArea.Top,
                Math.Min(hostBounds.Top, workArea.Bottom - height)
            );
            int desiredLeft = hostBounds.Right;
            int maxLeft = workArea.Right - width;
            int left = Math.Max(workArea.Left, Math.Min(desiredLeft, maxLeft));

            return new Rectangle(left, top, width, height);
        }
    }
}
