'use strict';
/**
 * Windows shell integration: player window, terminal background, desktop wallpaper.
 *
 * settings.json is patched surgically on the raw text (never re-serialized), so
 * comments and formatting survive; restore writes the original text back verbatim.
 */
const { execFile, spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const state = require('./state.cjs');

const BG_KEYS = ['backgroundImage', 'backgroundImageOpacity', 'backgroundImageStretchMode', 'backgroundImageAlignment'];

function run(file, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(file, args, { windowsHide: true, timeout: 30000, ...opts }, (err, stdout, stderr) => {
      resolve({ ok: !err, code: err?.code ?? 0, stdout: String(stdout || ''), stderr: String(stderr || err?.message || '') });
    });
  });
}

function edgeExecutable() {
  const candidates = [
    path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  ];
  return candidates.find((candidate) => candidate && fs.existsSync(candidate)) || null;
}

function openPlayer(url, { width = 1600, height = 900 } = {}) {
  const edge = edgeExecutable();
  if (edge) {
    const child = spawn(edge, [`--app=${url}`, `--window-size=${width},${height}`, '--no-first-run'], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.unref();
    return { opened: 'edge-app', url, pid: child.pid };
  }
  const child = spawn('cmd', ['/c', 'start', '""', url], { detached: true, stdio: 'ignore', windowsHide: true });
  child.unref();
  return { opened: 'default-browser', url };
}

function openPanel(url, { width = 1280, height = 840 } = {}) {
  return openPlayer(url, { width, height });
}

function terminalSettingsPath() {
  const candidates = [
    path.join(process.env.LOCALAPPDATA || '', 'Packages', 'Microsoft.WindowsTerminal_8wekyb3d8bbwe', 'LocalState', 'settings.json'),
    path.join(process.env.LOCALAPPDATA || '', 'Packages', 'Microsoft.WindowsTerminalPreview_8wekyb3d8bbwe', 'LocalState', 'settings.json'),
    path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'Windows Terminal', 'settings.json'),
  ];
  return candidates.find((p) => p && fs.existsSync(p)) || null;
}

/** Minimal JSON5 scanner: skips strings and //, /* *​/ comments, tracks object ranges. */
function scanValue(text, start) {
  let i = start;
  const skipTrivia = () => {
    for (;;) {
      const c = text[i];
      if (c === ' ' || c === '\t' || c === '\r' || c === '\n' || c === '\uFEFF') {
        i += 1;
        continue;
      }
      if (c === '/' && text[i + 1] === '/') {
        while (i < text.length && text[i] !== '\n') i += 1;
        continue;
      }
      if (c === '/' && text[i + 1] === '*') {
        i += 2;
        while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i += 1;
        i += 2;
        continue;
      }
      return;
    }
  };
  skipTrivia();
  const open = text[i];
  if (open === '{' || open === '[') {
    const close = open === '{' ? '}' : ']';
    let depth = 0;
    while (i < text.length) {
      const c = text[i];
      if (c === '"') {
        i += 1;
        while (i < text.length) {
          if (text[i] === '\\') i += 2;
          else if (text[i] === '"') {
            i += 1;
            break;
          } else i += 1;
        }
        continue;
      }
      if (c === '/' && text[i + 1] === '/') {
        while (i < text.length && text[i] !== '\n') i += 1;
        continue;
      }
      if (c === '/' && text[i + 1] === '*') {
        i += 2;
        while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i += 1;
        i += 2;
        continue;
      }
      if (c === open) depth += 1;
      else if (c === close) {
        depth -= 1;
        if (depth === 0) return { start, end: i + 1, open: true };
      }
      i += 1;
    }
    return { start, end: text.length, open: true };
  }
  // primitive
  while (i < text.length && !/[,\]}]/.test(text[i])) {
    if (text[i] === '"') {
      i += 1;
      while (i < text.length) {
        if (text[i] === '\\') i += 2;
        else if (text[i] === '"') {
          i += 1;
          break;
        } else i += 1;
      }
      continue;
    }
    i += 1;
  }
  return { start, end: i, open: false };
}

