using System;
using System.Globalization;
using System.IO;

namespace ProjectNavigatorAddin.UI
{
    internal static class PaneDiagnostics
    {
        private static readonly object SyncRoot = new object();

        internal static void Log(string message)
        {
            try
            {
                string logPath = Path.Combine(Path.GetTempPath(), "ProjectNavigatorAddin-pane.log");
                string line = string.Format(
                    CultureInfo.InvariantCulture,
                    "{0:o} {1}{2}",
                    DateTimeOffset.Now,
                    message ?? string.Empty,
                    Environment.NewLine
                );

                lock (SyncRoot)
                {
                    File.AppendAllText(logPath, line);
                }
            }
            catch
            {
            }
        }
    }
}
