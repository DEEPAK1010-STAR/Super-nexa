export type VSCodeLineEdit = {
  startLine: number;
  endLine?: number;
  newText: string;
  note?: string;
};

export type VSCodeCodeFile = {
  filename: string;
  language?: string;
  code: string;
};

export type VSCodeActionCardData = {
  kind: 'vscode';
  appName?: string;
  filename: string;
  language: string;
  code: string;
  files?: VSCodeCodeFile[];
  projectPath?: string;
  summary?: string;
  lineEdits?: VSCodeLineEdit[];
};

export type EmailActionCardData = {
  kind: 'email';
  to?: string;
  cc?: string;
  subject: string;
  body: string;
};

export type WhatsAppActionCardData = {
  kind: 'whatsapp';
  recipientName?: string;
  phone?: string;
  message?: string;
  mode: 'chat' | 'voice_call' | 'video_call' | 'open';
};

export type CallActionCardData = {
  kind: 'call';
  recipientName?: string;
  phone?: string;
  message?: string;
  callType: 'phone' | 'sms' | 'whatsapp_call' | 'meet' | 'facetime';
};

export type CameraRequestActionCardData = {
  kind: 'camera_request';
  reason: string;
  mood?: string;
};

export type NexaActionCard =
  | VSCodeActionCardData
  | EmailActionCardData
  | WhatsAppActionCardData
  | CallActionCardData
  | CameraRequestActionCardData;

export const NEXA_OPEN_CREATOR_CAMERA_EVENT = 'nexa:open-creator-camera';

export function dispatchOpenCreatorCamera(reason?: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NEXA_OPEN_CREATOR_CAMERA_EVENT, { detail: { reason } }));
  }
}

/**
 * Triggers a URI or external link via an anchor click (never calls window.open or window.alert).
 */
export function triggerAnchorUri(href: string, newTab = false): boolean {
  if (typeof document === 'undefined' || !href) return false;
  try {
    const a = document.createElement('a');
    a.href = href;
    if (newTab) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  } catch {
    return false;
  }
}

export function normalizePhoneDigits(phone?: string): string {
  if (!phone) return '';
  return phone.replace(/[^\d]/g, '');
}

export function normalizeTelTarget(phone?: string): string {
  if (!phone) return '';
  const trimmed = phone.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/[^\d]/g, '');
  return hasPlus ? `+${digits}` : digits;
}

export function buildMailtoUrl(data: {
  to?: string;
  cc?: string;
  subject?: string;
  body?: string;
}): string {
  const params = new URLSearchParams();
  if (data.cc?.trim()) params.set('cc', data.cc.trim());
  if (data.subject?.trim()) params.set('subject', data.subject.trim());
  if (data.body?.trim()) params.set('body', data.body.trim());
  const qs = params.toString();
  const recipient = encodeURIComponent((data.to || '').trim());
  return `mailto:${recipient}${qs ? `?${qs}` : ''}`;
}

export function buildGmailComposeUrl(data: {
  to?: string;
  cc?: string;
  subject?: string;
  body?: string;
}): string {
  const url = new URL('https://mail.google.com/mail/');
  url.searchParams.set('view', 'cm');
  url.searchParams.set('fs', '1');
  if (data.to?.trim()) url.searchParams.set('to', data.to.trim());
  if (data.cc?.trim()) url.searchParams.set('cc', data.cc.trim());
  if (data.subject?.trim()) url.searchParams.set('su', data.subject.trim());
  if (data.body?.trim()) url.searchParams.set('body', data.body.trim());
  return url.toString();
}