/** Top-level members of an object literal starting at `objStart`. */
function objectMembers(text, objStart) {
  const members = [];
  let i = objStart + 1;
  const skipTrivia = () => {
    for (;;) {
      const c = text[i];
      if (c === ' ' || c === '\t' || c === '\r' || c === '\n' || c === ',') {
        i += 1;
        continue;
      }
      if (c === '/' && text[i + 1] === '/') {
        while (i < text.length && text[i] !== '\n') i += 1;
        continue;
      }
      if (c === '/' && text[i + 1] === '*') {
        i += 2;
        while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i += 1;
        i += 2;
        continue;
      }
      return;
    }
  };
  for (;;) {
    skipTrivia();
    if (i >= text.length || text[i] === '}') break;
    if (text[i] !== '"') {
      i += 1;
      continue;
    }
    const keyStart = i;
    i += 1;
    let key = '';
    while (i < text.length && text[i] !== '"') {
      if (text[i] === '\\') {
        key += text[i + 1] ?? '';
        i += 2;
      } else {
        key += text[i];
        i += 1;
      }
    }
    i += 1;
    const keyEnd = i;
    while (i < text.length && text[i] !== ':') i += 1;
    const value = scanValue(text, i + 1);
    members.push({ key, keyStart, keyEnd, valueStart: value.start, valueEnd: value.end });
    i = value.end;
  }
  return members;
}

function findMember(members, key) {
  return members.find((m) => m.key === key) || null;
}

function stripMembers(text, members) {
  // Remove `members` from text, back to front, including one adjacent comma.
  let out = text;
  for (const member of [...members].sort((a, b) => b.keyStart - a.keyStart)) {
    let start = member.keyStart;
    let end = member.valueEnd;
    // swallow trailing comma + whitespace
    let j = end;
    while (j < out.length && /[\s]/.test(out[j])) j += 1;
    if (out[j] === ',') {
      end = j + 1;
      while (end < out.length && /[ \t]/.test(out[end])) end += 1;
    } else {
      // no trailing comma: swallow the preceding comma instead
      let k = start - 1;
      while (k >= 0 && /\s/.test(out[k])) k -= 1;
      if (out[k] === ',') start = k;
    }
    out = out.slice(0, start) + out.slice(end);
  }
  return out;
}

function insertIntoObject(text, objStart, block) {
  const members = objectMembers(text, objStart);
  const body = members.length ? `${block},` : block;
  return text.slice(0, objStart + 1) + `\n    ${body}` + text.slice(objStart + 1);
}

function patchTerminalText(raw, imagePath, opacity) {
  let text = raw;
  const topStart = text.search(/\{/);
  if (topStart < 0) throw new Error('settings.json is not an object');
  let topMembers = objectMembers(text, topStart);
  let profiles = findMember(topMembers, 'profiles');

  if (!profiles) {
    const block = `"profiles": {\n    "defaults": {\n      "backgroundImage": ${JSON.stringify(imagePath)},\n      "backgroundImageOpacity": ${opacity},\n      "backgroundImageStretchMode": "uniformToFill",\n      "backgroundImageAlignment": "center"\n    }\n  }`;
    return insertIntoObject(text, topStart, block);
  }

  let profilesMembers = objectMembers(text, profiles.valueStart);
  const defaults = findMember(profilesMembers, 'defaults');

  if (!defaults) {
    const block = `"defaults": {\n      "backgroundImage": ${JSON.stringify(imagePath)},\n      "backgroundImageOpacity": ${opacity},\n      "backgroundImageStretchMode": "uniformToFill",\n      "backgroundImageAlignment": "center"\n    }`;
    // profiles.valueStart stays valid for this edit
    return insertIntoObject(text, profiles.valueStart, block);
  }

  const defaultsMembers = objectMembers(text, defaults.valueStart);
  const stale = defaultsMembers.filter((m) => BG_KEYS.includes(m.key));
  let defaultsValueStart = defaults.valueStart;
  if (stale.length) {
    text = stripMembers(text, stale);
    // recompute after mutation
    topMembers = objectMembers(text, topStart);
    profiles = findMember(topMembers, 'profiles');
    profilesMembers = objectMembers(text, profiles.valueStart);
    const freshDefaults = findMember(profilesMembers, 'defaults');
    defaultsValueStart = freshDefaults.valueStart;
  }
  const block = `"backgroundImage": ${JSON.stringify(imagePath)}, "backgroundImageOpacity": ${opacity}, "backgroundImageStretchMode": "uniformToFill", "backgroundImageAlignment": "center"`;
  return insertIntoObject(text, defaultsValueStart, block);
}

async function setTerminalBackground(imagePath, { opacity = 0.35 } = {}) {
  const file = terminalSettingsPath();
  if (!file) return { ok: false, error: 'Windows Terminal settings.json not found' };
  if (!imagePath || !fs.existsSync(imagePath)) return { ok: false, error: `preview image not found: ${imagePath || '(empty)'}` };
  const safeOpacity = Math.max(0, Math.min(1, Number(opacity) || 0.35));
  const raw = fs.readFileSync(file, 'utf8');
  const image = imagePath.replace(/\\/g, '/');
  let patched;
  try {
    patched = patchTerminalText(raw, image, safeOpacity);
  } catch (error) {
    return { ok: false, error: `patch failed: ${error.message}` };
  }
  const backup = state.readState().terminalBackup;
  if (!backup || backup.file !== file) {
    fs.mkdirSync(state.STATE_DIR, { recursive: true });
    const snapshot = path.join(state.STATE_DIR, 'terminal-settings.backup.json');
    fs.writeFileSync(snapshot, raw, 'utf8');
    state.writeState({
      terminalBackup: { file, snapshot, bytes: raw.length, createdAt: new Date().toISOString() },
    });
  }
  fs.writeFileSync(file, patched, 'utf8');
  state.writeState({ lastApplied: { target: 'terminal', image, opacity: safeOpacity } });
  return {
    ok: true,
    file,
    image,
    opacity: safeOpacity,
    hint: 'Windows Terminal 重开标签页/窗口后生效；we_restore_terminal 可原样还原',
  };
}

async function restoreTerminalBackground() {
  const backup = state.readState().terminalBackup;
  if (!backup?.file) return { ok: false, error: 'no terminal backup recorded' };
  const raw = backup.snapshot && fs.existsSync(backup.snapshot) ? fs.readFileSync(backup.snapshot, 'utf8') : null;
  if (!raw) return { ok: false, error: 'backup snapshot missing' };
  fs.writeFileSync(backup.file, raw, 'utf8');
  state.writeState({ terminalBackup: null });
  return { ok: true, file: backup.file, restoredBytes: raw.length };
}

const DESKTOP_SCRIPT = (image, probe) => `
$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class WeWall {
  [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern int SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni);
}
"@
${probe ? 'Write-Output "probe-ok"' : `$r = [WeWall]::SystemParametersInfo(20, 0, '${image.replace(/'/g, "''")}', 0x01 -bor 0x02)
if ($r -eq 0) { throw "SystemParametersInfo failed: $([ComponentModel.Win32Exception]::new([Runtime.InteropServices.Marshal]::GetLastWin32Error()).Message)" }
Write-Output "applied"`}
`;

