using System;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using ProjectNavigatorAddin.UI;
using Office = Microsoft.Office.Core;

namespace ProjectNavigatorAddin
{
    [ComVisible(true)]
    public class ProjectNavigatorRibbon : Office.IRibbonExtensibility
    {
        private const string ToggleButtonId = "ProjectNavigatorToggleShellButton";
        private const int PreferredRibbonIconSize = 32;
        private static object _logoPictureDisp;

        private Office.IRibbonUI _ribbonUi;

        public string GetCustomUI(string ribbonId)
        {
            return
                "<customUI xmlns='http://schemas.microsoft.com/office/2009/07/customui' xmlns:mc='urn:mass-consultants:tools' onLoad='OnLoad'>" +
                    "<ribbon>" +
                        "<tabs>" +
                            "<tab idMso='TabAddIns'>" +
                                "<group idQ='mc:MassConsultantsToolsGroup' label='Mass Consultants tools'>" +
                                    "<toggleButton id='" + ToggleButtonId + "' label='Project Navigator' screentip='Display Project Navigator' supertip='Open or hide the Project Navigator pane.' size='large' showImage='true' getImage='GetLogoImage' onAction='OnToggleShell' getPressed='GetTogglePressed' />" +
                                "</group>" +
                            "</tab>" +
                        "</tabs>" +
                    "</ribbon>" +
                "</customUI>";
        }

        public void OnLoad(Office.IRibbonUI ribbonUi)
        {
            _ribbonUi = ribbonUi;
        }

        public void OnToggleShell(Office.IRibbonControl control, bool isPressed)
        {
            PaneDiagnostics.Log($"OnToggleShell isPressed={isPressed}");
            Globals.ThisAddIn?.SetProjectNavigatorShellVisible(isPressed);
        }

        public bool GetTogglePressed(Office.IRibbonControl control)
        {
            bool isPressed = Globals.ThisAddIn?.IsProjectNavigatorShellVisible ?? false;
            PaneDiagnostics.Log($"GetTogglePressed return={isPressed}");
            return isPressed;
        }

        public object GetLogoImage(Office.IRibbonControl control)
        {
            if (_logoPictureDisp != null)
            {
                return _logoPictureDisp;
            }

            using (Image sourceImage = LoadLogoImage())
            {
                if (sourceImage == null)
                {
                    return null;
                }

                Bitmap ribbonBitmap = BuildRibbonIcon(sourceImage);
                _logoPictureDisp = RibbonImageConverter.ToPictureDisp(ribbonBitmap);
            }

            return _logoPictureDisp;
        }

        internal void Invalidate()
        {
            _ribbonUi?.InvalidateControl(ToggleButtonId);
        }

        private static Image LoadLogoImage()
        {
            Assembly assembly = Assembly.GetExecutingAssembly();
            using (Stream embeddedStream = assembly.GetManifestResourceStream("ProjectNavigatorAddin.data.logo_projnav2.png"))
            {
                if (embeddedStream != null)
                {
                    return Image.FromStream(embeddedStream);
                }
            }

            foreach (string logoPath in EnumerateLogoCandidatePaths())
            {
                if (File.Exists(logoPath))
                {
                    return Image.FromFile(logoPath);
                }
            }

            return null;
        }

        private static string[] EnumerateLogoCandidatePaths()
        {
            string baseDirectory = AppDomain.CurrentDomain.BaseDirectory;

            return new[]
            {
                Path.Combine(baseDirectory, "data", "logo_projnav2.png"),
                Path.Combine(baseDirectory, "..", "..", "data", "logo_projnav2.png"),
                Path.Combine(baseDirectory, "..", "..", "..", "..", "data", "logo_projnav2.png")
            };
        }

        private static Bitmap BuildRibbonIcon(Image sourceImage)
        {
            var ribbonBitmap = new Bitmap(PreferredRibbonIconSize, PreferredRibbonIconSize);
            Rectangle visibleSourceBounds = FindVisibleImageBounds(sourceImage);

            using (Graphics graphics = Graphics.FromImage(ribbonBitmap))
            {
                graphics.Clear(Color.Transparent);
                graphics.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                graphics.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.HighQuality;
                graphics.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.HighQuality;

                float scale = Math.Min(
                    (float)PreferredRibbonIconSize / visibleSourceBounds.Width,
                    (float)PreferredRibbonIconSize / visibleSourceBounds.Height
                );
                int drawWidth = Math.Max(1, (int)Math.Round(visibleSourceBounds.Width * scale));
                int drawHeight = Math.Max(1, (int)Math.Round(visibleSourceBounds.Height * scale));
                int drawX = (PreferredRibbonIconSize - drawWidth) / 2;
                int drawY = (PreferredRibbonIconSize - drawHeight) / 2;

                graphics.DrawImage(
                    sourceImage,
                    new Rectangle(drawX, drawY, drawWidth, drawHeight),
                    visibleSourceBounds,
                    GraphicsUnit.Pixel
                );
            }

            return ribbonBitmap;
        }

        private static Rectangle FindVisibleImageBounds(Image sourceImage)
        {
            using (var bitmap = new Bitmap(sourceImage))
            {
                int left = bitmap.Width;
                int top = bitmap.Height;
                int right = -1;
                int bottom = -1;

                for (int y = 0; y < bitmap.Height; y++)
                {
                    for (int x = 0; x < bitmap.Width; x++)
                    {
                        if (bitmap.GetPixel(x, y).A <= 8)
                        {
                            continue;
                        }

                        left = Math.Min(left, x);
                        top = Math.Min(top, y);
                        right = Math.Max(right, x);
                        bottom = Math.Max(bottom, y);
                    }
                }

                if (right < left || bottom < top)
                {
                    return new Rectangle(0, 0, sourceImage.Width, sourceImage.Height);
                }

                return Rectangle.FromLTRB(left, top, right + 1, bottom + 1);
            }
        }

        private sealed class RibbonImageConverter : AxHost
        {
            private RibbonImageConverter() : base(string.Empty)
            {
            }

            internal static object ToPictureDisp(Image image)
            {
                return GetIPictureDispFromPicture(image);
            }
        }
    }
}
