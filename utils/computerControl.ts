export const NEXA_SYSTEM_EVENT = 'nexa:system-control';
export const NEXA_PC_BRIDGE_URL_KEY = 'nexa_pc_bridge_url_v1';
export const NEXA_PC_BRIDGE_TOKEN_KEY = 'nexa_pc_bridge_token_v1';

export type WorkspaceTarget =
  | 'live'
  | 'camera'
  | 'music'
  | 'image'
  | 'formulas'
  | 'plans'
  | 'sidebar'
  | 'terminal'
  | 'god_mode'
  | 'deep_thinking'
  | 'system_control'
  | 'new_chat'
  | 'export_chat'
  | 'stop_all';

export type SystemControlDetail =
  | { type: 'open_workspace'; target: WorkspaceTarget }
  | { type: 'close_workspace'; target: WorkspaceTarget }
  | { type: 'set_brightness'; level: number }
  | { type: 'scroll'; direction: 'top' | 'bottom' | 'up' | 'down' }
  | { type: 'copy_last' }
  | { type: 'start_timer'; seconds: number; label?: string }
  | { type: 'start_screen_capture' }
  | { type: 'app_fullscreen'; enabled: boolean }
  | { type: 'open_system_tab'; tab: 'device' | 'platforms' | 'permissions' };

export function dispatchSystemControl(detail: SystemControlDetail) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<SystemControlDetail>(NEXA_SYSTEM_EVENT, { detail }));
  }
}

export interface DeviceDiagnostics {
  platform: string;
  userAgentSummary: string;
  cpuCores: number | string;
  memoryGb: number | string;
  online: boolean;
  networkType: string;
  screenResolution: string;
  batteryLevel?: number;
  batteryCharging?: boolean;
  language: string;
}

export async function getDeviceDiagnostics(): Promise<DeviceDiagnostics> {
  const nav: any = typeof navigator !== 'undefined' ? navigator : {};
  let batteryLevel: number | undefined;
  let batteryCharging: boolean | undefined;

  try {
    if (typeof nav.getBattery === 'function') {
      const bat = await nav.getBattery();
      batteryLevel = Math.round((bat.level ?? 1) * 100);
      batteryCharging = Boolean(bat.charging);
    }
  } catch {
    // Battery API unavailable in this browser
  }

  const ua = String(nav.userAgent || '');
  let osLabel = nav.platform || 'Unknown OS';
  if (/Windows/i.test(ua)) osLabel = 'Windows PC';
  else if (/Mac OS X|Macintosh/i.test(ua)) osLabel = 'macOS';
  else if (/Android/i.test(ua)) osLabel = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) osLabel = 'iOS';
  else if (/Linux/i.test(ua)) osLabel = 'Linux';

  return {
    platform: osLabel,
    userAgentSummary: /Edg\//.test(ua)
      ? 'Microsoft Edge'
      : /Chrome\//.test(ua)
      ? 'Google Chrome'
      : /Firefox\//.test(ua)
      ? 'Mozilla Firefox'
      : /Safari\//.test(ua)
      ? 'Safari'
      : 'Web Browser',
    cpuCores: nav.hardwareConcurrency || 'Restricted',
    memoryGb: nav.deviceMemory ? `${nav.deviceMemory} GB` : 'Restricted',
    online: typeof nav.onLine === 'boolean' ? nav.onLine : true,
    networkType: nav.connection?.effectiveType || 'Standard',
    screenResolution:
      typeof window !== 'undefined' ? `${window.screen.width} × ${window.screen.height}` : 'Unknown',
    batteryLevel,
    batteryCharging,
    language: nav.language || 'en-US',
  };
}

// -------------------------------------------------------------
// Zero-Install Browser Permission APIs & Native OS Launchers
// -------------------------------------------------------------
export interface DesktopAppProtocol {
  key: string;
  label: string;
  uri: string;
  webFallback?: string;
}

