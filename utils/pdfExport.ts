import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { formatMathMarkdown } from './mathFormat';

export interface PdfExportOptions {
  content: string;
  title?: string;
  subtitle?: string;
  filename?: string;
}

export interface HtmlPdfExportOptions {
  html: string;
  title?: string;
  filename?: string;
}

export interface PdfExportResult {
  ok: boolean;
  filename: string;
  pageCount: number;
}

const DEFAULT_TITLE = 'SUPER NEXA | DOCUMENT';

// 760px CSS width maps to 178mm printable A4 width (~0.234mm/px, 16.5px ≈ 11pt crisp book text),
// staying safely above Chromium's 12px subpixel font hinting floor so 1x & 2.5x metrics never diverge.
const RENDER_WIDTH_PX = 760;
const CANVAS_SCALE = 2.5;

// Browser-native MathJax tex-svg-full bundle loader (zero CommonJS require() calls, zero external font files).
let mjInitPromise: Promise<any> | null = null;

async function ensureMathJax(): Promise<any> {
  if (typeof window === 'undefined') return null;
  const g = window as any;
  if (g.MathJax?.tex2svg) return g.MathJax;
  if (mjInitPromise) return mjInitPromise;

  mjInitPromise = (async () => {
    g.MathJax = {
      tex: {
        formatError: (_jax: unknown, err: Error) => {
          throw err;
        },
      },
      svg: { fontCache: 'none' },
      startup: { typeset: false },
    };
    // @ts-ignore - prebuilt browser webpack bundle without .d.ts
    await import('mathjax-full/es5/tex-svg-full.js');
    if (g.MathJax?.startup?.promise) {
      await g.MathJax.startup.promise;
    }
    return g.MathJax;
  })();

  return mjInitPromise;
}

/**
 * Strict guard: returns true ONLY when the user explicitly asks to download as PDF.
 */
export function isExplicitDownloadPdfRequest(text: string): boolean {
  const cleaned = (text || '').trim();
  if (!cleaned) return false;
  const hasPdf = /\bpdf\b/i.test(cleaned);
  const hasDownload = /\b(?:download|downloading|downloads|convert|export|save)\b/i.test(cleaned);
  if (!hasPdf || !hasDownload) return false;

  const hasNegation = /\b(?:don'?t|do\s+not|never|stop|cancel|no|not|without|mat)\s+(?:auto[- ]?)?(?:download|convert|export|save)\b/i.test(
    cleaned
  );
  if (hasNegation) return false;

  // Keep strict guard for general chat unless user says download OR converts HTML/file into PDF
  const hasStrictDownloadWord = /\b(?:download|downloading|downloads)\b/i.test(cleaned);
  const isHtmlConvert =
    /\b(?:html|htm|this\s+file|attached\s+file|file)\b/i.test(cleaned) &&
    /\b(?:convert|export|save|turn|make|into|to|as)\b/i.test(cleaned);
  return hasStrictDownloadWord || isHtmlConvert;
}

/**
 * Returns true when the user explicitly asks to convert/download HTML into PDF.
 */
export function isExplicitHtmlToPdfRequest(text: string): boolean {
  const cleaned = (text || '').trim();
  if (!cleaned) return false;
  const hasNegation = /\b(?:don'?t|do\s+not|never|stop|cancel|no|not|without|mat)\s+(?:auto[- ]?)?(?:download|convert|export|save)\b/i.test(
    cleaned
  );
  if (hasNegation) return false;

  const hasPdf = /\bpdf\b/i.test(cleaned);
  const hasHtml = /\b(?:html|htm|xhtml|web\s*page|webpage)\b|\.html?\b/i.test(cleaned);
  const hasAction = /\b(?:convert|converting|download|downloading|export|save|turn|make|change|into|to|as|banado|karo|karna|chahiye)\b/i.test(
    cleaned
  );
  return hasPdf && hasHtml && hasAction;
}

/**
 * Returns true when an HTML file is attached alongside a convert/download-as-PDF instruction.
 */
export function isPdfRequestWithHtmlAttachment(text: string): boolean {
  const cleaned = (text || '').trim();
  if (!cleaned) return false;
  const hasNegation = /\b(?:don'?t|do\s+not|never|stop|cancel|no|not|without|mat)\s+(?:auto[- ]?)?(?:download|convert|export|save)\b/i.test(
    cleaned
  );
  if (hasNegation) return false;
  const hasPdf = /\bpdf\b/i.test(cleaned);
  const hasAction = /\b(?:convert|converting|download|downloading|export|save|turn|make|change|into|to|as|banado|karo|karna|chahiye)\b/i.test(
    cleaned
  );
  return hasPdf && hasAction;
}

export function decodeBase64Utf8(base64Input: string): string {
  const cleaned = (base64Input || '').replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
  if (!cleaned) return '';
  try {
    const binaryStr = atob(cleaned);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    try {
      return decodeURIComponent(escape(atob(cleaned)));
    } catch {
      return '';
    }
  }
}

export function isHtmlAttachment(att: { name?: string; type?: string; data?: string }): boolean {
  const name = (att.name || '').trim().toLowerCase();
  const mime = (att.type || '').trim().toLowerCase();
  if (/\.(?:html?|xhtml)$/i.test(name)) return true;
  if (mime === 'text/html' || mime === 'application/xhtml+xml') return true;
  if (att.data && (!mime || mime === 'text/plain' || mime === 'application/octet-stream')) {
    const preview = decodeBase64Utf8(att.data.slice(0, 600)).trim().toLowerCase();
    if (/^(?:<!doctype\s+html|<html\b|<head\b|<body\b)/.test(preview)) return true;
  }
  return false;
}

export function isHtmlDocumentContent(raw: string): boolean {
  const text = (raw || '').trim();
  if (!text) return false;
  if (/^\s*(?:<!doctype\s+html\b|<html\b|<head\b|<body\b)/i.test(text)) {
    return true;
  }
  const tagMatches = text.match(/<\/(?:div|table|section|article|header|footer|main|style|h[1-6]|p|ul|ol|form|body|html)\s*>/gi);
  return Boolean(tagMatches && tagMatches.length >= 2 && /<(?:div|table|section|article|style|h[1-6]|p|ul|ol|html|body)\b/i.test(text));
}

const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  n: 'ⁿ',
  i: 'ⁱ',
};

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '=': '₌',
  '(': '₍',
  ')': '₎',
  a: 'ₐ',
  e: 'ₑ',
  h: 'ₕ',
  i: 'ᵢ',
  j: 'ⱼ',
  k: 'ₖ',
  l: 'ₗ',
  m: 'ₘ',
  n: 'ₙ',
  o: 'ₒ',
  p: 'ₚ',
  r: 'ᵣ',
  s: 'ₛ',
  t: 'ₜ',
  u: 'ᵤ',
  v: 'ᵥ',
  x: 'ₓ',
};

function readBalancedGroup(src: string, startIdx: number): { content: string; nextIdx: number } | null {
  if (src[startIdx] !== '{') return null;
  let depth = 0;
  let i = startIdx;
  while (i < src.length) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) {
        return { content: src.slice(startIdx + 1, i), nextIdx: i + 1 };
      }
    }
    i++;
  }
  return { content: src.slice(startIdx + 1), nextIdx: src.length };
}

function toSuperUnicode(raw: string): string {
  const mapped = Array.from(raw).map((c) => SUPERSCRIPT_MAP[c]);
  if (mapped.every(Boolean)) return mapped.join('');
  return `^(${raw})`;
}

function toSubUnicode(raw: string): string {
  const mapped = Array.from(raw).map((c) => SUBSCRIPT_MAP[c]);
  if (mapped.every(Boolean)) return mapped.join('');
  return `_${raw}`;
}

/**
 * Brace-aware LaTeX -> rich Unicode math converter used as fallback when an unknown TeX macro appears.
 */
export function latexToRichUnicode(expr: string): string {
  if (!expr) return '';
  let s = expr;

  let guard = 0;
  while (/\\(?:d|t)?frac\s*\{/.test(s) && guard < 12) {
    guard++;
    const match = /\\(?:d|t)?frac\s*\{/.exec(s);
    if (!match) break;
    const firstStart = match.index + match[0].length - 1;
    const numGroup = readBalancedGroup(s, firstStart);
    if (!numGroup) break;
    let denStart = numGroup.nextIdx;
    while (denStart < s.length && /\s/.test(s[denStart])) denStart++;
    const denGroup = readBalancedGroup(s, denStart);
    if (!denGroup) break;
    const num = latexToRichUnicode(numGroup.content);
    const den = latexToRichUnicode(denGroup.content);
    const needsParensNum = /[+\-\s]/.test(num) && !/^\(.*\)$/.test(num);
    const needsParensDen = /[+\-\s]/.test(den) && !/^\(.*\)$/.test(den);
    const rep = `${needsParensNum ? `(${num})` : num}/${needsParensDen ? `(${den})` : den}`;
    s = s.slice(0, match.index) + rep + s.slice(denGroup.nextIdx);
  }

  guard = 0;
  while (/\\sqrt(?:\[[^\]]+\])?\s*\{/.test(s) && guard < 12) {
    guard++;
    const match = /\\sqrt(?:\[([^\]]+)\])?\s*\{/.exec(s);
    if (!match) break;
    const groupStart = match.index + match[0].length - 1;
    const bodyGroup = readBalancedGroup(s, groupStart);
    if (!bodyGroup) break;
    const rootIdx = match[1] ? toSuperUnicode(match[1].trim()) : '';
    const inner = latexToRichUnicode(bodyGroup.content);
    s = s.slice(0, match.index) + `${rootIdx}√(${inner})` + s.slice(bodyGroup.nextIdx);
  }

  guard = 0;
  while (/\\binom\s*\{/.test(s) && guard < 8) {
    guard++;
    const match = /\\binom\s*\{/.exec(s);
    if (!match) break;
    const g1 = readBalancedGroup(s, match.index + match[0].length - 1);
    if (!g1) break;
    let g2Start = g1.nextIdx;
    while (g2Start < s.length && /\s/.test(s[g2Start])) g2Start++;
    const g2 = readBalancedGroup(s, g2Start);
    if (!g2) break;
    s = s.slice(0, match.index) + `C(${latexToRichUnicode(g1.content)}, ${latexToRichUnicode(g2.content)})` + s.slice(g2.nextIdx);
  }

  const symbolReplacements: Array<[RegExp, string]> = [
    [/\\left\s*([(|[\]{}.])/g, '$1'],
    [/\\right\s*([)|[\]{}.])/g, '$1'],
    [/\\left\s*\\\{/g, '{'],
    [/\\right\s*\\\}/g, '}'],
    [/\\left\s*\\\|/g, '‖'],
    [/\\right\s*\\\|/g, '‖'],
    [/\\mathbb\{R\}/g, 'ℝ'],
    [/\\mathbb\{N\}/g, 'ℕ'],
    [/\\mathbb\{Z\}/g, 'ℤ'],
    [/\\mathbb\{Q\}/g, 'ℚ'],
    [/\\mathbb\{C\}/g, 'ℂ'],
    [/\\(?:text|mathrm|mathbf|mathit|mathsf|boldsymbol|operatorname)\{([^}]*)\}/g, '$1'],
    [/\\vec\{([^}]*)\}/g, '$1⃗'],
    [/\\hat\{([^}]*)\}/g, '$1̂'],
    [/\\bar\{([^}]*)\}/g, '$1̄'],
    [/\\overline\{([^}]*)\}/g, '$1̄'],
    [/\\iint/g, '∬'],
    [/\\iiint/g, '∭'],
    [/\\oint/g, '∮'],
    [/\\int/g, '∫'],
    [/\\sum/g, '∑'],
    [/\\prod/g, '∏'],
    [/\\partial/g, '∂'],
    [/\\nabla/g, '∇'],
    [/\\infty/g, '∞'],
    [/\\times/g, '×'],
    [/\\cdot/g, '·'],
    [/\\div/g, '÷'],
    [/\\pm/g, '±'],
    [/\\mp/g, '∓'],
    [/\\leq|\\le\b/g, '≤'],
    [/\\geq|\\ge\b/g, '≥'],
    [/\\neq|\\ne\b/g, '≠'],
    [/\\approx/g, '≈'],
    [/\\equiv/g, '≡'],
    [/\\propto/g, '∝'],
    [/\\sim/g, '~'],
    [/\\in\b/g, '∈'],
    [/\\notin\b/g, '∉'],
    [/\\subseteq/g, '⊆'],
    [/\\subset/g, '⊂'],
    [/\\supseteq/g, '⊇'],
    [/\\supset/g, '⊃'],
    [/\\cup/g, '∪'],
    [/\\cap/g, '∩'],
    [/\\emptyset|\\varnothing/g, '∅'],
    [/\\forall/g, '∀'],
    [/\\exists/g, '∃'],
    [/\\neg|\\lnot/g, '¬'],
    [/\\land|\\wedge/g, '∧'],
    [/\\lor|\\vee/g, '∨'],
    [/\\therefore/g, '∴'],
    [/\\because/g, '∵'],
    [/\\angle/g, '∠'],
    [/\\perp/g, '⊥'],
    [/\\parallel/g, '∥'],
    [/\\triangle/g, '△'],
    [/\\degree|\^\\circ/g, '°'],
    [/\\circ/g, '∘'],
    [/\\implies|\\Longrightarrow/g, '⟹'],
    [/\\iff|\\Longleftrightarrow/g, '⟺'],
    [/\\Rightarrow/g, '⇒'],
    [/\\Leftarrow/g, '⇐'],
    [/\\Leftrightarrow/g, '⇔'],
    [/\\rightarrow|\\to\b/g, '→'],
    [/\\leftarrow|\\gets\b/g, '←'],
    [/\\leftrightarrow/g, '↔'],
    [/\\mapsto/g, '↦'],
    [/\\alpha/g, 'α'],
    [/\\beta/g, 'β'],
    [/\\gamma/g, 'γ'],
    [/\\delta/g, 'δ'],
    [/\\varepsilon|\\epsilon/g, 'ε'],
    [/\\zeta/g, 'ζ'],
    [/\\eta/g, 'η'],
    [/\\theta|\\vartheta/g, 'θ'],
    [/\\iota/g, 'ι'],
    [/\\kappa/g, 'κ'],
    [/\\lambda/g, 'λ'],
    [/\\mu/g, 'μ'],
    [/\\nu/g, 'ν'],
    [/\\xi/g, 'ξ'],
    [/\\pi|\\varpi/g, 'π'],
    [/\\rho|\\varrho/g, 'ρ'],
    [/\\sigma|\\varsigma/g, 'σ'],
    [/\\tau/g, 'τ'],
    [/\\upsilon/g, 'υ'],
    [/\\phi|\\varphi/g, 'φ'],
    [/\\chi/g, 'χ'],
    [/\\psi/g, 'ψ'],
    [/\\omega/g, 'ω'],
    [/\\Gamma/g, 'Γ'],
    [/\\Delta/g, 'Δ'],
    [/\\Theta/g, 'Θ'],
    [/\\Lambda/g, 'Λ'],
    [/\\Xi/g, 'Ξ'],
    [/\\Pi/g, 'Π'],
    [/\\Sigma/g, 'Σ'],
    [/\\Upsilon/g, 'Υ'],
    [/\\Phi/g, 'Φ'],
    [/\\Psi/g, 'Ψ'],
    [/\\Omega/g, 'Ω'],
    [/\\qed|\\square|\\blacksquare/g, '□'],
    [/\\cdots|\\ldots|\\dots/g, '…'],
    [/\\[,;:!]/g, ' '],
    [/\\quad|\\qquad/g, '  '],
    [/\\\\/g, '\n'],
  ];

  for (const [pat, rep] of symbolReplacements) {
    s = s.replace(pat, rep);
  }

  s = s.replace(/\^\{([^}]+)\}/g, (_m, g) => toSuperUnicode(g.trim()));
  s = s.replace(/\^([0-9ni+\-])/g, (_m, c) => SUPERSCRIPT_MAP[c] || `^${c}`);
  s = s.replace(/_\{([^}]+)\}/g, (_m, g) => toSubUnicode(g.trim()));
  s = s.replace(/_([0-9aehijklmnoprstuvx+\-])/g, (_m, c) => SUBSCRIPT_MAP[c] || `_${c}`);

  s = s.replace(/\\([a-zA-Z]+)/g, '$1');
  s = s.replace(/[{}]/g, '');
  return s.replace(/[ \t]+/g, ' ').trim();
}

