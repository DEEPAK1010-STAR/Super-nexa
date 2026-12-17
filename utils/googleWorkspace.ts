import {
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
} from 'firebase/auth';
import { auth } from '../firebase';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.file',
] as const;

let cachedAccessToken: string | null = null;
let tokenExpiresAt = 0;

onAuthStateChanged(auth, (user) => {
  if (!user) {
    cachedAccessToken = null;
    tokenExpiresAt = 0;
  }
});

export function getWorkspaceAccessToken(): string | null {
  if (!cachedAccessToken || Date.now() >= tokenExpiresAt) {
    cachedAccessToken = null;
    tokenExpiresAt = 0;
    return null;
  }
  return cachedAccessToken;
}

export function clearWorkspaceToken(): void {
  cachedAccessToken = null;
  tokenExpiresAt = 0;
}

export async function connectGoogleWorkspace(forceConsent = false): Promise<{
  token: string;
  email: string | null;
}> {
  const provider = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    include_granted_scopes: 'true',
    ...(forceConsent ? { prompt: 'consent select_account' } : {}),
  });

  let result;
  if (auth.currentUser) {
    try {
      result = await reauthenticateWithPopup(auth.currentUser, provider);
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
        throw new Error('Google sign-in popup was closed before completing.');
      }
      result = await signInWithPopup(auth, provider);
    }
  } else {
    result = await signInWithPopup(auth, provider);
  }

  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken;
  if (!token) {
    throw new Error('Google Workspace permission token was not granted.');
  }

  cachedAccessToken = token;
  tokenExpiresAt = Date.now() + 50 * 60 * 1000;
  return {
    token,
    email: result.user?.email || auth.currentUser?.email || null,
  };
}

async function workspaceFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = getWorkspaceAccessToken();
  if (!token) {
    throw new Error('Google Workspace session is not active. Click Connect Google Workspace first.');
  }
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    clearWorkspaceToken();
    throw new Error('Google Workspace permission expired. Please reconnect your Google account.');
  }
  return res;
}

export interface CalendarEventItem {
  id: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
  htmlLink?: string;
}

export async function listUpcomingCalendarEvents(maxResults = 12): Promise<CalendarEventItem[]> {
  const params = new URLSearchParams({
    timeMin: new Date().toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: String(maxResults),
  });
  const res = await workspaceFetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || 'Failed to load Google Calendar events.');
  }
  const items = Array.isArray(data?.items) ? data.items : [];
  return items.map((ev: any) => ({
    id: String(ev.id || ''),
    summary: String(ev.summary || '(Untitled Event)'),
    start: String(ev.start?.dateTime || ev.start?.date || ''),
    end: String(ev.end?.dateTime || ev.end?.date || ''),
    location: ev.location ? String(ev.location) : undefined,
    htmlLink: ev.htmlLink ? String(ev.htmlLink) : undefined,
  }));
}

export async function createCalendarEvent(input: {
  summary: string;
  description?: string;
  startIso: string;
  endIso: string;
}): Promise<CalendarEventItem> {
  const res = await workspaceFetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      summary: input.summary,
      description: input.description || undefined,
      start: { dateTime: input.startIso },
      end: { dateTime: input.endIso },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || 'Could not create Google Calendar event.');
  }
  return {
    id: String(data.id || ''),
    summary: String(data.summary || input.summary),
    start: String(data.start?.dateTime || data.start?.date || input.startIso),
    end: String(data.end?.dateTime || data.end?.date || input.endIso),
    htmlLink: data.htmlLink ? String(data.htmlLink) : undefined,
  };
}

export interface GmailMessageSummary {
  id: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
}

