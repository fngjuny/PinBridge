using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("PinBridge 对针")]
[assembly: AssemblyProduct("PinBridge")]
[assembly: AssemblyDescription("整图连接器匹配与多针转接原理图")]
[assembly: AssemblyVersion("0.10.0.0")]
[assembly: AssemblyFileVersion("0.10.0.0")]

static class Start {
    internal static readonly string Home = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "PinBridge");
    internal static string App;
    static readonly Assembly Exe = Assembly.GetExecutingAssembly();

    [STAThread]
    static void Main() {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        AppDomain.CurrentDomain.AssemblyResolve += (sender, args) => {
            string name = new AssemblyName(args.Name).Name;
            if (name != "Microsoft.Web.WebView2.Core" && name != "Microsoft.Web.WebView2.WinForms") return null;
            return Assembly.LoadFrom(Path.Combine(App, "runtime", name + ".dll"));
        };
        try {
            Directory.CreateDirectory(Home);
            Environment.CurrentDirectory = Home;
            Application.Run(new Workbench());
        } catch (Exception e) {
            MessageBox.Show(e.GetBaseException().Message, "PinBridge 启动失败", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    internal static string Digest(Stream data) {
        using (var sha = SHA256.Create())
            return BitConverter.ToString(sha.ComputeHash(data)).Replace("-", "");
    }

    // The embedded manifest covers all executable code, templates and notices.
    // Different builds never replace a running version or touch the user's projects.
    internal static void Prepare() {
        using (var manifest = Exe.GetManifestResourceStream("files")) {
            App = Path.Combine(Home, "app-" + Digest(manifest).Substring(0, 16));
            manifest.Position = 0;
            using (var list = new StreamReader(manifest))
            using (var zip = new ZipArchive(Exe.GetManifestResourceStream("payload"), ZipArchiveMode.Read)) {
                string line;
                while ((line = list.ReadLine()) != null) {
                    string hash = line.Substring(0,64);
                    string name = line.Substring(65);
                    string file = Path.GetFullPath(Path.Combine(App, name));
                    if (!file.StartsWith(App + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException("组件路径无效");
                    if (File.Exists(file)) {
                        using (var old = File.OpenRead(file)) if (Digest(old) == hash) continue;
                    }
                    Directory.CreateDirectory(Path.GetDirectoryName(file));
                    string temp = file + "." + Guid.NewGuid().ToString("N") + ".tmp";
                    try {
                        using (var input = zip.GetEntry(name).Open())
                        using (var output = new FileStream(temp, FileMode.CreateNew, FileAccess.ReadWrite)) {
                            input.CopyTo(output);
                            output.Position = 0;
                            if (Digest(output) != hash) throw new InvalidDataException("组件校验失败，请重新下载 PinBridge.exe");
                        }
                        try {
                            if (File.Exists(file)) File.Replace(temp, file, null);
                            else File.Move(temp, file);
                        } catch (IOException) {
                            // A simultaneous launch may already have installed this same file.
                            using (var installed = File.OpenRead(file))
                                if (Digest(installed) != hash) throw;
                        }
                    } finally { if (File.Exists(temp)) File.Delete(temp); }
                }
            }
        }
        Directory.CreateDirectory(Path.Combine(Home,"runs"));
        Directory.CreateDirectory(Path.Combine(Home,"exports"));
    }
}

sealed class Workbench : Form {
    Process service;
    readonly Label status = new Label();
    readonly string secret = Guid.NewGuid().ToString("N") + Guid.NewGuid().ToString("N");
    bool closing, ready;

    internal Workbench() {
        Text = "PinBridge 对针  ·  0.10.0";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleMode = AutoScaleMode.None;
        var area = Screen.FromPoint(Cursor.Position).WorkingArea;
        using (var g = Graphics.FromHwnd(IntPtr.Zero)) {
            float scale = g.DpiX / 96f;
            Size = new Size(Math.Min((int)(1350*scale), area.Width-40),
                            Math.Min((int)(890*scale), area.Height-36));
        }
        MinimumSize = new Size(Math.Min(820, Width), Math.Min(570, Height));
        BackColor = Color.FromArgb(21, 43, 61);
        status.Dock = DockStyle.Fill;
        status.Font = new Font("Microsoft YaHei UI", 15);
        status.ForeColor = Color.FromArgb(104, 228, 198);
        status.TextAlign = ContentAlignment.MiddleCenter;
        status.Text = "PinBridge   对针\r\n\r\n正在准备本地工作台…";
        Controls.Add(status);
        Shown += Launch;
        FormClosing += (s,e) => {
            closing = true;
            if (service != null) {
                try {
                    service.StandardInput.Close();
                    if (!service.WaitForExit(1500)) service.Kill();
                } catch (InvalidOperationException) {}
                service.Dispose();
            }
        };
    }

    async void Launch(object sender, EventArgs args) {
        try {
            await Task.Run((Action)Start.Prepare);
            if (closing) return;
            string node = Path.Combine(Start.App, "runtime", "node.exe");
            string script = Path.Combine(Start.App, "src", "server.js");
            var info = new ProcessStartInfo(node, "\"" + script + "\" --desktop --rules") {
                WorkingDirectory = Start.Home, UseShellExecute = false, CreateNoWindow = true,
                RedirectStandardOutput = true, RedirectStandardInput = true, RedirectStandardError = true,
                StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8
            };
            info.EnvironmentVariables.Remove("NODE_OPTIONS");
            info.EnvironmentVariables.Remove("NODE_PATH");
            info.EnvironmentVariables["PORT"] = "0";
            info.EnvironmentVariables["PB_DESKTOP_SESSION"] = secret;
            service = new Process {StartInfo = info, EnableRaisingEvents = true, SynchronizingObject = this};
            service.Exited += (s,e) => {
                if (ready && !closing) {
                    MessageBox.Show(this, "本地工作台已停止，请重新打开 PinBridge。", "PinBridge");
                    Close();
                }
            };
            service.Start();
            service.BeginErrorReadLine();
            var output = service.StandardOutput.ReadLineAsync();
            if (await Task.WhenAny(output, Task.Delay(25000)) != output)
                throw new TimeoutException("等待本地工作台超时，请重新启动。");
            if (closing) return;
            string line = await output;
            const string prefix = "PinBridge · ";
            Uri address;
            if (line == null || !line.StartsWith(prefix) || !Uri.TryCreate(line.Substring(prefix.Length), UriKind.Absolute, out address)
                || address.Scheme != "http" || address.Host != "127.0.0.1")
                throw new InvalidOperationException("本地工作台启动失败，请确认用户目录可写。");
            status.Text = "PinBridge   对针\r\n\r\n正在打开整图匹配…";
            await ShowApp(address);
        } catch (Exception ex) {
            if (closing) return;
            string message = ex.GetBaseException().Message;
            if (ex.GetBaseException().GetType().Name == "WebView2RuntimeNotFoundException") {
                if (MessageBox.Show(this, "此电脑缺少 Microsoft Edge WebView2 运行时。打开微软官方下载页？",
                    "PinBridge", MessageBoxButtons.YesNo) == DialogResult.Yes)
                    Process.Start("https://developer.microsoft.com/microsoft-edge/webview2/");
            } else MessageBox.Show(this, message, "PinBridge 启动失败", MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    async Task ShowApp(Uri address) {
        CoreWebView2Environment.SetLoaderDllFolderPath(Path.Combine(Start.App, "runtime"));
        var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Start.Home,"WebView2"));
        if (closing) return;
        var view = new WebView2 {Dock=DockStyle.Fill};
        Controls.Add(view);
        await view.EnsureCoreWebView2Async(env);
        if (closing) return;
        using (var g = view.CreateGraphics()) {
            if (view.Width * 96f / g.DpiX < 1000) view.ZoomFactor = 0.9;
        }
        var core = view.CoreWebView2;
        string origin = address.GetLeftPart(UriPartial.Authority) + "/";
        var cookie = core.CookieManager.CreateCookie("pb"+address.Port, secret, address.Host, "/");
        cookie.IsHttpOnly = true;
        cookie.SameSite = CoreWebView2CookieSameSiteKind.Strict;
        core.CookieManager.AddOrUpdateCookie(cookie);
        FormClosed += (s,e) => {
            try { core.CookieManager.DeleteCookie(cookie); } catch (InvalidOperationException) {}
        };
        core.Settings.AreDevToolsEnabled = false;
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.IsPasswordAutosaveEnabled = false;
        core.Settings.IsGeneralAutofillEnabled = false;
        core.Profile.DefaultDownloadFolderPath = Path.Combine(Start.Home,"exports");
        core.NavigationStarting += (s,e) => {
            if (!e.Uri.StartsWith(origin, StringComparison.Ordinal)) e.Cancel = true;
        };
        core.NewWindowRequested += (s,e) => e.Handled = true;
        core.PermissionRequested += (s,e) => e.State = CoreWebView2PermissionState.Deny;
        core.WebMessageReceived += (s,e) => {
            if (!e.Source.StartsWith(origin, StringComparison.Ordinal)) return;
            string folder = e.WebMessageAsJson == "\"runs\"" ? "runs" :
                            e.WebMessageAsJson == "\"exports\"" ? "exports" : null;
            if (folder == null) return;
            var path = Path.Combine(Start.Home,folder);
            try {
                Directory.CreateDirectory(path);
                Process.Start(new ProcessStartInfo(path) {UseShellExecute=true});
            } catch (Exception ex) { MessageBox.Show(this, ex.Message, "PinBridge"); }
        };
        core.NavigationCompleted += (s,e) => {
            if (closing || ready) return;
            if (!e.IsSuccess) {
                status.Text = "加载工作台失败，请重新打开 PinBridge。\r\n" + e.WebErrorStatus;
                return;
            }
            ready = true;
            view.BringToFront();
            status.Hide();
            view.Focus();
        };
        core.Navigate(address.AbsoluteUri + "#scan");
    }
}
