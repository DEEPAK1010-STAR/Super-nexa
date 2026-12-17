import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  ExternalLink,
  FileText,
  FolderOpen,
  Loader2,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  CalendarEventItem,
  clearWorkspaceToken,
  connectGoogleWorkspace,
  createCalendarEvent,
  createGmailDraft,
  DriveFileItem,
  getWorkspaceAccessToken,
  GmailMessageSummary,
  listDriveFiles,
  listRecentGmailMessages,
  listUpcomingCalendarEvents,
  readDriveTextFile,
  saveNoteToDrive,
} from '../utils/googleWorkspace';

interface GoogleWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  latestAssistantText?: string;
  onSendToChat?: (text: string) => void;
}

type PendingConfirmation =
  | {
      type: 'calendar';
      summary: string;
      description: string;
      startIso: string;
      endIso: string;
    }
  | {
      type: 'gmail_draft';
      to: string;
      subject: string;
      body: string;
    }
  | {
      type: 'drive_save';
      title: string;
      content: string;
    };

export const GoogleWorkspaceModal: React.FC<GoogleWorkspaceModalProps> = ({
  isOpen,
  onClose,
  latestAssistantText = '',
  onSendToChat,
}) => {
  const [activeTab, setActiveTab] = useState<'calendar' | 'gmail' | 'drive'>('calendar');
  const [isConnected, setIsConnected] = useState(() => Boolean(getWorkspaceAccessToken()));
  const [connectedEmail, setConnectedEmail] = useState<string | null>(
    () => auth.currentUser?.email || null
  );
  const [isConnecting, setIsConnecting] = useState(false);

  // Calendar state
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [isLoadingEvents, setIsLoadingEvents] = useState(false);
  const [eventSummary, setEventSummary] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [eventStartTime, setEventStartTime] = useState('10:00');
  const [eventDurationMins, setEventDurationMins] = useState(60);
  const [eventDesc, setEventDesc] = useState('');

  // Gmail state
  const [emails, setEmails] = useState<GmailMessageSummary[]>([]);
  const [isLoadingEmails, setIsLoadingEmails] = useState(false);
  const [draftTo, setDraftTo] = useState('');
  const [draftSubject, setDraftSubject] = useState('');
  const [draftBody, setDraftBody] = useState('');

  // Drive state
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [driveSearch, setDriveSearch] = useState('');
  const [isLoadingDrive, setIsLoadingDrive] = useState(false);
  const [driveNoteTitle, setDriveNoteTitle] = useState('');
  const [driveNoteContent, setDriveNoteContent] = useState('');

  // Status & confirmation
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);
  const [isExecutingWrite, setIsExecutingWrite] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setIsConnected(Boolean(getWorkspaceAccessToken()));
      setConnectedEmail(auth.currentUser?.email || null);
      setError(null);
    }
  }, [isOpen]);

  const loadTabData = async (tab: 'calendar' | 'gmail' | 'drive') => {
    if (!getWorkspaceAccessToken()) return;
    setError(null);
    try {
      if (tab === 'calendar') {
        setIsLoadingEvents(true);
        const list = await listUpcomingCalendarEvents(12);
        setEvents(list);
      } else if (tab === 'gmail') {
        setIsLoadingEmails(true);
        const list = await listRecentGmailMessages(10);
        setEmails(list);
      } else {
        setIsLoadingDrive(true);
        const list = await listDriveFiles(driveSearch, 15);
        setDriveFiles(list);
      }
    } catch (err: any) {
      setError(err?.message || 'Workspace request failed.');
      if (!getWorkspaceAccessToken()) {
        setIsConnected(false);
      }
    } finally {
      setIsLoadingEvents(false);
      setIsLoadingEmails(false);
      setIsLoadingDrive(false);
    }
  };

  if (!isOpen) return null;

  const handleConnect = async (forceConsent = false) => {
    setIsConnecting(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await connectGoogleWorkspace(forceConsent);
      setIsConnected(Boolean(res.token));
      setConnectedEmail(res.email);
      setStatusMessage(`Connected to Google Workspace${res.email ? ` (${res.email})` : ''}.`);
      await loadTabData(activeTab);
    } catch (err: any) {
      setError(err?.message || 'Could not connect Google Workspace.');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = () => {
    clearWorkspaceToken();
    setIsConnected(false);
    setEvents([]);
    setEmails([]);
    setDriveFiles([]);
    setPendingConfirm(null);
    setStatusMessage('Disconnected Workspace session.');
  };

  const handleTabSwitch = (tab: 'calendar' | 'gmail' | 'drive') => {
    setActiveTab(tab);
    setError(null);
    if (isConnected) {
      void loadTabData(tab);
    }
  };

  const handleQueueCalendarEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventSummary.trim() || !eventDate || !eventStartTime) return;
    const startDt = new Date(`${eventDate}T${eventStartTime}:00`);
    const endDt = new Date(startDt.getTime() + eventDurationMins * 60 * 1000);
    setPendingConfirm({
      type: 'calendar',
      summary: eventSummary.trim(),
      description: eventDesc.trim(),
      startIso: startDt.toISOString(),
      endIso: endDt.toISOString(),
    });
  };

  const handleQueueGmailDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTo.trim() || !draftSubject.trim() || !draftBody.trim()) return;
    setPendingConfirm({
      type: 'gmail_draft',
      to: draftTo.trim(),
      subject: draftSubject.trim(),
      body: draftBody.trim(),
    });
  };

  const handleQueueDriveSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!driveNoteTitle.trim() || !driveNoteContent.trim()) return;
    setPendingConfirm({
      type: 'drive_save',
      title: driveNoteTitle.trim(),
      content: driveNoteContent.trim(),
    });
  };

  const handleConfirmWrite = async () => {
    if (!pendingConfirm || isExecutingWrite) return;
    setIsExecutingWrite(true);
    setError(null);
    setStatusMessage(null);
    try {
      if (pendingConfirm.type === 'calendar') {
        await createCalendarEvent(pendingConfirm);
        setStatusMessage(`Added "${pendingConfirm.summary}" to your Google Calendar.`);
        setEventSummary('');
        setEventDesc('');
        setPendingConfirm(null);
        await loadTabData('calendar');
      } else if (pendingConfirm.type === 'gmail_draft') {
        await createGmailDraft(pendingConfirm);
        setStatusMessage(`Saved Gmail draft "${pendingConfirm.subject}" for ${pendingConfirm.to}.`);
        setDraftTo('');
        setDraftSubject('');
        setDraftBody('');
        setPendingConfirm(null);
      } else if (pendingConfirm.type === 'drive_save') {
        const saved = await saveNoteToDrive(pendingConfirm);
        setStatusMessage(`Saved "${saved.name}" to your Google Drive.`);
        setDriveNoteTitle('');
        setDriveNoteContent('');
        setPendingConfirm(null);
        await loadTabData('drive');
      }
    } catch (err: any) {
      setError(err?.message || 'Workspace action failed.');
      if (!getWorkspaceAccessToken()) setIsConnected(false);
    } finally {
      setIsExecutingWrite(false);
    }
  };

  const handleImportDriveFileToChat = async (file: DriveFileItem) => {
    setError(null);
    try {
      const content = await readDriveTextFile(file);
      if (onSendToChat) {
        onSendToChat(`Summarize and create key study notes from my Google Drive file "${file.name}":\n\n${content}`);
        onClose();
      }
    } catch (err: any) {
      setError(err?.message || 'Could not read Drive file.');
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-5">
      <div className="w-full max-w-5xl max-h-[92vh] bg-[#0b1018] border border-white/10 rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 bg-[#0f1623]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-sky-400" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-white tracking-tight">
                Google Workspace Hub
              </h2>
              <p className="text-[11px] text-neutral-400">
                {isConnected
                  ? `Connected${connectedEmail ? ` as ${connectedEmail}` : ''}`
                  : 'Connect Google Calendar, Gmail, and Google Drive'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isConnected ? (
              <>
                <button
                  type="button"
                  onClick={() => void loadTabData(activeTab)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-neutral-200 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-rose-500/20 border border-white/10 text-xs font-bold text-neutral-300 hover:text-rose-200 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Disconnect</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void handleConnect(false)}
                disabled={isConnecting}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {isConnecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                <span>Connect Google Account</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Google Workspace"
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Service Tabs */}
        <div className="px-5 py-2.5 border-b border-white/10 bg-[#0d131f] flex items-center gap-2">
          {[
            { id: 'calendar' as const, label: 'Google Calendar', icon: Calendar },
            { id: 'gmail' as const, label: 'Gmail', icon: Mail },
            { id: 'drive' as const, label: 'Google Drive', icon: FolderOpen },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabSwitch(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-sky-600 text-white'
                    : 'bg-white/5 text-neutral-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Confirmation Dialog Banner before any Write */}
        {pendingConfirm && (
          <div className="mx-5 mt-4 p-4 rounded-2xl border border-amber-500/40 bg-amber-950/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 text-xs text-amber-100">
              <p className="font-bold uppercase tracking-wider text-amber-300">
                Confirm Workspace Action
              </p>
              {pendingConfirm.type === 'calendar' && (
                <p>
                  Create Calendar event <strong>{pendingConfirm.summary}</strong> on{' '}
                  {new Date(pendingConfirm.startIso).toLocaleString()}?
                </p>
              )}
              {pendingConfirm.type === 'gmail_draft' && (
                <p>
                  Save Gmail draft <strong>{pendingConfirm.subject}</strong> addressed to{' '}
                  <strong>{pendingConfirm.to}</strong>?
                </p>
              )}
              {pendingConfirm.type === 'drive_save' && (
                <p>
                  Upload note file <strong>{pendingConfirm.title}.md</strong> to your Google Drive?
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                disabled={isExecutingWrite}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-neutral-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmWrite()}
                disabled={isExecutingWrite}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
              >
                {isExecutingWrite ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>Confirm & Save</span>
              </button>
            </div>
          </div>
        )}

        {statusMessage && (
          <div className="mx-5 mt-3 px-3.5 py-2 rounded-xl bg-emerald-950/45 border border-emerald-500/30 text-xs text-emerald-200">
            {statusMessage}
          </div>
        )}
        {error && (
          <div className="mx-5 mt-3 px-3.5 py-2 rounded-xl bg-red-950/50 border border-red-500/30 text-xs text-red-200 flex items-center justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void handleConnect(true)}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white shrink-0 cursor-pointer"
            >
              Re-Authorize
            </button>
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-5 bg-[#070a10]">
          {!isConnected ? (
            <div className="py-16 text-center max-w-md mx-auto space-y-4">
              <ShieldCheck className="w-12 h-12 mx-auto text-sky-400/80" />
              <h3 className="text-base font-bold text-white">Connect Google Workspace</h3>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Grant access to view your upcoming Calendar schedule, summarize Gmail threads or stage drafts, and read or save study notes in Google Drive.
              </p>
              <button
                type="button"
                onClick={() => void handleConnect(true)}
                disabled={isConnecting}
                className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                {isConnecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                <span>Sign In & Grant Workspace Access</span>
              </button>
            </div>
          ) : activeTab === 'calendar' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form onSubmit={handleQueueCalendarEvent} className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0f1623] p-4 space-y-3 h-fit">
                <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Schedule Event or Study Reminder</span>
                </h3>
                <input
                  type="text"
                  value={eventSummary}
                  onChange={(e) => setEventSummary(e.target.value)}
                  placeholder="Event title (e.g. Organic Chemistry Revision)"
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white outline-none focus:border-sky-500/60"
                  required
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="col-span-1 px-2.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white outline-none"
                    required
                  />
                  <input
                    type="time"
                    value={eventStartTime}
                    onChange={(e) => setEventStartTime(e.target.value)}
                    className="col-span-1 px-2.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white outline-none"
                    required
                  />
                  <select
                    value={eventDurationMins}
                    onChange={(e) => setEventDurationMins(Number(e.target.value))}
                    className="col-span-1 px-2.5 py-2 rounded-xl bg-[#111827] border border-white/10 text-xs text-white outline-none"
                  >
                    <option value={30}>30 mins</option>
                    <option value={60}>1 hour</option>
                    <option value={90}>1.5 hrs</option>
                    <option value={120}>2 hours</option>
                  </select>
                </div>
                <textarea
                  value={eventDesc}
                  onChange={(e) => setEventDesc(e.target.value)}
                  rows={3}
                  placeholder="Optional agenda or study notes..."
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white outline-none resize-none"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                >
                  Review & Schedule Event
                </button>
              </form>

              <div className="lg:col-span-7 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                    Upcoming Schedule
                  </span>
                  {isLoadingEvents && <Loader2 className="w-4 h-4 animate-spin text-sky-400" />}
                </div>
                {events.length === 0 && !isLoadingEvents ? (
                  <div className="p-8 rounded-2xl border border-dashed border-white/10 text-center text-xs text-neutral-500">
                    No upcoming Calendar events found.
                  </div>
                ) : (
                  events.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-xl border border-white/10 bg-[#0f1623] p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{ev.summary}</p>
                        <p className="text-[11px] text-neutral-400 tabular-nums mt-0.5">
                          {ev.start ? new Date(ev.start).toLocaleString() : 'All day'}
                          {ev.location ? ` · ${ev.location}` : ''}
                        </p>
                      </div>
                      {ev.htmlLink && (
                        <a
                          href={ev.htmlLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-sky-300 shrink-0"
                          title="Open in Google Calendar"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : activeTab === 'gmail' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form onSubmit={handleQueueGmailDraft} className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0f1623] p-4 space-y-3 h-fit">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" />
                    <span>Compose Gmail Draft</span>
                  </h3>
                  {latestAssistantText && (
                    <button
                      type="button"
                      onClick={() => setDraftBody(latestAssistantText.slice(0, 6000))}
                      className="text-[10px] font-bold text-emerald-300 hover:underline cursor-pointer"
                    >
                      Use Latest Reply
                    </button>
                  )}
                </div>
                <input
                  type="email"
                  value={draftTo}
                  onChange={(e) => setDraftTo(e.target.value)}
                  placeholder="Recipient email"
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white outline-none focus:border-sky-500/60"
                  required
                />
                <input
                  type="text"
                  value={draftSubject}
                  onChange={(e) => setDraftSubject(e.target.value)}
                  placeholder="Subject line"
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white outline-none focus:border-sky-500/60"
                  required
                />
                <textarea
                  value={draftBody}
                  onChange={(e) => setDraftBody(e.target.value)}
                  rows={6}
                  placeholder="Email message body..."
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white outline-none resize-none"
                  required
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                >
                  Save as Gmail Draft
                </button>
              </form>

              <div className="lg:col-span-7 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                    Recent Inbox Messages
                  </span>
                  {isLoadingEmails && <Loader2 className="w-4 h-4 animate-spin text-sky-400" />}
                </div>
                {emails.length === 0 && !isLoadingEmails ? (
                  <div className="p-8 rounded-2xl border border-dashed border-white/10 text-center text-xs text-neutral-500">
                    No recent emails loaded.
                  </div>
                ) : (
                  emails.map((mail) => (
                    <div
                      key={mail.id}
                      className="rounded-xl border border-white/10 bg-[#0f1623] p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-white truncate">{mail.subject}</p>
                        {onSendToChat && (
                          <button
                            type="button"
                            onClick={() => {
                              onSendToChat(
                                `Summarize this email and suggest a crisp reply:\nFrom: ${mail.from}\nSubject: ${mail.subject}\nSnippet: ${mail.snippet}`
                              );
                              onClose();
                            }}
                            className="text-[10px] font-bold text-sky-300 hover:text-white flex items-center gap-1 shrink-0 cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            <span>Reply with Nexa</span>
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-neutral-400 truncate">{mail.from}</p>
                      <p className="text-xs text-neutral-300 line-clamp-2">{mail.snippet}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form onSubmit={handleQueueDriveSave} className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0f1623] p-4 space-y-3 h-fit">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" />
                    <span>Save Study Note to Drive</span>
                  </h3>
                  {latestAssistantText && (
                    <button
                      type="button"
                      onClick={() => {
                        setDriveNoteTitle(`Nexa Study Note ${new Date().toLocaleDateString()}`);
                        setDriveNoteContent(latestAssistantText);
                      }}
                      className="text-[10px] font-bold text-emerald-300 hover:underline cursor-pointer"
                    >
                      Use Latest Reply
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={driveNoteTitle}
                  onChange={(e) => setDriveNoteTitle(e.target.value)}
                  placeholder="Note filename (saved as .md)"
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white outline-none focus:border-emerald-500/60"
                  required
                />
                <textarea
                  value={driveNoteContent}
                  onChange={(e) => setDriveNoteContent(e.target.value)}
                  rows={6}
                  placeholder="Paste formulas, notes, or markdown summary to save into Drive..."
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white outline-none resize-none"
                  required
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                >
                  Save Note to Google Drive
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={driveSearch}
                    onChange={(e) => setDriveSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void loadTabData('drive');
                      }
                    }}
                    placeholder="Search your Google Drive files..."
                    className="flex-1 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white outline-none focus:border-sky-500/60"
                  />
                  <button
                    type="button"
                    onClick={() => void loadTabData('drive')}
                    className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Find</span>
                  </button>
                </div>

                {isLoadingDrive ? (
                  <div className="py-10 flex justify-center">
                    <Loader2 className="w-5 h-5 animate-spin text-sky-400" />
                  </div>
                ) : driveFiles.length === 0 ? (
                  <div className="p-8 rounded-2xl border border-dashed border-white/10 text-center text-xs text-neutral-500">
                    No matching Drive files found.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {driveFiles.map((file) => (
                      <div
                        key={file.id}
                        className="rounded-xl border border-white/10 bg-[#0f1623] p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{file.name}</p>
                          <p className="text-[10px] text-neutral-400 truncate">
                            {file.modifiedTime
                              ? `Updated ${new Date(file.modifiedTime).toLocaleDateString()}`
                              : file.mimeType}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {onSendToChat && (
                            <button
                              type="button"
                              onClick={() => void handleImportDriveFileToChat(file)}
                              className="px-2.5 py-1.5 rounded-lg bg-sky-600/25 hover:bg-sky-600/40 border border-sky-500/35 text-[11px] font-bold text-sky-200 cursor-pointer"
                            >
                              Ask Nexa
                            </button>
                          )}
                          {file.webViewLink && (
                            <a
                              href={file.webViewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-neutral-300 hover:text-white"
                              title="Open in Google Drive"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