const UNIVERSAL_SANS_FONT =
  'system-ui, -apple-system, "Segoe UI", "Noto Sans", "Noto Sans Devanagari", "Nirmala UI", "Kohinoor Devanagari", Mangal, "Noto Sans Bengali", "Noto Sans Tamil", "Noto Sans Telugu", "Noto Sans Gujarati", "Noto Sans Kannada", "Noto Sans Malayalam", "Noto Sans Gurmukhi", "Noto Sans Oriya", "Noto Sans Arabic", "Noto Naskh Arabic", "Geeza Pro", "Noto Sans Hebrew", "Noto Sans Thai", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", "Noto Sans JP", "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans KR", "Malgun Gothic", "DejaVu Sans", "Liberation Sans", "Segoe UI Symbol", "Noto Color Emoji", sans-serif';

const UNIVERSAL_MONO_FONT =
  '"JetBrains Mono", "Courier New", Consolas, "Liberation Mono", "Noto Sans Mono", "Noto Sans", "Noto Sans Devanagari", "Noto Sans Arabic", "Noto Sans SC", monospace';

const loadedFontScriptIds = new Set<string>();
const pendingFontLoads = new Map<string, Promise<void>>();

const SCRIPT_FONT_CONFIGS: Array<{
  id: string;
  regex: RegExp;
  pair: [string, string];
  family: string;
  googleHref: string;
}> = [
  {
    id: 'devanagari',
    regex: /[\u0900-\u097F\uA8E0-\uA8FF]/,
    pair: ['क', 'म'],
    family: '"Noto Sans Devanagari"',
    googleHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;700&display=swap',
  },
  {
    id: 'bengali',
    regex: /[\u0980-\u09FF]/,
    pair: ['ক', 'ম'],
    family: '"Noto Sans Bengali"',
    googleHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali:wght@400;700&display=swap',
  },
  {
    id: 'gurmukhi',
    regex: /[\u0A00-\u0A7F]/,
    pair: ['ਕ', 'ਮ'],
    family: '"Noto Sans Gurmukhi"',
    googleHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Gurmukhi:wght@400;700&display=swap',
  },
  {
    id: 'gujarati',
    regex: /[\u0A80-\u0AFF]/,
    pair: ['ક', 'મ'],
    family: '"Noto Sans Gujarati"',
    googleHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Gujarati:wght@400;700&display=swap',
  },
  {
    id: 'oriya',
    regex: /[\u0B00-\u0B7F]/,
    pair: ['କ', 'ମ'],
    family: '"Noto Sans Oriya"',
    googleHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Oriya:wght@400;700&display=swap',
  },
  {
    id: 'tamil',
    regex: /[\u0B80-\u0BFF]/,
    pair: ['க', 'ம'],
    family: '"Noto Sans Tamil"',
    googleHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Tamil:wght@400;700&display=swap',
  },
  {
    id: 'telugu',
    regex: /[\u0C00-\u0C7F]/,
    pair: ['క', 'మ'],
    family: '"Noto Sans Telugu"',
    googleHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Telugu:wght@400;700&display=swap',
  },
  {
    id: 'kannada',
    regex: /[\u0C80-\u0CFF]/,
    pair: ['ಕ', 'ಮ'],
    family: '"Noto Sans Kannada"',
    googleHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Kannada:wght@400;700&display=swap',
  },
  {
    id: 'malayalam',
    regex: /[\u0D00-\u0D7F]/,
    pair: ['ക', 'മ'],
    family: '"Noto Sans Malayalam"',
    googleHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Malayalam:wght@400;700&display=swap',
  },
  {
    id: 'arabic',
    regex: /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/,
    pair: ['ب', 'س'],
    family: '"Noto Sans Arabic"',
    googleHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;700&display=swap',
  },
  {
    id: 'hebrew',
    regex: /[\u0590-\u05FF]/,
    pair: ['א', 'מ'],
    family: '"Noto Sans Hebrew"',
    googleHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Hebrew:wght@400;700&display=swap',
  },
  {
    id: 'thai',
    regex: /[\u0E00-\u0E7F]/,
    pair: ['ก', 'ม'],
    family: '"Noto Sans Thai"',
    googleHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;700&display=swap',
  },
  {
    id: 'cjk_jp',
    regex: /[\u3040-\u30FF\u31F0-\u31FF]/,
    pair: ['あ', 'の'],
    family: '"Noto Sans JP"',
    googleHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;700&display=swap',
  },
  {
    id: 'cjk_kr',
    regex: /[\uAC00-\uD7AF\u1100-\u11FF]/,
    pair: ['가', '마'],
    family: '"Noto Sans KR"',
    googleHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;700&display=swap',
  },
  {
    id: 'cjk_sc',
    regex: /[\u4E00-\u9FFF]/,
    pair: ['中', '文'],
    family: '"Noto Sans SC"',
    googleHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;700&display=swap',
  },
];

function systemFontRendersPair(pair: [string, string]): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 36;
    const ctx = c.getContext('2d');
    if (!ctx) return false;
    ctx.font = `20px ${UNIVERSAL_SANS_FONT}`;
    ctx.clearRect(0, 0, 48, 36);
    ctx.fillText(pair[0], 6, 26);
    const dataA = ctx.getImageData(0, 0, 48, 36).data;

    ctx.clearRect(0, 0, 48, 36);
    ctx.fillText(pair[1], 6, 26);
    const dataB = ctx.getImageData(0, 0, 48, 36).data;

    let alphaA = 0;
    let alphaB = 0;
    let diffPixels = 0;
    for (let i = 3; i < dataA.length; i += 4) {
      if (dataA[i] > 20) alphaA++;
      if (dataB[i] > 20) alphaB++;
      if (Math.abs(dataA[i] - dataB[i]) > 20) diffPixels++;
    }
    // Missing script glyphs render identical .notdef tofu boxes (diffPixels ≈ 0) or blank (alpha ≈ 0).
    return alphaA > 8 && alphaB > 8 && diffPixels > 12;
  } catch {
    return false;
  }
}

async function ensureFontsForText(text: string): Promise<void> {
  if (typeof document === 'undefined' || !text) return;
  const tasks: Promise<void>[] = [];

  for (const cfg of SCRIPT_FONT_CONFIGS) {
    if (!cfg.regex.test(text) || loadedFontScriptIds.has(cfg.id)) continue;
    if (systemFontRendersPair(cfg.pair)) {
      loadedFontScriptIds.add(cfg.id);
      continue;
    }

    const existingPromise = pendingFontLoads.get(cfg.id);
    if (existingPromise) {
      tasks.push(existingPromise);
      continue;
    }

    const p = new Promise<void>((resolve) => {
      const linkId = `nexa-pdf-font-${cfg.id}`;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        loadedFontScriptIds.add(cfg.id);
        resolve();
      };
      const timer = setTimeout(finish, 2200);

      if (!document.getElementById(linkId)) {
        const link = document.createElement('link');
        link.id = linkId;
        link.rel = 'stylesheet';
        link.href = cfg.googleHref;
        link.onload = async () => {
          try {
            if (document.fonts?.load) {
              await Promise.race([
                Promise.all([
                  document.fonts.load(`400 14px ${cfg.family}`, cfg.pair[0]),
                  document.fonts.load(`700 14px ${cfg.family}`, cfg.pair[0]),
                ]),
                new Promise((r) => setTimeout(r, 1500)),
              ]);
            }
          } catch {
            // ignore
          }
          clearTimeout(timer);
          finish();
        };
        link.onerror = () => {
          clearTimeout(timer);
          finish();
        };
        document.head.appendChild(link);
      } else {
        Promise.race([document.fonts?.ready || Promise.resolve(), new Promise((r) => setTimeout(r, 1200))]).then(() => {
          clearTimeout(timer);
          finish();
        });
      }
    });

    pendingFontLoads.set(cfg.id, p);
    tasks.push(p);
  }

  if (tasks.length > 0) {
    await Promise.all(tasks);
  }
}

function segmentGraphemes(text: string): string[] {
  if (!text) return [];
  const IntlAny = Intl as any;
  if (typeof IntlAny?.Segmenter === 'function') {
    const seg = new IntlAny.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(seg.segment(text), (s: any) => s.segment);
  }
  return Array.from(text);
}

function containsRtlChars(text: string): boolean {
  return /[\u0590-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

function isRtlDominantLine(text: string): boolean {
  const rtlMatches = text.match(/[\u0590-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g);
  if (!rtlMatches || rtlMatches.length === 0) return false;
  const ltrMatches = text.match(/[A-Za-z\u00C0-\u024F\u0400-\u04FF\u0900-\u0DFF\u4E00-\u9FFF]/g);
  const firstStrong = text.match(/[A-Za-z\u00C0-\u024F\u0400-\u04FF\u0590-\u08FF\u0900-\u0DFF\u4E00-\u9FFF\uFB50-\uFDFF\uFE70-\uFEFF]/);
  if (firstStrong && containsRtlChars(firstStrong[0])) return true;
  return rtlMatches.length >= (ltrMatches?.length || 0);
}

/**
 * Repairs control characters caused when LLM tool JSON strings accidentally drop a backslash
 * in LaTeX commands (\frac -> \f + rac, \times -> \t + imes, \beta -> \b + eta, \right -> \r + ight)
 * or double-escape newlines (\\n), while leaving code blocks and inline code completely untouched.
 */
export function repairBrokenLatexControlChars(raw: string): string {
  if (!raw) return '';
  const segments = raw.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
  return segments
    .map((seg, idx) => {
      if (idx % 2 === 1) return seg;
      let out = seg
        .replace(/\r\n/g, '\n')
        .replace(/[\u200B\uFEFF\u00AD]/g, '')
        .replace(/[\u00A0\u202F]/g, ' ')
        .replace(/\r(?=(?:ight|ho|angle|ceil|floor|brace))/g, '\\r')
        .replace(/\r/g, '\n')
        .replace(/\f(?=[a-zA-Z])/g, '\\f')
        .replace(/\x08(?=[a-zA-Z])/g, '\\b');

      // Only recover \t -> \\t inside math delimiters so tabbed English words ("\tto", "\tan") are never corrupted
      if (out.includes('\t')) {
        const mathParts = out.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);
        out = mathParts
          .map((mp, mIdx) => {
            if (mIdx % 2 === 1) {
              return mp.replace(/\t(?=(?:ext|heta|imes|au|o\b|riangle|an\b|anh|op\b|ilde|frac|herefore))/g, '\\t');
            }
            return mp.replace(/\t/g, '  ');
          })
          .join('');
      }

      // Convert literal "\n" sequences emitted by voice/live tool calls into real newlines,
      // preserving actual LaTeX commands starting with \n (\neq, \nabla, \nu, \not, \notin, \natural, \newline, etc.)
      if (/\\n/.test(out)) {
        out = out.replace(
          /\\n(?!(?:eq\b|e\b|abla\b|u\b|ot\b|otin\b|atural\b|ewline\b|mid\b|parallel\b|i\b|subset|supset|less|gtr|leq|geq|sim|approx|cong|equiv|vdash|models|exists|prec|succ|triangle|orm\b))/g,
          '\n'
        );
      }

      // Decode common HTML entities / breaks if present outside code
      out = out
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&mdash;/gi, '—')
        .replace(/&ndash;/gi, '–')
        .replace(/&hellip;/gi, '…');
      return out;
    })
    .join('');
}

/**
 * Auto-wraps unmistakable bare LaTeX commands outside $...$ so symbols & fractions always render cleanly.
 */
function autoWrapBareLatex(line: string): string {
  if (!line || !line.includes('\\')) return line;
  const parts = line.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|`[^`\n]+`)/g);
  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) return part;
      let out = part;
      out = out.replace(
        /(\\(?:d|t)?frac\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}|\\sqrt(?:\[[^\]]+\])?\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}|\\binom\{[^{}]*\}\{[^{}]*\})/g,
        (m) => `$${m}$`
      );
      const innerParts = out.split(/(\$[^$\n]+?\$|`[^`\n]+`)/g);
      return innerParts
        .map((sub, sIdx) => {
          if (sIdx % 2 === 1) return sub;
          return sub.replace(
            /(\\(?:alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|vartheta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|upsilon|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Upsilon|Phi|Psi|Omega|infty|leq|le|geq|ge|neq|ne|approx|equiv|propto|pm|mp|times|div|cdot|partial|nabla|implies|iff|Rightarrow|Leftarrow|Leftrightarrow|rightarrow|leftarrow|to|forall|exists|in|notin|subseteq|subset|supseteq|supset|cup|cap|emptyset|varnothing|therefore|because|angle|perp|parallel|triangle|square|blacksquare|qed|mathbb\{[RNZQC]\}))/g,
            (m) => `$${m}$`
          );
        })
        .join('');
    })
    .join('');
}

/**
 * Plain WinAnsi cleaner for pure unstyled Latin vector Helvetica lines.
 */
function cleanWinAnsiText(raw: string): string {
  if (!raw) return '';
  const text = raw
    .replace(/[\u200B\uFEFF\u00AD]/g, '')
    .replace(/[\u00A0\u202F]/g, ' ')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1 ($2)')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/[•●◦▪▸►]/g, '-')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[…]/g, '...')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '');
  return text.replace(/[ \t]+\n/g, '\n').trim();
}

