export interface WorkspaceLineEdit {
  startLine: number;
  endLine?: number;
  newText: string;
  note?: string;
}

export interface WorkspaceFileInfo {
  path: string;
  name: string;
  size: number;
}

export interface SandboxRunResult {
  ok: boolean;
  logs: string[];
  errors: string[];
  passed: number;
  failed: number;
  durationMs: number;
  note?: string;
}

let activeDirectoryHandle: any = null;
let activeFolderName: string | null = null;

export function getConnectedWorkspaceFolder(): { connected: boolean; name: string | null } {
  return {
    connected: Boolean(activeDirectoryHandle),
    name: activeFolderName,
  };
}

export function disconnectWorkspaceFolder() {
  activeDirectoryHandle = null;
  activeFolderName = null;
}

/**
 * Prompts user via native File System Access API to grant read/write access to a local PC folder
 * (e.g., their VS Code project folder). Cleanly detects cross-origin iframe restrictions.
 */
export async function selectProjectFolder(): Promise<{
  ok: boolean;
  folderName?: string;
  iframeBlocked?: boolean;
  error?: string;
}> {
  if (typeof window === 'undefined') {
    return { ok: false, error: 'Not running in a browser.' };
  }
  const winAny = window as any;
  if (typeof winAny.showDirectoryPicker !== 'function') {
    return {
      ok: false,
      error: 'Your browser does not support folder read/write permissions (use Chrome or Edge, or use Save File to PC).',
    };
  }
  try {
    const handle = await winAny.showDirectoryPicker({ mode: 'readwrite' });
    if (typeof handle.requestPermission === 'function') {
      const perm = await handle.requestPermission({ mode: 'readwrite' });
      if (perm !== 'granted') {
        return { ok: false, error: 'Folder write permission was not granted.' };
      }
    }
    activeDirectoryHandle = handle;
    activeFolderName = handle.name || 'Project Folder';
    return { ok: true, folderName: activeFolderName || undefined };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return { ok: false, error: 'Folder selection cancelled by user.' };
    }
    if (err?.name === 'SecurityError') {
      return {
        ok: false,
        iframeBlocked: true,
        error:
          'Browser preview is running inside a cross-origin iframe, which restricts showDirectoryPicker. Use "Save File to PC" or open the app in its own top-level tab for direct folder sync.',
      };
    }
    return { ok: false, error: err?.message || 'Could not access folder.' };
  }
}

async function resolveFileHandle(relativePath: string, create = false): Promise<any> {
  if (!activeDirectoryHandle) {
    throw new Error('No project folder connected yet.');
  }
  const segments = relativePath
    .replace(/\\/g, '/')
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s && s !== '.');
  if (segments.length === 0) {
    throw new Error('Invalid file path.');
  }

  let dir = activeDirectoryHandle;
  for (let i = 0; i < segments.length - 1; i++) {
    dir = await dir.getDirectoryHandle(segments[i], { create });
  }
  return await dir.getFileHandle(segments[segments.length - 1], { create });
}

