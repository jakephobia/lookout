using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

namespace Lookout
{
    internal static class Program
    {
        private const string AppTitle = "LOOKOUT";
        private const int BasePort = 5187;
        private const int MaxPortTries = 20;
        private const int MaxRequestBytes = 32768;

        [DllImport("user32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool DestroyIcon(IntPtr hIcon);

        private static readonly Dictionary<string, string> MimeTypes =
            new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
            {
                { ".html", "text/html; charset=utf-8" },
                { ".js", "text/javascript; charset=utf-8" },
                { ".mjs", "text/javascript; charset=utf-8" },
                { ".css", "text/css; charset=utf-8" },
                { ".json", "application/json; charset=utf-8" },
                { ".png", "image/png" },
                { ".jpg", "image/jpeg" },
                { ".jpeg", "image/jpeg" },
                { ".gif", "image/gif" },
                { ".svg", "image/svg+xml" },
                { ".ico", "image/x-icon" },
                { ".webp", "image/webp" },
                { ".woff", "font/woff" },
                { ".woff2", "font/woff2" },
                { ".ttf", "font/ttf" },
                { ".txt", "text/plain; charset=utf-8" },
                { ".map", "application/json; charset=utf-8" },
            };

        private static readonly object UrlLock = new object();
        private static TcpListener listener;
        private static volatile bool exiting;
        private static string serverUrl;
        private static NotifyIcon trayIcon;
        private static Bitmap trayBitmap;
        private static Icon trayOwnedIcon;
        private static Mutex appMutex;

        [STAThread]
        private static void Main()
        {
            bool createdNew;
            appMutex = new Mutex(true, "Local\\LOOKOUT_Portable_SingleInstance", out createdNew);
            if (!createdNew)
            {
                OpenExistingInstance();
                return;
            }

            try
            {
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);

                if (TryReuseExistingLookout())
                {
                    return;
                }

                int port = StartServer();
                if (port <= 0)
                {
                    MessageBox.Show(
                        "Nessuna porta libera trovata tra " + BasePort + " e " + (BasePort + MaxPortTries) + ".",
                        AppTitle,
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                    return;
                }

                string url = "http://localhost:" + port + "/";
                lock (UrlLock)
                {
                    serverUrl = url;
                }
                WriteUrlFile(url);
                SetupTray(url);
                OpenBrowser(url);

                Application.Run();
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "Errore durante l'avvio di LOOKOUT:\n" + ex.Message,
                    AppTitle,
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
            }
            finally
            {
                Cleanup();
                try
                {
                    appMutex.ReleaseMutex();
                }
                catch
                {
                    // Il mutex potrebbe non essere posseduto in caso di uscita anticipata.
                }
                appMutex.Dispose();
            }
        }

        private static string GetUrl()
        {
            lock (UrlLock)
            {
                return serverUrl;
            }
        }

        private static bool IsNoBrowser()
        {
            return string.Equals(
                Environment.GetEnvironmentVariable("LOOKOUT_NO_BROWSER"),
                "1",
                StringComparison.Ordinal);
        }

        private static string GetUrlFilePath()
        {
            string root = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                AppTitle);
            return Path.Combine(root, "launcher-url.txt");
        }

        private static void WriteUrlFile(string url)
        {
            try
            {
                string filePath = GetUrlFilePath();
                string directory = Path.GetDirectoryName(filePath);
                if (!string.IsNullOrEmpty(directory) && !Directory.Exists(directory))
                {
                    Directory.CreateDirectory(directory);
                }
                File.WriteAllText(filePath, url, Encoding.UTF8);
            }
            catch
            {
                // Non indispensabile: serve solo alla seconda istanza per riaprire il browser.
            }
        }

        private static string ReadUrlFile()
        {
            try
            {
                string filePath = GetUrlFilePath();
                if (File.Exists(filePath))
                {
                    return File.ReadAllText(filePath, Encoding.UTF8).Trim();
                }
            }
            catch
            {
                // Fallback sotto.
            }
            return null;
        }

        private static void DeleteUrlFile()
        {
            try
            {
                string filePath = GetUrlFilePath();
                if (File.Exists(filePath))
                {
                    File.Delete(filePath);
                }
            }
            catch
            {
                // Ignora.
            }
        }

        private static void OpenExistingInstance()
        {
            string url = ReadUrlFile();
            if (string.IsNullOrEmpty(url))
            {
                url = "http://localhost:" + BasePort + "/";
            }
            OpenBrowser(url);
        }

        private static bool TryReuseExistingLookout()
        {
            // Se e' gia' attivo il vecchio server su 5187 (es. Avvia LOOKOUT.bat),
            // riapre quel browser invece di avviare un secondo server.
            string url = "http://localhost:" + BasePort + "/";
            try
            {
                HttpWebRequest request = (HttpWebRequest)WebRequest.Create(url);
                request.Timeout = 500;
                request.ReadWriteTimeout = 500;
                request.Method = "GET";
                request.Proxy = null;
                using (HttpWebResponse response = (HttpWebResponse)request.GetResponse())
                using (StreamReader reader = new StreamReader(response.GetResponseStream(), Encoding.UTF8))
                {
                    string head = reader.ReadToEnd();
                    if (head.IndexOf("LOOKOUT", StringComparison.OrdinalIgnoreCase) >= 0)
                    {
                        OpenBrowser(url);
                        return true;
                    }
                }
            }
            catch
            {
                // Porta libera o servizio diverso: procede con l'avvio normale.
            }
            return false;
        }

        private static int StartServer()
        {
            for (int attempt = 0; attempt < MaxPortTries; attempt++)
            {
                int port = BasePort + attempt;
                TcpListener candidate = new TcpListener(IPAddress.Loopback, port);
                try
                {
                    candidate.Start();
                }
                catch (SocketException)
                {
                    continue;
                }
                catch (Exception)
                {
                    continue;
                }

                listener = candidate;
                exiting = false;
                Thread acceptThread = new Thread(AcceptLoop);
                acceptThread.IsBackground = true;
                acceptThread.Start();
                return port;
            }
            return 0;
        }

        private static void AcceptLoop()
        {
            TcpListener active = listener;
            while (!exiting && active != null)
            {
                TcpClient client;
                try
                {
                    client = active.AcceptTcpClient();
                }
                catch
                {
                    if (exiting)
                    {
                        break;
                    }
                    Thread.Sleep(20);
                    continue;
                }
                ThreadPool.QueueUserWorkItem(delegate { HandleClient(client); });
            }
        }

        private static void HandleClient(TcpClient client)
        {
            try
            {
                client.ReceiveTimeout = 5000;
                client.SendTimeout = 5000;
                using (NetworkStream stream = client.GetStream())
                {
                    string request = ReadRequestHead(stream);
                    if (request == null || request.Length == 0)
                    {
                        return;
                    }

                    string firstLine = request;
                    int lineEnd = request.IndexOf("\r\n", StringComparison.Ordinal);
                    if (lineEnd >= 0)
                    {
                        firstLine = request.Substring(0, lineEnd);
                    }
                    string[] parts = firstLine.Split(' ');
                    if (parts.Length < 2)
                    {
                        WriteResponse(stream, 400, "Bad Request", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Richiesta non valida"), false);
                        return;
                    }

                    string method = parts[0].ToUpperInvariant();
                    if (method != "GET" && method != "HEAD")
                    {
                        WriteResponse(stream, 405, "Method Not Allowed", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Metodo non consentito"), false);
                        return;
                    }

                    string target = parts[1];
                    int queryIndex = target.IndexOf('?');
                    if (queryIndex >= 0)
                    {
                        target = target.Substring(0, queryIndex);
                    }
                    string pathname;
                    try
                    {
                        pathname = Uri.UnescapeDataString(target);
                    }
                    catch
                    {
                        WriteResponse(stream, 400, "Bad Request", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Richiesta non valida"), false);
                        return;
                    }

                    if (!pathname.StartsWith("/", StringComparison.Ordinal))
                    {
                        pathname = "/" + pathname;
                    }
                    if (pathname == "/")
                    {
                        pathname = "/index.html";
                    }
                    if (pathname == "/favicon.ico")
                    {
                        WriteResponse(stream, 204, "No Content", "text/plain; charset=utf-8", new byte[0], method == "HEAD");
                        return;
                    }

                    string relative = pathname.TrimStart('/');
                    if (relative.IndexOf("..", StringComparison.Ordinal) >= 0)
                    {
                        WriteResponse(stream, 403, "Forbidden", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Accesso negato"), method == "HEAD");
                        return;
                    }

                    byte[] content = ReadEmbeddedResource(relative);
                    if (content == null && Path.GetExtension(relative).Length == 0)
                    {
                        content = ReadEmbeddedResource("index.html");
                        relative = "index.html";
                    }
                    if (content == null)
                    {
                        WriteResponse(stream, 404, "Not Found", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("File non trovato"), method == "HEAD");
                        return;
                    }

                    string contentType;
                    string extension = Path.GetExtension(relative);
                    if (extension == null || !MimeTypes.TryGetValue(extension, out contentType))
                    {
                        contentType = "application/octet-stream";
                    }
                    WriteResponse(stream, 200, "OK", contentType, content, method == "HEAD");
                }
            }
            catch
            {
                // Connessione chiusa o richiesta malformata: ignora.
            }
            finally
            {
                try
                {
                    client.Close();
                }
                catch
                {
                    // Ignora.
                }
            }
        }

        private static string ReadRequestHead(NetworkStream stream)
        {
            MemoryStream buffer = new MemoryStream();
            byte[] chunk = new byte[1024];
            while (buffer.Length < MaxRequestBytes)
            {
                int read;
                try
                {
                    read = stream.Read(chunk, 0, chunk.Length);
                }
                catch
                {
                    break;
                }
                if (read <= 0)
                {
                    break;
                }
                buffer.Write(chunk, 0, read);
                byte[] current = buffer.ToArray();
                string text = Encoding.ASCII.GetString(current);
                int headerEnd = text.IndexOf("\r\n\r\n", StringComparison.Ordinal);
                if (headerEnd >= 0)
                {
                    return text.Substring(0, headerEnd);
                }
            }
            return Encoding.ASCII.GetString(buffer.ToArray());
        }

        private static void WriteResponse(
            NetworkStream stream,
            int statusCode,
            string statusText,
            string contentType,
            byte[] body,
            bool headOnly)
        {
            StringBuilder headers = new StringBuilder();
            headers.Append("HTTP/1.1 ").Append(statusCode).Append(' ').Append(statusText).Append("\r\n");
            headers.Append("Content-Type: ").Append(contentType).Append("\r\n");
            headers.Append("Content-Length: ").Append(body.Length).Append("\r\n");
            headers.Append("Cache-Control: no-cache\r\n");
            headers.Append("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'\r\n");
            headers.Append("X-Frame-Options: DENY\r\n");
            headers.Append("Referrer-Policy: no-referrer\r\n");
            headers.Append("X-Content-Type-Options: nosniff\r\n");
            headers.Append("Connection: close\r\n");
            headers.Append("\r\n");
            byte[] headerBytes = Encoding.ASCII.GetBytes(headers.ToString());
            stream.Write(headerBytes, 0, headerBytes.Length);
            if (!headOnly && body.Length > 0)
            {
                stream.Write(body, 0, body.Length);
            }
            stream.Flush();
        }

        private static string ResourceNameFor(string relativePath)
        {
            string normalized = relativePath.Replace('\\', '/');
            return "LOOKOUT.res." + Regex.Replace(normalized, "[^A-Za-z0-9]", "_");
        }

        private static byte[] ReadEmbeddedResource(string relativePath)
        {
            try
            {
                Assembly assembly = Assembly.GetExecutingAssembly();
                string name = ResourceNameFor(relativePath);
                using (Stream stream = assembly.GetManifestResourceStream(name))
                {
                    if (stream == null)
                    {
                        return null;
                    }
                    using (MemoryStream memory = new MemoryStream())
                    {
                        stream.CopyTo(memory);
                        return memory.ToArray();
                    }
                }
            }
            catch
            {
                return null;
            }
        }

        private static Icon LoadTrayIcon()
        {
            try
            {
                byte[] logoBytes = ReadEmbeddedResource("lookout_LOGO.png");
                if (logoBytes != null && logoBytes.Length > 0)
                {
                    using (MemoryStream stream = new MemoryStream(logoBytes))
                    using (Bitmap source = new Bitmap(stream))
                    {
                        trayBitmap = new Bitmap(32, 32);
                        using (Graphics graphics = Graphics.FromImage(trayBitmap))
                        {
                            graphics.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                            graphics.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.HighQuality;
                            graphics.DrawImage(source, 0, 0, 32, 32);
                        }
                        IntPtr handle = trayBitmap.GetHicon();
                        try
                        {
                            using (Icon temporary = Icon.FromHandle(handle))
                            {
                                trayOwnedIcon = (Icon)temporary.Clone();
                            }
                            return trayOwnedIcon;
                        }
                        finally
                        {
                            DestroyIcon(handle);
                        }
                    }
                }
            }
            catch
            {
                // Fallback sotto.
            }
            return SystemIcons.Application;
        }

        private static void SetupTray(string url)
        {
            trayIcon = new NotifyIcon();
            trayIcon.Icon = LoadTrayIcon();
            trayIcon.Text = AppTitle + " - " + url;
            ContextMenuStrip menu = new ContextMenuStrip();
            menu.Items.Add("Apri LOOKOUT", null, delegate { OpenBrowser(GetUrl()); });
            menu.Items.Add("Esci e ferma LOOKOUT", null, delegate { Application.Exit(); });
            trayIcon.ContextMenuStrip = menu;
            trayIcon.DoubleClick += delegate { OpenBrowser(GetUrl()); };
            trayIcon.Visible = true;
            if (!IsNoBrowser())
            {
                try
                {
                    trayIcon.ShowBalloonTip(2000, "LOOKOUT e attivo", url, ToolTipIcon.Info);
                }
                catch
                {
                    // Ignora se le notifiche non sono disponibili.
                }
            }
        }

        private static bool IsAllowedAppUrl(string url)
        {
            if (string.IsNullOrWhiteSpace(url))
            {
                return false;
            }
            Uri uri;
            if (!Uri.TryCreate(url, UriKind.Absolute, out uri))
            {
                return false;
            }
            return uri.Scheme == Uri.UriSchemeHttp
                && string.Equals(uri.Host, "localhost", StringComparison.OrdinalIgnoreCase)
                && !uri.IsDefaultPort
                && uri.Port > 0
                && uri.Port <= 65535
                && uri.AbsolutePath == "/"
                && string.IsNullOrEmpty(uri.UserInfo)
                && string.IsNullOrEmpty(uri.Query)
                && string.IsNullOrEmpty(uri.Fragment);
        }

        private static void OpenBrowser(string url)
        {
            if (!IsAllowedAppUrl(url) || IsNoBrowser())
            {
                return;
            }
            try
            {
                ProcessStartInfo info = new ProcessStartInfo(url);
                info.UseShellExecute = true;
                Process.Start(info);
            }
            catch
            {
                // Se non riesce ad aprire il browser, l'utente puo' usare l'URL nella tray.
            }
        }

        private static void Cleanup()
        {
            exiting = true;
            if (listener != null)
            {
                try
                {
                    listener.Stop();
                }
                catch
                {
                    // Ignora.
                }
                listener = null;
            }
            if (trayIcon != null)
            {
                try
                {
                    trayIcon.Visible = false;
                    trayIcon.Dispose();
                }
                catch
                {
                    // Ignora.
                }
                trayIcon = null;
            }
            if (trayOwnedIcon != null)
            {
                try
                {
                    trayOwnedIcon.Dispose();
                }
                catch
                {
                    // Ignora.
                }
                trayOwnedIcon = null;
            }
            if (trayBitmap != null)
            {
                try
                {
                    trayBitmap.Dispose();
                }
                catch
                {
                    // Ignora.
                }
                trayBitmap = null;
            }
            DeleteUrlFile();
        }
    }
}