export const DESKTOP_PROTOCOL_APPS: DesktopAppProtocol[] = [
  { key: 'spotify', label: 'Spotify App', uri: 'spotify:', webFallback: 'https://open.spotify.com' },
  { key: 'calculator', label: 'Calculator', uri: 'calculator:' },
  { key: 'settings', label: 'Windows Settings', uri: 'ms-settings:' },
  { key: 'vscode', label: 'VS Code', uri: 'vscode:', webFallback: 'https://vscode.dev' },
  { key: 'snip', label: 'Screen Snip Tool', uri: 'ms-screenclip:' },
  { key: 'mail', label: 'Mail App', uri: 'mailto:', webFallback: 'https://mail.google.com' },
  { key: 'camera', label: 'PC Camera App', uri: 'microsoft.windows.camera:' },
  { key: 'clock', label: 'Clock & Alarms', uri: 'ms-clock:' },
  { key: 'calendar', label: 'Calendar App', uri: 'outlookcal:', webFallback: 'https://calendar.google.com' },
  { key: 'store', label: 'Microsoft Store', uri: 'ms-windows-store:' },
  { key: 'whatsapp', label: 'WhatsApp App', uri: 'whatsapp:', webFallback: 'https://web.whatsapp.com' },
  { key: 'discord', label: 'Discord App', uri: 'discord:', webFallback: 'https://discord.com/app' },
];

export function findDesktopProtocolApp(query: string): DesktopAppProtocol | null {
  const clean = query.trim().toLowerCase();
  return (
    DESKTOP_PROTOCOL_APPS.find(
      (a) => clean === a.key || clean.includes(a.key) || a.label.toLowerCase().includes(clean)
    ) || null
  );
}

/**
 * Triggers a native OS URI protocol prompt cleanly via an anchor element (no window.open / window.alert).
 * Browsers ask the user permission ("Open <App>?") directly — zero companion bridge required.
 */
export function launchDesktopProtocol(appKey: string): { ok: boolean; label: string; uri: string; message: string } {
  const app = findDesktopProtocolApp(appKey);
  if (!app || typeof document === 'undefined') {
    return {
      ok: false,
      label: appKey,
      uri: '',
      message: `No direct OS URI launcher available for "${appKey}".`,
    };
  }
  try {
    const a = document.createElement('a');
    a.href = app.uri;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return {
      ok: true,
      label: app.label,
      uri: app.uri,
      message: `Sent launch request for **${app.label}** (\`${app.uri}\`). Approve the browser's permission prompt if shown.`,
    };
  } catch {
    return {
      ok: false,
      label: app.label,
      uri: app.uri,
      message: `Your browser blocked the protocol prompt for ${app.label}.`,
    };
  }
}

export interface LocalFileEntry {
  name: string;
  size: number;
  type: string;
  textPreview?: string;
  fullText?: string;
  dataUrl?: string;
}

export async function pickLocalFilesWithPermission(options?: {
  accept?: string;
  multiple?: boolean;
}): Promise<{
  ok: boolean;
  files: LocalFileEntry[];
  error?: string;
}> {
  if (typeof window === 'undefined') {
    return { ok: false, files: [], error: 'Not running in a browser.' };
  }

  const readFileList = async (fileList: File[]): Promise<LocalFileEntry[]> => {
    const entries: LocalFileEntry[] = [];
    for (const file of fileList.slice(0, 10)) {
      const entry: LocalFileEntry = {
        name: file.name,
        size: file.size,
        type: file.type || 'application/octet-stream',
      };
      if (
        file.type.startsWith('text/') ||
        /\.(txt|md|json|ts|tsx|js|jsx|py|csv|html|htm|xhtml|css|log|yaml|yml|svg|xml)$/i.test(file.name)
      ) {
        const rawText = await file.text();
        entry.fullText = rawText;
        entry.textPreview = rawText.slice(0, 8000);
      } else if (file.type.startsWith('image/') && file.size <= 4 * 1024 * 1024) {
        entry.dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => resolve('');
          reader.readAsDataURL(file);
        });
      }
      entries.push(entry);
    }
    return entries;
  };

  // Try native File System Access API first; fall back cleanly to <input type="file"> when inside iframes
  try {
    const winAny = window as any;
    if (!options?.accept && typeof winAny.showOpenFilePicker === 'function') {
      const handles = await winAny.showOpenFilePicker({ multiple: options?.multiple ?? true });
      const rawFiles: File[] = [];
      for (const h of handles) {
        rawFiles.push(await h.getFile());
      }
      return { ok: true, files: await readFileList(rawFiles) };
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return { ok: false, files: [], error: 'File selection cancelled by user.' };
    }
    // SecurityError inside cross-origin iframe -> fall through to standard <input type="file">
  }

  return await new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = options?.multiple ?? true;
    if (options?.accept) {
      input.accept = options.accept;
    }
    input.style.display = 'none';
    document.body.appendChild(input);

    let settled = false;
    const cleanup = () => {
      if (input.parentNode) document.body.removeChild(input);
    };

    input.addEventListener('change', async () => {
      if (settled) return;
      settled = true;
      const list = Array.from(input.files || []);
      cleanup();
      if (list.length === 0) {
        resolve({ ok: false, files: [], error: 'No files selected.' });
      } else {
        resolve({ ok: true, files: await readFileList(list) });
      }
    });

    input.click();
  });
}

