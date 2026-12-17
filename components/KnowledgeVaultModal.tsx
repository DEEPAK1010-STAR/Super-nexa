import React, { useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  BookOpen,
  Check,
  Copy,
  Database,
  FileUp,
  Globe,
  Loader2,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  askKnowledgeVault,
  embedTextsForVault,
  extractTextFromUploadedDocument,
  loadSavedVaultUrls,
  loadVaultItems,
  saveVaultItems,
  saveVaultUrls,
  VaultItem,
  VaultMatch,
} from '../utils/knowledgeVault';

interface KnowledgeVaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  latestAssistantText?: string;
  onSendToChat?: (text: string) => void;
}

export const KnowledgeVaultModal: React.FC<KnowledgeVaultModalProps> = ({
  isOpen,
  onClose,
  latestAssistantText,
  onSendToChat,
}) => {
  const [items, setItems] = useState<VaultItem[]>(() => loadVaultItems());
  const [urlsInput, setUrlsInput] = useState<string>(() => loadSavedVaultUrls());
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [showComposer, setShowComposer] = useState(false);

  const [query, setQuery] = useState('');
  const [answer, setAnswer] = useState('');
  const [matches, setMatches] = useState<VaultMatch[]>([]);

  const [isSavingNote, setIsSavingNote] = useState(false);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const [copiedAnswer, setCopiedAnswer] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const updateVault = (next: VaultItem[]) => {
    setItems(next);
    saveVaultItems(next);
  };

  const handleAddNote = async (
    titleOverride?: string,
    contentOverride?: string,
    sourceType: VaultItem['sourceType'] = 'note'
  ) => {
    const title = (titleOverride ?? newTitle).trim() || 'Saved Study Note';
    const content = (contentOverride ?? newContent).trim();
    if (!content) return;

    setIsSavingNote(true);
    setError(null);
    setStatusNote(null);

    try {
      let embedding: number[] | undefined;
      try {
        const vecs = await embedTextsForVault([`${title}\n${content}`.slice(0, 6000)]);
        if (vecs[0]?.length) embedding = vecs[0];
      } catch {
        // Still save note locally if offline or throttled
      }

      const item: VaultItem = {
        id: `vault-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title,
        content: content.slice(0, 18000),
        sourceType,
        embedding,
        createdAt: Date.now(),
      };

      updateVault([item, ...items]);
      if (!contentOverride) {
        setNewTitle('');
        setNewContent('');
        setShowComposer(false);
      }
      setStatusNote(embedding ? `Indexed "${title}" in Semantic Vault.` : `Saved "${title}" locally.`);
    } catch (err: any) {
      setError(err?.message || 'Failed to save note.');
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsUploadingDoc(true);
    setError(null);
    setStatusNote(`Extracting & indexing "${file.name}"...`);

    try {
      const extracted = await extractTextFromUploadedDocument(file);
      await handleAddNote(extracted.title, extracted.content, 'file');
    } catch (err: any) {
      setError(err?.message || `Failed to process "${file.name}".`);
      setStatusNote(null);
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const handleDeleteItem = (id: string) => {
    updateVault(items.filter((it) => it.id !== id));
  };

  const handleAsk = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanQuery = query.trim();
    if (!cleanQuery) return;

    const parsedUrls = urlsInput
      .split(/[\n,\s]+/)
      .map((u) => u.trim())
      .filter((u) => /^https?:\/\//i.test(u))
      .slice(0, 8);

    if (items.length === 0 && parsedUrls.length === 0) {
      setError('Add at least one note, PDF/document, or web URL to ask against.');
      return;
    }

    saveVaultUrls(urlsInput);
    setIsAsking(true);
    setError(null);
    setStatusNote(null);

    try {
      const result = await askKnowledgeVault({
        query: cleanQuery,
        items,
        urls: parsedUrls,
      });
      setAnswer(result.answer);
      setMatches(result.matches);
    } catch (err: any) {
      setError(err?.message || 'Semantic search failed.');
    } finally {
      setIsAsking(false);
    }
  };

  const handleCopyAnswer = async () => {
    if (!answer) return;
    try {
      await navigator.clipboard.writeText(answer);
      setCopiedAnswer(true);
      setTimeout(() => setCopiedAnswer(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-5">
      <div className="w-full max-w-5xl max-h-[90vh] bg-[#0b0d14] border border-white/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 bg-[#111521] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center shrink-0">
              <Database className="w-4 h-4 text-blue-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white truncate">
                Knowledge Vault & Deep Reader
              </h2>
              <p className="text-xs text-neutral-400 truncate">
                Semantic search across your PDFs, notes & web links (Free Tier)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-white/10 flex flex-col min-h-[240px] max-h-[42vh] lg:max-h-none bg-[#090b11]">
            <div className="p-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-neutral-300 tabular-nums">
                Saved Knowledge ({items.length})
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setShowComposer((v) => !v)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Note</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploadingDoc}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-200 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {isUploadingDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
                  <span>PDF / Doc</span>
                </button>
                {latestAssistantText && latestAssistantText.trim().length > 20 && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleAddNote(
                        `Chat Insight (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
                        latestAssistantText,
                        'chat'
                      )
                    }
                    disabled={isSavingNote}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/30 text-emerald-300 text-xs font-semibold transition-colors cursor-pointer"
                    title="Save Nexa's latest reply into your Knowledge Vault"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Save Reply</span>
                  </button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.csv,.json,.html,.htm,.pdf,image/*"
                onChange={handleUploadFile}
                className="hidden"
              />
            </div>

            {showComposer && (
              <div className="p-3.5 border-b border-white/10 bg-[#0e121d] space-y-2.5">
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Note title (e.g., Electrostatics Revision, System Design)"
                  className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs text-white placeholder-neutral-500 outline-none focus:border-blue-500"
                />
                <textarea
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  rows={4}
                  placeholder="Paste formulas, textbook notes, article excerpts, or study material..."
                  className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/10 text-xs text-neutral-200 placeholder-neutral-500 outline-none focus:border-blue-500 resize-none"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowComposer(false)}
                    className="px-3 py-1.5 rounded-lg text-xs text-neutral-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAddNote()}
                    disabled={isSavingNote || !newContent.trim()}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    {isSavingNote && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Save & Index</span>
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-3 space-y-2 custom-scrollbar">
              {items.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 text-neutral-500 space-y-2">
                  <BookOpen className="w-8 h-8 text-neutral-700" />
                  <p className="text-xs font-semibold text-neutral-300">Vault is empty</p>
                  <p className="text-[11px] text-neutral-500 max-w-xs">
                    Add study notes, upload PDFs/documents, or save helpful chat answers to query them anytime by meaning.
                  </p>
                </div>
              ) : (
                items.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-[#111521] border border-white/10 hover:border-blue-500/30 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">{item.title}</p>
                        <p className="text-[10px] text-neutral-500 tabular-nums mt-0.5">
                          {item.sourceType.toUpperCase()} · {item.content.length} chars ·{' '}
                          {item.embedding?.length ? 'Indexed' : 'Ready'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item.id)}
                        className="p-1 text-neutral-500 hover:text-red-400 transition-colors cursor-pointer"
                        title="Delete from Vault"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[11px] text-neutral-400 line-clamp-2 mt-1.5 leading-relaxed">
                      {item.content}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col overflow-hidden bg-[#0b0d14]">
            <form onSubmit={handleAsk} className="p-4 border-b border-white/10 space-y-3 shrink-0">
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-neutral-400">
                  <Globe className="w-3.5 h-3.5 text-sky-400" />
                  <span>Optional Reference URLs (Deep URL Reader)</span>
                </label>
                <textarea
                  value={urlsInput}
                  onChange={(e) => setUrlsInput(e.target.value)}
                  rows={2}
                  placeholder="Paste one or more article/docs URLs (https://...) to read directly alongside your vault"
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-neutral-200 placeholder-neutral-500 outline-none focus:border-blue-500 resize-none font-mono"
                />
              </div>

              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Ask across your saved notes, PDFs, or pasted URLs..."
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#141926] border border-white/10 text-xs sm:text-sm text-white placeholder-neutral-500 outline-none focus:border-blue-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isAsking || !query.trim()}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {isAsking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>{isAsking ? 'Searching...' : 'Ask Vault'}</span>
                </button>
              </div>

              {statusNote && (
                <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-1.5">
                  {statusNote}
                </p>
              )}
              {error && (
                <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/25 rounded-lg px-3 py-1.5">
                  {error}
                </p>
              )}
            </form>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
              {matches.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-neutral-400">Top Matched Notes</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {matches.map((m) => (
                      <div
                        key={m.id}
                        className="p-2.5 rounded-xl bg-[#111521] border border-white/10 flex items-center justify-between gap-2"
                      >
                        <span className="text-xs font-medium text-neutral-200 truncate">{m.title}</span>
                        <span className="text-[11px] font-semibold text-blue-300 tabular-nums shrink-0">
                          {Math.max(0, Math.round(m.score * 100))}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {answer ? (
                <div className="p-4 rounded-2xl bg-[#111521] border border-white/10 space-y-3">
                  <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                    <span className="text-xs font-semibold text-blue-300">Vault Synthesis</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyAnswer}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-neutral-200 cursor-pointer"
                      >
                        {copiedAnswer ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedAnswer ? 'Copied' : 'Copy'}</span>
                      </button>
                      {onSendToChat && (
                        <button
                          type="button"
                          onClick={() => {
                            onSendToChat(`**Knowledge Vault Answer (${query.trim()})**\n\n${answer}`);
                            onClose();
                          }}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          <span>Send to Chat</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="prose prose-invert prose-sm max-w-none text-neutral-200 leading-relaxed">
                    <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                      {answer}
                    </ReactMarkdown>
                  </div>
                </div>
              ) : (
                !isAsking && (
                  <div className="h-full flex flex-col items-center justify-center text-center py-10 text-neutral-500 space-y-2">
                    <Sparkles className="w-7 h-7 text-neutral-700" />
                    <p className="text-xs font-medium text-neutral-300">
                      Semantic Search + Live Web Page Reader
                    </p>
                    <p className="text-[11px] text-neutral-500 max-w-sm">
                      Ask questions in Hindi, Hinglish, or English — Super Nexa finds matching notes by meaning and reads pasted web links directly.
                    </p>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