function hasLatexSyntax(text: string): boolean {
  return (
    /\$\$[\s\S]+?\$\$/.test(text) ||
    /(?<!\\)\$[^$\n]+(?<!\\)\$/.test(text) ||
    /\\(?:frac|dfrac|tfrac|sqrt|int|iint|iiint|oint|sum|prod|lim|alpha|beta|gamma|delta|epsilon|varepsilon|theta|lambda|mu|nu|pi|rho|sigma|phi|psi|omega|Gamma|Delta|Theta|Lambda|Sigma|Omega|infty|leq|le|geq|ge|neq|ne|approx|equiv|pm|mp|times|div|cdot|partial|nabla|rightarrow|to|leftarrow|Rightarrow|implies|iff|forall|exists|in|notin|subset|subseteq|cup|cap|binom|vec|hat|bar|overline|mathbb|mathcal|text|begin)\b/.test(
      text
    )
  );
}

function hasMarkdownInlineFormatting(text: string): boolean {
  return /\*\*[^\s*][^*\n]*\*\*|__[^\s_][^_\n]*__|(?<!\*)\*[^\s*][^*\n]*[^\s*]\*(?!\*)|`[^`\n]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\)/.test(
    text
  );
}

function hasNonWinAnsiChars(text: string): boolean {
  return /[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/.test(text);
}

function needsRichRenderer(text: string): boolean {
  return hasLatexSyntax(text) || hasNonWinAnsiChars(text) || containsRtlChars(text) || hasMarkdownInlineFormatting(text);
}

interface MathSvgAsset {
  img: HTMLImageElement;
  widthEx: number;
  heightEx: number;
  verticalAlignEx: number;
}

const mathSvgCache = new Map<string, Promise<MathSvgAsset | null>>();

function parseExDimension(raw?: string | null): number {
  if (!raw) return 0;
  const m = raw.match(/(-?\d+(?:\.\d+)?)\s*ex/i);
  if (m) return parseFloat(m[1]);
  const num = parseFloat(raw);
  return Number.isFinite(num) ? num : 0;
}

function sanitizeTexForMathJax(expr: string): string {
  return (expr || '')
    .replace(/\r\n/g, '\n')
    .replace(/\\qed\b/g, '\\square')
    .trim();
}

function loadSvgAsset(tex: string, display: boolean, color: string): Promise<MathSvgAsset | null> {
  const cleanTex = sanitizeTexForMathJax(tex);
  if (!cleanTex) return Promise.resolve(null);
  const key = `${display ? 'D' : 'I'}::${color}::${cleanTex}`;
  const existing = mathSvgCache.get(key);
  if (existing) return existing;

  const task = (async (): Promise<MathSvgAsset | null> => {
    try {
      const mj = await ensureMathJax();
      if (!mj?.tex2svg) return null;
      const container = mj.tex2svg(cleanTex, { display });
      const inner = container?.outerHTML || container?.innerHTML || '';
      if (!inner || !inner.includes('<svg')) {
        return null;
      }

      // Extract SVG tag only
      const svgMatch = inner.match(/<svg[\s\S]*<\/svg>/i);
      if (!svgMatch) return null;
      let svgMarkup = svgMatch[0];

      // Check if MathJax produced a red error node
      if (svgMarkup.includes('data-mjx-error')) {
        return null;
      }

      const widthMatch = svgMarkup.match(/\bwidth="([^"]+)"/i);
      const heightMatch = svgMarkup.match(/\bheight="([^"]+)"/i);
      const valignMatch = svgMarkup.match(/vertical-align:\s*([^;"]+)/i);

      const widthEx = Math.max(0.4, parseExDimension(widthMatch?.[1]) || 1.2);
      const heightEx = Math.max(0.6, parseExDimension(heightMatch?.[1]) || 1.4);
      const verticalAlignEx = parseExDimension(valignMatch?.[1]);

      // Convert currentColor & CSS variables to explicit hex color and explicit px dimensions for clean Canvas2D drawImage
      const pxPerEx = 8.4; // crisp logical unit scaling
      const svgW = Math.max(4, Math.ceil(widthEx * pxPerEx));
      const svgH = Math.max(4, Math.ceil(heightEx * pxPerEx));

      svgMarkup = svgMarkup
        .replace(/\bcurrentColor\b/g, color)
        .replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
          const cleanedAttrs = attrs
            .replace(/\swidth="[^"]*"/i, '')
            .replace(/\sheight="[^"]*"/i, '')
            .replace(/\sstyle="[^"]*"/i, '');
          const hasXmlns = /xmlns=/.test(cleanedAttrs);
          return `<svg${hasXmlns ? '' : ' xmlns="http://www.w3.org/2000/svg"'}${cleanedAttrs} width="${svgW}" height="${svgH}" style="color:${color};">`;
        });

      const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
      const img = await new Promise<HTMLImageElement | null>((resolve) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = dataUrl;
      });

      if (!img) return null;
      return { img, widthEx, heightEx, verticalAlignEx };
    } catch {
      return null;
    }
  })();

  mathSvgCache.set(key, task);
  return task;
}

/**
 * Pure Canvas2D Unicode fallback renderer so math symbols never disappear even if an expression fails SVG conversion.
 */
