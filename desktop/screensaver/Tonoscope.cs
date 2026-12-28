// Tonoscope.scr: the little program Windows starts when nobody is at the PC.
//   /s           cover every screen in black, start Tonoscope over it, and leave at the first touch
//   /set 600     make Tonoscope the Windows screen saver after 600 seconds (Settings, Screens inside Tonoscope does this)
//   /unset       put back whatever was set before
//   /state       say how things stand
// Built by Windows' own compiler: csc /target:winexe /win32icon:Tonoscope.ico /out:Tonoscope.scr source\screensaver\Tonoscope.cs
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;
using Microsoft.Win32;

static class Saver {
  const string Desk = @"Control Panel\Desktop";
  static readonly string Me = Application.ExecutablePath, Root = Path.GetDirectoryName(Me), Before = Path.Combine(Root, "data", "screen saver before.txt");

  [DllImport("user32.dll", SetLastError = true)] static extern bool SystemParametersInfo(uint what, uint a, IntPtr b, uint flags);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LastInput i);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern uint GetShortPathName(string l, StringBuilder s, uint n);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern uint GetLongPathName(string s, StringBuilder l, uint n);
  [DllImport("powrprof.dll")] static extern uint PowerGetActiveScheme(IntPtr root, out IntPtr scheme);
  [DllImport("powrprof.dll")] static extern uint PowerReadACValueIndex(IntPtr root, IntPtr scheme, ref Guid sub, ref Guid what, out uint v);
  [StructLayout(LayoutKind.Sequential)] struct LastInput { public uint size, tick; }

  static string Short(string p) { var b = new StringBuilder(600); return GetShortPathName(p, b, 600) > 0 ? b.ToString() : p; }
  static string Long(string p) { var b = new StringBuilder(600); return GetLongPathName(p, b, 600) > 0 ? b.ToString() : p; }

  static string State() {
    string exe, wait, active; using (var k = Registry.CurrentUser.OpenSubKey(Desk)) { exe = k.GetValue("SCRNSAVE.EXE") as string ?? ""; wait = k.GetValue("ScreenSaveTimeOut") as string ?? "600"; active = k.GetValue("ScreenSaveActive") as string ?? "0"; }
    bool on = active == "1" && exe != "" && string.Equals(Long(exe), Long(Me), StringComparison.OrdinalIgnoreCase); int s; if (!int.TryParse(wait, out s)) s = 600; uint off = 0; IntPtr scheme;
    var video = new Guid("7516b95f-f776-4464-8c53-06167f40cc99"); var idle = new Guid("3c0bc021-c8a8-4e07-a973-6b14cbcb2b7e"); if (PowerGetActiveScheme(IntPtr.Zero, out scheme) == 0) PowerReadACValueIndex(IntPtr.Zero, scheme, ref video, ref idle, out off);
    return "on=" + (on ? 1 : 0) + "\nminutes=" + Math.Max(1, (int)Math.Round(s / 60.0)) + "\noff=" + Math.Round(off / 60.0) + "\npath=" + Short(Me);
  }

  static void Set(int seconds) {
    using (var k = Registry.CurrentUser.OpenSubKey(Desk, true)) {
      string was = k.GetValue("SCRNSAVE.EXE") as string ?? "";
      bool mine = was != "" && (!File.Exists(was) || string.Equals(Path.GetFileName(Long(was)), "Tonoscope.scr", StringComparison.OrdinalIgnoreCase));       // us already, perhaps from before the folder was moved
      if (mine ? !File.Exists(Before) : true) { if (mine) was = ""; Directory.CreateDirectory(Path.GetDirectoryName(Before)); File.WriteAllLines(Before, new[] { was, k.GetValue("ScreenSaveTimeOut") as string ?? "", k.GetValue("ScreenSaveActive") as string ?? "" }); }       // remember yours, to put back
      k.SetValue("SCRNSAVE.EXE", Short(Me)); k.SetValue("ScreenSaveTimeOut", seconds.ToString()); k.SetValue("ScreenSaveActive", "1");
    }
    SystemParametersInfo(15, (uint)seconds, IntPtr.Zero, 3); SystemParametersInfo(17, 1, IntPtr.Zero, 3);
  }

  static void Unset() {
    string[] was = File.Exists(Before) ? File.ReadAllLines(Before) : new[] { "", "", "" }; int s = 0; if (was.Length > 1) int.TryParse(was[1], out s); bool active = was.Length < 3 || was[2] != "0";
    using (var k = Registry.CurrentUser.OpenSubKey(Desk, true)) { if (was.Length > 0 && was[0] != "") k.SetValue("SCRNSAVE.EXE", was[0]); else k.DeleteValue("SCRNSAVE.EXE", false); if (s > 0) k.SetValue("ScreenSaveTimeOut", s.ToString()); k.SetValue("ScreenSaveActive", active ? "1" : "0"); }
    if (s > 0) SystemParametersInfo(15, (uint)s, IntPtr.Zero, 3); SystemParametersInfo(17, active ? 1u : 0u, IntPtr.Zero, 3); try { File.Delete(Before); } catch { }
  }

  static uint Touched() { var i = new LastInput(); i.size = 8; GetLastInputInfo(ref i); return i.tick; }

  sealed class Black : Form {
    public Black(Screen s) { FormBorderStyle = FormBorderStyle.None; StartPosition = FormStartPosition.Manual; Bounds = s.Bounds; BackColor = Color.Black; ShowInTaskbar = false; TopMost = true; Opacity = 0; }
    protected override bool ShowWithoutActivation { get { return true; } }
    protected override void OnShown(EventArgs e) { base.OnShown(e); Cursor.Hide(); }
  }

  static void Show(bool unseen) {                    // unseen: a test run that puts nothing on the screens
    bool one; using (var only = new System.Threading.Mutex(true, "Tonoscope screen saver", out one)) {
      if (!one) return; uint tick = Touched(); Point at = Cursor.Position, last = at; var began = DateTime.UtcNow; DateTime? asked = null; Process p = null; var black = new Form[unseen ? 0 : Screen.AllScreens.Length];
      for (int i = 0; i < black.Length; i++) { black[i] = new Black(Screen.AllScreens[i]); black[i].Show(); }
      try { p = Process.Start(new ProcessStartInfo(Path.Combine(Root, "runtime", "Tonoscope.exe"), unseen ? "--saver --unseen" : "--saver") { UseShellExecute = false }); } catch { }
      var timer = new Timer { Interval = 30 };
      timer.Tick += delegate {
        double t = (DateTime.UtcNow - began).TotalSeconds; if (asked == null) foreach (var b in black) b.Opacity = Math.Min(1, t / 1.2);
        if (p == null || p.HasExited) { if (t > 1.3 || asked != null) Application.ExitThread(); return; }
        uint now = Touched(); if (now != tick) { var c = Cursor.Position; bool still = c == last; last = c; int d = Math.Abs(c.X - at.X) + Math.Abs(c.Y - at.Y); if (still || d > 12) { if (t > 0.7 && asked == null) asked = DateTime.UtcNow; } tick = now; }       // a key, a click or a real movement; not a mouse that trembles
        if (asked != null && (DateTime.UtcNow - asked.Value).TotalSeconds > (t < 4 ? 0.1 : 1.5)) { try { p.Kill(); } catch { } Application.ExitThread(); }       // Tonoscope leaves by itself; this is in case it cannot
      };
      timer.Start(); Application.Run();
    }
  }

  [STAThread] static int Main(string[] a) {
    SetProcessDPIAware(); string what = a.Length > 0 ? a[0].ToLowerInvariant().TrimStart('/', '-') : "c"; int cut = what.IndexOf(':'); if (cut > 0) what = what.Substring(0, cut);
    try {
      if (what == "s") Show(a.Length > 1 && a[1] == "/unseen"); else if (what == "p") return 0;
      else if (what == "state") Console.Write(State());
      else if (what == "set") { int s; Set(a.Length > 1 && int.TryParse(a[1], out s) ? Math.Max(60, Math.Min(7200, s)) : 600); Console.Write(State()); }
      else if (what == "unset") { Unset(); Console.Write(State()); }
      else MessageBox.Show("Open Tonoscope, then Settings and Screens, to choose how long it waits.", "Tonoscope screen saver");
      return 0;
    } catch (Exception e) { Console.Error.Write(e.Message); return 1; }
  }
}