export function buildOutlookComposeUrl(data: {
  to?: string;
  subject?: string;
  body?: string;
}): string {
  const url = new URL('https://outlook.live.com/mail/0/deeplink/compose');
  if (data.to?.trim()) url.searchParams.set('to', data.to.trim());
  if (data.subject?.trim()) url.searchParams.set('subject', data.subject.trim());
  if (data.body?.trim()) url.searchParams.set('body', data.body.trim());
  return url.toString();
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/plain;charset=utf-8'): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}

const LANG_EXT_MAP: Record<string, string> = {
  typescript: 'ts',
  ts: 'ts',
  tsx: 'tsx',
  javascript: 'js',
  js: 'js',
  jsx: 'jsx',
  python: 'py',
  py: 'py',
  html: 'html',
  svg: 'svg',
  csv: 'csv',
  mermaid: 'mmd',
  css: 'css',
  scss: 'scss',
  json: 'json',
  java: 'java',
  cpp: 'cpp',
  'c++': 'cpp',
  c: 'c',
  csharp: 'cs',
  cs: 'cs',
  go: 'go',
  rust: 'rs',
  rs: 'rs',
  php: 'php',
  ruby: 'rb',
  rb: 'rb',
  sql: 'sql',
  bash: 'sh',
  sh: 'sh',
  shell: 'sh',
  powershell: 'ps1',
  yaml: 'yml',
  yml: 'yml',
  markdown: 'md',
  md: 'md',
  xml: 'xml',
  swift: 'swift',
  kotlin: 'kt',
  dart: 'dart',
  r: 'r',
  txt: 'txt',
};

export function inferFilenameFromCode(code: string, language?: string, fallbackIndex = 0, hint?: string): string {
  const cleanHint = (hint || '').trim();
  if (cleanHint) {
    const baseHint = cleanHint.replace(/[`*#:"']/g, '').trim();
    const fileMatch = baseHint.match(/([a-zA-Z0-9_\-./]+\.[a-zA-Z0-9]{1,8})/);
    if (fileMatch?.[1]) {
      return fileMatch[1].split('/').pop() || fileMatch[1];
    }
  }

  // Check first 5 lines for a comment containing a filename (e.g. // app.tsx, # main.py, <!-- index.html -->)
  const firstLines = (code || '').split(/\r?\n/).slice(0, 5);
  for (const line of firstLines) {
    const m = line.match(
      /(?:\/\/|#|\/\*|<!--)\s*(?:file(?:name)?\s*[:=]\s*)?([a-zA-Z0-9_\-./]+\.(?:tsx?|jsx?|py|html|svg|csv|mmd|css|scss|json|java|cpp|c|cs|go|rs|php|rb|sql|sh|yml|yaml|md|xml|swift|kt|dart|txt))\b/i
    );
    if (m?.[1]) {
      return m[1].split('/').pop() || m[1];
    }
  }

  const normalizedLang = (language || '').trim().toLowerCase();
  const ext = LANG_EXT_MAP[normalizedLang] || (normalizedLang && /^[a-z0-9]{1,6}$/.test(normalizedLang) && normalizedLang !== 'code' ? normalizedLang : 'txt');
  const defaultBase =
    ext === 'html' ? 'index' : ext === 'svg' ? 'diagram' : ext === 'csv' ? 'data' : ext === 'css' ? 'styles' : ext === 'py' ? 'main' : 'nexa_code';
  return fallbackIndex > 0 ? `${defaultBase}_${fallbackIndex + 1}.${ext}` : `${defaultBase}.${ext}`;
}

export function downloadCodeFiles(
  files: Array<{ filename: string; code: string }>
): string[] {
  if (typeof document === 'undefined' || !files || files.length === 0) return [];
  const usedNames = new Map<string, number>();
  const downloadedNames: string[] = [];

  files.forEach((file, idx) => {
    const rawName = (file.filename || 'nexa_code.txt').split('/').pop()?.trim() || 'nexa_code.txt';
    const count = usedNames.get(rawName) || 0;
    usedNames.set(rawName, count + 1);

    let finalName = rawName;
    if (count > 0) {
      const dotIdx = rawName.lastIndexOf('.');
      finalName =
        dotIdx > 0
          ? `${rawName.slice(0, dotIdx)}_${count + 1}${rawName.slice(dotIdx)}`
          : `${rawName}_${count + 1}`;
    }

    downloadedNames.push(finalName);
    const delay = idx === 0 ? 0 : idx * 140;
    if (delay === 0) {
      downloadTextFile(finalName, file.code || '', 'text/plain;charset=utf-8');
    } else {
      setTimeout(() => {
        downloadTextFile(finalName, file.code || '', 'text/plain;charset=utf-8');
      }, delay);
    }
  });

  return downloadedNames;
}

export function extractCodeFilesFromText(text: string): Array<{ filename: string; language: string; code: string }> {
  const results: Array<{ filename: string; language: string; code: string }> = [];
  if (!text) return results;

  const regex = /```([a-zA-Z0-9_+-]*)\r?\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(text)) !== null) {
    const lang = (match[1] || 'txt').trim().toLowerCase();
    if (lang === 'pdf') continue;
    const code = match[2].replace(/\n$/, '');
    if (!code.trim()) continue;

    // Look at the 2 lines right before the fence for a filename heading/label like "**app.py**" or "`index.html`"
    const prefix = text.slice(Math.max(0, match.index - 180), match.index);
    const lastLine = prefix.split(/\r?\n/).filter((l) => l.trim()).slice(-1)[0] || '';
    const filename = inferFilenameFromCode(code, lang, idx, lastLine);

    results.push({ filename, language: lang || 'code', code });
    idx += 1;
  }

  return results;
}

export function extractCodeFilesFromMessages(
  messages: Array<{ role: string; parts: Array<{ text?: string; actionCard?: NexaActionCard }> }>
): Array<{ filename: string; language: string; code: string }> {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.role !== 'assistant') continue;

    const collected: Array<{ filename: string; language: string; code: string }> = [];
    const seenCode = new Set<string>();

    for (const part of msg.parts || []) {
      if (part.actionCard?.kind === 'vscode') {
        const card = part.actionCard;
        if (Array.isArray(card.files) && card.files.length > 0) {
          for (const f of card.files) {
            if (f.code && !seenCode.has(f.code.trim())) {
              seenCode.add(f.code.trim());
              collected.push({
                filename: f.filename || card.filename || 'nexa_code.txt',
                language: f.language || card.language || 'code',
                code: f.code,
              });
            }
          }
        } else if (card.code && !seenCode.has(card.code.trim())) {
          seenCode.add(card.code.trim());
          collected.push({
            filename: card.filename || 'nexa_code.txt',
            language: card.language || 'code',
            code: card.code,
          });
        }
      }
      if (part.text) {
        const blocks = extractCodeFilesFromText(part.text);
        for (const blk of blocks) {
          if (!seenCode.has(blk.code.trim())) {
            seenCode.add(blk.code.trim());
            collected.push(blk);
          }
        }
      }
    }

    if (collected.length > 0) {
      return collected;
    }
  }
  return [];
}