function renderUnicodeFallbackToDataUrl(
  rawText: string,
  widthPx: number,
  fontSizePx: number,
  bold: boolean,
  bgColor: string,
  textColor: string,
  paddingX: number,
  paddingY: number
): { dataUrl: string; widthPx: number; heightPx: number } {
  const normalized = latexToRichUnicode(
    rawText
      .replace(/\$\$([\s\S]*?)\$\$/g, (_m, e) => latexToRichUnicode(e))
      .replace(/\$([^$\n]+?)\$/g, (_m, e) => latexToRichUnicode(e))
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/`([^`\n]+)`/g, '$1')
  );

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d')!;
  const fontSpec = `${bold ? 'bold ' : ''}${fontSizePx}px ${UNIVERSAL_SANS_FONT}`;
  mCtx.font = fontSpec;
  const lineIsRtl = isRtlDominantLine(normalized);

  const maxTextW = Math.max(40, widthPx - paddingX * 2);
  const lines: string[] = [];
  for (const rawLine of (normalized || ' ').split('\n')) {
    const tokens = rawLine.split(/(\s+)/);
    let current = '';
    for (const tok of tokens) {
      if (!tok) continue;
      const candidate = current + tok;
      if (mCtx.measureText(candidate).width <= maxTextW) {
        current = candidate;
      } else if (mCtx.measureText(tok).width > maxTextW) {
        if (current.trim()) lines.push(current.trimEnd());
        current = '';
        let buf = '';
        for (const g of segmentGraphemes(tok)) {
          const next = buf + g;
          if (mCtx.measureText(next).width > maxTextW && buf) {
            lines.push(buf);
            buf = g;
          } else {
            buf = next;
          }
        }
        current = buf;
      } else {
        if (current.trim()) lines.push(current.trimEnd());
        current = /^\s+$/.test(tok) ? '' : tok;
      }
    }
    if (current.trim() || lines.length === 0) lines.push(current.trimEnd());
  }

  const sampleMetrics = mCtx.measureText(normalized || 'Ay');
  const asc = Math.max(
    fontSizePx * 1.04,
    mCtx.measureText('Ay').fontBoundingBoxAscent || 0,
    (sampleMetrics.actualBoundingBoxAscent || 0) + 3
  );
  const desc = Math.max(
    fontSizePx * 0.36,
    mCtx.measureText('Ay').fontBoundingBoxDescent || 0,
    (sampleMetrics.actualBoundingBoxDescent || 0) + 3
  );
  const lineHeightPx = Math.ceil(asc + desc + Math.max(6, fontSizePx * 0.42));
  const heightPx = Math.max(lineHeightPx + paddingY * 2, lines.length * lineHeightPx + paddingY * 2);

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(widthPx * CANVAS_SCALE);
  canvas.height = Math.round(heightPx * CANVAS_SCALE);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(CANVAS_SCALE, CANVAS_SCALE);

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, widthPx, heightPx);

  ctx.font = fontSpec;
  ctx.fillStyle = textColor;
  ctx.textBaseline = 'alphabetic';
  ctx.direction = lineIsRtl ? 'rtl' : 'ltr';
  ctx.textAlign = lineIsRtl ? 'right' : 'left';
  lines.forEach((line, idx) => {
    const y = paddingY + idx * lineHeightPx + asc;
    ctx.fillText(line, lineIsRtl ? widthPx - paddingX : paddingX, y);
  });

  return {
    dataUrl: canvas.toDataURL('image/png'),
    widthPx,
    heightPx,
  };
}

/**
 * Renders a standalone display equation (`$$...$$`) directly from MathJax SVG into a crisp bordered PNG card.
 */
async function renderDisplayMathToPng(
  expr: string,
  opts: {
    widthPx: number;
    fontSizePx?: number;
    bgColor?: string;
    textColor?: string;
    borderColor?: string;
    paddingX?: number;
    paddingY?: number;
  }
): Promise<{ dataUrl: string; widthPx: number; heightPx: number }> {
  const {
    widthPx,
    fontSizePx = 18,
    bgColor = '#f8fafc',
    textColor = '#0f172a',
    borderColor = '#cbd5e1',
    paddingX = 16,
    paddingY = 14,
  } = opts;

  const asset = await loadSvgAsset(expr, true, textColor);
  if (!asset) {
    return renderUnicodeFallbackToDataUrl(
      expr,
      widthPx,
      fontSizePx,
      true,
      bgColor,
      textColor,
      paddingX,
      paddingY
    );
  }

  // 1ex ≈ fontSizePx * 0.50 in mathematical typography
  const exToPx = fontSizePx * 0.56;
  let drawW = asset.widthEx * exToPx;
  let drawH = asset.heightEx * exToPx;
  const maxInnerW = Math.max(40, widthPx - paddingX * 2);
  if (drawW > maxInnerW) {
    const shrink = maxInnerW / drawW;
    drawW *= shrink;
    drawH *= shrink;
  }

  const boxH = Math.max(24, Math.ceil(drawH + paddingY * 2));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(widthPx * CANVAS_SCALE);
  canvas.height = Math.round(boxH * CANVAS_SCALE);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(CANVAS_SCALE, CANVAS_SCALE);

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, widthPx, boxH);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, widthPx - 1, boxH - 1);

  const drawX = Math.max(paddingX, (widthPx - drawW) / 2);
  const drawY = Math.max(paddingY, (boxH - drawH) / 2);
  ctx.drawImage(asset.img, drawX, drawY, drawW, drawH);

  return {
    dataUrl: canvas.toDataURL('image/png'),
    widthPx,
    heightPx: boxH,
  };
}

type InlineToken =
  | { kind: 'text'; text: string; bold: boolean; italic: boolean; code: boolean; link: boolean }
  | { kind: 'math'; tex: string };

function isLikelyInlineMathContent(inner: string): boolean {
  const s = (inner || '').trim();
  if (!s) return false;
  // Avoid treating currency ranges or prose spans like "$50 (per month) and $100" as LaTeX math,
  // because MathJax math mode collapses spaces between ordinary English words.
  if (!s.includes('\\') && !/[=^_]/.test(s)) {
    if (/^\d+(?:[.,]\d+)?(?:\s|$|[a-zA-Z()/%-])/.test(s) && /\b[a-zA-Z]{2,}\s+[a-zA-Z]{2,}\b/.test(s)) {
      return false;
    }
    if (/^\d+(?:[.,]\d+)?(?:\s+[a-zA-Z]{2,}|$)/.test(s) && !/[\\^_{}=+\-*/<>|()]/.test(s)) {
      return false;
    }
  }
  return true;
}

function tokenizeInlineMarkdownAndMath(raw: string): InlineToken[] {
  const prepared = autoWrapBareLatex(raw || '');
  const tokens: InlineToken[] = [];
  const pattern = /((?<!\\)\$[^$\n]+?(?<!\\)\$|\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|__[^_]+__|(?<!\*)\*[^\s*][^*\n]*?\*(?!\*)|`[^`\n]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g;
  const parts = prepared.split(pattern);

  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('$') && part.endsWith('$') && !part.endsWith('\\$') && part.length > 2) {
      const inner = part.slice(1, -1).trim();
      if (isLikelyInlineMathContent(inner)) {
        tokens.push({ kind: 'math', tex: inner });
        continue;
      }
    }
    if (part.startsWith('***') && part.endsWith('***') && part.length > 6) {
      const inner = part.slice(3, -3);
      if (inner.includes('$')) {
        for (const sub of tokenizeInlineMarkdownAndMath(inner)) {
          if (sub.kind === 'text') tokens.push({ ...sub, bold: true, italic: true });
          else tokens.push(sub);
        }
      } else {
        tokens.push({ kind: 'text', text: inner, bold: true, italic: true, code: false, link: false });
      }
      continue;
    }
    if (
      (part.startsWith('**') && part.endsWith('**') && part.length > 4) ||
      (part.startsWith('__') && part.endsWith('__') && part.length > 4)
    ) {
      const inner = part.slice(2, -2);
      if (inner.includes('$')) {
        for (const sub of tokenizeInlineMarkdownAndMath(inner)) {
          if (sub.kind === 'text') tokens.push({ ...sub, bold: true });
          else tokens.push(sub);
        }
      } else {
        tokens.push({ kind: 'text', text: inner, bold: true, italic: false, code: false, link: false });
      }
      continue;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      const inner = part.slice(1, -1);
      if (inner.includes('$')) {
        for (const sub of tokenizeInlineMarkdownAndMath(inner)) {
          if (sub.kind === 'text') tokens.push({ ...sub, italic: true });
          else tokens.push(sub);
        }
      } else {
        tokens.push({ kind: 'text', text: inner, bold: false, italic: true, code: false, link: false });
      }
      continue;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      tokens.push({ kind: 'text', text: part.slice(1, -1), bold: false, italic: false, code: true, link: false });
      continue;
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (linkMatch) {
      tokens.push({ kind: 'text', text: linkMatch[1], bold: false, italic: false, code: false, link: true });
      continue;
    }

    tokens.push({ kind: 'text', text: part, bold: false, italic: false, code: false, link: false });
  }
  return tokens;
}

interface MeasuredRun {
  kind: 'text' | 'mathImg';
  text?: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  link?: boolean;
  isBadge?: boolean;
  asset?: MathSvgAsset;
  drawW?: number;
  drawH?: number;
  widthPx: number;
  ascentPx: number;
  descentPx: number;
}

function measureTextBounds(
  ctx: CanvasRenderingContext2D,
  text: string,
  fontSizePx: number
): { width: number; ascent: number; descent: number } {
  const m = ctx.measureText(text || ' ');
  const isSpaceOnly = !text || /^\s+$/.test(text);
  const inkWidth = isSpaceOnly
    ? m.width
    : Math.max(0, (m.actualBoundingBoxRight || 0) - Math.min(0, m.actualBoundingBoxLeft || 0));
  const width = isSpaceOnly ? m.width : Math.max(m.width, inkWidth);
  const asc = Math.max(
    fontSizePx * 1.05,
    (m.actualBoundingBoxAscent || 0) + 3,
    m.fontBoundingBoxAscent ? m.fontBoundingBoxAscent + 1 : 0
  );
  const desc = Math.max(
    fontSizePx * 0.36,
    (m.actualBoundingBoxDescent || 0) + 3,
    m.fontBoundingBoxDescent ? m.fontBoundingBoxDescent + 1 : 0
  );
  return { width, ascent: asc, descent: desc };
}

/**
 * Pure Canvas2D rich line-typesetter that uses native browser HarfBuzz/ICU shaping on full coalesced spans,
 * grapheme-safe wrapping for Indic/CJK/Thai/Arabic/Latin, real text bounding boxes, and MathJax inline SVGs.
 */
async function renderRichLinesToPngChunks(
  rawText: string,
  opts: {
    widthPx: number;
    fontSizePx?: number;
    baseBold?: boolean;
    baseItalic?: boolean;
    plainCode?: boolean;
    bgColor?: string;
    textColor?: string;
    paddingLeft?: number;
    paddingRight?: number;
    paddingY?: number;
    leftStripeColor?: string;
    leftStripeWidth?: number;
    maxLinesPerChunk?: number;
    prefixBadge?: { text: string; color: string };
  }
): Promise<Array<{ dataUrl: string; widthPx: number; heightPx: number }>> {
  const {
    widthPx,
    fontSizePx = 16.5,
    baseBold = false,
    baseItalic = false,
    plainCode = false,
    bgColor = '#ffffff',
    textColor = '#111827',
    paddingLeft = 0,
    paddingRight = 0,
    paddingY = 4,
    leftStripeColor,
    leftStripeWidth = 4,
    maxLinesPerChunk = 3,
    prefixBadge,
  } = opts;

  await ensureFontsForText(rawText);

  const makeFont = (bold: boolean, italic: boolean, code: boolean) => {
    if (code || plainCode) {
      const monoSize = plainCode ? fontSizePx : Math.max(12.5, fontSizePx - 1.5);
      return `${bold ? 'bold ' : ''}${monoSize}px ${UNIVERSAL_MONO_FONT}`;
    }
    return `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${fontSizePx}px ${UNIVERSAL_SANS_FONT}`;
  };

  const tokens: InlineToken[] = plainCode
    ? [{ kind: 'text', text: rawText || ' ', bold: baseBold, italic: baseItalic, code: false, link: false }]
    : tokenizeInlineMarkdownAndMath(rawText);
  const runs: MeasuredRun[] = [];
  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = Math.round(widthPx * CANVAS_SCALE);
  measureCanvas.height = 128;
  const mCtx = measureCanvas.getContext('2d')!;
  mCtx.scale(CANVAS_SCALE, CANVAS_SCALE);
  const exToPx = fontSizePx * 0.54;

  let badgeWidthPx = 0;
  if (prefixBadge) {
    mCtx.font = makeFont(true, false, false);
    const bounds = measureTextBounds(mCtx, prefixBadge.text, fontSizePx);
    badgeWidthPx = bounds.width;
    runs.push({
      kind: 'text',
      text: prefixBadge.text,
      bold: true,
      italic: false,
      code: false,
      link: false,
      isBadge: true,
      widthPx: bounds.width,
      ascentPx: bounds.ascent,
      descentPx: bounds.descent,
    });
  }

  for (const tok of tokens) {
    if (tok.kind === 'math') {
      const asset = await loadSvgAsset(tok.tex, false, textColor);
      if (asset) {
        let drawW = asset.widthEx * exToPx;
        let drawH = asset.heightEx * exToPx;
        const maxInlineW = Math.max(40, widthPx - paddingLeft - paddingRight - 6);
        if (drawW > maxInlineW) {
          const shrink = maxInlineW / drawW;
          drawW *= shrink;
          drawH *= shrink;
        }
        const descentPx = Math.max(fontSizePx * 0.28, -asset.verticalAlignEx * exToPx + 2);
        const ascentPx = Math.max(fontSizePx * 0.98, drawH - descentPx + 2);
        runs.push({
          kind: 'mathImg',
          asset,
          drawW,
          drawH,
          widthPx: drawW + 2,
          ascentPx,
          descentPx,
        });
      } else {
        const unicodeFallback = latexToRichUnicode(tok.tex);
        const bold = baseBold;
        mCtx.font = makeFont(bold, false, false);
        const pieces = unicodeFallback.split(/(\s+)/);
        for (const piece of pieces) {
          if (!piece) continue;
          const b = measureTextBounds(mCtx, piece, fontSizePx);
          runs.push({
            kind: 'text',
            text: piece,
            bold,
            italic: false,
            code: false,
            link: false,
            widthPx: b.width,
            ascentPx: b.ascent,
            descentPx: b.descent,
          });
        }
      }
      continue;
    }

    const bold = tok.bold || baseBold;
    const italic = tok.italic || baseItalic;
    mCtx.font = makeFont(bold, italic, tok.code);
    const subLines = tok.text.split('\n');
    subLines.forEach((subLine, sIdx) => {
      if (sIdx > 0) {
        runs.push({
          kind: 'text',
          text: '\n',
          bold,
          italic,
          code: tok.code,
          link: tok.link,
          widthPx: 0,
          ascentPx: fontSizePx * 0.94,
          descentPx: fontSizePx * 0.34,
        });
      }
      // Split by whitespace runs, and split long CJK/Thai unspaced runs by grapheme clusters so they wrap naturally
      const words = subLine.split(/(\s+)/);
      for (const word of words) {
        if (!word) continue;
        if (/[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0E00-\u0E7F]/.test(word) && word.length > 2 && !/^\s+$/.test(word)) {
          for (const g of segmentGraphemes(word)) {
            const b = measureTextBounds(mCtx, g, fontSizePx);
            runs.push({
              kind: 'text',
              text: g,
              bold,
              italic,
              code: tok.code,
              link: tok.link,
              widthPx: b.width,
              ascentPx: b.ascent,
              descentPx: b.descent,
            });
          }
        } else {
          const b = measureTextBounds(mCtx, word, fontSizePx);
          runs.push({
            kind: 'text',
            text: word,
            bold,
            italic,
            code: tok.code,
            link: tok.link,
            widthPx: b.width + (tok.code ? 4 : 0),
            ascentPx: b.ascent,
            descentPx: b.descent,
          });
        }
      }
    });
  }

  // Word-wrap into visual lines (with generous right margin so rightmost glyphs never clip)
  const maxContentW = Math.max(30, widthPx - paddingLeft - paddingRight - 8);
  interface VisualLine {
    runs: MeasuredRun[];
    ascentPx: number;
    descentPx: number;
    isRtl: boolean;
    indentPx: number;
  }
  const visualLines: VisualLine[] = [];
  let curLine: MeasuredRun[] = [];
  let curW = 0;
  let curAsc = fontSizePx * 0.96;
  let curDesc = fontSizePx * 0.34;
  let lineIndentPx = 0;

  const coalesceLineRuns = (rawRuns: MeasuredRun[]): MeasuredRun[] => {
    const merged: MeasuredRun[] = [];
    for (const r of rawRuns) {
      const prev = merged[merged.length - 1];
      if (
        prev &&
        prev.kind === 'text' &&
        r.kind === 'text' &&
        !prev.isBadge &&
        !r.isBadge &&
        Boolean(prev.bold) === Boolean(r.bold) &&
        Boolean(prev.italic) === Boolean(r.italic) &&
        Boolean(prev.code) === Boolean(r.code) &&
        Boolean(prev.link) === Boolean(r.link)
      ) {
        const combinedText = (prev.text || '') + (r.text || '');
        mCtx.font = makeFont(Boolean(prev.bold), Boolean(prev.italic), Boolean(prev.code));
        const b = measureTextBounds(mCtx, combinedText, fontSizePx);
        prev.text = combinedText;
        prev.widthPx = b.width + (prev.code ? 4 : 0);
        prev.ascentPx = Math.max(prev.ascentPx, b.ascent);
        prev.descentPx = Math.max(prev.descentPx, b.descent);
      } else {
        merged.push({ ...r });
      }
    }
    return merged;
  };

  const pushLine = (keepIndent = true) => {
    if (!plainCode) {
      while (
        curLine.length > 0 &&
        curLine[curLine.length - 1].kind === 'text' &&
        !curLine[curLine.length - 1].isBadge &&
        /^\s+$/.test(curLine[curLine.length - 1].text || '')
      ) {
        curLine.pop();
      }
    }
    const coalesced = coalesceLineRuns(curLine);
    const plainLineText = coalesced
      .filter((r) => r.kind === 'text' && !r.isBadge)
      .map((r) => r.text || '')
      .join('');
    const lineAsc = Math.max(curAsc, ...coalesced.map((r) => r.ascentPx));
    const lineDesc = Math.max(curDesc, ...coalesced.map((r) => r.descentPx));
    visualLines.push({
      runs: coalesced,
      ascentPx: lineAsc,
      descentPx: lineDesc,
      isRtl: plainCode ? false : isRtlDominantLine(plainLineText),
      indentPx: lineIndentPx,
    });
    curLine = [];
    lineIndentPx = keepIndent && badgeWidthPx > 0 ? Math.min(badgeWidthPx, maxContentW * 0.45) : 0;
    curW = lineIndentPx;
    curAsc = fontSizePx * 0.96;
    curDesc = fontSizePx * 0.34;
  };

  for (const run of runs) {
    if (run.kind === 'text' && run.text === '\n') {
      pushLine(false);
      continue;
    }
    const isWhitespaceOnly = run.kind === 'text' && !run.isBadge && /^\s+$/.test(run.text || '');
    if (!plainCode && curLine.length === 0 && isWhitespaceOnly) {
      continue;
    }
    const onlyBadgeSoFar = curLine.length > 0 && curLine.every((r) => r.isBadge);
    if (curW + run.widthPx > maxContentW && curLine.length > 0 && !(onlyBadgeSoFar && run.widthPx > maxContentW - curW)) {
      pushLine(true);
      if (!plainCode && isWhitespaceOnly) continue;
    }
    // Grapheme-safe split for ultra-long single tokens (never breaks Indic vowel matras or emojis!)
    if (run.kind === 'text' && !run.isBadge && curW + run.widthPx > maxContentW && run.widthPx > maxContentW - lineIndentPx) {
      const txt = run.text || '';
      const graphemes = segmentGraphemes(txt);
      if (graphemes.length > 1) {
        mCtx.font = makeFont(Boolean(run.bold), Boolean(run.italic), Boolean(run.code));
        let buf = '';
        for (const g of graphemes) {
          const nextBuf = buf + g;
          const w = mCtx.measureText(nextBuf).width + (run.code ? 4 : 0);
          if (curW + w > maxContentW && buf) {
            const b = measureTextBounds(mCtx, buf, fontSizePx);
            curLine.push({ ...run, text: buf, widthPx: b.width + (run.code ? 4 : 0), ascentPx: b.ascent, descentPx: b.descent });
            curAsc = Math.max(curAsc, b.ascent);
            curDesc = Math.max(curDesc, b.descent);
            pushLine(true);
            buf = g;
          } else {
            buf = nextBuf;
          }
        }
        if (buf) {
          const b = measureTextBounds(mCtx, buf, fontSizePx);
          const bufW = b.width + (run.code ? 4 : 0);
          curLine.push({ ...run, text: buf, widthPx: bufW, ascentPx: b.ascent, descentPx: b.descent });
          curW += bufW;
          curAsc = Math.max(curAsc, b.ascent);
          curDesc = Math.max(curDesc, b.descent);
        }
        continue;
      }
    }

    curLine.push(run);
    curW += run.widthPx;
    curAsc = Math.max(curAsc, run.ascentPx);
    curDesc = Math.max(curDesc, run.descentPx);
  }
  if (curLine.length > 0 || visualLines.length === 0) {
    pushLine(false);
  }

  // Split visualLines into chunks so long paragraphs/theorems/proofs paginate smoothly without ever clipping matras/descenders
  const chunks: Array<{ dataUrl: string; widthPx: number; heightPx: number }> = [];
  for (let start = 0; start < visualLines.length; start += maxLinesPerChunk) {
    const slice = visualLines.slice(start, start + maxLinesPerChunk);
    const padTop = Math.max(4, start === 0 ? paddingY : paddingY * 0.75);
    const padBot = Math.max(4, start + maxLinesPerChunk >= visualLines.length ? paddingY : paddingY * 0.75);
    const lineGap = Math.max(7, Math.round(fontSizePx * 0.45));

    const totalH = Math.ceil(
      padTop +
        padBot +
        slice.reduce((acc, ln, idx) => acc + ln.ascentPx + ln.descentPx + (idx < slice.length - 1 ? lineGap : 0), 0)
    );

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(widthPx * CANVAS_SCALE);
    canvas.height = Math.max(6, Math.round(totalH * CANVAS_SCALE));
    const ctx = canvas.getContext('2d')!;
    ctx.scale(CANVAS_SCALE, CANVAS_SCALE);

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, widthPx, totalH);

    if (leftStripeColor) {
      ctx.fillStyle = leftStripeColor;
      ctx.fillRect(0, 0, leftStripeWidth, totalH);
    }

    let y = padTop;
    slice.forEach((ln, lnIdx) => {
      const baselineY = y + ln.ascentPx;
      const hasInlineMath = ln.runs.some((r) => r.kind === 'mathImg');

      // Pure RTL text line (e.g. Arabic/Urdu/Persian/Hebrew): draw from right margin with native RTL BiDi shaping
      if (ln.isRtl && !hasInlineMath) {
        const badgeRun = ln.runs[0]?.isBadge ? ln.runs[0] : null;
        if (badgeRun && badgeRun.text && prefixBadge) {
          ctx.font = makeFont(true, false, false);
          ctx.direction = 'ltr';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
          ctx.fillStyle = prefixBadge.color;
          ctx.fillText(badgeRun.text, paddingLeft, baselineY);
        }

        let rx = widthPx - paddingRight - 4;
        const bodyRuns = badgeRun ? ln.runs.slice(1) : ln.runs;
        for (const run of bodyRuns) {
          if (run.kind === 'text' && run.text) {
            ctx.font = makeFont(Boolean(run.bold), Boolean(run.italic), Boolean(run.code));
            ctx.direction = 'rtl';
            ctx.textAlign = 'right';
            ctx.textBaseline = 'alphabetic';
            const bounds = measureTextBounds(ctx, run.text, fontSizePx);
            const actualW = bounds.width + (run.code ? 6 : 0);
            if (run.code) {
              ctx.fillStyle = '#e2e8f0';
              ctx.fillRect(rx - actualW, baselineY - ln.ascentPx * 0.85, actualW, ln.ascentPx + ln.descentPx * 0.5);
            }
            ctx.fillStyle = run.link ? '#1d4ed8' : textColor;
            ctx.fillText(run.text, rx - (run.code ? 3 : 0), baselineY);
            rx -= actualW + 0.5;
          }
        }
        y += ln.ascentPx + ln.descentPx + (lnIdx < slice.length - 1 ? lineGap : 0);
        return;
      }

      // Standard LTR / Mixed-BiDi / Inline-Math line: advance strictly by ink-safe measured width
      let x = paddingLeft + ln.indentPx;
      ln.runs.forEach((run, rIdx) => {
        if (run.kind === 'mathImg' && run.asset && run.drawW && run.drawH) {
          const imgTop = baselineY - run.ascentPx;
          ctx.drawImage(run.asset.img, x + 1, imgTop, run.drawW, run.drawH);
          x += run.widthPx;
        } else if (run.kind === 'text' && run.text) {
          ctx.font = makeFont(Boolean(run.bold), Boolean(run.italic), Boolean(run.code));
          ctx.direction = 'ltr';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
          const b = measureTextBounds(ctx, run.text, fontSizePx);
          const measuredW = b.width + (run.code ? 6 : 0);
          if (run.code) {
            ctx.fillStyle = '#e2e8f0';
            ctx.fillRect(x, baselineY - ln.ascentPx * 0.85, measuredW, ln.ascentPx + ln.descentPx * 0.5);
          }
          if (run.isBadge && prefixBadge) {
            ctx.fillStyle = prefixBadge.color;
          } else if (run.link) {
            ctx.fillStyle = '#1d4ed8';
          } else {
            ctx.fillStyle = textColor;
          }
          ctx.fillText(run.text, x + (run.code ? 3 : 0), baselineY);
          const nextRun = ln.runs[rIdx + 1];
          const styleBoundaryPad =
            nextRun &&
            (nextRun.kind !== run.kind ||
              Boolean(nextRun.bold) !== Boolean(run.bold) ||
              Boolean(nextRun.italic) !== Boolean(run.italic) ||
              Boolean(nextRun.code) !== Boolean(run.code))
              ? 0.8
              : 0;
          x += measuredW + styleBoundaryPad;
        }
      });
      y += ln.ascentPx + ln.descentPx + (lnIdx < slice.length - 1 ? lineGap : 0);
    });

    chunks.push({
      dataUrl: canvas.toDataURL('image/png'),
      widthPx,
      heightPx: totalH,
    });
  }

  return chunks;
}

interface ParsedBlock {
  kind: 'theorem' | 'markdown';
  envLabel?: string;
  envTitle?: string;
  isProof?: boolean;
  body: string;
}

const THEOREM_ENV_LABELS: Record<string, string> = {
  theorem: 'Theorem',
  lemma: 'Lemma',
  corollary: 'Corollary',
  proposition: 'Proposition',
  definition: 'Definition',
  axiom: 'Axiom',
  conjecture: 'Conjecture',
  remark: 'Remark',
  example: 'Example',
  note: 'Note',
  proof: 'Proof',
};

/**
 * Clean common document-level LaTeX commands inside text & split \begin{theorem}...\end{theorem} / \begin{proof}...\end{proof}
 * plus inline-embedded `$$ ... $$` into discrete renderable blocks.
 */
function preprocessDocumentBlocks(raw: string): ParsedBlock[] {
  const repaired = repairBrokenLatexControlChars(raw || '');
  let normalized = formatMathMarkdown(repaired);

  // Clean structural LaTeX commands if AI emitted document-style LaTeX outside math mode
  normalized = normalized
    .replace(/\\section\*?\{([^}]*)\}/g, '\n## $1\n')
    .replace(/\\subsection\*?\{([^}]*)\}/g, '\n### $1\n')
    .replace(/\\subsubsection\*?\{([^}]*)\}/g, '\n#### $1\n')
    .replace(/\\textbf\{([^}]*)\}/g, '**$1**')
    .replace(/\\(?:textit|emph)\{([^}]*)\}/g, '*$1*')
    .replace(/\\underline\{([^}]*)\}/g, '$1')
    .replace(/\\begin\{(?:itemize|enumerate)\}/g, '')
    .replace(/\\end\{(?:itemize|enumerate)\}/g, '')
    .replace(/^\s*\\item\s+/gm, '- ');

  // Extract \begin{theorem|lemma|proof|...}[optional title] ... \end{...}
  const envRegex =
    /\\begin\{(theorem|lemma|corollary|proposition|definition|axiom|conjecture|remark|example|note|proof)\}(?:\[([^\]]*)\])?([\s\S]*?)\\end\{\1\}/gi;

  const blocks: ParsedBlock[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = envRegex.exec(normalized)) !== null) {
    const before = normalized.slice(lastIdx, match.index).trim();
    if (before) {
      blocks.push({ kind: 'markdown', body: before });
    }
    const envType = match[1].toLowerCase();
    const envTitle = (match[2] || '').trim();
    const envBody = (match[3] || '').trim();
    const isProof = envType === 'proof';
    blocks.push({
      kind: 'theorem',
      envLabel: THEOREM_ENV_LABELS[envType] || 'Theorem',
      envTitle: envTitle || undefined,
      isProof,
      body: isProof ? `${envBody}${/□|\\qed/i.test(envBody) ? '' : '  □'}` : envBody,
    });
    lastIdx = match.index + match[0].length;
  }

  const tail = normalized.slice(lastIdx).trim();
  if (tail) {
    blocks.push({ kind: 'markdown', body: tail });
  }

  return blocks.length > 0 ? blocks : [{ kind: 'markdown', body: normalized }];
}

/**
 * Ensures any `$$ ... $$` embedded inside a paragraph line gets split onto its own display math lines
 * while leaving fenced code blocks untouched.
 */
function splitEmbeddedDisplayMath(markdown: string): string {
  const segments = markdown.split(/(```[\s\S]*?```)/g);
  return segments
    .map((seg, idx) => {
      if (idx % 2 === 1) return seg;
      return seg.replace(/\$\$([\s\S]+?)\$\$/g, (_m, inner: string) => `\n$$\n${inner.trim()}\n$$\n`);
    })
    .join('');
}

function sanitizeFilename(name?: string): string {
  const cleaned = (name || 'nexa-document')
    .replace(/\.pdf$/i, '')
    .replace(/[^a-zA-Z0-9_\- ]+/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return `${cleaned || 'nexa-document'}.pdf`;
}

function isTableDividerRow(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = trimmed
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseRawTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function savePdfToDevice(pdf: jsPDF, filename: string) {
  try {
    pdf.save(filename);
    return;
  } catch {
    // Fallback to Blob anchor trigger
  }
  const blob = pdf.output('blob');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function downloadMarkdownAsPdf(options: PdfExportOptions): Promise<PdfExportResult> {
  const blocks = preprocessDocumentBlocks(options.content || '');
  const safeFilename = sanitizeFilename(options.filename || options.title || 'nexa-document');
  const titleRaw = options.title || DEFAULT_TITLE;
  const subtitleRaw = options.subtitle || `Architected by Deepak Patil  |  ${new Date().toLocaleString()}`;

  const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const marginX = 16;
  const topMargin = 16;
  const bottomLimit = pageHeight - 18;
  const contentWidth = pageWidth - marginX * 2;
  const maxBlockHeightMm = bottomLimit - topMargin;

  let cursorY = topMargin;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY + neededHeight > bottomLimit) {
      pdf.addPage();
      cursorY = topMargin;
    }
  };

  const placePngBlock = (
    img: { dataUrl: string; widthPx: number; heightPx: number },
    xMm = marginX,
    targetWidthMm = contentWidth
  ) => {
    let wMm = targetWidthMm;
    // targetWidthMm / img.widthPx already converts CSS pixels -> mm; multiplying by PX_TO_MM again previously squashed height to 35%!
    let hMm = img.heightPx * (targetWidthMm / Math.max(1, img.widthPx));
    if (hMm > maxBlockHeightMm) {
      const ratio = maxBlockHeightMm / hMm;
      hMm = maxBlockHeightMm;
      wMm = wMm * ratio;
    }
    ensureSpace(hMm + 1.5);
    pdf.addImage(img.dataUrl, 'PNG', xMm, cursorY, wMm, hMm, undefined, 'FAST');
    cursorY += hMm + 0.4;
  };

  const drawVectorTextLines = (
    linesToDraw: string[],
    xMm: number,
    lineHMm: number,
    baselineOffsetMm: number
  ) => {
    linesToDraw.forEach((ln, idx) => {
      pdf.text(ln, xMm, cursorY + baselineOffsetMm + idx * lineHMm);
    });
  };

  const headerHasUnicode = needsRichRenderer(titleRaw) || needsRichRenderer(subtitleRaw);
  if (headerHasUnicode) {
    const titleChunks = await renderRichLinesToPngChunks(titleRaw, {
      widthPx: RENDER_WIDTH_PX,
      fontSizePx: 22,
      baseBold: true,
      bgColor: '#ffffff',
      textColor: '#0f172a',
      paddingLeft: 14,
      paddingRight: 8,
      paddingY: 5,
      leftStripeColor: '#2563eb',
      leftStripeWidth: 6,
    });
    titleChunks.forEach((c) => placePngBlock(c));

    const subtitleChunks = await renderRichLinesToPngChunks(subtitleRaw, {
      widthPx: RENDER_WIDTH_PX,
      fontSizePx: 13,
      bgColor: '#ffffff',
      textColor: '#64748b',
      paddingLeft: 14,
      paddingRight: 8,
      paddingY: 3,
      leftStripeColor: '#2563eb',
      leftStripeWidth: 6,
    });
    subtitleChunks.forEach((c) => placePngBlock(c));
    cursorY += 3;
    pdf.setDrawColor(226, 232, 240);
    pdf.setLineWidth(0.4);
    pdf.line(marginX, cursorY, pageWidth - marginX, cursorY);
    cursorY += 7;
  } else {
    // Header accent bar & title block (pure WinAnsi vector)
    const safeTitle = cleanWinAnsiText(titleRaw) || DEFAULT_TITLE;
    const safeSubtitle = cleanWinAnsiText(subtitleRaw) || 'Super Nexa Document';
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(15.5);
    pdf.setTextColor(15, 23, 42);
    const titleLines = pdf.splitTextToSize(safeTitle, contentWidth - 9);
    const titleBlockH = Math.max(14, titleLines.length * 6.4 + 7);
    pdf.setFillColor(37, 99, 235);
    pdf.rect(marginX, cursorY, 4, titleBlockH, 'F');
    drawVectorTextLines(titleLines, marginX + 7, 6.4, 5.2);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(100, 116, 139);
    const subtitleY = cursorY + 5.2 + titleLines.length * 6.4;
    pdf.text(safeSubtitle, marginX + 7, subtitleY);

    cursorY = Math.max(cursorY + titleBlockH + 2, subtitleY + 4);
    pdf.setDrawColor(226, 232, 240);
    pdf.setLineWidth(0.4);
    pdf.line(marginX, cursorY, pageWidth - marginX, cursorY);
    cursorY += 7;
  }

  let renderedAnything = false;

  const renderMarkdownLines = async (
    rawSection: string,
    theme?: {
      bgColor: string;
      textColor: string;
      stripeColor?: string;
      paddingLeft: number;
      paddingRight: number;
    }
  ) => {
    const expanded = splitEmbeddedDisplayMath(rawSection);
    const lines = expanded.replace(/\r\n/g, '\n').split('\n');
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        cursorY += 2.2;
        i += 1;
        continue;
      }

      // 1. Fenced code block
      if (trimmed.startsWith('```')) {
        const codeLang = trimmed.slice(3).trim();
        const codeLines: string[] = [];
        i += 1;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i += 1;
        }
        if (i < lines.length && lines[i].trim().startsWith('```')) i += 1;

        const rawCode = codeLines.join('\n');
        if (codeLang) {
          ensureSpace(7);
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(8);
          pdf.setTextColor(37, 99, 235);
          pdf.text(cleanWinAnsiText(codeLang).toUpperCase(), marginX + 2, cursorY + 3.5);
          cursorY += 5;
        }

        if (hasNonWinAnsiChars(rawCode)) {
          const chunks = await renderRichLinesToPngChunks(rawCode, {
            widthPx: RENDER_WIDTH_PX,
            fontSizePx: 14,
            plainCode: true,
            bgColor: '#f1f5f9',
            textColor: '#1e293b',
            paddingLeft: 14,
            paddingRight: 14,
            paddingY: 10,
            leftStripeColor: '#94a3b8',
            leftStripeWidth: 4,
            maxLinesPerChunk: 5,
          });
          chunks.forEach((c) => placePngBlock(c));
          cursorY += 3;
          renderedAnything = true;
        } else {
          const wrappedCodeLines: string[] = [];
          pdf.setFont('courier', 'normal');
          pdf.setFontSize(9.5);
          for (const cl of (rawCode || ' ').split('\n')) {
            wrappedCodeLines.push(...pdf.splitTextToSize(cl || ' ', contentWidth - 8));
          }
          const lineH = 4.8;
          let idx = 0;
          while (idx < wrappedCodeLines.length) {
            let availLines = Math.floor((bottomLimit - cursorY - 7) / lineH);
            if (availLines < 2 && wrappedCodeLines.length - idx >= 2) {
              pdf.addPage();
              cursorY = topMargin;
              availLines = Math.floor((bottomLimit - cursorY - 7) / lineH);
            }
            availLines = Math.max(1, availLines);
            const chunk = wrappedCodeLines.slice(idx, idx + availLines);
            const boxH = chunk.length * lineH + 5.5;
            ensureSpace(boxH);
            pdf.setFillColor(241, 245, 249);
            pdf.setDrawColor(203, 213, 225);
            pdf.rect(marginX, cursorY, contentWidth, boxH, 'FD');
            pdf.setFont('courier', 'normal');
            pdf.setFontSize(9.5);
            pdf.setTextColor(30, 41, 59);
            drawVectorTextLines(chunk, marginX + 4, lineH, 4.6);
            cursorY += boxH + 3;
            idx += chunk.length;
            renderedAnything = true;
          }
        }
        continue;
      }

      // 2. Display math block $$ ... $$
      if (trimmed.startsWith('$$')) {
        let expr = '';
        if (trimmed.length > 4 && trimmed.endsWith('$$')) {
          expr = trimmed.slice(2, -2).trim();
          i += 1;
        } else {
          const mathLines: string[] = [trimmed.slice(2)];
          i += 1;
          while (i < lines.length && !lines[i].includes('$$')) {
            mathLines.push(lines[i]);
            i += 1;
          }
          if (i < lines.length) {
            const closingPart = lines[i].split('$$')[0];
            if (closingPart) mathLines.push(closingPart);
            i += 1;
          }
          expr = mathLines.join('\n').trim();
        }

        if (expr) {
          const img = await renderDisplayMathToPng(expr, {
            widthPx: RENDER_WIDTH_PX,
            fontSizePx: 18.5,
            bgColor: '#f8fafc',
            textColor: '#0f172a',
            borderColor: theme?.stripeColor || '#cbd5e1',
            paddingX: 18,
            paddingY: 14,
          });
          placePngBlock(img);
          cursorY += 3;
          renderedAnything = true;
        }
        continue;
      }

      // 3. Markdown table (with full MathJax SVG + Unicode cell support)
      if (trimmed.includes('|') && i + 1 < lines.length && isTableDividerRow(lines[i + 1])) {
        const headers = parseRawTableCells(trimmed);
        i += 2;
        const bodyRows: string[][] = [];
        while (i < lines.length && lines[i].trim().includes('|') && !isTableDividerRow(lines[i])) {
          bodyRows.push(parseRawTableCells(lines[i]));
          i += 1;
        }

        const colCount = Math.max(1, headers.length, ...bodyRows.map((r) => r.length));
        const tableHasMath = [headers, ...bodyRows].some((r) => r.some((cell) => needsRichRenderer(cell)));

        if (tableHasMath) {
          const colW = RENDER_WIDTH_PX / colCount;
          const drawRichRow = async (cells: string[], isHeader: boolean, rowIdx: number) => {
            const bgColor = isHeader ? '#eff6ff' : rowIdx % 2 === 1 ? '#f8fafc' : '#ffffff';
            const textColor = isHeader ? '#1e3a8a' : '#1e293b';
            const cellChunks = await Promise.all(
              Array.from({ length: colCount }, (_, cIdx) =>
                renderRichLinesToPngChunks(cells[cIdx] || ' ', {
                  widthPx: colW,
                  fontSizePx: isHeader ? 14.5 : 14,
                  baseBold: isHeader,
                  bgColor,
                  textColor,
                  paddingLeft: 9,
                  paddingRight: 9,
                  paddingY: 7,
                  maxLinesPerChunk: 200,
                })
              )
            );
            const loadedImgs = await Promise.all(
              cellChunks.map((chunks) =>
                Promise.all(
                  chunks.map(
                    (c) =>
                      new Promise<HTMLImageElement | null>((resolve) => {
                        const im = new Image();
                        im.onload = () => resolve(im);
                        im.onerror = () => resolve(null);
                        im.src = c.dataUrl;
                      })
                  )
                )
              )
            );
            const cellTotalHeights = cellChunks.map((chunks) =>
              chunks.reduce((sum, ch) => sum + ch.heightPx, 0) || 32
            );
            const rowH = Math.max(32, ...cellTotalHeights);
            const rowCanvas = document.createElement('canvas');
            rowCanvas.width = Math.round(RENDER_WIDTH_PX * CANVAS_SCALE);
            rowCanvas.height = Math.round(rowH * CANVAS_SCALE);
            const rCtx = rowCanvas.getContext('2d')!;
            rCtx.scale(CANVAS_SCALE, CANVAS_SCALE);
            rCtx.fillStyle = bgColor;
            rCtx.fillRect(0, 0, RENDER_WIDTH_PX, rowH);
            rCtx.strokeStyle = '#cbd5e1';
            rCtx.lineWidth = 1;
            rCtx.strokeRect(0.5, 0.5, RENDER_WIDTH_PX - 1, rowH - 1);

            for (let cIdx = 0; cIdx < colCount; cIdx++) {
              const cx = cIdx * colW;
              let cy = 0;
              const imgs = loadedImgs[cIdx] || [];
              const chunks = cellChunks[cIdx] || [];
              for (let k = 0; k < imgs.length; k++) {
                const im = imgs[k];
                const chunkH = chunks[k]?.heightPx || 0;
                if (im && chunkH > 0) {
                  rCtx.drawImage(im, cx, cy, colW, chunkH);
                  cy += chunkH;
                }
              }
              if (cIdx > 0) {
                rCtx.beginPath();
                rCtx.moveTo(cx + 0.5, 0);
                rCtx.lineTo(cx + 0.5, rowH);
                rCtx.stroke();
              }
            }

            placePngBlock({
              dataUrl: rowCanvas.toDataURL('image/png'),
              widthPx: RENDER_WIDTH_PX,
              heightPx: rowH,
            });
          };

          await drawRichRow(headers, true, 0);
          for (let rIdx = 0; rIdx < bodyRows.length; rIdx++) {
            await drawRichRow(bodyRows[rIdx], false, rIdx);
          }
          cursorY += 4;
          renderedAnything = true;
        } else {
          const colWidth = contentWidth / colCount;
          const drawVectorRow = (cells: string[], isHeader: boolean, rowIdx: number) => {
            pdf.setFont('helvetica', isHeader ? 'bold' : 'normal');
            pdf.setFontSize(isHeader ? 10 : 9.5);
            const wrappedCells = Array.from({ length: colCount }, (_, cIdx) => {
              const val = cleanWinAnsiText(cells[cIdx] || '');
              return pdf.splitTextToSize(val || ' ', colWidth - 4);
            });
            const maxLines = Math.max(1, ...wrappedCells.map((arr) => arr.length));
            const rowLineH = 4.9;
            const rowH = maxLines * rowLineH + 4.5;
            ensureSpace(rowH + 1);

            if (isHeader) {
              pdf.setFillColor(239, 246, 255);
              pdf.setTextColor(30, 58, 138);
            } else if (rowIdx % 2 === 1) {
              pdf.setFillColor(248, 250, 252);
              pdf.setTextColor(30, 41, 59);
            } else {
              pdf.setFillColor(255, 255, 255);
              pdf.setTextColor(30, 41, 59);
            }

            pdf.setDrawColor(203, 213, 225);
            pdf.rect(marginX, cursorY, contentWidth, rowH, 'FD');

            for (let c = 0; c < colCount; c++) {
              const cellX = marginX + c * colWidth;
              if (c > 0) pdf.line(cellX, cursorY, cellX, cursorY + rowH);
              drawVectorTextLines(wrappedCells[c], cellX + 2, rowLineH, 4.6);
            }
            cursorY += rowH;
          };

          drawVectorRow(headers, true, 0);
          bodyRows.forEach((row, rIdx) => drawVectorRow(row, false, rIdx));
          cursorY += 4;
          renderedAnything = true;
        }
        continue;
      }

      // 4. Horizontal rule
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
        ensureSpace(6);
        pdf.setDrawColor(226, 232, 240);
        pdf.line(marginX, cursorY + 2, pageWidth - marginX, cursorY + 2);
        cursorY += 6;
        i += 1;
        continue;
      }

      // 5. Headings
      const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const rawHeading = headingMatch[2].trim();
        const richFontSize = level === 1 ? 22 : level === 2 ? 19 : level === 3 ? 17.5 : 16.5;
        const vectorFontSize = level === 1 ? 15.5 : level === 2 ? 13.5 : level === 3 ? 12 : 11;
        if (needsRichRenderer(rawHeading)) {
          const chunks = await renderRichLinesToPngChunks(rawHeading, {
            widthPx: RENDER_WIDTH_PX,
            fontSizePx: richFontSize,
            baseBold: true,
            bgColor: theme?.bgColor || '#ffffff',
            textColor: level <= 2 ? '#1e3a8a' : '#0f172a',
            paddingLeft: theme?.paddingLeft ? Math.round(theme.paddingLeft * 1.4) : 0,
            paddingRight: theme?.paddingRight ? Math.round(theme.paddingRight * 1.4) : 0,
            paddingY: 5,
            leftStripeColor: theme?.stripeColor,
          });
          chunks.forEach((c) => placePngBlock(c));
          cursorY += 2.5;
          renderedAnything = true;
        } else {
          const hText = cleanWinAnsiText(rawHeading);
          if (hText) {
            const lineH = vectorFontSize * 0.48 + 1.4;
            pdf.setFont('helvetica', 'bold');
            pdf.setFontSize(vectorFontSize);
            pdf.setTextColor(level <= 2 ? 30 : 15, level <= 2 ? 58 : 23, level <= 2 ? 138 : 42);
            const wrapped = pdf.splitTextToSize(hText, contentWidth);
            ensureSpace(wrapped.length * lineH + 6);
            cursorY += 2.5;
            drawVectorTextLines(wrapped, marginX, lineH, 4.4);
            cursorY += wrapped.length * lineH + 3;
            renderedAnything = true;
          }
        }
        i += 1;
        continue;
      }

      // 6. Bullet or numbered list
      const listMatch = trimmed.match(/^([-*+]|\d+[.)])\s+(.+)$/);
      if (listMatch) {
        const marker = /^\d/.test(listMatch[1]) ? `${listMatch[1]} ` : '•  ';
        const rawBody = listMatch[2].trim();
        if (needsRichRenderer(rawBody) || theme) {
          const chunks = await renderRichLinesToPngChunks(rawBody, {
            widthPx: RENDER_WIDTH_PX,
            fontSizePx: 16.5,
            bgColor: theme?.bgColor || '#ffffff',
            textColor: theme?.textColor || '#1f2937',
            paddingLeft: (theme?.paddingLeft ? Math.round(theme.paddingLeft * 1.4) : 0) + 10,
            paddingRight: theme?.paddingRight ? Math.round(theme.paddingRight * 1.4) : 0,
            paddingY: 4,
            leftStripeColor: theme?.stripeColor,
            prefixBadge: { text: marker, color: '#2563eb' },
          });
          chunks.forEach((c) => placePngBlock(c));
          cursorY += 2;
          renderedAnything = true;
        } else {
          const vectorMarker = marker.trim() === '•' ? '-' : marker.trim();
          const bodyText = cleanWinAnsiText(rawBody);
          if (bodyText) {
            pdf.setFont('helvetica', 'bold');
            pdf.setFontSize(10.5);
            const markerIndentMm = Math.max(7.5, pdf.getTextWidth(`${vectorMarker} `) + 3);
            pdf.setFont('helvetica', 'normal');
            pdf.setTextColor(31, 41, 55);
            const wrapped = pdf.splitTextToSize(bodyText, contentWidth - markerIndentMm);
            const lineH = 5.6;
            let lIdx = 0;
            while (lIdx < wrapped.length) {
              let availLines = Math.floor((bottomLimit - cursorY - 2) / lineH);
              if (availLines < 2 && wrapped.length - lIdx >= 2) {
                pdf.addPage();
                cursorY = topMargin;
                availLines = Math.floor((bottomLimit - cursorY - 2) / lineH);
              }
              availLines = Math.max(1, availLines);
              const chunk = wrapped.slice(lIdx, lIdx + availLines);
              ensureSpace(chunk.length * lineH + 1.5);
              if (lIdx === 0) {
                pdf.setFont('helvetica', 'bold');
                pdf.text(vectorMarker, marginX + 1.5, cursorY + 4.2);
              }
              pdf.setFont('helvetica', 'normal');
              drawVectorTextLines(chunk, marginX + markerIndentMm, lineH, 4.2);
              cursorY += chunk.length * lineH;
              lIdx += chunk.length;
            }
            cursorY += 2;
            renderedAnything = true;
          }
        }
        i += 1;
        continue;
      }

      // 7. Blockquote
      if (trimmed.startsWith('>')) {
        const rawQuote = trimmed.replace(/^>+\s*/, '').trim();
        if (needsRichRenderer(rawQuote) || theme) {
          const chunks = await renderRichLinesToPngChunks(rawQuote, {
            widthPx: RENDER_WIDTH_PX,
            fontSizePx: 16,
            baseItalic: true,
            bgColor: theme?.bgColor || '#f8fafc',
            textColor: '#475569',
            paddingLeft: (theme?.paddingLeft ? Math.round(theme.paddingLeft * 1.4) : 0) + 14,
            paddingRight: (theme?.paddingRight ? Math.round(theme.paddingRight * 1.4) : 0) + 8,
            paddingY: 6,
            leftStripeColor: '#93c5fd',
          });
          chunks.forEach((c) => placePngBlock(c));
          cursorY += 2.5;
          renderedAnything = true;
        } else {
          const qText = cleanWinAnsiText(rawQuote);
          if (qText) {
            pdf.setFont('helvetica', 'italic');
            pdf.setFontSize(10.5);
            pdf.setTextColor(71, 85, 105);
            const wrapped = pdf.splitTextToSize(qText, contentWidth - 7);
            const lineH = 5.5;
            let qIdx = 0;
            while (qIdx < wrapped.length) {
              let availLines = Math.floor((bottomLimit - cursorY - 3) / lineH);
              if (availLines < 2 && wrapped.length - qIdx >= 2) {
                pdf.addPage();
                cursorY = topMargin;
                availLines = Math.floor((bottomLimit - cursorY - 3) / lineH);
              }
              availLines = Math.max(1, availLines);
              const chunk = wrapped.slice(qIdx, qIdx + availLines);
              const blockH = chunk.length * lineH + 3;
              ensureSpace(blockH);
              pdf.setFillColor(147, 197, 253);
              pdf.rect(marginX, cursorY, 1.5, blockH - 1, 'F');
              drawVectorTextLines(chunk, marginX + 5, lineH, 4.3);
              cursorY += blockH;
              qIdx += chunk.length;
            }
            cursorY += 2.2;
            renderedAnything = true;
          }
        }
        i += 1;
        continue;
      }

      // 8. Markdown paragraph (with pure Canvas2D + MathJax inline SVG whenever math/Unicode or theorem styling is present)
      const isTheoremLead = /^\*\*(?:Theorem|Lemma|Corollary|Proposition|Definition|Proof|Axiom)[^*]*\*\*/i.test(
        trimmed
      );
      if (needsRichRenderer(trimmed) || theme || isTheoremLead) {
        const chunks = await renderRichLinesToPngChunks(trimmed, {
          widthPx: RENDER_WIDTH_PX,
          fontSizePx: 16.5,
          bgColor: theme?.bgColor || (isTheoremLead ? '#eff6ff' : '#ffffff'),
          textColor: theme?.textColor || '#111827',
          paddingLeft: theme?.paddingLeft ? Math.round(theme.paddingLeft * 1.4) : isTheoremLead ? 14 : 0,
          paddingRight: theme?.paddingRight ? Math.round(theme.paddingRight * 1.4) : isTheoremLead ? 10 : 0,
          paddingY: theme ? 5 : isTheoremLead ? 7 : 4,
          leftStripeColor: theme?.stripeColor || (isTheoremLead ? '#2563eb' : undefined),
        });
        chunks.forEach((c) => placePngBlock(c));
        cursorY += 2.5;
        renderedAnything = true;
      } else {
        const paraText = cleanWinAnsiText(trimmed);
        if (paraText) {
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(11);
          pdf.setTextColor(17, 24, 39);
          const wrapped = pdf.splitTextToSize(paraText, contentWidth);
          const lineH = 5.8;
          let pIdx = 0;
          while (pIdx < wrapped.length) {
            let availLines = Math.floor((bottomLimit - cursorY - 1) / lineH);
            if (availLines < 2 && wrapped.length - pIdx >= 2) {
              pdf.addPage();
              cursorY = topMargin;
              availLines = Math.floor((bottomLimit - cursorY - 1) / lineH);
            }
            availLines = Math.max(1, availLines);
            const chunk = wrapped.slice(pIdx, pIdx + availLines);
            ensureSpace(chunk.length * lineH + 0.5);
            drawVectorTextLines(chunk, marginX, lineH, 4.4);
            cursorY += chunk.length * lineH;
            pIdx += chunk.length;
          }
          cursorY += 2.8;
          renderedAnything = true;
        }
      }
      i += 1;
    }
  };

  for (const block of blocks) {
    if (block.kind === 'theorem') {
      const label = (block.envLabel || 'Theorem').toUpperCase();
      const headerLabel = block.envTitle ? `${label} (${block.envTitle})` : label;
      const stripe = block.isProof ? '#0f766e' : '#2563eb';
      const bg = block.isProof ? '#f0fdfa' : '#eff6ff';

      const headerChunks = await renderRichLinesToPngChunks(headerLabel, {
        widthPx: RENDER_WIDTH_PX,
        fontSizePx: 17,
        baseBold: true,
        bgColor: bg,
        textColor: block.isProof ? '#115e59' : '#1e3a8a',
        paddingLeft: 14,
        paddingRight: 10,
        paddingY: 7,
        leftStripeColor: stripe,
      });
      headerChunks.forEach((c) => placePngBlock(c));

      await renderMarkdownLines(block.body, {
        bgColor: bg,
        textColor: '#0f172a',
        stripeColor: stripe,
        paddingLeft: 10,
        paddingRight: 8,
      });
      cursorY += 3;
      renderedAnything = true;
    } else {
      await renderMarkdownLines(block.body);
    }
  }

  if (!renderedAnything) {
    const rawFallback = (options.content || '').trim();
    if (rawFallback && (hasNonWinAnsiChars(rawFallback) || containsRtlChars(rawFallback) || hasLatexSyntax(rawFallback))) {
      const chunks = await renderRichLinesToPngChunks(rawFallback, {
        widthPx: RENDER_WIDTH_PX,
        fontSizePx: 16.5,
        bgColor: '#ffffff',
        textColor: '#111827',
        paddingY: 4,
      });
      chunks.forEach((c) => placePngBlock(c));
    } else {
      const fallback =
        cleanWinAnsiText(rawFallback) || 'No printable text content found in this selection.';
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(11);
      pdf.setTextColor(17, 24, 39);
      const wrapped = pdf.splitTextToSize(fallback, contentWidth);
      const lineH = 5.8;
      let fIdx = 0;
      while (fIdx < wrapped.length) {
        const availLines = Math.max(1, Math.floor((bottomLimit - cursorY - 1) / lineH));
        const chunk = wrapped.slice(fIdx, fIdx + availLines);
        ensureSpace(chunk.length * lineH + 0.5);
        drawVectorTextLines(chunk, marginX, lineH, 4.4);
        cursorY += chunk.length * lineH;
        fIdx += chunk.length;
      }
    }
  }

  // Page numbers & clean footer on every page
  const totalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    pdf.setPage(p);
    pdf.setDrawColor(226, 232, 240);
    pdf.setLineWidth(0.3);
    pdf.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text('Super Nexa Pro  |  Architected by Deepak Patil', marginX, pageHeight - 8.5);
    pdf.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 8.5, { align: 'right' });
  }

  savePdfToDevice(pdf, safeFilename);
  return { ok: true, filename: safeFilename, pageCount: totalPages };
}