export async function requestDesktopNotificationPermission(): Promise<{
  status: NotificationPermission | 'unsupported';
  message: string;
}> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return { status: 'unsupported', message: 'Desktop Notifications are not supported in this browser.' };
  }
  try {
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      new Notification('Super Nexa Connected', {
        body: 'Desktop notifications are enabled for timers, alarms, and alerts.',
      });
      return { status: 'granted', message: 'Desktop notifications granted and verified.' };
    }
    return { status: perm, message: `Notification permission is currently "${perm}".` };
  } catch (err: any) {
    return { status: 'denied', message: err?.message || 'Could not request notification permission.' };
  }
}

export async function readClipboardWithPermission(): Promise<{ ok: boolean; text?: string; error?: string }> {
  try {
    if (!navigator.clipboard?.readText) {
      return { ok: false, error: 'Clipboard read API is unavailable in this browser context.' };
    }
    const text = await navigator.clipboard.readText();
    return { ok: true, text };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Clipboard permission denied or requires user focus.' };
  }
}

export async function requestGeolocationPermission(): Promise<{
  ok: boolean;
  coords?: { latitude: number; longitude: number; accuracy: number };
  error?: string;
}> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return { ok: false, error: 'Geolocation is unsupported on this device.' };
  }
  return await new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          ok: true,
          coords: {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy),
          },
        }),
      (err) => resolve({ ok: false, error: err.message || 'Location permission denied.' }),
      { timeout: 8000 }
    );
  });
}

// Legacy optional bridge helpers kept non-intrusive for power users
export function getBridgeConfig(): { url: string; token: string } {
  if (typeof window === 'undefined') {
    return { url: 'http://127.0.0.1:47820', token: '' };
  }
  return {
    url: localStorage.getItem(NEXA_PC_BRIDGE_URL_KEY) || 'http://127.0.0.1:47820',
    token: localStorage.getItem(NEXA_PC_BRIDGE_TOKEN_KEY) || '',
  };
}

export function saveBridgeConfig(url: string, token: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(NEXA_PC_BRIDGE_URL_KEY, url.trim() || 'http://127.0.0.1:47820');
  localStorage.setItem(NEXA_PC_BRIDGE_TOKEN_KEY, token.trim());
}

export interface PCBridgeResult {
  ok: boolean;
  connected: boolean;
  message: string;
}

export async function checkPCBridgeHealth(customUrl?: string): Promise<boolean> {
  const cfg = getBridgeConfig();
  const baseUrl = (customUrl || cfg.url).replace(/\/+$/, '');
  try {
    const res = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(900) });
    return res.ok;
  } catch {
    return false;
  }
}

export async function sendPCBridgeCommand(
  command: string,
  payload: Record<string, any> = {}
): Promise<PCBridgeResult> {
  const cfg = getBridgeConfig();
  const baseUrl = cfg.url.replace(/\/+$/, '');
  try {
    const res = await fetch(`${baseUrl}/execute`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(cfg.token ? { 'X-Nexa-Token': cfg.token } : {}),
      },
      body: JSON.stringify({ command, ...payload }),
      signal: AbortSignal.timeout(1200),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, connected: true, message: data?.error || 'Command failed' };
    }
    return { ok: true, connected: true, message: data?.message || 'Executed on local PC' };
  } catch {
    return { ok: false, connected: false, message: 'Local optional bridge offline.' };
  }
}