export async function listWorkspaceFiles(maxFiles = 50): Promise<WorkspaceFileInfo[]> {
  if (!activeDirectoryHandle) return [];
  const results: WorkspaceFileInfo[] = [];
  const skipDirs = new Set(['node_modules', '.git', 'dist', '.next', 'build', '__pycache__']);

  async function walk(dirHandle: any, prefix: string) {
    if (results.length >= maxFiles) return;
    for await (const [name, entry] of dirHandle.entries()) {
      if (results.length >= maxFiles) break;
      if (entry.kind === 'directory') {
        if (!skipDirs.has(name)) {
          await walk(entry, prefix ? `${prefix}/${name}` : name);
        }
      } else if (entry.kind === 'file') {
        const file = await entry.getFile().catch(() => null);
        results.push({
          path: prefix ? `${prefix}/${name}` : name,
          name,
          size: file?.size ?? 0,
        });
      }
    }
  }

  await walk(activeDirectoryHandle, '');
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

export async function readWorkspaceFile(relativePath: string): Promise<{
  ok: boolean;
  content?: string;
  lines?: string[];
  error?: string;
}> {
  try {
    const fileHandle = await resolveFileHandle(relativePath, false);
    const file = await fileHandle.getFile();
    const content = await file.text();
    return {
      ok: true,
      content,
      lines: content.split(/\r?\n/),
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || `Could not read "${relativePath}".` };
  }
}

export async function writeWorkspaceFile(
  relativePath: string,
  content: string
): Promise<{ ok: boolean; message: string }> {
  try {
    const fileHandle = await resolveFileHandle(relativePath, true);
    const writable = await fileHandle.createWritable();
    await writable.write(content);
    await writable.close();
    return {
      ok: true,
      message: `Wrote "${relativePath}" to connected folder (${activeFolderName}). Open VS Code reloads disk changes automatically!`,
    };
  } catch (err: any) {
    return {
      ok: false,
      message: err?.message || `Failed to write "${relativePath}" inside folder.`,
    };
  }
}

/**
 * Deterministically applies 1-based line edits from bottom to top so line indices never shift mid-patch.
 */
export function applyLineEditsToText(originalCode: string, edits: WorkspaceLineEdit[]): string {
  if (!Array.isArray(edits) || edits.length === 0) return originalCode;
  const lineEnding = originalCode.includes('\r\n') ? '\r\n' : '\n';
  const lines = originalCode === '' ? [] : originalCode.split(/\r?\n/);

  const sorted = [...edits].sort((a, b) => b.startLine - a.startLine);
  for (const edit of sorted) {
    const startIdx = Math.max(0, Math.floor(edit.startLine) - 1);
    const endLine = typeof edit.endLine === 'number' ? Math.max(edit.startLine, Math.floor(edit.endLine)) : Math.floor(edit.startLine);
    const deleteCount = startIdx >= lines.length ? 0 : Math.max(0, endLine - Math.floor(edit.startLine) + 1);
    const replacementLines = edit.newText === '' ? [] : edit.newText.split(/\r?\n/);
    while (lines.length < startIdx) {
      lines.push('');
    }
    lines.splice(startIdx, deleteCount, ...replacementLines);
  }
  return lines.join(lineEnding);
}

export async function applyLineEditsToWorkspaceFile(
  relativePath: string,
  edits: WorkspaceLineEdit[]
): Promise<{ ok: boolean; updatedCode?: string; message: string }> {
  const existing = await readWorkspaceFile(relativePath);
  const baseText = existing.ok && typeof existing.content === 'string' ? existing.content : '';
  const updatedCode = applyLineEditsToText(baseText, edits);
  const writeRes = await writeWorkspaceFile(relativePath, updatedCode);
  return {
    ok: writeRes.ok,
    updatedCode,
    message: writeRes.ok
      ? `Applied ${edits.length} line edit(s) to "${relativePath}" in ${activeFolderName}.`
      : writeRes.message,
  };
}

export async function deleteWorkspaceFile(relativePath: string): Promise<{ ok: boolean; message: string }> {
  if (!activeDirectoryHandle) {
    return { ok: false, message: 'No project folder connected.' };
  }
  try {
    const segments = relativePath
      .replace(/\\/g, '/')
      .split('/')
      .map((s) => s.trim())
      .filter((s) => s && s !== '.');
    if (segments.length === 0) return { ok: false, message: 'Invalid file path.' };
    let dir = activeDirectoryHandle;
    for (let i = 0; i < segments.length - 1; i++) {
      dir = await dir.getDirectoryHandle(segments[i], { create: false });
    }
    await dir.removeEntry(segments[segments.length - 1]);
    return { ok: true, message: `Deleted "${relativePath}" from ${activeFolderName}.` };
  } catch (err: any) {
    return { ok: false, message: err?.message || `Could not delete "${relativePath}".` };
  }
}

/**
 * Light TypeScript annotation stripper for browser sandbox execution of simple TS snippets.
 */
function stripBasicTypeScript(code: string): string {
  return code
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*export\s+(?:default\s+)?/gm, '')
    .replace(/:\s*(?:string|number|boolean|any|void|unknown|never|Record<[^>]+>|Array<[^>]+>|\w+\[\])(?=\s*[=,;)\n{])/g, '')
    .replace(/interface\s+\w+\s*\{[\s\S]*?\}\s*/g, '')
    .replace(/type\s+\w+\s*=[\s\S]*?;/g, '');
}

/**
 * Safely runs JavaScript / lightweight TypeScript / HTML tests inside an isolated sandboxed iframe
 * without ever using unsafe globals on the parent window.
 */