export async function downloadTableElementAsPdf(
  tableEl: HTMLTableElement,
  filename = `nexa-table-${Date.now()}.pdf`
): Promise<PdfExportResult> {
  const rows = Array.from(tableEl.querySelectorAll('tr'));
  const mdLines: string[] = [];

  rows.forEach((tr, idx) => {
    const cells = Array.from(tr.querySelectorAll('th, td')).map((cell) => {
      const cloned = cell.cloneNode(true) as HTMLElement;
      cloned.querySelectorAll('.katex').forEach((katexEl) => {
        const ann = katexEl.querySelector('annotation[encoding="application/x-tex"]');
        if (ann?.textContent) {
          const isDisplay = katexEl.classList.contains('katex-display');
          katexEl.replaceWith(document.createTextNode(isDisplay ? `$$${ann.textContent}$$` : `$${ann.textContent}$`));
        }
      });
      return (cloned.textContent || '').replace(/\s+/g, ' ').replace(/\|/g, '/').trim();
    });
    if (cells.length === 0) return;
    mdLines.push(`| ${cells.join(' | ')} |`);
    if (idx === 0) {
      mdLines.push(`| ${cells.map(() => '---').join(' | ')} |`);
    }
  });

  return await downloadMarkdownAsPdf({
    title: 'SUPER NEXA | SCHEDULE & TABLE',
    content: mdLines.join('\n') || 'Empty table',
    filename,
  });
}