async function currentDesktopWallpaper() {
  const out = await run('reg', ['query', 'HKCU\\Control Panel\\Desktop', '/v', 'WallPaper']);
  if (!out.ok) return null;
  const match = out.stdout.match(/WallPaper\s+REG_[A-Z_]+\s+(.+)/i);
  return match ? match[1].trim() : null;
}

async function applyDesktopWallpaper(imagePath, { probe = false } = {}) {
  const script = DESKTOP_SCRIPT(imagePath, probe);
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded]);
  if (!out.ok) return { ok: false, error: (out.stderr || out.stdout || 'powershell failed').trim() };
  if (probe) return { ok: true, probe: out.stdout.trim() };
  return { ok: true, image: imagePath };
}

async function setDesktopWallpaper(imagePath, { probe = false } = {}) {
  if (!probe && (!imagePath || !fs.existsSync(imagePath))) return { ok: false, error: `preview image not found: ${imagePath || '(empty)'}` };
  const previous = state.readState().desktopBackup || { image: await currentDesktopWallpaper(), createdAt: new Date().toISOString() };
  const applied = await applyDesktopWallpaper(imagePath, { probe });
  if (!applied.ok) return applied;
  if (!probe) {
    state.writeState({ desktopBackup: previous, lastApplied: { target: 'desktop', image: imagePath } });
  }
  return applied;
}

async function restoreDesktopWallpaper() {
  const backup = state.readState().desktopBackup;
  if (!backup?.image) return { ok: false, error: 'no restorable desktop wallpaper backup recorded' };
  const restored = await applyDesktopWallpaper(backup.image, { probe: false });
  if (!restored.ok) return restored;
  state.writeState({ desktopBackup: null, lastApplied: { target: 'desktop', image: backup.image } });
  return { ok: true, image: backup.image, restored: true };
}

