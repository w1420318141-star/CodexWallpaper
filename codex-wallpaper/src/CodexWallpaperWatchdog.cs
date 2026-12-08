using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Management;
using System.Net;
using System.Text;
using System.Threading;

internal sealed class RootProcess {
  public int ProcessId;
  public string CommandLine;
}

internal static class Program {
  private const int Port = 9333;
  private static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
  private static readonly string Runtime = Path.Combine(Root, ".runtime");
  private static readonly string LogPath = Path.Combine(Runtime, "watchdog.log");
  private static readonly string HeartbeatPath = Path.Combine(Runtime, "injector-heartbeat.txt");
  private static readonly string InjectorPidPath = Path.Combine(Runtime, "injector.pid");
  private static readonly string BootPath = Path.Combine(Root, "CodexWallpaperBoot.exe");
  private static DateTime cooldownUntil = DateTime.MinValue;
  private static bool startupCompleted = false;
  private static int startupAttempts = 0;

  private static void Log(string message) {
    try {
      Directory.CreateDirectory(Runtime);
      File.AppendAllText(LogPath, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " " + message + Environment.NewLine, new UTF8Encoding(false));
    } catch { }
  }

  private static List<RootProcess> GetRoots() {
    var result = new List<RootProcess>();
    try {
      var rows = new List<object[]>();
      var ids = new HashSet<int>();
      using (var searcher = new ManagementObjectSearcher("SELECT ProcessId, ParentProcessId, CommandLine FROM Win32_Process WHERE Name='ChatGPT.exe'")) {
        foreach (ManagementObject item in searcher.Get()) {
          int pid = Convert.ToInt32(item["ProcessId"]);
          int parent = Convert.ToInt32(item["ParentProcessId"]);
          string command = Convert.ToString(item["CommandLine"]);
          rows.Add(new object[] { pid, parent, command });
          ids.Add(pid);
        }
      }
      foreach (var row in rows) {
        int pid = (int)row[0];
        int parent = (int)row[1];
        string command = row[2] as string;
        if (command == null || command.IndexOf("--type=", StringComparison.OrdinalIgnoreCase) >= 0) continue;
        if (ids.Contains(parent)) continue;
        var root = new RootProcess();
        root.ProcessId = pid;
        root.CommandLine = command;
        result.Add(root);
      }
    } catch (Exception error) {
      Log("WMI process query failed: " + error.Message);
    }
    return result;
  }

  private static bool TestCdp() {
    try {
      var request = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + Port + "/json/version");
      request.Timeout = 1500;
      request.ReadWriteTimeout = 1500;
      request.Proxy = null;
      using (var response = (HttpWebResponse)request.GetResponse()) {
        return (int)response.StatusCode >= 200 && (int)response.StatusCode < 300;
      }
    } catch {
      return false;
    }
  }

  private static bool InjectorAlive() {
    try {
      if (!File.Exists(InjectorPidPath)) return false;
      int pid = Convert.ToInt32(File.ReadAllText(InjectorPidPath).Trim());
      return Process.GetProcessById(pid) != null;
    } catch {
      return false;
    }
  }

  private static bool HeartbeatFresh() {
    try {
      if (!File.Exists(HeartbeatPath)) return false;
      return File.GetLastWriteTimeUtc(HeartbeatPath) > DateTime.UtcNow.AddSeconds(-25);
    } catch {
      return false;
    }
  }

  private static bool LaunchBoot(bool background) {
    try {
      if (!File.Exists(BootPath)) {
        Log("boot launcher not found: " + BootPath);
        return false;
      }
      var info = new ProcessStartInfo(BootPath, background ? "--background" : "");
      info.UseShellExecute = false;
      info.CreateNoWindow = true;
      info.WindowStyle = ProcessWindowStyle.Hidden;
      info.WorkingDirectory = Root;
      Process.Start(info);
      Log(background ? "launch requested in background" : "launch requested");
      return true;
    } catch (Exception error) {
      Log("launch failed: " + error.Message);
      return false;
    }
  }

  private static bool WaitForHealthy(int timeoutSeconds) {
    var deadline = DateTime.UtcNow.AddSeconds(timeoutSeconds);
    while (DateTime.UtcNow < deadline) {
      Thread.Sleep(750);
      var roots = GetRoots();
      if (roots.Count == 1 && TestCdp() && InjectorAlive() && HeartbeatFresh()) return true;
    }
    return false;
  }

  private static void Recover(string reason, bool background) {
    if (DateTime.UtcNow < cooldownUntil) return;
    Log("recovery required: " + reason);
    bool launched = LaunchBoot(background);
    bool healthy = launched && WaitForHealthy(95);
    if (healthy) {
      Log("recovery succeeded");
      cooldownUntil = DateTime.MinValue;
    } else {
      cooldownUntil = DateTime.UtcNow.AddMinutes(2);
      Log("recovery failed; cooldown for 2 minutes");
    }
  }

  private static void Tick() {
    var roots = GetRoots();
    if (roots.Count == 0) {
      if (!startupCompleted && startupAttempts < 3 && DateTime.UtcNow >= cooldownUntil) {
        startupAttempts++;
        Log("no Codex at startup; starting wallpaper Codex (attempt " + startupAttempts + ")");
        if (LaunchBoot(false) && WaitForHealthy(95)) {
          startupCompleted = true;
          Log("startup launch succeeded");
        } else {
          cooldownUntil = DateTime.UtcNow.AddMinutes(1);
          Log("startup launch failed");
        }
      }
      return;
    }

    startupCompleted = true;
    bool normal = false;
    for (int i = 0; i < roots.Count; i++) {
      if (roots[i].CommandLine == null || roots[i].CommandLine.IndexOf("--remote-debugging-port=" + Port, StringComparison.OrdinalIgnoreCase) < 0) normal = true;
    }
    bool duplicate = roots.Count > 1;
    bool cdp = TestCdp();
    bool injector = InjectorAlive();
    bool heartbeat = HeartbeatFresh();

    if (normal || duplicate || !cdp) {
      Recover(duplicate ? "duplicate Codex roots" : (normal ? "normal Codex instance" : "CDP port unavailable"), false);
    } else if (!injector || !heartbeat) {
      Recover(!injector ? "injector process missing" : "injector heartbeat stale", true);
    }
  }

  [STAThread]
  private static int Main(string[] args) {
    bool created = false;
    using (var mutex = new Mutex(true, "Local\\CodexWallpaperWatchdog", out created)) {
      if (!created) {
        Log("watchdog already running");
        return 0;
      }
      Directory.CreateDirectory(Runtime);
      Log("watchdog started pid=" + Process.GetCurrentProcess().Id);
      Thread.Sleep(9000);
      while (true) {
        try { Tick(); }
        catch (Exception error) { Log("tick failed: " + error.Message); }
        Thread.Sleep(7000);
      }
    }
  }
}