export function formatAllCodeFilesForClipboard(
  files: Array<{ filename: string; language?: string; code: string }>
): string {
  return (files || [])
    .filter((f) => f.code !== undefined)
    .map((f) => {
      const name = f.filename || 'file.txt';
      return `/* ===== ${name} ===== */\n${f.code}`;
    })
    .join('\n\n');
}

export function buildCombinedHtmlPreview(
  files: Array<{ filename: string; language?: string; code: string }>
): string | null {
  if (!files || files.length === 0) return null;

  const htmlFile =
    files.find((f) => /(?:^|\/)index\.html?$/i.test(f.filename || '')) ||
    files.find(
      (f) =>
        /\.(?:html?|xhtml)$/i.test(f.filename || '') ||
        /^(?:html?|xhtml)$/i.test((f.language || '').trim()) ||
        /<!doctype\s+html|<html[\s>]/i.test(f.code || '')
    );

  if (!htmlFile || !htmlFile.code?.trim()) return null;

  const cssFiles = files.filter(
    (f) =>
      f !== htmlFile &&
      (/\.(?:css)$/i.test(f.filename || '') || /^(?:css)$/i.test((f.language || '').trim())) &&
      Boolean(f.code?.trim())
  );
  const jsFiles = files.filter(
    (f) =>
      f !== htmlFile &&
      (/\.(?:mjs|cjs|js)$/i.test(f.filename || '') ||
        /^(?:javascript|js)$/i.test((f.language || '').trim())) &&
      Boolean(f.code?.trim())
  );

  let html = htmlFile.code;

  // Strip external <link rel="stylesheet"> and <script src="..."> that reference sibling local files
  for (const css of cssFiles) {
    const base = (css.filename || '').split('/').pop()?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (base) {
      html = html.replace(
        new RegExp(`<link\\b[^>]*href=["'](?:\\.\\/)?(?:[^"']*\\/)?${base}["'][^>]*>`, 'gi'),
        ''
      );
    }
  }
  for (const js of jsFiles) {
    const base = (js.filename || '').split('/').pop()?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (base) {
      html = html.replace(
        new RegExp(`<script\\b[^>]*src=["'](?:\\.\\/)?(?:[^"']*\\/)?${base}["'][^>]*>\\s*<\\/script>`, 'gi'),
        ''
      );
    }
  }

  const combinedCss = cssFiles.map((f) => `/* ${f.filename} */\n${f.code}`).join('\n\n');
  const combinedJs = jsFiles
    .map((f) => `/* ${f.filename} */\n${(f.code || '').replace(/<\/script>/gi, '<\\/script>')}`)
    .join('\n\n');

  if (!/<html[\s>]/i.test(html) && !/<!doctype\s+html/i.test(html)) {
    html = `<!doctype html><html><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head><body>${html}</body></html>`;
  }

  if (combinedCss) {
    const styleBlock = `<style>\n${combinedCss}\n</style>`;
    if (/<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, `${styleBlock}\n</head>`);
    } else if (/<body[\s>]/i.test(html)) {
      html = html.replace(/<body([\s>])/i, `${styleBlock}\n<body$1`);
    } else {
      html = `${styleBlock}\n${html}`;
    }
  }

  if (combinedJs) {
    const scriptBlock = `<script>\n${combinedJs}\n</script>`;
    if (/<\/body>/i.test(html)) {
      html = html.replace(/<\/body>/i, `${scriptBlock}\n</body>`);
    } else {
      html = `${html}\n${scriptBlock}`;
    }
  }

  return html;
}