const CODEX_WINDOW_CLASS = `
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class WeCodexGlass {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc callback, IntPtr parameter);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int command);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] public static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int index);
  [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")] public static extern IntPtr SetWindowLongPtr(IntPtr hWnd, int index, IntPtr value);
  [DllImport("user32.dll")] public static extern bool SetLayeredWindowAttributes(IntPtr hWnd, uint colorKey, byte alpha, uint flags);
  [DllImport("user32.dll")] public static extern bool GetLayeredWindowAttributes(IntPtr hWnd, out uint colorKey, out byte alpha, out uint flags);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr insertAfter, int x, int y, int width, int height, uint flags);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  public static IntPtr FindMain(out uint processId, out int width, out int height) {
    IntPtr found = IntPtr.Zero;
    uint foundPid = 0;
    int foundArea = 0;
    int foundWidth = 0;
    int foundHeight = 0;
    EnumWindows((hWnd, parameter) => {
      if (!IsWindowVisible(hWnd)) return true;
      var className = new StringBuilder(128);
      GetClassName(hWnd, className, 128);
      if (className.ToString() != "Chrome_WidgetWin_1") return true;
      var title = new StringBuilder(512);
      GetWindowText(hWnd, title, 512);
      if (title.ToString() != "ChatGPT") return true;
      RECT rect;
      GetWindowRect(hWnd, out rect);
      int area = Math.Max(0, rect.Right - rect.Left) * Math.Max(0, rect.Bottom - rect.Top);
      if (area > foundArea) {
        found = hWnd;
        GetWindowThreadProcessId(hWnd, out foundPid);
        foundArea = area;
        foundWidth = rect.Right - rect.Left;
        foundHeight = rect.Bottom - rect.Top;
      }
      return true;
    }, IntPtr.Zero);
    processId = foundPid;
    if (found != IntPtr.Zero) {
      if (IsIconic(found)) {
        ShowWindow(found, 9);
        System.Threading.Thread.Sleep(250);
      }
      RECT rect; GetWindowRect(found, out rect);
      foundWidth = rect.Right - rect.Left;
      foundHeight = rect.Bottom - rect.Top;
    }
    width = foundWidth;
    height = foundHeight;
    return found;
  }
}
`;

function encodePowerShell(script) {
  return Buffer.from(script, 'utf16le').toString('base64');
}

async function applyCodexWindowOpacity(opacity, existing = null) {
  const safeOpacity = Math.max(0.35, Math.min(1, Number(opacity) || 0.82));
  const alpha = Math.max(1, Math.min(255, Math.round(safeOpacity * 255)));
  const retain = existing?.hwnd
    ? `
$hwnd = [IntPtr][Convert]::ToInt64('${String(existing.hwnd).replace(/^0x/i, '')}', 16)
if (-not [WeCodexGlass]::IsWindow($hwnd)) { $hwnd = [WeCodexGlass]::FindMain([ref]$windowPid, [ref]$windowWidth, [ref]$windowHeight) }
$originalStyle = [Convert]::ToInt64('${String(existing.originalExStyle || '0x0').replace(/^0x/i, '')}', 16)
$wasLayered = [bool]${existing.wasLayered ? '$true' : '$false'}
$originalAlpha = [byte]${Number(existing.originalAlpha) || 255}
`
    : `
$hwnd = [WeCodexGlass]::FindMain([ref]$windowPid, [ref]$windowWidth, [ref]$windowHeight)
if ($hwnd -eq [IntPtr]::Zero) { throw 'Codex main window not found' }
$originalStyle = [WeCodexGlass]::GetWindowLongPtr($hwnd, -20).ToInt64()
$wasLayered = (($originalStyle -band 0x80000) -ne 0)
$originalAlpha = [byte]255
if ($wasLayered) {
  [uint32]$originalKey = 0; [byte]$existingAlpha = 255; [uint32]$existingFlags = 0
  if ([WeCodexGlass]::GetLayeredWindowAttributes($hwnd, [ref]$originalKey, [ref]$existingAlpha, [ref]$existingFlags)) { $originalAlpha = $existingAlpha }
}
`;
  const script = `$source = @'
${CODEX_WINDOW_CLASS}
'@
Add-Type -TypeDefinition $source -ErrorAction Stop
$ErrorActionPreference = 'Stop'
[uint32]$windowPid = 0; [int]$windowWidth = 0; [int]$windowHeight = 0
${retain}
if ($hwnd -eq [IntPtr]::Zero) { throw 'Codex main window not found' }
$newStyle = [IntPtr]($originalStyle -bor 0x80000)
[void][WeCodexGlass]::SetWindowLongPtr($hwnd, -20, $newStyle)
if (-not [WeCodexGlass]::SetLayeredWindowAttributes($hwnd, 0, [byte]${alpha}, 2)) { throw 'SetLayeredWindowAttributes failed' }
[void][WeCodexGlass]::SetWindowPos($hwnd, [IntPtr]::Zero, 0, 0, 0, 0, 0x0037)
@{ ok = $true; hwnd = ('0x{0:X}' -f $hwnd.ToInt64()); pid = $windowPid; width = $windowWidth; height = $windowHeight; originalExStyle = ('0x{0:X}' -f $originalStyle); wasLayered = $wasLayered; originalAlpha = [int]$originalAlpha; alpha = ${alpha}; opacity = ${safeOpacity} } | ConvertTo-Json -Compress
`;
  const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodePowerShell(script)]);
  if (!out.ok) return { ok: false, error: (out.stderr || out.stdout || 'Codex transparency failed').trim() };
  try {
    const parsed = JSON.parse(out.stdout.trim().split(/\r?\n/).filter(Boolean).pop());
    return parsed;
  } catch {
    return { ok: false, error: `invalid transparency response: ${out.stdout.trim()}` };
  }
}

