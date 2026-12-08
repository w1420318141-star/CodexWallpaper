using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

[ComImport]
[Guid("2e941141-7f97-4756-ba1d-9decde894a3d")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IApplicationActivationManager
{
  [PreserveSig]
  int ActivateApplication(
    [MarshalAs(UnmanagedType.LPWStr)] string appUserModelId,
    [MarshalAs(UnmanagedType.LPWStr)] string arguments,
    uint options,
    out uint processId);
}

[ComImport]
[Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C")]
internal class ApplicationActivationManager
{
}

internal static class Program
{
  private static void Log(string path, string message)
  {
    if (String.IsNullOrWhiteSpace(path)) return;
    try
    {
      Directory.CreateDirectory(Path.GetDirectoryName(path));
      File.AppendAllText(path, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " " + message + Environment.NewLine, new UTF8Encoding(false));
    }
    catch { }
  }

  [STAThread]
  private static int Main(string[] args)
  {
    string appId = args.Length > 0 && !String.IsNullOrWhiteSpace(args[0])
      ? args[0]
      : "OpenAI.Codex_2p2nqsd0c76g0!app";
    string logPath = args.Length > 1 && !String.IsNullOrWhiteSpace(args[1])
      ? args[1]
      : Path.Combine(AppDomain.CurrentDomain.BaseDirectory, ".runtime", "activate.log");
    try
    {
      IApplicationActivationManager manager = (IApplicationActivationManager)new ApplicationActivationManager();
      uint processId;
      int hr = manager.ActivateApplication(appId, null, 0, out processId);
      Log(logPath, "activate appId=" + appId + " hr=0x" + hr.ToString("X8") + " pid=" + processId);
      return hr == 0 ? 0 : 1;
    }
    catch (Exception error)
    {
      Log(logPath, "activate failed: " + error);
      return 1;
    }
  }
}