export function extractLatestTextForPdf(
  messages: Array<{ role: string; parts: Array<{ text?: string; actionCard?: any; htmlFile?: { name: string; content: string } }> }>
): { title: string; content: string } | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.role !== 'assistant') continue;
    const chunks: string[] = [];
    for (const part of msg.parts || []) {
      if (part.text?.trim()) chunks.push(part.text.trim());
      if (part.actionCard?.kind === 'email') {
        chunks.push(
          `## Email Draft: ${part.actionCard.subject || ''}\nTo: ${part.actionCard.to || ''}\n\n${part.actionCard.body || ''}`
        );
      } else if (part.actionCard?.kind === 'vscode' && part.actionCard.code) {
        chunks.push(
          `## Code: ${part.actionCard.filename || 'code'}\n\`\`\`${part.actionCard.language || ''}\n${part.actionCard.code}\n\`\`\``
        );
      } else if (part.htmlFile?.content) {
        chunks.push(part.htmlFile.content);
      }
    }
    const merged = chunks.join('\n\n').trim();
    if (merged) {
      const firstHeading = merged.match(/^#{1,3}\s+(.+)$/m)?.[1];
      return {
        title: firstHeading ? firstHeading.slice(0, 60) : 'SUPER NEXA | DOCUMENT',
        content: merged,
      };
    }
  }
  return null;
}