async function restoreCodexWindowOpacity(windowInfo) {
  if (!windowInfo?.hwnd) return { ok: true, restored: false, note: 'no Codex window state recorded' };
  const script = `$source = @'
${CODEX_WINDOW_CLASS}
'@
Add-Type -TypeDefinition $source -ErrorAction Stop
$ErrorActionPreference = 'Stop'
[uint32]$windowPid = 0; [int]$windowWidth = 0; [int]$windowHeight = 0
$hwnd = [IntPtr][Convert]::ToInt64('${String(windowInfo.hwnd).replace(/^0x/i, '')}', 16)
if (-not [WeCodexGlass]::IsWindow($hwnd)) { $hwnd = [WeCodexGlass]::FindMain([ref]$windowPid, [ref]$windowWidth, [ref]$windowHeight) }
if ($hwnd -eq [IntPtr]::Zero) { throw 'Codex main window not found' }
$originalStyle = [Convert]::ToInt64('${String(windowInfo.originalExStyle || '0x0').replace(/^0x/i, '')}', 16)
[void][WeCodexGlass]::SetWindowLongPtr($hwnd, -20, [IntPtr]$originalStyle)
$wasLayered = [bool]${windowInfo.wasLayered ? '$true' : '$false'}
if ($wasLayered) { [void][WeCodexGlass]::SetLayeredWindowAttributes($hwnd, 0, [byte]${Number(windowInfo.originalAlpha) || 255}, 2) }
[void][WeCodexGlass]::SetWindowPos($hwnd, [IntPtr]::Zero, 0, 0, 0, 0, 0x0037)
@{ ok = $true; restored = $true; hwnd = ('0x{0:X}' -f $hwnd.ToInt64()); originalExStyle = ('0x{0:X}' -f $originalStyle) } | ConvertTo-Json -Compress
`;
  const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodePowerShell(script)]);
  if (!out.ok) return { ok: false, error: (out.stderr || out.stdout || 'Codex window restore failed').trim() };
  try { return JSON.parse(out.stdout.trim().split(/\r?\n/).filter(Boolean).pop()); }
  catch { return { ok: false, error: `invalid restore response: ${out.stdout.trim()}` }; }
}

function readWallpaperEngineConfig(installDir) {
  const configPath = path.join(installDir, 'config.json');
  try {
    const json = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    const profile = Object.values(json).find((value) => value && typeof value === 'object' && value.general?.wallpaperconfig);
    return { configPath, json, profile };
  } catch {
    return { configPath, json: null, profile: null };
  }
}

function wallpaperEngineSelected(installDir, location = 'MonitorPositionL0T0') {
  const { configPath, profile } = readWallpaperEngineConfig(installDir);
  const selected = profile?.general?.wallpaperconfig?.selectedwallpapers?.[location] || null;
  return { configPath, location, selected: selected ? { ...selected, resolvedFile: resolveWallpaperEngineFile(selected.file) } : null };
}

