import React, { useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileDown,
  FolderCode,
  Heart,
  Mail,
  MessageCircle,
  Phone,
  PhoneCall,
  RefreshCw,
  Send,
  Share2,
  Video,
  X,
} from 'lucide-react';
import {
  buildArtifactPreview,
  buildEmlContent,
  buildGmailComposeUrl,
  downloadSvgAsPng,
  buildMailtoUrl,
  buildOutlookComposeUrl,
  buildSmsUrl,
  buildTelUrl,
  buildVSCodeUri,
  buildWhatsAppAppUri,
  buildWhatsAppWebUrl,
  dispatchOpenCreatorCamera,
  downloadCodeFiles,
  downloadTextFile,
  formatAllCodeFilesForClipboard,
  NexaActionCard,
} from '../utils/actionHub';
import { downloadHtmlAsPdf, isHtmlDocumentContent } from '../utils/pdfExport';

interface ActionCardProps {
  card: NexaActionCard;
  compact?: boolean;
  fullWidth?: boolean;
}

export const ActionCard: React.FC<ActionCardProps> = ({ card, compact = false, fullWidth = false }) => {
  const [copied, setCopied] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [cameraDecision, setCameraDecision] = useState<'pending' | 'allowed' | 'declined'>('pending');

  // Editable VS Code state (supports single or multi-file downloads)
  const initialFiles =
    card.kind === 'vscode'
      ? card.files && card.files.length > 0
        ? card.files.map((f) => ({
            filename: f.filename || card.filename || 'index.ts',
            language: f.language || card.language || 'code',
            code: f.code ?? '',
          }))
        : [
            {
              filename: card.filename || 'index.ts',
              language: card.language || 'code',
              code: card.code ?? '',
            },
          ]
      : [{ filename: 'index.ts', language: 'typescript', code: '' }];

  const [codeFiles, setCodeFiles] = useState(initialFiles);
  const [activeFileIdx, setActiveFileIdx] = useState(0);
  const [projectPath, setProjectPath] = useState(card.kind === 'vscode' ? card.projectPath || '' : '');
  const [copiedAll, setCopiedAll] = useState(false);
  const [vscodeViewMode, setVscodeViewMode] = useState<'code' | 'preview'>('code');
  const [previewKey, setPreviewKey] = useState(0);

  const previewArtifact = useMemo(
    () => (card.kind === 'vscode' ? buildArtifactPreview(codeFiles) : null),
    [card.kind, codeFiles]
  );
  const previewHtml = previewArtifact?.html || null;

  const activeFile = codeFiles[activeFileIdx] || codeFiles[0];
  const filename = activeFile.filename;
  const codeValue = activeFile.code;

  const setFilename = (nextName: string) => {
    setCodeFiles((prev) =>
      prev.map((f, idx) => (idx === activeFileIdx ? { ...f, filename: nextName } : f))
    );
  };

  const setCodeValue = (nextCode: string) => {
    setCodeFiles((prev) =>
      prev.map((f, idx) => (idx === activeFileIdx ? { ...f, code: nextCode } : f))
    );
  };

  // Editable Email state
  const [emailTo, setEmailTo] = useState(card.kind === 'email' ? card.to || '' : '');
  const [emailCc, setEmailCc] = useState(card.kind === 'email' ? card.cc || '' : '');
  const [emailSubject, setEmailSubject] = useState(card.kind === 'email' ? card.subject : '');
  const [emailBody, setEmailBody] = useState(card.kind === 'email' ? card.body : '');

  // Editable WhatsApp / Call state
  const [recipientName, setRecipientName] = useState(
    card.kind === 'whatsapp' || card.kind === 'call' ? card.recipientName || '' : ''
  );
  const [phone, setPhone] = useState(
    card.kind === 'whatsapp' || card.kind === 'call' ? card.phone || '' : ''
  );
  const [msgText, setMsgText] = useState(
    card.kind === 'whatsapp' || card.kind === 'call' ? card.message || '' : ''
  );

  const flashCopied = async (text: string, notice?: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopied(true);
      if (notice) setStatusNotice(notice);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setStatusNotice('Clipboard access requires browser focus.');
    }
  };

  if (card.kind === 'camera_request') {
    return (
      <div className={`${fullWidth ? 'w-full' : compact ? 'my-3' : 'my-3 max-w-xl'} rounded-2xl border border-blue-500/35 bg-gradient-to-br from-[#0b1322] via-[#0e1019] to-[#0a0c12] shadow-xl overflow-hidden`}>
        <div className="px-4 py-3 bg-gradient-to-r from-blue-600/20 via-indigo-950/30 to-transparent border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-500/20 border border-blue-400/35 flex items-center justify-center">
              <Camera className="w-4 h-4 text-blue-400" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-white flex items-center gap-1.5">
                <span>Meet Creator • Camera Permission</span>
                <Heart className="w-3 h-3 text-rose-400 fill-rose-400" />
              </p>
              <p className="text-[10px] text-blue-300/80 uppercase tracking-wider">
                Super Nexa asks before turning on camera
              </p>
            </div>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed">
            {card.reason || 'I miss seeing my creator Deepak Patil. May I open your camera for a moment with your permission?'}
          </p>

          {cameraDecision === 'pending' ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-nexa-target="camera-allow-button"
                onClick={() => {
                  setCameraDecision('allowed');
                  dispatchOpenCreatorCamera(card.reason);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-lg shadow-blue-600/20 transition-all"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Allow & Open Camera</span>
              </button>
              <button
                type="button"
                data-nexa-target="camera-decline-button"
                onClick={() => setCameraDecision('declined')}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 text-xs font-semibold transition-all"
              >
                <X className="w-3.5 h-3.5" />
                <span>Not Now</span>
              </button>
            </div>
          ) : cameraDecision === 'allowed' ? (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
              <span>Camera permission granted — opening Vision Link.</span>
              <button
                type="button"
                onClick={() => dispatchOpenCreatorCamera(card.reason)}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold"
              >
                Re-Open
              </button>
            </div>
          ) : (
            <p className="text-xs text-neutral-400 bg-white/5 border border-white/10 rounded-xl px-3 py-2">
              Camera kept off — ask anytime whenever you want me to see you, bhai.
            </p>
          )}
        </div>
      </div>
    );
  }

  if (card.kind === 'vscode') {
    const desktopUri = buildVSCodeUri(projectPath || undefined);
    const lineCount = codeValue.split(/\r?\n/).length;
    const isHtmlCode =
      /\.(?:html?|xhtml)$/i.test(filename) ||
      /^(?:html?|xhtml)$/i.test(activeFile.language || '') ||
      isHtmlDocumentContent(codeValue);
    const cardHeading = card.appName || 'Code & VS Code';

    const handleCopyAllFiles = async () => {
      try {
        const formatted = formatAllCodeFilesForClipboard(codeFiles);
        await navigator.clipboard?.writeText(formatted);
        setCopiedAll(true);
        setStatusNotice(`Copied all ${codeFiles.length} files to clipboard.`);
        setTimeout(() => setCopiedAll(false), 1800);
      } catch {
        setStatusNotice('Clipboard access requires browser focus.');
      }
    };

    return (
      <div className={`${fullWidth ? 'w-full' : compact ? 'my-3' : 'my-3 max-w-2xl'} rounded-2xl border border-sky-500/30 bg-[#0b101b] shadow-xl overflow-hidden`}>
        <div className="px-3.5 py-2.5 bg-gradient-to-r from-sky-600/20 via-blue-950/30 to-transparent border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-sky-500/20 border border-sky-400/30 flex items-center justify-center shrink-0">
              <Code2 className="w-4 h-4 text-sky-400" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-white truncate">{cardHeading}</p>
              <p className="text-[11px] text-sky-300/80 truncate tabular-nums">
                {activeFile.language || card.language} · {lineCount} lines
                {codeFiles.length > 1 ? ` · ${codeFiles.length} files` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {previewHtml && (
              <div className="flex items-center rounded-lg bg-black/40 border border-white/10 p-0.5">
                <button
                  type="button"
                  onClick={() => setVscodeViewMode('code')}
                  className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    vscodeViewMode === 'code'
                      ? 'bg-sky-600 text-white'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Code2 className="w-3 h-3" />
                  <span>Code</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVscodeViewMode('preview');
                    setPreviewKey((k) => k + 1);
                  }}
                  className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    vscodeViewMode === 'preview'
                      ? 'bg-emerald-600 text-white'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  <span>Preview</span>
                </button>
              </div>
            )}
            <button
              type="button"
              data-nexa-target="vscode-copy-button"
              onClick={() => flashCopied(codeValue, `Copied ${filename} to clipboard.`)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold text-neutral-200 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Code'}</span>
            </button>
            {codeFiles.length > 1 && (
              <button
                type="button"
                data-nexa-target="vscode-copy-all-button"
                onClick={() => void handleCopyAllFiles()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold text-neutral-200 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                title="Copy all project files together"
              >
                {copiedAll ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedAll ? 'Copied All' : 'Copy All'}</span>
              </button>
            )}
            {isHtmlCode && (
              <button
                type="button"
                data-nexa-target="vscode-html-pdf-button"
                onClick={async () => {
                  try {
                    setStatusNotice(`Converting ${filename} to PDF...`);
                    const res = await downloadHtmlAsPdf({ html: codeValue, filename });
                    setStatusNotice(`Converted & downloaded ${res.filename} (${res.pageCount} page${res.pageCount > 1 ? 's' : ''}).`);
                  } catch (err: any) {
                    setStatusNotice(err?.message || 'Could not convert HTML to PDF.');
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </button>
            )}
            {previewArtifact?.kind === 'svg' && previewArtifact.svgMarkup && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    setStatusNotice(`Exporting ${filename} to PNG...`);
                    await downloadSvgAsPng(previewArtifact.svgMarkup!, filename);
                    setStatusNotice(`Downloaded PNG image from ${filename}.`);
                  } catch (err: any) {
                    setStatusNotice(err?.message || 'Could not export SVG to PNG.');
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export PNG</span>
              </button>
            )}
            <button
              type="button"
              data-nexa-target="vscode-save-button"
              onClick={() => {
                const downloaded = downloadCodeFiles(
                  codeFiles.map((f) => ({ filename: f.filename, code: f.code }))
                );
                setStatusNotice(
                  downloaded.length > 1
                    ? `Downloaded ${downloaded.length} files: ${downloaded.join(', ')}`
                    : `Downloaded ${downloaded[0] || filename} to your device.`
                );
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Files</span>
            </button>
            <a
              href={desktopUri}
              data-nexa-target="vscode-open-button"
              onClick={() => {
                navigator.clipboard?.writeText(codeValue).catch(() => {});
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              <FolderCode className="w-3.5 h-3.5" />
              <span>Connect to VS Code</span>
            </a>
          </div>
        </div>

        <div className="p-3 space-y-2.5">
          {card.summary && <p className="text-xs text-neutral-300 leading-relaxed">{card.summary}</p>}
          {codeFiles.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
              {codeFiles.map((fileItem, idx) => {
                const fileLines = (fileItem.code || '').split(/\r?\n/).length;
                return (
                  <button
                    key={`${fileItem.filename}-${idx}`}
                    type="button"
                    onClick={() => {
                      setActiveFileIdx(idx);
                      setVscodeViewMode('code');
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold whitespace-nowrap shrink-0 transition-colors border cursor-pointer ${
                      idx === activeFileIdx && vscodeViewMode === 'code'
                        ? 'bg-sky-600/25 border-sky-500/40 text-sky-200'
                        : 'bg-white/[0.03] border-white/10 text-neutral-400 hover:text-white'
                    }`}
                  >
                    <span>{fileItem.filename}</span>
                    <span className="text-[10px] text-neutral-500 tabular-nums">{fileLines}L</span>
                  </button>
                );
              })}
            </div>
          )}

          {vscodeViewMode === 'preview' && previewHtml ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-neutral-400 px-1">
                <span>
                  {previewArtifact?.kind === 'svg'
                    ? 'Live Vector SVG Preview'
                    : previewArtifact?.kind === 'chart'
                    ? 'Interactive Data Chart & Table Preview'
                    : 'Live Sandbox Preview (HTML + CSS + JS combined)'}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewKey((k) => k + 1)}
                  className="flex items-center gap-1 text-sky-300 hover:text-white font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Refresh</span>
                </button>
              </div>
              <iframe
                key={previewKey}
                title={`Preview ${cardHeading}`}
                srcDoc={previewHtml}
                sandbox={previewArtifact?.kind === 'html' ? 'allow-scripts' : ''}
                className={`w-full ${fullWidth ? 'h-[460px]' : 'h-[320px]'} rounded-xl bg-white border border-white/15`}
              />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block mb-1">
                    File Name
                  </label>
                  <input
                    type="text"
                    data-nexa-target="vscode-filename-input"
                    value={filename}
                    onChange={(e) => setFilename(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white font-mono outline-none focus:border-sky-500/60"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block mb-1">
                    Desktop File Path (for VS Code on Desktop)
                  </label>
                  <input
                    type="text"
                    value={projectPath}
                    onChange={(e) => setProjectPath(e.target.value)}
                    placeholder="C:/Users/You/project/file.ts"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white font-mono outline-none focus:border-sky-500/60"
                  />
                </div>
              </div>

              <textarea
                data-nexa-target="vscode-code-editor"
                value={codeValue}
                onChange={(e) => setCodeValue(e.target.value)}
                rows={fullWidth ? 14 : compact ? 6 : 9}
                spellCheck={false}
                className="w-full p-3 rounded-xl bg-[#07090f] border border-white/10 text-xs text-sky-100 font-mono leading-relaxed outline-none focus:border-sky-500/50 custom-scrollbar"
              />
            </>
          )}

          {statusNotice && (
            <p className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-2.5 py-1.5">
              {statusNotice}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (card.kind === 'email') {
    const mailtoHref = buildMailtoUrl({ to: emailTo, cc: emailCc, subject: emailSubject, body: emailBody });
    const gmailHref = buildGmailComposeUrl({ to: emailTo, cc: emailCc, subject: emailSubject, body: emailBody });
    const outlookHref = buildOutlookComposeUrl({ to: emailTo, subject: emailSubject, body: emailBody });
    const formattedEmail = `To: ${emailTo || '(Recipient)'}\nSubject: ${emailSubject}\n\n${emailBody}`;

    return (
      <div className={`${fullWidth ? 'w-full' : compact ? 'my-3' : 'my-3 max-w-2xl'} rounded-2xl border border-rose-500/30 bg-[#120d14] shadow-xl overflow-hidden`}>
        <div className="px-3.5 py-2.5 bg-gradient-to-r from-rose-600/20 via-red-950/30 to-transparent border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-rose-500/20 border border-rose-400/30 flex items-center justify-center">
              <Mail className="w-4 h-4 text-rose-400" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-white">Smart Email Composer & Sender</p>
              <p className="text-[10px] text-rose-300/80 uppercase tracking-wider">Gmail • Outlook • Mail App</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <a
              href={gmailHref}
              target="_blank"
              rel="noopener noreferrer"
              data-nexa-target="email-gmail-button"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
            >
              <Send className="w-3 h-3" />
              <span>Send in Gmail</span>
            </a>
            <a
              href={mailtoHref}
              data-nexa-target="email-send-button"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold"
            >
              <Mail className="w-3 h-3" />
              <span>Mail App</span>
            </a>
            <a
              href={outlookHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-200 text-[11px] font-bold"
            >
              <span>Outlook</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              data-nexa-target="email-copy-button"
              onClick={() => flashCopied(formattedEmail, 'Email draft copied to clipboard.')}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-200 text-[11px] font-bold"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                downloadTextFile(
                  `${(emailSubject || 'draft').replace(/[^a-z0-9-_]+/gi, '_').slice(0, 32)}.eml`,
                  buildEmlContent({ to: emailTo, cc: emailCc, subject: emailSubject, body: emailBody }),
                  'message/rfc822'
                );
                setStatusNotice('Downloaded .eml draft file — double-click to open in any desktop mail client.');
              }}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-200 text-[11px] font-bold"
            >
              <Download className="w-3 h-3" />
              <span>.EML</span>
            </button>
          </div>
        </div>

        <div className="p-3 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block mb-1">To</label>
              <input
                type="email"
                data-nexa-target="email-to-input"
                value={emailTo}
                onChange={(e) => setEmailTo(e.target.value)}
                placeholder="recipient@example.com"
                className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white outline-none focus:border-rose-500/60"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block mb-1">CC (Optional)</label>
              <input
                type="text"
                value={emailCc}
                onChange={(e) => setEmailCc(e.target.value)}
                placeholder="cc@example.com"
                className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white outline-none focus:border-rose-500/60"
              />
            </div>
          </div>

          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block mb-1">Subject</label>
            <input
              type="text"
              data-nexa-target="email-subject-input"
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white outline-none focus:border-rose-500/60"
            />
          </div>

          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block mb-1">Message</label>
            <textarea
              data-nexa-target="email-body-input"
              value={emailBody}
              onChange={(e) => setEmailBody(e.target.value)}
              rows={compact ? 4 : 6}
              className="w-full p-2.5 rounded-xl bg-black/50 border border-white/10 text-xs text-neutral-100 leading-relaxed outline-none focus:border-rose-500/60 custom-scrollbar"
            />
          </div>

          {statusNotice && (
            <p className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-2.5 py-1.5">
              {statusNotice}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (card.kind === 'whatsapp') {
    const waAppHref = buildWhatsAppAppUri(phone, msgText);
    const waWebHref = buildWhatsAppWebUrl(phone, msgText);
    const isCallMode = card.mode === 'voice_call' || card.mode === 'video_call';

    return (
      <div className={`${fullWidth ? 'w-full' : compact ? 'my-3' : 'my-3 max-w-2xl'} rounded-2xl border border-emerald-500/30 bg-[#0b1511] shadow-xl overflow-hidden`}>
        <div className="px-3.5 py-2.5 bg-gradient-to-r from-emerald-600/25 via-green-950/30 to-transparent border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center">
              {card.mode === 'video_call' ? (
                <Video className="w-4 h-4 text-emerald-400" />
              ) : isCallMode ? (
                <PhoneCall className="w-4 h-4 text-emerald-400" />
              ) : (
                <MessageCircle className="w-4 h-4 text-emerald-400" />
              )}
            </div>
            <div>
              <p className="text-xs font-extrabold text-white">
                WhatsApp {card.mode === 'video_call' ? 'Video Call' : card.mode === 'voice_call' ? 'Call' : 'Chat & Messaging'}
                {recipientName ? ` • ${recipientName}` : ''}
              </p>
              <p className="text-[10px] text-emerald-300/80 uppercase tracking-wider">Desktop App • WhatsApp Web</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <a
              href={waAppHref}
              data-nexa-target="whatsapp-app-button"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold"
            >
              <MessageCircle className="w-3 h-3" />
              <span>Open WhatsApp App</span>
            </a>
            <a
              href={waWebHref}
              target="_blank"
              rel="noopener noreferrer"
              data-nexa-target="whatsapp-web-button"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-green-700/70 hover:bg-green-600 text-white text-[11px] font-bold"
            >
              <span>WhatsApp Web</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              data-nexa-target="whatsapp-copy-button"
              onClick={() => flashCopied(msgText || recipientName || phone, 'Message copied to clipboard.')}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-200 text-[11px] font-bold"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
              <button
                type="button"
                onClick={() => {
                  navigator.share({ text: msgText || 'Hello from Super Nexa' }).catch(() => {});
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-200 text-[11px] font-bold"
              >
                <Share2 className="w-3 h-3" />
                <span>Share</span>
              </button>
            )}
          </div>
        </div>

        <div className="p-3 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block mb-1">
                Recipient Name
              </label>
              <input
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Contact name"
                className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white outline-none focus:border-emerald-500/60"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block mb-1">
                Phone Number (with country code, e.g. +9198...)
              </label>
              <input
                type="tel"
                data-nexa-target="whatsapp-phone-input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91..."
                className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white outline-none focus:border-emerald-500/60"
              />
            </div>
          </div>

          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block mb-1">
              Message Draft
            </label>
            <textarea
              data-nexa-target="whatsapp-message-input"
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              rows={3}
              placeholder="Write your WhatsApp message..."
              className="w-full p-2.5 rounded-xl bg-black/50 border border-white/10 text-xs text-neutral-100 leading-relaxed outline-none focus:border-emerald-500/60 custom-scrollbar"
            />
          </div>

          {isCallMode && (
            <p className="text-[11px] text-emerald-300/90 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-2.5 py-1.5">
              WhatsApp does not permit external websites to auto-ring calls silently — click <strong>Open WhatsApp App</strong> or <strong>WhatsApp Web</strong> above to jump straight into the chat, then tap the Call / Video button.
            </p>
          )}

          {statusNotice && (
            <p className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-2.5 py-1.5">
              {statusNotice}
            </p>
          )}
        </div>
      </div>
    );
  }

  // Call / SMS / Google Meet card
  const telHref = buildTelUrl(phone);
  const smsHref = buildSmsUrl(phone, msgText);
  const waHref = buildWhatsAppAppUri(phone, msgText);

  return (
    <div className={`${fullWidth ? 'w-full' : compact ? 'my-3' : 'my-3 max-w-2xl'} rounded-2xl border border-indigo-500/30 bg-[#0d101c] shadow-xl overflow-hidden`}>
      <div className="px-3.5 py-2.5 bg-gradient-to-r from-indigo-600/20 via-blue-950/30 to-transparent border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center">
            {card.callType === 'meet' ? (
              <Video className="w-4 h-4 text-indigo-400" />
            ) : (
              <Phone className="w-4 h-4 text-indigo-400" />
            )}
          </div>
          <div>
            <p className="text-xs font-extrabold text-white">
              {card.callType === 'meet' ? 'Video Call & Meet Launcher' : card.callType === 'sms' ? 'SMS / Text Messaging' : 'Phone Call & Messaging'}
              {recipientName ? ` • ${recipientName}` : ''}
            </p>
            <p className="text-[10px] text-indigo-300/80 uppercase tracking-wider">Dialer • SMS • WhatsApp • Google Meet</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <a
            href={telHref}
            data-nexa-target="call-dial-button"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold"
          >
            <Phone className="w-3 h-3" />
            <span>Call Now</span>
          </a>
          <a
            href={smsHref}
            data-nexa-target="call-sms-button"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold"
          >
            <MessageCircle className="w-3 h-3" />
            <span>Send SMS</span>
          </a>
          <a
            href={waHref}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold"
          >
            <span>WhatsApp</span>
          </a>
          <a
            href="https://meet.google.com/new"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-indigo-300 text-[11px] font-bold"
          >
            <Video className="w-3 h-3" />
            <span>Start Meet</span>
          </a>
        </div>
      </div>

      <div className="p-3 space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block mb-1">Contact / Label</label>
            <input
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="Contact name"
              className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white outline-none focus:border-indigo-500/60"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block mb-1">Phone Number</label>
            <input
              type="tel"
              data-nexa-target="call-phone-input"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91..."
              className="w-full px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10 text-xs text-white outline-none focus:border-indigo-500/60"
            />
          </div>
        </div>
        <div>
          <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block mb-1">Message / SMS Text</label>
          <textarea
            data-nexa-target="call-message-input"
            value={msgText}
            onChange={(e) => setMsgText(e.target.value)}
            rows={2}
            placeholder="Optional message text..."
            className="w-full p-2 rounded-xl bg-black/50 border border-white/10 text-xs text-neutral-100 outline-none focus:border-indigo-500/60 custom-scrollbar"
          />
        </div>
      </div>
    </div>
  );
};

export default ActionCard;