export function sanitizeSvgMarkup(rawSvg: string): string {
  const trimmed = (rawSvg || '').trim();
  const svgMatch = trimmed.match(/<svg[\s\S]*<\/svg>/i);
  let svg = svgMatch ? svgMatch[0] : trimmed;
  if (!/<svg\b/i.test(svg)) return '';

  svg = svg
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:href|xlink:href)\s*=\s*(?:"\s*(?:javascript|data:text\/html)[^"]*"|'\s*(?:javascript|data:text\/html)[^']*')/gi, '');

  if (!/xmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/i.test(svg)) {
    svg = svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return svg;
}

export function buildSvgPreviewHtml(svgCode: string): string | null {
  const cleanSvg = sanitizeSvgMarkup(svgCode);
  if (!cleanSvg) return null;
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      height: 100%;
      background: radial-gradient(circle at center, #111827 0%, #070a10 100%);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      overflow: auto;
    }
    svg {
      max-width: 100%;
      max-height: 100%;
      width: auto;
      height: auto;
      display: block;
      filter: drop-shadow(0 10px 28px rgba(0, 0, 0, 0.45));
    }
  </style>
</head>
<body>${cleanSvg}</body>
</html>`;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function escapeHtmlText(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildCsvOrJsonChartPreviewHtml(raw: string, kind: 'csv' | 'json'): string | null {
  const text = (raw || '').trim();
  if (!text) return null;

  let headers: string[] = [];
  let rows: string[][] = [];

  if (kind === 'json') {
    try {
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed) || parsed.length === 0 || typeof parsed[0] !== 'object' || parsed[0] === null) {
        return null;
      }
      headers = Array.from(
        new Set(parsed.flatMap((row) => (row && typeof row === 'object' ? Object.keys(row) : [])))
      ).slice(0, 12);
      if (headers.length < 2) return null;
      rows = parsed.slice(0, 60).map((row) => headers.map((h) => String(row?.[h] ?? '')));
    } catch {
      return null;
    }
  } else {
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return null;
    headers = parseCsvLine(lines[0]);
    if (headers.length < 2) return null;
    rows = lines.slice(1, 61).map(parseCsvLine);
  }

  // Find a numeric column to chart
  const numericColIndices = headers
    .map((_, colIdx) => {
      const numericHits = rows.filter((r) => {
        const val = (r[colIdx] || '').replace(/[,%$₹]/g, '').trim();
        return val !== '' && Number.isFinite(Number(val));
      }).length;
      return { colIdx, numericHits };
    })
    .filter((item) => item.numericHits >= Math.max(1, Math.floor(rows.length * 0.5)))
    .map((item) => item.colIdx);

  const valueColIdx = numericColIndices.find((idx) => idx > 0) ?? numericColIndices[0];
  const labelColIdx = headers.findIndex((_, idx) => idx !== valueColIdx);
  const effectiveLabelIdx = labelColIdx >= 0 ? labelColIdx : 0;

  const chartItems =
    valueColIdx !== undefined
      ? rows.slice(0, 14).map((r, i) => {
          const num = Number((r[valueColIdx] || '').replace(/[,%$₹]/g, '').trim());
          return {
            label: (r[effectiveLabelIdx] || `Row ${i + 1}`).slice(0, 18),
            value: Number.isFinite(num) ? num : 0,
          };
        })
      : [];

  const maxVal = chartItems.length > 0 ? Math.max(...chartItems.map((d) => Math.abs(d.value)), 1) : 1;
  const barWidth = 42;
  const gap = 16;
  const chartW = Math.max(480, chartItems.length * (barWidth + gap) + 70);
  const chartH = 220;
  const baselineY = 175;

  const barsSvg =
    chartItems.length > 0
      ? `<svg viewBox="0 0 ${chartW} ${chartH}" style="width:100%;height:auto;display:block;" xmlns="http://www.w3.org/2000/svg">
          <line x1="36" y1="20" x2="36" y2="${baselineY}" stroke="#334155" stroke-width="1"/>
          <line x1="36" y1="${baselineY}" x2="${chartW - 14}" y2="${baselineY}" stroke="#334155" stroke-width="1"/>
          ${chartItems
            .map((item, idx) => {
              const x = 50 + idx * (barWidth + gap);
              const h = Math.max(4, Math.round((Math.abs(item.value) / maxVal) * 135));
              const y = baselineY - h;
              return `<g>
                <rect x="${x}" y="${y}" width="${barWidth}" height="${h}" rx="6" fill="#38bdf8" fill-opacity="0.88" />
                <text x="${x + barWidth / 2}" y="${y - 6}" text-anchor="middle" fill="#cbd5e1" font-size="10" font-family="ui-monospace, monospace">${escapeHtmlText(String(item.value))}</text>
                <text x="${x + barWidth / 2}" y="${baselineY + 16}" text-anchor="middle" fill="#94a3b8" font-size="10" font-family="system-ui, sans-serif">${escapeHtmlText(item.label.slice(0, 8))}</text>
              </g>`;
            })
            .join('')}
        </svg>`
      : '';

  const tableHeaderHtml = headers.map((h) => `<th>${escapeHtmlText(h)}</th>`).join('');
  const tableRowsHtml = rows
    .map(
      (r) =>
        `<tr>${headers.map((_, idx) => `<td>${escapeHtmlText(r[idx] ?? '')}</td>`).join('')}</tr>`
    )
    .join('');

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 16px; background: #090d14; color: #e2e8f0; font-family: system-ui, -apple-system, sans-serif; }
    .card { background: #0f1623; border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; padding: 14px; margin-bottom: 14px; }
    .title { font-size: 12px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 10px; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; font-variant-numeric: tabular-nums; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid rgba(255,255,255,0.06); }
    th { color: #38bdf8; font-weight: 700; background: rgba(56,189,248,0.06); }
    tr:hover td { background: rgba(255,255,255,0.02); }
  </style>
</head>
<body>
  ${
    barsSvg
      ? `<div class="card">
          <div class="title">${escapeHtmlText(headers[valueColIdx!])} by ${escapeHtmlText(headers[effectiveLabelIdx])}</div>
          ${barsSvg}
        </div>`
      : ''
  }
  <div class="card table-wrap">
    <div class="title">Tabular Data (${rows.length} rows)</div>
    <table><thead><tr>${tableHeaderHtml}</tr></thead><tbody>${tableRowsHtml}</tbody></table>
  </div>
</body>
</html>`;
}