function sameWallpaperFile(a, b) {
  if (!a || !b) return false;
  const normalize = (value) => path.win32.normalize(String(value).replace(/\//g, '\\')).toLowerCase();
  return normalize(a) === normalize(b);
}

function workshopIdentity(value) {
  const match = String(value || '').replace(/\\/g, '/').match(/\/431960\/([^/]+)\//i);
  return match ? match[1] : null;
}

function resolveWallpaperEngineFile(storedFile) {
  if (!storedFile) return null;
  const direct = path.win32.normalize(String(storedFile).replace(/\//g, '\\'));
  if (fs.existsSync(direct)) return direct;
  const normalized = String(storedFile).replace(/\\/g, '/');
  if (!workshopIdentity(normalized)) return null;
  const prefix = normalized.match(/^(.*\/431960\/[^/]+\/)/i);
  if (!prefix) return null;
  const dir = path.win32.normalize(prefix[1].replace(/\//g, '\\'));
  if (!fs.existsSync(dir)) return null;
  try {
    const project = JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8'));
    if (project.file) {
      const candidate = path.join(dir, project.file);
      if (fs.existsSync(candidate)) return candidate;
    }
  } catch { /* fall through */ }
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.join(dir, entry.name))
      .find((file) => /\.(pkg|mp4|webm|mov|html?|htm)$/i.test(file)) || null;
  } catch {
    return null;
  }
}

function wallpaperFileMatches(actual, expected) {
  const actualId = workshopIdentity(actual);
  const expectedId = workshopIdentity(expected);
  if (actualId && expectedId) return actualId === expectedId;
  return sameWallpaperFile(actual, expected);
}

async function setWallpaperEngineWallpaper(installDir, file, location = 'MonitorPositionL0T0') {
  const executable = [path.join(installDir, 'wallpaper64.exe'), path.join(installDir, 'wallpaper32.exe')].find((candidate) => fs.existsSync(candidate));
  if (!executable) return { ok: false, error: 'Wallpaper Engine executable not found' };
  if (!file || !fs.existsSync(file)) return { ok: false, error: `wallpaper file not found: ${file || '(empty)'}` };
  const before = wallpaperEngineSelected(installDir, location);
  const out = await run(executable, ['-control', 'openWallpaper', '-file', file, '-location', location], { timeout: 60000 });
  let selected = null;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    selected = wallpaperEngineSelected(installDir, location).selected;
    if (wallpaperFileMatches(selected?.file, file)) break;
  }
  if (!wallpaperFileMatches(selected?.file, file)) {
    return { ok: false, error: (out.stderr || out.stdout || `Wallpaper Engine did not switch ${location}`).trim(), previousFile: before.selected?.resolvedFile || before.selected?.file || null };
  }
  return { ok: true, file, location, previousFile: before.selected?.resolvedFile || before.selected?.file || null, selected };
}

async function restoreWallpaperEngineWallpaper(installDir, file, location = 'MonitorPositionL0T0') {
  if (!file) return { ok: true, restored: false, note: 'no previous Wallpaper Engine wallpaper recorded' };
  const result = await setWallpaperEngineWallpaper(installDir, file, location);
  return result.ok ? { ok: true, restored: true, file, location } : { ...result, restored: false };
}

const WALLPAPER_POPOUT_CLASS = `
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class WePopout {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr parameter);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc callback, IntPtr parameter);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] public static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int index);
  [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")] public static extern IntPtr SetWindowLongPtr(IntPtr hWnd, int index, IntPtr value);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr insertAfter, int x, int y, int width, int height, uint flags);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint message, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int command);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr hWnd, int attribute, ref int value, int size);
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  public static bool Cloak(IntPtr hWnd, bool cloaked) {
    int value = cloaked ? 1 : 0;
    return DwmSetWindowAttribute(hWnd, 13, ref value, sizeof(int)) == 0;
  }
  public static IntPtr FindPopout(out uint processId) {
    IntPtr visibleFound = IntPtr.Zero; uint visiblePid = 0;
    IntPtr anyFound = IntPtr.Zero; uint anyPid = 0;
    EnumWindows((hWnd, parameter) => {
      var cls = new StringBuilder(128); GetClassName(hWnd, cls, 128);
      if (cls.ToString() != "WPEOverlappedWallpaper") return true;
      var title = new StringBuilder(256); GetWindowText(hWnd, title, 256);
      if (title.ToString() != "Wallpaper Pop-out") return true;
      uint pid; GetWindowThreadProcessId(hWnd, out pid);
      if (anyFound == IntPtr.Zero) { anyFound = hWnd; anyPid = pid; }
      if (IsWindowVisible(hWnd)) { visibleFound = hWnd; visiblePid = pid; return false; }
      return true;
    }, IntPtr.Zero);
    if (visibleFound != IntPtr.Zero) { processId = visiblePid; return visibleFound; }
    processId = anyPid; return anyFound;
  }
  public static IntPtr FindCodex(out int left, out int top, out int width, out int height) {
    IntPtr found = IntPtr.Zero; int areaFound = 0; int l = 0, t = 0, w = 0, h = 0;
    EnumWindows((hWnd, parameter) => {
      if (!IsWindowVisible(hWnd)) return true;
      var cls = new StringBuilder(128); GetClassName(hWnd, cls, 128);
      if (cls.ToString() != "Chrome_WidgetWin_1") return true;
      var title = new StringBuilder(256); GetWindowText(hWnd, title, 256);
      if (title.ToString() != "ChatGPT") return true;
      RECT rect; GetWindowRect(hWnd, out rect);
      int area = Math.Max(0, rect.Right - rect.Left) * Math.Max(0, rect.Bottom - rect.Top);
      if (area > areaFound) { found = hWnd; areaFound = area; l = rect.Left; t = rect.Top; w = rect.Right - rect.Left; h = rect.Bottom - rect.Top; }
      return true;
    }, IntPtr.Zero);
    if (found != IntPtr.Zero && IsIconic(found)) {
      ShowWindow(found, 9);
      System.Threading.Thread.Sleep(250);
      RECT rect; GetWindowRect(found, out rect);
      l = rect.Left; t = rect.Top; w = rect.Right - rect.Left; h = rect.Bottom - rect.Top;
    }
    left = l; top = t; width = w; height = h; return found;
  }
}
`;

async function closeWallpaperEnginePopouts() {
  const script = `$source = @'
${WALLPAPER_POPOUT_CLASS}
'@
Add-Type -TypeDefinition $source -ErrorAction Stop
$count = 0
[uint32]$pid = 0
$hwnd = [WePopout]::FindPopout([ref]$pid)
if ($hwnd -ne [IntPtr]::Zero) {
  [void][WePopout]::SetWindowLongPtr($hwnd, -16, [IntPtr]0x96000000L)
  [void][WePopout]::SetWindowLongPtr($hwnd, -20, [IntPtr]0x08000080L)
  [void][WePopout]::SetWindowPos($hwnd, [IntPtr]::Zero, -32000, -32000, 0, 0, 0x0015)
  [void][WePopout]::ShowWindow($hwnd, 0)
  [void][WePopout]::Cloak($hwnd, $true)
  $count = 1
}
@{ ok = $true; closed = $count } | ConvertTo-Json -Compress
`;
  const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodePowerShell(script)]);
  if (!out.ok) return { ok: false, error: (out.stderr || out.stdout || 'failed to close Wallpaper Engine pop-out').trim() };
  try { return JSON.parse(out.stdout.trim().split(/\r?\n/).filter(Boolean).pop()); }
  catch { return { ok: false, error: `invalid pop-out close response: ${out.stdout.trim()}` }; }
}

async function closeWallpaperEnginePopout(hwnd) {
  if (!hwnd) return closeWallpaperEnginePopouts();
  const script = `$source = @'
${WALLPAPER_POPOUT_CLASS}
'@
Add-Type -TypeDefinition $source -ErrorAction Stop
$hwnd = [IntPtr][Convert]::ToInt64('${String(hwnd).replace(/^0x/i, '')}', 16)
[uint32]$popoutPid = 0
if (-not [WePopout]::IsWindow($hwnd)) { $hwnd = [WePopout]::FindPopout([ref]$popoutPid) }
if ($hwnd -eq [IntPtr]::Zero) {
  @{ ok = $true; closed = $false; hwnd = $null } | ConvertTo-Json -Compress
  return
}
[void][WePopout]::SetWindowLongPtr($hwnd, -16, [IntPtr]0x96000000L)
[void][WePopout]::SetWindowLongPtr($hwnd, -20, [IntPtr]0x08000080L)
[void][WePopout]::SetWindowPos($hwnd, [IntPtr]::Zero, -32000, -32000, 0, 0, 0x0015)
[void][WePopout]::ShowWindow($hwnd, 0)
[void][WePopout]::Cloak($hwnd, $true)
Start-Sleep -Milliseconds 300
@{ ok = $true; closed = $true; hwnd = ('0x{0:X}' -f $hwnd.ToInt64()) } | ConvertTo-Json -Compress
`;
  const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodePowerShell(script)]);
  if (!out.ok) return { ok: false, error: (out.stderr || out.stdout || 'failed to close Wallpaper pop-out').trim() };
  try { return JSON.parse(out.stdout.trim().split(/\r?\n/).filter(Boolean).pop()); }
  catch { return { ok: false, error: `invalid pop-out close response: ${out.stdout.trim()}` }; }
}

