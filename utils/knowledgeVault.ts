export type VaultSourceType = 'note' | 'file' | 'url' | 'chat' | 'audio';

export interface VaultItem {
  id: string;
  title: string;
  content: string;
  sourceType: VaultSourceType;
  sourceUrl?: string;
  embedding?: number[];
  createdAt: number;
}

export interface VaultMatch {
  id: string;
  title: string;
  score: number;
  excerpt: string;
}

const VAULT_STORAGE_KEY = 'nexa_knowledge_vault_v1';
const URLS_STORAGE_KEY = 'nexa_knowledge_urls_v1';

export function loadVaultItems(): VaultItem[] {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveVaultItems(items: VaultItem[]): void {
  try {
    localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(items.slice(0, 60)));
  } catch {
    try {
      const compact = items.slice(0, 40).map((it, idx) => (idx > 20 ? { ...it, embedding: undefined } : it));
      localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // ignore storage errors
    }
  }
}

export function loadSavedVaultUrls(): string {
  try {
    return localStorage.getItem(URLS_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveVaultUrls(urlsText: string): void {
  try {
    localStorage.setItem(URLS_STORAGE_KEY, urlsText);
  } catch {
    // ignore storage errors
  }
}

export async function embedTextsForVault(texts: string[]): Promise<number[][]> {
  if (!texts.length) return [];
  const res = await fetch('/api/knowledge/embed', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ texts }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || 'Could not index note embedding.');
  }
  const data = await res.json();
  return Array.isArray(data?.embeddings) ? data.embeddings : [];
}

export async function askKnowledgeVault(params: {
  query: string;
  items: VaultItem[];
  urls: string[];
}): Promise<{ answer: string; matches: VaultMatch[] }> {
  const res = await fetch('/api/knowledge/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: params.query,
      items: params.items.map((it) => ({
        id: it.id,
        title: it.title,
        content: it.content,
        embedding: it.embedding,
      })),
      urls: params.urls,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Could not query Knowledge Vault.');
  }
  return {
    answer: String(data?.answer || ''),
    matches: Array.isArray(data?.matches) ? data.matches : [],
  };
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export async function extractTextFromUploadedDocument(
  file: File
): Promise<{ title: string; content: string }> {
  const name = file.name || 'Document';
  const lower = name.toLowerCase();
  const isPlainText =
    /\.(txt|md|markdown|csv|tsv|json|html|htm|xml|svg|js|jsx|ts|tsx|py|java|cpp|c|cs|go|rs|sql|yaml|yml|log)$/i.test(
      lower
    ) || file.type.startsWith('text/');

  if (isPlainText) {
    const text = (await file.text()).trim();
    if (!text) {
      throw new Error(`"${name}" appears empty.`);
    }
    return {
      title: name,
      content: text.slice(0, 18000),
    };
  }

  if (lower.endsWith('.pdf') || file.type === 'application/pdf' || file.type.startsWith('image/')) {
    const base64 = await readFileAsBase64(file);
    const mimeType = file.type || (lower.endsWith('.pdf') ? 'application/pdf' : 'image/png');
    const res = await fetch('/api/chat/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType, data: base64 } },
              {
                text: 'Extract the full readable text, section headings, formulas, and key bullet points from this document accurately. Output clean Markdown text without intro commentary.',
              },
            ],
          },
        ],
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `Could not extract text from ${name}.`);
    }
    const extracted = String(data?.text || '').trim();
    if (!extracted) {
      throw new Error(`No readable text was found in ${name}.`);
    }
    return {
      title: name,
      content: extracted.slice(0, 18000),
    };
  }

  throw new Error(`Unsupported file format (${name}). Upload TXT, MD, CSV, JSON, HTML, PDF, or Image.`);
}