export async function listRecentGmailMessages(maxResults = 10): Promise<GmailMessageSummary[]> {
  const res = await workspaceFetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}`
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || 'Failed to read Gmail inbox.');
  }
  const refs: Array<{ id: string }> = Array.isArray(data?.messages) ? data.messages : [];
  if (refs.length === 0) return [];

  const details = await Promise.all(
    refs.slice(0, maxResults).map(async (msg) => {
      const mRes = await workspaceFetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
          msg.id
        )}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`
      );
      if (!mRes.ok) return null;
      const mData = await mRes.json().catch(() => null);
      if (!mData) return null;
      const hdrs: Array<{ name: string; value: string }> = mData.payload?.headers || [];
      const getHdr = (name: string) =>
        hdrs.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';
      return {
        id: String(mData.id || msg.id),
        subject: getHdr('Subject') || '(No Subject)',
        from: getHdr('From') || 'Unknown Sender',
        date: getHdr('Date') || '',
        snippet: String(mData.snippet || ''),
      };
    })
  );

  return details.filter((d): d is GmailMessageSummary => Boolean(d));
}

function encodeBase64UrlUtf8(raw: string): string {
  const bytes = new TextEncoder().encode(raw);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function createGmailDraft(input: {
  to: string;
  subject: string;
  body: string;
}): Promise<{ id: string }> {
  const rfc2822 = [
    `To: ${input.to.trim()}`,
    `Subject: ${input.subject.trim()}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    input.body,
  ].join('\r\n');

  const raw = encodeBase64UrlUtf8(rfc2822);
  const res = await workspaceFetch('https://gmail.googleapis.com/gmail/v1/users/me/drafts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: { raw } }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || 'Failed to create Gmail draft.');
  }
  return { id: String(data?.id || '') };
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export async function listDriveFiles(searchQuery = '', pageSize = 15): Promise<DriveFileItem[]> {
  const cleanSearch = searchQuery.trim().replace(/'/g, "\\'");
  const q = cleanSearch
    ? `trashed = false and name contains '${cleanSearch}'`
    : 'trashed = false';
  const params = new URLSearchParams({
    pageSize: String(pageSize),
    q,
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink)',
  });
  const res = await workspaceFetch(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || 'Failed to list Google Drive files.');
  }
  const files = Array.isArray(data?.files) ? data.files : [];
  return files.map((f: any) => ({
    id: String(f.id || ''),
    name: String(f.name || 'Untitled File'),
    mimeType: String(f.mimeType || ''),
    modifiedTime: f.modifiedTime ? String(f.modifiedTime) : undefined,
    webViewLink: f.webViewLink ? String(f.webViewLink) : undefined,
  }));
}

export async function readDriveTextFile(file: DriveFileItem): Promise<string> {
  if (file.mimeType === 'application/vnd.google-apps.document') {
    const res = await workspaceFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text/plain`
    );
    if (!res.ok) {
      throw new Error(`Could not export Google Doc "${file.name}".`);
    }
    return (await res.text()).slice(0, 18000);
  }

  const isTextLike =
    file.mimeType.startsWith('text/') ||
    /json|xml|csv|markdown/i.test(file.mimeType) ||
    /\.(txt|md|csv|json|html|py|ts|js)$/i.test(file.name);

  if (!isTextLike) {
    throw new Error(`Preview supports Google Docs and text/code files. Open "${file.name}" in Drive directly.`);
  }

  const res = await workspaceFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`
  );
  if (!res.ok) {
    throw new Error(`Could not read "${file.name}" from Drive.`);
  }
  return (await res.text()).slice(0, 18000);
}

export async function saveNoteToDrive(input: {
  title: string;
  content: string;
}): Promise<DriveFileItem> {
  const filename = `${(input.title || 'Super Nexa Notes').trim().replace(/[\\/]/g, '-')}.md`;
  const boundary = `nexa_drive_${Date.now()}`;
  const metadata = JSON.stringify({
    name: filename,
    mimeType: 'text/markdown',
  });
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${metadata}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: text/markdown; charset=UTF-8\r\n\r\n` +
    `${input.content}\r\n` +
    `--${boundary}--`;

  const res = await workspaceFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,webViewLink',
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || 'Could not save note to Google Drive.');
  }
  return {
    id: String(data.id || ''),
    name: String(data.name || filename),
    mimeType: String(data.mimeType || 'text/markdown'),
    modifiedTime: data.modifiedTime ? String(data.modifiedTime) : undefined,
    webViewLink: data.webViewLink ? String(data.webViewLink) : undefined,
  };
}