export function extractLatestHtmlForPdf(
  messages: Array<{
    role: string;
    parts: Array<{
      text?: string;
      actionCard?: any;
      htmlFile?: { name: string; content: string };
    }>;
  }>
): { html: string; filename: string; title: string } | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    const parts = msg.parts || [];

    for (let pIdx = parts.length - 1; pIdx >= 0; pIdx--) {
      const part = parts[pIdx];

      if (part.htmlFile?.content?.trim()) {
        const baseName = (part.htmlFile.name || 'document.html').replace(/\.(?:html?|xhtml)$/i, '');
        return {
          html: part.htmlFile.content,
          filename: `${baseName || 'html-document'}.pdf`,
          title: baseName || 'HTML Document',
        };
      }

      if (part.actionCard?.kind === 'vscode') {
        const allFiles: Array<{ filename: string; language?: string; code: string }> =
          Array.isArray(part.actionCard.files) && part.actionCard.files.length > 0
            ? part.actionCard.files
            : part.actionCard.code
            ? [
                {
                  filename: part.actionCard.filename || 'index.html',
                  language: part.actionCard.language,
                  code: part.actionCard.code,
                },
              ]
            : [];

        const htmlFile = allFiles.find(
          (f) =>
            /\.(?:html?|xhtml)$/i.test(f.filename || '') ||
            (f.language || '').toLowerCase() === 'html' ||
            isHtmlDocumentContent(f.code)
        );
        if (htmlFile?.code?.trim()) {
          const baseName = (htmlFile.filename || 'index.html').replace(/\.(?:html?|xhtml)$/i, '');
          return {
            html: htmlFile.code,
            filename: `${baseName || 'html-document'}.pdf`,
            title: baseName || 'HTML Document',
          };
        }
      }

      if (part.text?.trim()) {
        const htmlFenceRegex = /```(?:html|htm|xhtml)?\s*\n([\s\S]*?)```/gi;
        let lastFenceHtml = '';
        let m: RegExpExecArray | null;
        while ((m = htmlFenceRegex.exec(part.text)) !== null) {
          const body = (m[1] || '').trim();
          if (body && (/\b(?:<!doctype|<html|<body|<div|<table|<h1|<style)\b/i.test(body) || m[0].toLowerCase().startsWith('```html'))) {
            lastFenceHtml = body;
          }
        }
        if (lastFenceHtml) {
          return {
            html: lastFenceHtml,
            filename: 'html-document.pdf',
            title: 'HTML Document',
          };
        }
        if (isHtmlDocumentContent(part.text)) {
          return {
            html: part.text.trim(),
            filename: 'html-document.pdf',
            title: 'HTML Document',
          };
        }
      }
    }
  }
  return null;
}

