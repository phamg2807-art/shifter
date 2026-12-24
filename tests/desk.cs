// Runs Shifter on a desktop of its own, so a test never touches the user's screen, focus or mouse.
// start <desktop> <exe> : prints the process id and stays until the program ends, because the desktop goes with its last handle
// send <desktop> <window class> <message> <wParam> [lParam] : sends a window message there
using System; using System.Runtime.InteropServices; using System.Threading;
class Desk {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct Si { public int cb; public string r, desk, title; public int x, y, w, h, cx, cy, fill, flags; public short show, r2; public IntPtr r3, i, o, e; }
  [StructLayout(LayoutKind.Sequential)] struct Pi { public IntPtr p, t; public int pid, tid; }
  [DllImport("user32", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateDesktopW(string n, IntPtr a, IntPtr b, int f, uint access, IntPtr s);
  [DllImport("user32", SetLastError = true)] static extern bool SetThreadDesktop(IntPtr d);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowW(string c, string t);
  [DllImport("user32")] static extern IntPtr SendMessageW(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcessW(string a, string c, IntPtr x, IntPtr y, bool inh, int f, IntPtr env, string dir, ref Si si, out Pi pi);
  [DllImport("kernel32")] static extern uint WaitForSingleObject(IntPtr h, uint ms);
  static int Main(string[] a) {
    IntPtr d = CreateDesktopW(a[1], IntPtr.Zero, IntPtr.Zero, 0, 0x10000000, IntPtr.Zero);
    if (d == IntPtr.Zero) { Console.Error.WriteLine("no desktop " + Marshal.GetLastWin32Error()); return 1; }
    if (a[0] == "start") {
      Si si = new Si(); si.cb = Marshal.SizeOf(si); si.desk = a[1]; Pi pi;
      if (!CreateProcessW(null, "\"" + a[2] + "\"", IntPtr.Zero, IntPtr.Zero, false, 0, IntPtr.Zero, null, ref si, out pi)) { Console.Error.WriteLine("no process " + Marshal.GetLastWin32Error()); return 1; }
      Console.WriteLine(pi.pid); Console.Out.Flush(); WaitForSingleObject(pi.p, 0xffffffff); return 0;
    }
    int code = 1; Thread t = new Thread(() => { if (!SetThreadDesktop(d)) return; IntPtr h = FindWindowW(a[2], null); if (h == IntPtr.Zero) return; SendMessageW(h, uint.Parse(a[3]), (IntPtr)long.Parse(a[4]), (IntPtr)(a.Length > 5 ? long.Parse(a[5]) : 0)); code = 0; });
    t.Start(); t.Join(); return code;
  }
}