export function buildArtifactPreview(
  files: Array<{ filename: string; language?: string; code: string }>
): { html: string; kind: 'html' | 'svg' | 'chart'; svgMarkup?: string } | null {
  if (!files || files.length === 0) return null;

  const htmlPreview = buildCombinedHtmlPreview(files);
  if (htmlPreview) {
    return { html: htmlPreview, kind: 'html' };
  }

  const svgFile = files.find(
    (f) =>
      /\.svg$/i.test(f.filename || '') ||
      /^svg$/i.test((f.language || '').trim()) ||
      /<svg\b[^>]*>[\s\S]*<\/svg>/i.test(f.code || '')
  );
  if (svgFile) {
    const cleanSvg = sanitizeSvgMarkup(svgFile.code);
    const svgHtml = cleanSvg ? buildSvgPreviewHtml(cleanSvg) : null;
    if (svgHtml) {
      return { html: svgHtml, kind: 'svg', svgMarkup: cleanSvg };
    }
  }

  const csvFile = files.find(
    (f) => /\.csv$/i.test(f.filename || '') || /^csv$/i.test((f.language || '').trim())
  );
  if (csvFile) {
    const chartHtml = buildCsvOrJsonChartPreviewHtml(csvFile.code, 'csv');
    if (chartHtml) return { html: chartHtml, kind: 'chart' };
  }

  const jsonFile = files.find(
    (f) => /\.json$/i.test(f.filename || '') || /^json$/i.test((f.language || '').trim())
  );
  if (jsonFile) {
    const chartHtml = buildCsvOrJsonChartPreviewHtml(jsonFile.code, 'json');
    if (chartHtml) return { html: chartHtml, kind: 'chart' };
  }

  return null;
}

