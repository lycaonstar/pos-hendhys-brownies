using System;
using System.Diagnostics;
using System.IO;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

namespace HendhysPosKiosk
{
    internal static class Program
    {
        private const string MutexName = "Local\\HendhysBrowniesPosKioskMutex";
        private const string QuitSignal = "__HENDHYS_POS_QUIT__";
        private const string BrowserWindowClass = "Chrome_WidgetWin_1";
        private const uint WM_CLOSE = 0x0010;

        private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

        [DllImport("user32.dll")]
        private static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool PostMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);

        [STAThread]
        private static void Main()
        {
            bool createdNew;
            using (Mutex mutex = new Mutex(true, MutexName, out createdNew))
            {
                if (!createdNew)
                {
                    FocusExistingPosWindow();
                    return;
                }

                try
                {
                    RunKiosk();
                }
                catch (Exception ex)
                {
                    MessageBox.Show(
                        "Gagal menjalankan POS Hendhy's Brownies:\n" + ex.Message,
                        "POS Hendhy's Brownies",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                }
            }
        }

        private static void RunKiosk()
        {
            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            string url = ReadConfigLine(Path.Combine(baseDir, "pos-url.txt"), "http://localhost:4173/?kiosk=1");
            string workspace = ReadConfigLine(Path.Combine(baseDir, "pos-workspace.txt"), string.Empty);

            if (IsLocalPreviewUrl(url) && !IsPortOpen("127.0.0.1", 4173, 250))
            {
                TryStartLocalPreviewServer(workspace);
                for (int i = 0; i < 40; i++)
                {
                    if (IsPortOpen("127.0.0.1", 4173, 150))
                    {
                        break;
                    }
                    Thread.Sleep(150);
                }
            }

            string browserExe = FindBrowserExecutable();
            if (string.IsNullOrEmpty(browserExe))
            {
                MessageBox.Show(
                    "Google Chrome atau Microsoft Edge tidak ditemukan di komputer ini.",
                    "POS Hendhy's Brownies",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Warning);
                return;
            }

            string profileDir = Path.Combine(baseDir, "KioskProfile");
            PrepareProfileDirectory(profileDir);

            string args = string.Format(
                "--user-data-dir=\"{0}\" --kiosk \"{1}\" --no-first-run --no-default-browser-check --disable-translate --disable-infobars --disable-session-crashed-bubble --disable-features=Translate,TranslateUI,TranslateSubFrames --overscroll-history-navigation=0",
                profileDir,
                url);

            ProcessStartInfo psi = new ProcessStartInfo();
            psi.FileName = browserExe;
            psi.Arguments = args;
            psi.UseShellExecute = false;

            Process browserProc = Process.Start(psi);
            if (browserProc == null)
            {
                return;
            }

            while (!browserProc.HasExited)
            {
                Thread.Sleep(150);

                IntPtr quitWindow = FindWindowByClassAndTitle(BrowserWindowClass, QuitSignal);
                if (quitWindow != IntPtr.Zero)
                {
                    PostMessage(quitWindow, WM_CLOSE, IntPtr.Zero, IntPtr.Zero);
                    if (!browserProc.WaitForExit(2000))
                    {
                        try
                        {
                            browserProc.Kill();
                        }
                        catch
                        {
                            // Abaikan jika proses sudah berhenti
                        }
                    }
                    break;
                }
            }
        }

        private static string ReadConfigLine(string filePath, string fallback)
        {
            try
            {
                if (File.Exists(filePath))
                {
                    string content = File.ReadAllText(filePath, Encoding.UTF8).Trim();
                    if (!string.IsNullOrEmpty(content))
                    {
                        return content;
                    }
                }
            }
            catch
            {
                // Gunakan nilai default
            }
            return fallback;
        }

        private static bool IsLocalPreviewUrl(string url)
        {
            string lower = url.ToLowerInvariant();
            return lower.Contains("localhost:4173") || lower.Contains("127.0.0.1:4173");
        }

        private static bool IsPortOpen(string host, int port, int timeoutMs)
        {
            try
            {
                using (TcpClient client = new TcpClient())
                {
                    IAsyncResult result = client.BeginConnect(host, port, null, null);
                    bool success = result.AsyncWaitHandle.WaitOne(timeoutMs);
                    if (!success)
                    {
                        return false;
                    }
                    client.EndConnect(result);
                    return true;
                }
            }
            catch
            {
                return false;
            }
        }

        private static void TryStartLocalPreviewServer(string workspace)
        {
            if (string.IsNullOrEmpty(workspace) || !Directory.Exists(workspace))
            {
                return;
            }

            string viteJs = Path.Combine(workspace, "node_modules\\vite\\bin\\vite.js");
            if (!File.Exists(viteJs))
            {
                return;
            }

            string nodeExe = FindNodeExecutable();
            if (string.IsNullOrEmpty(nodeExe))
            {
                return;
            }

            try
            {
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = nodeExe;
                psi.Arguments = string.Format("\"{0}\" preview --port 4173 --strictPort --host", viteJs);
                psi.WorkingDirectory = workspace;
                psi.UseShellExecute = false;
                psi.CreateNoWindow = true;
                psi.WindowStyle = ProcessWindowStyle.Hidden;
                Process.Start(psi);
            }
            catch
            {
                // Lanjutkan agar user tetap mendapat feedback browser jika server gagal start
            }
        }

        private static string FindNodeExecutable()
        {
            string[] candidates = new string[]
            {
                @"C:\Program Files\nodejs\node.exe",
                @"C:\Program Files (x86)\nodejs\node.exe"
            };

            foreach (string candidate in candidates)
            {
                if (File.Exists(candidate))
                {
                    return candidate;
                }
            }

            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? string.Empty;
            string[] dirs = pathEnv.Split(new char[] { ';' }, StringSplitOptions.RemoveEmptyEntries);
            foreach (string dir in dirs)
            {
                try
                {
                    string candidate = Path.Combine(dir.Trim(), "node.exe");
                    if (File.Exists(candidate))
                    {
                        return candidate;
                    }
                }
                catch
                {
                    // Abaikan entry PATH tidak valid
                }
            }

            return null;
        }

        private static string FindBrowserExecutable()
        {
            string localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string[] candidates = new string[]
            {
                @"C:\Program Files\Google\Chrome\Application\chrome.exe",
                @"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
                Path.Combine(localAppData, @"Google\Chrome\Application\chrome.exe"),
                @"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
                @"C:\Program Files\Microsoft\Edge\Application\msedge.exe"
            };

            foreach (string candidate in candidates)
            {
                if (File.Exists(candidate))
                {
                    return candidate;
                }
            }

            return null;
        }

        private static void PrepareProfileDirectory(string profileDir)
        {
            try
            {
                string defaultDir = Path.Combine(profileDir, "Default");
                Directory.CreateDirectory(defaultDir);

                string prefsPath = Path.Combine(defaultDir, "Preferences");
                if (!File.Exists(prefsPath))
                {
                    File.WriteAllText(prefsPath, "{\"translate\":{\"enabled\":false}}", Encoding.UTF8);
                }
                else
                {
                    string prefs = File.ReadAllText(prefsPath, Encoding.UTF8);
                    string updated = prefs.Replace("\"exit_type\":\"Crashed\"", "\"exit_type\":\"Normal\"");

                    if (Regex.IsMatch(updated, "\"translate\"\\s*:\\s*\\{[^{}]*\\}"))
                    {
                        updated = Regex.Replace(updated, "\"translate\"\\s*:\\s*\\{[^{}]*\\}", "\"translate\":{\"enabled\":false}");
                    }
                    else if (!updated.Contains("\"translate\":"))
                    {
                        string trimmed = updated.Trim();
                        if (trimmed == "{}")
                        {
                            updated = "{\"translate\":{\"enabled\":false}}";
                        }
                        else if (trimmed.StartsWith("{"))
                        {
                            updated = "{\"translate\":{\"enabled\":false}," + trimmed.Substring(1);
                        }
                    }

                    if (updated != prefs)
                    {
                        File.WriteAllText(prefsPath, updated, Encoding.UTF8);
                    }
                }
            }
            catch
            {
                // Abaikan error minor preferensi profil
            }
        }

        private static void FocusExistingPosWindow()
        {
            IntPtr hWnd = FindWindowByClassAndTitle(BrowserWindowClass, "Hendhy's Brownies");
            if (hWnd != IntPtr.Zero)
            {
                SetForegroundWindow(hWnd);
            }
        }

        private static IntPtr FindWindowByClassAndTitle(string classNameFilter, string titleSubstring)
        {
            IntPtr found = IntPtr.Zero;
            EnumWindows(delegate(IntPtr hWnd, IntPtr lParam)
            {
                if (!IsWindowVisible(hWnd))
                {
                    return true;
                }

                StringBuilder classBuilder = new StringBuilder(128);
                GetClassName(hWnd, classBuilder, classBuilder.Capacity);
                if (!string.Equals(classBuilder.ToString(), classNameFilter, StringComparison.Ordinal))
                {
                    return true;
                }

                StringBuilder titleBuilder = new StringBuilder(512);
                GetWindowText(hWnd, titleBuilder, titleBuilder.Capacity);
                string title = titleBuilder.ToString();
                if (!string.IsNullOrEmpty(title) && title.IndexOf(titleSubstring, StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    found = hWnd;
                    return false;
                }

                return true;
            }, IntPtr.Zero);

            return found;
        }
    }
}