async function openWallpaperEnginePopout(installDir, file, { target = 'codex' } = {}) {
  const popoutTarget = target === 'free' ? 'free' : 'codex';
  const executable = [path.join(installDir, 'wallpaper64.exe'), path.join(installDir, 'wallpaper32.exe')].find((candidate) => fs.existsSync(candidate));
  if (!executable) return { ok: false, error: 'Wallpaper Engine executable not found' };
  if (!file || !fs.existsSync(file)) return { ok: false, error: `wallpaper file not found: ${file || '(empty)'}` };
  const launch = await run(executable, ['-control', 'openWallpaper', '-file', file, '-playInWindow'], { timeout: 60000 });
  const script = `$source = @'
${WALLPAPER_POPOUT_CLASS}
'@
Add-Type -TypeDefinition $source -ErrorAction Stop
[uint32]$popoutPid = 0
for ($i = 0; $i -lt 40; $i += 1) {
  $popout = [WePopout]::FindPopout([ref]$popoutPid)
  if ($popout -ne [IntPtr]::Zero) { break }
  Start-Sleep -Milliseconds 250
}
if ($popout -eq [IntPtr]::Zero) { throw 'Wallpaper Pop-out window did not appear' }
[void][WePopout]::ShowWindow($popout, 5)
[void][WePopout]::Cloak($popout, $false)
[void][WePopout]::SetWindowLongPtr($popout, -16, [IntPtr]0x96000000L)
[void][WePopout]::SetWindowLongPtr($popout, -20, [IntPtr]0x08000080L)
[void][WePopout]::SetWindowPos($popout, [IntPtr](-2), 0, 0, 0, 0, 0x0037)
if ('${popoutTarget}' -eq 'free') {
  Add-Type -AssemblyName System.Windows.Forms -ErrorAction Stop
  $area = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
  [int]$freeWidth = [int]($area.Width * 0.42)
  [int]$freeHeight = [int]($freeWidth * 9 / 16)
  if ($freeHeight -gt ($area.Height * 0.62)) { $freeHeight = [int]($area.Height * 0.62); $freeWidth = [int]($freeHeight * 16 / 9) }
  [int]$freeLeft = $area.Left + 12
  [int]$freeTop = $area.Top + $area.Height - $freeHeight - 12
  [void][WePopout]::SetWindowPos($popout, [IntPtr](-1), $freeLeft, $freeTop, $freeWidth, $freeHeight, 0x0050)
  @{ ok = $true; hwnd = ('0x{0:X}' -f $popout.ToInt64()); pid = $popoutPid; title = 'Wallpaper Pop-out'; mode = 'free'; x = $freeLeft; y = $freeTop; width = $freeWidth; height = $freeHeight } | ConvertTo-Json -Compress
  return
}
[int]$codexLeft = 0; [int]$codexTop = 0; [int]$codexWidth = 0; [int]$codexHeight = 0
$codex = [WePopout]::FindCodex([ref]$codexLeft, [ref]$codexTop, [ref]$codexWidth, [ref]$codexHeight)
if ($codex -eq [IntPtr]::Zero) { throw 'Codex main window not found' }
[void][WePopout]::SetWindowPos($popout, $codex, $codexLeft, $codexTop, $codexWidth, $codexHeight, 0x0050)
[void][WePopout]::SetForegroundWindow($codex)
@{ ok = $true; hwnd = ('0x{0:X}' -f $popout.ToInt64()); pid = $popoutPid; title = 'Wallpaper Pop-out'; x = $codexLeft; y = $codexTop; width = $codexWidth; height = $codexHeight } | ConvertTo-Json -Compress
`;
  const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodePowerShell(script)], { timeout: 30000 });
  if (!out.ok) {
    await closeWallpaperEnginePopouts();
    return { ok: false, error: (out.stderr || out.stdout || launch.stderr || launch.stdout || 'Wallpaper pop-out failed').trim() };
  }
  try {
    const parsed = JSON.parse(out.stdout.trim().split(/\r?\n/).filter(Boolean).pop());
    return { ...parsed, file };
  } catch {
    await closeWallpaperEnginePopouts();
    return { ok: false, error: `invalid pop-out response: ${out.stdout.trim()}` };
  }
}

module.exports = {
  openPlayer,
  openPanel,
  edgeExecutable,
  setTerminalBackground,
  restoreTerminalBackground,
  currentDesktopWallpaper,
  setDesktopWallpaper,
  restoreDesktopWallpaper,
  applyCodexWindowOpacity,
  restoreCodexWindowOpacity,
  wallpaperEngineSelected,
  setWallpaperEngineWallpaper,
  restoreWallpaperEngineWallpaper,
  resolveWallpaperEngineFile,
  closeWallpaperEnginePopout,
  closeWallpaperEnginePopouts,
  openWallpaperEnginePopout,
  terminalSettingsPath,
  patchTerminalText,
  run,
};