export async function runCodeInBrowserSandbox(
  code: string,
  language: string,
  testCode?: string
): Promise<SandboxRunResult> {
  const start = performance.now();
  const lang = (language || 'javascript').toLowerCase();

  if (
    !['javascript', 'js', 'typescript', 'ts', 'jsx', 'tsx', 'html', 'json'].includes(lang)
  ) {
    return {
      ok: false,
      logs: [],
      errors: [
        `In-browser sandbox executes JavaScript, TypeScript, JSON, and HTML directly. "${language}" requires a local runtime (run it in Desktop VS Code's integrated terminal).`,
      ],
      passed: 0,
      failed: 0,
      durationMs: Math.round(performance.now() - start),
    };
  }

  if (lang === 'json') {
    try {
      const parsed = JSON.parse(code);
      return {
        ok: true,
        logs: [`Valid JSON (${Array.isArray(parsed) ? `${parsed.length} items` : `${Object.keys(parsed || {}).length} keys`})`],
        errors: [],
        passed: 1,
        failed: 0,
        durationMs: Math.round(performance.now() - start),
      };
    } catch (err: any) {
      return {
        ok: false,
        logs: [],
        errors: [err?.message || 'Invalid JSON'],
        passed: 0,
        failed: 1,
        durationMs: Math.round(performance.now() - start),
      };
    }
  }

  const combinedScript =
    lang === 'html'
      ? (testCode || '')
      : `${lang === 'ts' || lang === 'tsx' || lang === 'typescript' ? stripBasicTypeScript(code) : code}\n${
          testCode ? `\n// --- Test Suite ---\n${stripBasicTypeScript(testCode)}` : ''
        }`;

  const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  return await new Promise<SandboxRunResult>((resolve) => {
    if (typeof document === 'undefined') {
      resolve({ ok: false, logs: [], errors: ['Sandbox unavailable outside browser.'], passed: 0, failed: 0, durationMs: 0 });
      return;
    }

    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.style.display = 'none';

    let settled = false;
    const finish = (res: SandboxRunResult) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('message', onMsg);
      if (iframe.parentNode) document.body.removeChild(iframe);
      resolve(res);
    };

    const timer = setTimeout(() => {
      finish({
        ok: false,
        logs: [],
        errors: ['Execution timed out after 2.5s.'],
        passed: 0,
        failed: 1,
        durationMs: 2500,
      });
    }, 2500);

    const onMsg = (ev: MessageEvent) => {
      if (ev.data?.__nexaSandboxId !== runId) return;
      clearTimeout(timer);
      finish({
        ok: ev.data.failed === 0 && ev.data.errors.length === 0,
        logs: ev.data.logs || [],
        errors: ev.data.errors || [],
        passed: ev.data.passed || 0,
        failed: ev.data.failed || 0,
        durationMs: Math.round(performance.now() - start),
      });
    };

    window.addEventListener('message', onMsg);

    const safeScriptPayload = JSON.stringify(combinedScript).replace(/<\//g, '<\\/');
    const htmlBody = lang === 'html' ? code : '';

    iframe.srcdoc = `<!DOCTYPE html><html><body>${htmlBody}<script>
      (function() {
        var logs = [], errors = [], passed = 0, failed = 0;
        var origLog = console.log, origErr = console.error, origWarn = console.warn;
        function fmt(args) {
          return Array.prototype.slice.call(args).map(function(a) {
            if (typeof a === 'object') { try { return JSON.stringify(a); } catch(e) { return String(a); } }
            return String(a);
          }).join(' ');
        }
        console.log = function() { logs.push(fmt(arguments)); };
        console.warn = function() { logs.push('[warn] ' + fmt(arguments)); };
        console.error = function() { errors.push(fmt(arguments)); };
        console.assert = function(cond) {
          var rest = Array.prototype.slice.call(arguments, 1);
          if (cond) { passed++; logs.push('PASS: ' + (fmt(rest) || 'assertion')); }
          else { failed++; errors.push('FAIL: ' + (fmt(rest) || 'assertion')); }
        };
        function assert(cond, msg) {
          if (cond) { passed++; logs.push('PASS: ' + (msg || 'assertion')); }
          else { failed++; errors.push('FAIL: ' + (msg || 'assertion failed')); throw new Error(msg || 'Assertion failed'); }
        }
        function test(name, fn) {
          try { fn(); passed++; logs.push('PASS: ' + name); }
          catch (e) { failed++; errors.push('FAIL (' + name + '): ' + (e && e.message ? e.message : String(e))); }
        }
        function expect(actual) {
          return {
            toBe: function(expected) {
              if (actual !== expected) throw new Error('Expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual));
            },
            toEqual: function(expected) {
              if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error('Expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual));
            },
            toBeTruthy: function() {
              if (!actual) throw new Error('Expected truthy value, got ' + JSON.stringify(actual));
            }
          };
        }
        try {
          var codeStr = ${safeScriptPayload};
          var fn = new Function('assert', 'test', 'expect', codeStr);
          fn(assert, test, expect);
        } catch (err) {
          errors.push(err && err.message ? err.message : String(err));
        }
        parent.postMessage({ __nexaSandboxId: ${JSON.stringify(runId)}, logs: logs, errors: errors, passed: passed, failed: failed }, '*');
      })();
    <\/script></body></html>`;

    document.body.appendChild(iframe);
  });
}
