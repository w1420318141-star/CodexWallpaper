using System;
using System.Diagnostics;
using System.IO;
using System.Text;

internal static class Program {
  [STAThread]
  private static int Main(string[] args) {
    string root = AppDomain.CurrentDomain.BaseDirectory;
    string launcher = Path.GetFullPath(Path.Combine(root, "launcher.ps1"));
    string runtime = Path.Combine(root, ".runtime");
    string log = Path.Combine(runtime, "boot.log");
    bool background = Array.IndexOf(args, "--background") >= 0;
    Directory.CreateDirectory(runtime);

    if (Array.IndexOf(args, "--self-test") >= 0) {
      bool ok = File.Exists(launcher);
      File.WriteAllText(Path.Combine(runtime, "boot-self-test.json"), new {
        ok = ok,
        launcher = launcher,
        root = root
      }.ToString());
      return ok ? 0 : 1;
    }

    try {
      string powershell = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "WindowsPowerShell", "v1.0", "powershell.exe");
      ProcessStartInfo info = new ProcessStartInfo(powershell,
        "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \"" + launcher + "\" -Restart" + (background ? " -NoActivate" : "")) {
        UseShellExecute = false,
        CreateNoWindow = true,
        WindowStyle = ProcessWindowStyle.Hidden,
        WorkingDirectory = root
      };
      Process.Start(info);
      File.AppendAllText(log, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " launch-requested" + (background ? " background" : "") + Environment.NewLine, Encoding.UTF8);
      return 0;
    } catch(Exception error) {
      File.AppendAllText(log, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " launch-failed: " + error + Environment.NewLine, Encoding.UTF8);
      return 1;
    }
  }
}