function normalizeCssColorExpr(expr: string, doc: Document): string {
  try {
    const probe = doc.createElement('span');
    probe.style.color = '';
    probe.style.color = expr;
    if (!probe.style.color) return expr;
    probe.style.display = 'none';
    doc.body.appendChild(probe);
    const resolved = doc.defaultView?.getComputedStyle(probe).color || '';
    doc.body.removeChild(probe);
    if (resolved && !/oklch|oklab|color-mix|\blab\(|\blch\(/i.test(resolved)) {
      return resolved;
    }
  } catch {
    // ignore invalid CSS color expression
  }
  return expr;
}

function normalizeUnsupportedCssColors(cssText: string, doc: Document): string {
  if (!cssText || !/(?:oklch|oklab|color-mix|\blab\(|\blch\()/i.test(cssText)) return cssText;
  return cssText.replace(/(?:oklch|oklab|color-mix|lab|lch)\([^;{}]+\)/gi, (match) => {
    const normalized = normalizeCssColorExpr(match, doc);
    if (!/(?:oklch|oklab|color-mix|\blab\(|\blch\()/i.test(normalized)) {
      return normalized;
    }
    return '#1e293b';
  });
}

function sanitizeHtmlForPdf(rawHtml: string): { preparedHtml: string; extractedTitle: string } {
  const titleMatch = rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const extractedTitle = titleMatch?.[1]?.replace(/<[^>]+>/g, '').trim() || '';

  // Remove script execution and inline event handlers while keeping styles, SVG, tables, images, and exact content intact
  let safe = rawHtml
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src|action)\s*=\s*(["'])\s*javascript:[\s\S]*?\2/gi, '$1=$2#$2');

  const printHelperCss = `
<style data-nexa-pdf-normalize>
  *, *::before, *::after {
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
    box-sizing: border-box !important;
    text-rendering: auto !important;
    font-variant-ligatures: none !important;
  }
  html, body {
    height: auto !important;
    min-height: 0 !important;
    max-width: 100% !important;
    overflow: visible !important;
    letter-spacing: normal !important;
  }
  p, li, td, th, div, span {
    overflow-wrap: anywhere !important;
  }
  img, svg { max-width: 100% !important; }
  table { max-width: 100% !important; }
  pre, code { white-space: pre-wrap !important; overflow-wrap: anywhere !important; max-width: 100% !important; }
</style>`;

  const hasDocWrapper = /<html[\s>]|<body[\s>]/i.test(safe);
  if (!hasDocWrapper) {
    return {
      extractedTitle,
      preparedHtml: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px 34px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans", "Helvetica Neue", Arial, sans-serif;
      color: #111827;
      background: #ffffff;
      line-height: 1.6;
      font-size: 15px;
    }
    h1, h2, h3, h4 { color: #0f172a; margin-top: 1.1em; margin-bottom: 0.45em; line-height: 1.3; }
    table { border-collapse: collapse; width: 100%; margin: 12px 0; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; }
    pre, code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; background: #f8fafc; }
    pre { padding: 12px; border-radius: 6px; border: 1px solid #e2e8f0; white-space: pre-wrap; }
    blockquote { border-left: 3px solid #94a3b8; margin: 10px 0; padding: 4px 12px; color: #334155; }
  </style>
  ${printHelperCss}
</head>
<body>${safe}</body>
</html>`,
    };
  }

  if (/<\/head>/i.test(safe)) {
    safe = safe.replace(/<\/head>/i, `${printHelperCss}</head>`);
  } else if (/<body[\s>]/i.test(safe)) {
    safe = safe.replace(/<body([\s>])/i, `<head><meta charset="utf-8" />${printHelperCss}</head><body$1`);
  } else {
    safe = `${printHelperCss}${safe}`;
  }

  return { preparedHtml: safe, extractedTitle };
}

function resolveOpaqueBgColor(doc: Document): string {
  const candidates = [
    doc.body ? doc.defaultView?.getComputedStyle(doc.body).backgroundColor : '',
    doc.documentElement ? doc.defaultView?.getComputedStyle(doc.documentElement).backgroundColor : '',
  ];
  for (const bg of candidates) {
    if (!bg) continue;
    const lower = bg.toLowerCase().trim();
    if (lower === 'transparent' || lower === 'rgba(0, 0, 0, 0)') continue;
    const rgbaMatch = lower.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/);
    if (rgbaMatch) {
      const alpha = rgbaMatch[4] !== undefined ? Number(rgbaMatch[4]) : 1;
      if (alpha < 0.08) continue;
      return `rgb(${rgbaMatch[1]}, ${rgbaMatch[2]}, ${rgbaMatch[3]})`;
    }
    return bg;
  }
  return '#ffffff';
}

interface HtmlSlice {
  y: number;
  height: number;
}

function computeSmartHtmlPageSlices(
  doc: Document,
  totalHeightPx: number,
  pageSliceHeightPx: number
): HtmlSlice[] {
  if (totalHeightPx <= pageSliceHeightPx + 4) {
    return [{ y: 0, height: totalHeightPx }];
  }

  const win = doc.defaultView;
  const scrollOffsetY = win?.scrollY || 0;
  const atomicRanges: Array<{ top: number; bottom: number; height: number }> = [];
  const forcedBreaks = new Set<number>();

  // 1. Inspect block/table/image/heading/paragraph elements for explicit page breaks and atomic boundaries
  const allBlocks = doc.body.querySelectorAll(
    'tr, thead, p, div, td, th, h1, h2, h3, h4, h5, h6, img, svg, figure, blockquote, pre, li, hr, section, article, .page-break, .no-break, [data-page-break]'
  );
  allBlocks.forEach((el) => {
    const style = win?.getComputedStyle(el);
    if (!style || style.display === 'none' || style.visibility === 'hidden') return;
    const rect = el.getBoundingClientRect();
    const top = rect.top + scrollOffsetY;
    const bottom = rect.bottom + scrollOffsetY;
    const height = bottom - top;

    if (
      style.pageBreakBefore === 'always' ||
      style.breakBefore === 'page' ||
      el.classList.contains('page-break') ||
      el.hasAttribute('data-page-break')
    ) {
      if (top > 10 && top < totalHeightPx - 10) {
        forcedBreaks.add(Math.round(top));
      }
    }
    if (style.pageBreakAfter === 'always' || style.breakAfter === 'page') {
      if (bottom > 10 && bottom < totalHeightPx - 10) {
        forcedBreaks.add(Math.round(bottom));
      }
    }

    if (height >= 6 && height <= pageSliceHeightPx * 0.45) {
      atomicRanges.push({ top: top - 2, bottom: bottom + 2, height: height + 4 });
    }
  });

  // 2. Inspect actual rendered text line boxes inside paragraphs/cells/divs so no text line gets sliced in half
  try {
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    const range = doc.createRange();
    let textNode: Node | null;
    while ((textNode = walker.nextNode())) {
      if (!textNode.nodeValue || !textNode.nodeValue.trim()) continue;
      const parentEl = textNode.parentElement;
      if (!parentEl) continue;
      const pStyle = win?.getComputedStyle(parentEl);
      if (pStyle && (pStyle.display === 'none' || pStyle.visibility === 'hidden')) continue;
      range.selectNodeContents(textNode);
      const clientRects = range.getClientRects();
      for (let i = 0; i < clientRects.length; i++) {
        const r = clientRects[i];
        if (r.width < 1 || r.height < 2) continue;
        const top = r.top + scrollOffsetY - 3;
        const bottom = r.bottom + scrollOffsetY + 3;
        if (r.height <= pageSliceHeightPx * 0.35) {
          atomicRanges.push({ top, bottom, height: bottom - top });
        }
      }
    }
  } catch {
    // TreeWalker/Range fallback gracefully skipped if unavailable
  }

  const sortedForcedBreaks = Array.from(forcedBreaks).sort((a, b) => a - b);
  const slices: HtmlSlice[] = [];
  let currentY = 0;

  while (currentY < totalHeightPx - 1) {
    const remaining = totalHeightPx - currentY;
    if (remaining <= pageSliceHeightPx + 2) {
      slices.push({ y: currentY, height: remaining });
      break;
    }

    const idealEnd = currentY + pageSliceHeightPx;
    let chosenEnd = idealEnd;

    // Check if an explicit CSS page break falls before idealEnd
    const forcedBreakInRange = sortedForcedBreaks.find((b) => b > currentY + 24 && b <= idealEnd);
    if (forcedBreakInRange !== undefined) {
      chosenEnd = forcedBreakInRange;
    } else {
      // Find the earliest atomic box/line straddling idealEnd so we break cleanly BEFORE it
      let bestTop = idealEnd;
      const minAcceptableEnd = currentY + pageSliceHeightPx * 0.32;
      for (const box of atomicRanges) {
        if (box.top < idealEnd + 1 && box.bottom > idealEnd - 1) {
          const candidateTop = Math.floor(box.top) - 2;
          if (candidateTop >= minAcceptableEnd && candidateTop < bestTop) {
            bestTop = candidateTop;
          }
        }
      }
      chosenEnd = Math.max(currentY + 24, bestTop);
    }

    const sliceH = Math.min(totalHeightPx - currentY, Math.max(24, chosenEnd - currentY));
    slices.push({ y: currentY, height: sliceH });
    currentY += sliceH;
  }

  return slices;
}

function parseRgbTuple(cssColor: string): [number, number, number] {
  const c = (cssColor || '').trim().toLowerCase();
  if (c.startsWith('#')) {
    let hex = c.slice(1);
    if (hex.length === 3) hex = hex.split('').map((ch) => ch + ch).join('');
    if (hex.length === 6) {
      const n = parseInt(hex, 16);
      if (Number.isFinite(n)) {
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      }
    }
  }
  const rgbMatch = c.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (rgbMatch) {
    return [
      Math.max(0, Math.min(255, Number(rgbMatch[1]))),
      Math.max(0, Math.min(255, Number(rgbMatch[2]))),
      Math.max(0, Math.min(255, Number(rgbMatch[3]))),
    ];
  }
  return [255, 255, 255];
}

/**
 * Converts any HTML file or HTML string into a crisp, paginated multi-page PDF
 * while preserving the exact HTML content, layout, styles, tables, SVG, and Unicode text.
 */
export async function downloadHtmlAsPdf(options: HtmlPdfExportOptions): Promise<PdfExportResult> {
  const rawHtml = options.html || '';
  if (!rawHtml.trim()) {
    throw new Error('HTML content is empty.');
  }

  const { preparedHtml, extractedTitle } = sanitizeHtmlForPdf(rawHtml);
  const baseFilename =
    options.filename ||
    options.title ||
    extractedTitle ||
    'nexa-html-document';
  const safeFilename = sanitizeFilename(baseFilename.replace(/\.(?:html?|xhtml)$/i, ''));

  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', 'allow-same-origin');
  iframe.style.position = 'fixed';
  iframe.style.left = '-12000px';
  iframe.style.top = '0';
  iframe.style.width = '794px';
  iframe.style.height = '1123px';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  iframe.style.border = '0';
  iframe.style.background = '#ffffff';
  document.body.appendChild(iframe);

  try {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iframeDoc) {
      throw new Error('Could not initialize isolated HTML renderer.');
    }

    iframeDoc.open();
    iframeDoc.write(preparedHtml);
    iframeDoc.close();

    // Inject Noto fonts into isolated iframe if non-Latin scripts are present without local font coverage
    const htmlPlainText = iframeDoc.body?.innerText || rawHtml;
    for (const cfg of SCRIPT_FONT_CONFIGS) {
      if (cfg.regex.test(htmlPlainText) && !systemFontRendersPair(cfg.pair)) {
        const link = iframeDoc.createElement('link');
        link.rel = 'stylesheet';
        link.href = cfg.googleHref;
        iframeDoc.head?.appendChild(link);
      }
    }

    // Wait for fonts, stylesheets, and images inside the isolated iframe
    await Promise.race([
      (iframeDoc as any).fonts?.ready || Promise.resolve(),
      new Promise((r) => setTimeout(r, 2500)),
    ]);

    const imgs = Array.from(iframeDoc.querySelectorAll('img'));
    if (imgs.length > 0) {
      await Promise.all(
        imgs.map(
          (img) =>
            new Promise<void>((resolve) => {
              if (img.complete) {
                resolve();
                return;
              }
              const timer = setTimeout(resolve, 3000);
              const done = () => {
                clearTimeout(timer);
                resolve();
              };
              img.addEventListener('load', done, { once: true });
              img.addEventListener('error', done, { once: true });
            })
        )
      );
    }

    // Normalize unsupported CSS color functions (oklch/oklab/color-mix) inside user <style> sheets
    iframeDoc.querySelectorAll('style').forEach((styleEl) => {
      if (styleEl.textContent) {
        styleEl.textContent = normalizeUnsupportedCssColors(styleEl.textContent, iframeDoc);
      }
    });

    // Make gradient-clipped transparent text (`background-clip: text`) visible for html2canvas
    const iframeWin = iframeDoc.defaultView;
    if (iframeWin && iframeDoc.body) {
      iframeDoc.body.querySelectorAll('*').forEach((node) => {
        const el = node as HTMLElement;
        const st = iframeWin.getComputedStyle(el);
        const bgClip = st.backgroundClip || (st as any).webkitBackgroundClip || '';
        const fillCol = (st as any).webkitTextFillColor || st.color || '';
        if (bgClip === 'text' && (fillCol === 'rgba(0, 0, 0, 0)' || fillCol === 'transparent')) {
          el.style.setProperty('-webkit-background-clip', 'border-box', 'important');
          el.style.setProperty('background-clip', 'border-box', 'important');
          el.style.setProperty('background-image', 'none', 'important');
          el.style.setProperty('-webkit-text-fill-color', '#0f172a', 'important');
          el.style.setProperty('color', '#0f172a', 'important');
        }
      });
    }

    // Let layout settle across two animation frames
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    // Keep readable A4 width (794px) unless genuinely needed, capped at 960px so text never shrinks tiny
    const initialScrollW = Math.max(
      iframeDoc.documentElement?.scrollWidth || 0,
      iframeDoc.body?.scrollWidth || 0
    );
    const targetRenderWidth = Math.min(Math.max(794, initialScrollW > 830 ? initialScrollW + 12 : 794), 960);
    if (targetRenderWidth !== 794) {
      iframe.style.width = `${targetRenderWidth}px`;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }

    const renderWidthPx = Math.max(
      targetRenderWidth,
      Math.min(960, Math.max(iframeDoc.documentElement?.scrollWidth || 0, iframeDoc.body?.scrollWidth || 0))
    );
    const totalHeightPx = Math.max(
      iframeDoc.documentElement?.scrollHeight || 0,
      iframeDoc.body?.scrollHeight || 0,
      120
    );

    iframe.style.height = `${totalHeightPx + 40}px`;
    await new Promise((r) => requestAnimationFrame(() => r(undefined)));

    const rootBgColor = resolveOpaqueBgColor(iframeDoc);
    const useLandscape = renderWidthPx >= 920 && totalHeightPx <= renderWidthPx * 1.15;
    const pdf = new jsPDF({
      orientation: useLandscape ? 'l' : 'p',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pageWidthMm = pdf.internal.pageSize.getWidth();
    const pageHeightMm = pdf.internal.pageSize.getHeight();
    const marginMm = 8;
    const printableWidthMm = pageWidthMm - marginMm * 2;
    const printableHeightMm = pageHeightMm - marginMm * 2;
    const pageSliceHeightPx = Math.floor((printableHeightMm / printableWidthMm) * renderWidthPx);

    const slices = computeSmartHtmlPageSlices(iframeDoc, totalHeightPx, pageSliceHeightPx);

    // Choose high crisp scale without exceeding browser canvas memory limits
    let captureScale = renderWidthPx > 900 ? 1.85 : 2.25;
    if (totalHeightPx * captureScale > 10000) {
      captureScale = Math.max(1.35, Math.min(2, Math.floor((9500 / totalHeightPx) * 100) / 100));
    }

    const captureWithOptions = async (extra: Record<string, any> = {}) => {
      return await html2canvas(iframeDoc.documentElement, {
        scale: extra.scale ?? captureScale,
        useCORS: true,
        allowTaint: false,
        logging: false,
        backgroundColor: rootBgColor,
        width: renderWidthPx,
        windowWidth: renderWidthPx,
        scrollX: 0,
        scrollY: 0,
        imageTimeout: 4000,
        ...extra,
      });
    };

    const findCleanWhitespaceRow = (
      canvas: HTMLCanvasElement,
      startRow: number,
      targetEndRow: number,
      bgTuple: [number, number, number]
    ): number => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return targetEndRow;
      const w = canvas.width;
      const minRow = Math.max(startRow + 40, targetEndRow - Math.round(canvas.width * 0.22));
      const maxRow = Math.min(canvas.height - 1, targetEndRow + 8);
      if (minRow >= maxRow) return targetEndRow;
      try {
        const bandH = maxRow - minRow + 1;
        const data = ctx.getImageData(0, minRow, w, bandH).data;
        const stepX = Math.max(1, Math.floor(w / 180));
        const isBlankRow = (relY: number) => {
          const base = relY * w * 4;
          for (let x = 0; x < w; x += stepX) {
            const p = base + x * 4;
            if (
              Math.abs(data[p] - bgTuple[0]) > 14 ||
              Math.abs(data[p + 1] - bgTuple[1]) > 14 ||
              Math.abs(data[p + 2] - bgTuple[2]) > 14
            ) {
              return false;
            }
          }
          return true;
        };
        let consecutive = 0;
        for (let relY = bandH - 1; relY >= 0; relY--) {
          if (isBlankRow(relY)) {
            consecutive++;
            if (consecutive >= 6) {
              return minRow + relY + 3;
            }
          } else {
            consecutive = 0;
          }
        }
      } catch {
        // fallback cleanly
      }
      return targetEndRow;
    };

    const canCaptureWholeDoc = totalHeightPx * captureScale <= 10500 && renderWidthPx * captureScale <= 5500;

    if (canCaptureWholeDoc) {
      let fullCanvas: HTMLCanvasElement;
      try {
        fullCanvas = await captureWithOptions({ height: totalHeightPx, windowHeight: totalHeightPx });
      } catch {
        // Retry with inline SVG/cross-origin safety fallback
        iframeDoc.querySelectorAll('img').forEach((img) => {
          const src = img.getAttribute('src') || '';
          if (/^https?:\/\//i.test(src) && !src.startsWith(window.location.origin)) {
            img.setAttribute('data-orig-src', src);
            img.removeAttribute('src');
          }
        });
        fullCanvas = await captureWithOptions({
          scale: Math.min(captureScale, 1.8),
          height: totalHeightPx,
          windowHeight: totalHeightPx,
        });
      }

      const scaleFactor = fullCanvas.width / renderWidthPx;
      const bgTuple = parseRgbTuple(rootBgColor);
      const maxCanvasPageH = Math.floor(pageSliceHeightPx * scaleFactor);
      let srcY = 0;
      let pageNum = 0;

      while (srcY < fullCanvas.height - 2) {
        if (pageNum > 0) pdf.addPage();
        pageNum += 1;

        pdf.setFillColor(rootBgColor);
        pdf.rect(0, 0, pageWidthMm, pageHeightMm, 'F');

        const remainingCanvasH = fullCanvas.height - srcY;
        let nextSrcY: number;
        if (remainingCanvasH <= maxCanvasPageH + 4) {
          nextSrcY = fullCanvas.height;
        } else {
          // Prefer DOM smart boundary if within range, then snap strictly onto blank whitespace pixels so lines NEVER slice
          const matchingSlice = slices.find(
            (s) => Math.round(s.y * scaleFactor) <= srcY + 12 && Math.round((s.y + s.height) * scaleFactor) > srcY + 40
          );
          const smartTargetY = matchingSlice
            ? Math.min(srcY + maxCanvasPageH, Math.round((matchingSlice.y + matchingSlice.height) * scaleFactor))
            : srcY + maxCanvasPageH;
          nextSrcY = findCleanWhitespaceRow(fullCanvas, srcY, smartTargetY, bgTuple);
          if (nextSrcY <= srcY + 24) nextSrcY = srcY + maxCanvasPageH;
        }

        const srcH = Math.max(1, nextSrcY - srcY);
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = fullCanvas.width;
        pageCanvas.height = srcH;

        const ctx = pageCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = rootBgColor;
          ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
          ctx.drawImage(fullCanvas, 0, srcY, fullCanvas.width, srcH, 0, 0, fullCanvas.width, srcH);
        }

        const imgData = pageCanvas.toDataURL('image/png');
        const renderHeightMm = (srcH / fullCanvas.width) * printableWidthMm;
        pdf.addImage(
          imgData,
          'PNG',
          marginMm,
          marginMm,
          printableWidthMm,
          Math.min(printableHeightMm, renderHeightMm),
          undefined,
          'FAST'
        );
        srcY = nextSrcY;
      }

      savePdfToDevice(pdf, safeFilename);
      return { ok: true, filename: safeFilename, pageCount: Math.max(1, pageNum) };
    } else {
      // Very tall multi-page HTML: capture each page slice independently to stay crisp and within canvas limits
      const perPageScale = Math.min(2, Math.max(1.5, 1600 / renderWidthPx));
      for (let idx = 0; idx < slices.length; idx++) {
        const slice = slices[idx];
        if (idx > 0) pdf.addPage();

        pdf.setFillColor(rootBgColor);
        pdf.rect(0, 0, pageWidthMm, pageHeightMm, 'F');

        let sliceCanvas: HTMLCanvasElement;
        try {
          sliceCanvas = await captureWithOptions({
            scale: perPageScale,
            y: slice.y,
            height: slice.height,
            windowHeight: slice.height,
          });
        } catch {
          sliceCanvas = await captureWithOptions({
            scale: 1.4,
            y: slice.y,
            height: slice.height,
            windowHeight: slice.height,
          });
        }

        const imgData = sliceCanvas.toDataURL('image/png');
        const renderHeightMm = (slice.height / renderWidthPx) * printableWidthMm;
        pdf.addImage(
          imgData,
          'PNG',
          marginMm,
          marginMm,
          printableWidthMm,
          Math.min(printableHeightMm, renderHeightMm),
          undefined,
          'FAST'
        );
      }
    }

    savePdfToDevice(pdf, safeFilename);
    return { ok: true, filename: safeFilename, pageCount: slices.length };
  } finally {
    iframe.remove();
  }
}