export async function downloadSvgAsPng(svgMarkup: string, filenameBase = 'nexa-vector'): Promise<void> {
  const cleanSvg = sanitizeSvgMarkup(svgMarkup);
  if (!cleanSvg) {
    throw new Error('No valid SVG markup to export.');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(cleanSvg, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  let width = 1024;
  let height = 1024;

  if (svgEl) {
    const viewBox = svgEl.getAttribute('viewBox');
    if (viewBox) {
      const parts = viewBox.trim().split(/[\s,]+/).map(Number);
      if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
        const aspect = parts[3] / parts[2];
        width = 1200;
        height = Math.max(240, Math.round(1200 * aspect));
      }
    }
  }

  const blob = new Blob([cleanSvg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not rasterize SVG in browser.'));
      image.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!pngBlob) throw new Error('PNG encoding failed.');

    const pngUrl = URL.createObjectURL(pngBlob);
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `${filenameBase.replace(/\.[^.]+$/, '')}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(pngUrl), 1500);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function buildEmlContent(data: {
  to?: string;
  cc?: string;
  subject?: string;
  body?: string;
}): string {
  return [
    `To: ${data.to || ''}`,
    data.cc ? `Cc: ${data.cc}` : null,
    `Subject: ${data.subject || ''}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    '',
    data.body || '',
  ]
    .filter((line) => line !== null)
    .join('\r\n');
}

export async function saveCodeFileWithPermission(
  filename: string,
  code: string
): Promise<{ ok: boolean; method: 'download'; message: string }> {
  const cleanName = (filename || '').trim() || 'script.ts';
  downloadTextFile(cleanName, code, 'text/plain;charset=utf-8');
  return {
    ok: true,
    method: 'download',
    message: `Downloaded "${cleanName}" directly to your computer.`,
  };
}

export function buildVSCodeUri(projectPath?: string): string {
  const cleanPath = (projectPath || '').trim().replace(/\\/g, '/');
  if (!cleanPath) return 'vscode:';
  const normalized = cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`;
  return `vscode://file${encodeURI(normalized)}`;
}

export function buildWhatsAppWebUrl(phone?: string, message?: string): string {
  const digits = normalizePhoneDigits(phone);
  const text = (message || '').trim();
  if (digits) {
    return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
  }
  return text
    ? `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`
    : 'https://web.whatsapp.com';
}

export function buildWhatsAppAppUri(phone?: string, message?: string): string {
  const digits = normalizePhoneDigits(phone);
  const text = (message || '').trim();
  const params = new URLSearchParams();
  if (digits) params.set('phone', digits);
  if (text) params.set('text', text);
  const qs = params.toString();
  return qs ? `whatsapp://send?${qs}` : 'whatsapp:';
}

export function buildTelUrl(phone?: string): string {
  const target = normalizeTelTarget(phone);
  return target ? `tel:${target}` : 'tel:';
}

export function buildSmsUrl(phone?: string, message?: string): string {
  const target = normalizeTelTarget(phone);
  const text = (message || '').trim();
  return `sms:${target}${text ? `?body=${encodeURIComponent(text)}` : ''}`;
}

export function isExplicitSonicArchitectRequest(input: string): boolean {
  const clean = (input || '').trim();
  if (!clean) return false;
  if (/\b(?:don'?t|do\s+not|never|not|without|stop|disable)\b[^.!?\n]*\bsonic\s*arch/i.test(clean)) {
    return false;
  }
  const hasSonicArchitectName = /\bsonic\s*arch[a-z]*\b/i.test(clean);
  if (!hasSonicArchitectName) return false;
  return /\b(?:create|compose|make|generate|produce|build|write|sing|open|launch|start|use)\b/i.test(clean);
}
