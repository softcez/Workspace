import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  PetalDatabase,
  type SessionContext,
  hashPassword,
  isValidUsername,
  makeDbId,
  normalizeUsername,
  verifyPassword,
} from './server/database.ts';
import {
  findMatchedClientIdFromFirestore,
  importFirestoreUserAndWorkspaceData,
} from './server/googleMigration.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

const firebaseConfigRaw = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8')
) as { projectId?: string; firestoreDatabaseId?: string };

const FIREBASE_PROJECT_ID = firebaseConfigRaw.projectId || 'gen-lang-client-0298249049';
const FIRESTORE_DATABASE_ID =
  firebaseConfigRaw.firestoreDatabaseId || 'ai-studio-7519332d-6fdd-42f5-a1e0-8aa241bc256a';

const adminApp = getApps().length ? getApp() : initializeApp({ projectId: FIREBASE_PROJECT_ID });
const adminAuth = getAuth(adminApp);

const PRIVATE_STORAGE_ROOT = path.resolve(__dirname, 'private_storage');
const ONBOARDING_PDF_DIR = path.resolve(PRIVATE_STORAGE_ROOT, 'pdfs');
const INVOICE_PDF_DIR = path.resolve(PRIVATE_STORAGE_ROOT, 'invoices');
fs.mkdirSync(ONBOARDING_PDF_DIR, { recursive: true });
fs.mkdirSync(INVOICE_PDF_DIR, { recursive: true });

const petalDb = new PetalDatabase(PRIVATE_STORAGE_ROOT);
const bootSetupCode = petalDb.ensureOwnerSetupToken();
if (bootSetupCode) {
  console.log('\n====================================================================');
  console.log('Petal & Plan Initial Owner Setup (username: kezia)');
  console.log(`Verification code: ${bootSetupCode}`);
  console.log(`Also stored (0600) at: ${petalDb.setupCodeFilePath}`);
  console.log('Use this code or keziayunda3@gmail.com on the Initial Owner Setup screen.');
  console.log('====================================================================\n');
}

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const VALID_ID_RE = /^[a-zA-Z0-9_-]{3,160}$/;
const VALID_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_STORAGE_KEY_RE = /^[a-zA-Z0-9_-]{5,180}\.pdf$/;
const SESSION_COOKIE_NAME = 'pp_session';
const SESSION_TTL_DAYS = 7;

const STARTER_ROUTINES: Array<{ period: 'morning' | 'workday' | 'evening'; title: string; time: string }> = [
  { period: 'morning', title: 'Big glass of water & open the curtains', time: '07:00' },
  { period: 'morning', title: 'Review morning brief & pick Top 3', time: '07:30' },
  { period: 'morning', title: 'Breakfast away from screens', time: '08:00' },
  { period: 'workday', title: '45-min focus block on hardest task first', time: '09:00' },
  { period: 'workday', title: 'Snack and refill your water', time: '10:30' },
  { period: 'workday', title: 'Lunch away from your desk + short walk', time: '12:30' },
  { period: 'workday', title: 'Wrap up & note tomorrow’s first task', time: '17:00' },
  { period: 'evening', title: 'Tidy desk & plug in devices', time: '21:30' },
  { period: 'evening', title: 'Wind down before bedtime', time: '22:45' },
];

function buildDefaultProfile(uid: string, name: string) {
  return {
    uid,
    name: name || 'Kezia',
    city: 'Jakarta',
    country: 'Indonesia',
    timezone: 'Asia/Jakarta',
    wakeTime: '07:00',
    bedTime: '23:30',
    preferredRefreshTime: '06:30',
    theme: 'light',
    tasksSource: 'planner',
    googleTasksListId: '@default',
    contentCalendarSheetUrl: '',
    contentCalendarRange: '',
    monthlyGoalsSourceType: 'none',
    monthlyGoalsSourceUrl: '',
    monthlyGoalsSheetRange: '',
    monthlyGoals: [],
    monthlyGoalsTitle: '',
    hiddenSections: [],
    xpPerTask: 20,
    blossomsPerTask: 5,
    xpPerRoutine: 10,
    blossomsPerRoutine: 2,
    showGardenBackdrop: false,
    focusMinutes: 25,
    breakMinutes: 5,
  };
}

function buildDefaultGarden(uid: string) {
  return {
    uid,
    xp: 0,
    blossoms: 0,
    unlockedDecorations: [],
    activeDecorations: [],
    rewardedOnceTaskIds: [],
  };
}

function buildDefaultFocusTimer(uid: string, focusMinutes: number = 25) {
  return {
    uid,
    taskId: '',
    taskTitle: '',
    mode: 'focus',
    status: 'idle',
    durationSeconds: focusMinutes * 60,
    targetEndAtMs: 0,
    pausedRemainingSeconds: focusMinutes * 60,
  };
}

function ensureUserPlannerBootstrapped(userId: string, displayName: string): void {
  const now = new Date().toISOString();
  const db = petalDb.db;
  const profRow = db.prepare('SELECT user_id FROM profiles WHERE user_id = ?').get(userId) as
    | { user_id: string }
    | undefined;
  if (!profRow) {
    db.prepare('INSERT INTO profiles (user_id, data_json, updated_at) VALUES (?, ?, ?)').run(
      userId,
      JSON.stringify(buildDefaultProfile(userId, displayName)),
      now
    );
  }
  const routineCount = db
    .prepare('SELECT COUNT(*) AS cnt FROM routines WHERE user_id = ?')
    .get(userId) as { cnt: number };
  if (routineCount.cnt === 0) {
    const ins = db.prepare(
      'INSERT INTO routines (id, user_id, sort_order, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    STARTER_ROUTINES.forEach((item, index) => {
      const id = makeDbId('rtn');
      ins.run(
        id,
        userId,
        index,
        JSON.stringify({
          id,
          uid: userId,
          period: item.period,
          title: item.title,
          time: item.time,
          sortOrder: index,
        }),
        now,
        now
      );
    });
  }
  const gardenRow = db.prepare('SELECT user_id FROM gardens WHERE user_id = ?').get(userId) as
    | { user_id: string }
    | undefined;
  if (!gardenRow) {
    db.prepare('INSERT INTO gardens (user_id, data_json, updated_at) VALUES (?, ?, ?)').run(
      userId,
      JSON.stringify(buildDefaultGarden(userId)),
      now
    );
  }
  const timerRow = db.prepare('SELECT user_id FROM focus_timers WHERE user_id = ?').get(userId) as
    | { user_id: string }
    | undefined;
  if (!timerRow) {
    db.prepare('INSERT INTO focus_timers (user_id, data_json, updated_at) VALUES (?, ?, ?)').run(
      userId,
      JSON.stringify(buildDefaultFocusTimer(userId)),
      now
    );
  }
}

function parseJsonSafe<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') return null;
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token || token.length > 4096) return null;
  return token;
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function setSessionCookie(req: Request, res: Response, rawToken: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const maxAgeSec = SESSION_TTL_DAYS * 24 * 60 * 60;
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
  ];
  if (isHttps) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'Max-Age=0', 'HttpOnly'];
  if (isHttps) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

interface AuthedRequest extends Request {
  session?: SessionContext;
  authViaCookieOnly?: boolean;
}

function resolveRequestSession(req: AuthedRequest): SessionContext | null {
  const headerSession =
    typeof req.headers['x-app-session'] === 'string' ? req.headers['x-app-session'].trim() : '';
  if (headerSession) {
    const s = petalDb.validateSession(headerSession);
    if (s) {
      req.authViaCookieOnly = false;
      return s;
    }
  }
  const bearer = extractBearerToken(req);
  if (bearer) {
    const s = petalDb.validateSession(bearer);
    if (s) {
      req.authViaCookieOnly = false;
      return s;
    }
  }
  const cookies = parseCookies(req);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    const s = petalDb.validateSession(cookieToken);
    if (s) {
      req.authViaCookieOnly = true;
      return s;
    }
  }
  return null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const session = resolveRequestSession(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  // CSRF check for cookie-only mutations
  if (req.authViaCookieOnly && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const xrw = req.headers['x-requested-with'];
    const origin = req.headers.origin;
    const host = req.headers.host;
    let sameHost = false;
    if (origin && host) {
      try {
        sameHost = new URL(origin).host === host;
      } catch {
        sameHost = false;
      }
    }
    if (xrw !== 'PetalAndPlan' && !sameHost) {
      res.status(403).json({ error: 'Missing request verification header' });
      return;
    }
  }
  req.session = session;
  next();
}

function requireOwner(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.session?.role !== 'owner') {
      res.status(403).json({ error: 'Owner access required' });
      return;
    }
    next();
  });
}

function getClientWorkspaceDisplayName(clientId: string | null): string {
  if (!clientId) return '';
  const wsRow = petalDb.db
    .prepare('SELECT data_json FROM client_workspaces WHERE client_id = ?')
    .get(clientId) as { data_json: string } | undefined;
  if (wsRow) {
    const parsed = parseJsonSafe<{ name?: string }>(wsRow.data_json, {});
    if (parsed.name) return parsed.name;
  }
  const cliRow = petalDb.db.prepare('SELECT data_json FROM clients WHERE id = ?').get(clientId) as
    | { data_json: string }
    | undefined;
  if (cliRow) {
    const parsed = parseJsonSafe<{ name?: string }>(cliRow.data_json, {});
    if (parsed.name) return parsed.name;
  }
  return '';
}

function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return isSafeHttpUrl(trimmed) ? trimmed : '';
}

function resolveConfinedPdfPath(baseDir: string, storageKey: string): string | null {
  if (!VALID_STORAGE_KEY_RE.test(storageKey)) return null;
  const resolved = path.resolve(baseDir, storageKey);
  if (!resolved.startsWith(baseDir + path.sep)) return null;
  return resolved;
}

function sanitizePdfDownloadName(rawName: unknown, fallback: string): string {
  const base =
    typeof rawName === 'string' && rawName.trim()
      ? rawName.trim().replace(/[^a-zA-Z0-9._ -]+/g, '_').slice(0, 120)
      : fallback;
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
}

function isValidPdfBuffer(buf: unknown): buf is Buffer {
  return Buffer.isBuffer(buf) && buf.length >= 8 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
}

function extractGoogleResourceId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/\/d\/([a-zA-Z0-9_-]{10,160})/);
  if (match && VALID_ID_RE.test(match[1])) return match[1];
  if (VALID_ID_RE.test(trimmed)) return trimmed;
  return null;
}

function getTimezoneOffsetMinutes(timeZone: string, date: Date): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset',
    }).formatToParts(date);
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
    const match = tzPart.match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/);
    if (!match) return 0;
    const sign = match[1] === '-' ? -1 : 1;
    const hours = parseInt(match[2], 10);
    const mins = match[3] ? parseInt(match[3], 10) : 0;
    return sign * (hours * 60 + mins);
  } catch {
    return 0;
  }
}

function getDayBoundsIso(dateKey: string, timeZone: string): { timeMin: string; timeMax: string } {
  const [y, m, d] = dateKey.split('-').map((n) => parseInt(n, 10));
  const approxUtc = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
  const offsetMin = getTimezoneOffsetMinutes(timeZone, approxUtc);
  const startUtcMs = Date.UTC(y, m - 1, d, 0, 0, 0) - offsetMin * 60_000;
  const endUtcMs = startUtcMs + 24 * 60 * 60_000 - 1;
  return {
    timeMin: new Date(startUtcMs).toISOString(),
    timeMax: new Date(endUtcMs).toISOString(),
  };
}

function formatTimeInTimezone(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function weatherCodeInfo(code: number): { label: string; emoji: string } {
  if (code === 0) return { label: 'Clear sky', emoji: '☀️' };
  if (code === 1) return { label: 'Mainly clear', emoji: '🌤️' };
  if (code === 2) return { label: 'Partly cloudy', emoji: '⛅' };
  if (code === 3) return { label: 'Overcast', emoji: '☁️' };
  if (code === 45 || code === 48) return { label: 'Foggy', emoji: '🌫️' };
  if (code >= 51 && code <= 57) return { label: 'Light drizzle', emoji: '🌦️' };
  if (code >= 61 && code <= 67) return { label: 'Rain', emoji: '🌧️' };
  if (code >= 71 && code <= 77) return { label: 'Snow', emoji: '❄️' };
  if (code >= 80 && code <= 82) return { label: 'Rain showers', emoji: '🌦️' };
  if (code >= 95) return { label: 'Thunderstorm', emoji: '⛈️' };
  return { label: 'Mixed conditions', emoji: '⛅' };
}

interface WeatherResult {
  tempC: number | null;
  condition: string;
  emoji: string;
  filmingNote: string;
  city: string;
  fetchedAt: string;
  error?: string;
}

async function fetchRealWeather(
  city: string,
  country: string,
  timezone: string,
  dateKey: string
): Promise<WeatherResult> {
  const cleanCity = city.trim();
  const nowIso = new Date().toISOString();
  if (!cleanCity) {
    return {
      tempC: null,
      condition: 'City not configured',
      emoji: '⛅',
      filmingNote: 'Add your city in Settings to see today’s weather and filming conditions.',
      city: '',
      fetchedAt: nowIso,
      error: 'No city configured',
    };
  }

  try {
    const geoUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
    geoUrl.searchParams.set('name', cleanCity);
    geoUrl.searchParams.set('count', '5');
    geoUrl.searchParams.set('language', 'en');
    geoUrl.searchParams.set('format', 'json');

    const geoRes = await fetch(geoUrl.toString());
    if (!geoRes.ok) throw new Error(`Geocoding failed (${geoRes.status})`);
    const geoData = (await geoRes.json()) as {
      results?: Array<{
        name: string;
        country?: string;
        latitude: number;
        longitude: number;
        timezone?: string;
      }>;
    };

    const results = geoData.results ?? [];
    if (results.length === 0) {
      return {
        tempC: null,
        condition: 'Location not found',
        emoji: '⛅',
        filmingNote: `Could not match "${cleanCity}" in weather lookup. Check the city name in Settings.`,
        city: cleanCity,
        fetchedAt: nowIso,
        error: 'City not found',
      };
    }

    const cleanCountry = country.trim().toLowerCase();
    const matched =
      (cleanCountry
        ? results.find((r) => (r.country ?? '').toLowerCase().includes(cleanCountry))
        : undefined) ?? results[0];

    const tz = timezone || matched.timezone || 'Asia/Jakarta';
    const forecastUrl = new URL('https://api.open-meteo.com/v1/forecast');
    forecastUrl.searchParams.set('latitude', String(matched.latitude));
    forecastUrl.searchParams.set('longitude', String(matched.longitude));
    forecastUrl.searchParams.set('current', 'temperature_2m,weather_code,cloud_cover,precipitation');
    forecastUrl.searchParams.set(
      'hourly',
      'temperature_2m,precipitation_probability,weather_code,cloud_cover'
    );
    forecastUrl.searchParams.set('timezone', tz);
    forecastUrl.searchParams.set('forecast_days', '2');

    const wxRes = await fetch(forecastUrl.toString());
    if (!wxRes.ok) throw new Error(`Weather forecast failed (${wxRes.status})`);
    const wxData = (await wxRes.json()) as {
      current?: { temperature_2m?: number; weather_code?: number; cloud_cover?: number };
      hourly?: {
        time?: string[];
        temperature_2m?: number[];
        precipitation_probability?: number[];
        cloud_cover?: number[];
      };
    };

    const tempC =
      typeof wxData.current?.temperature_2m === 'number'
        ? Math.round(wxData.current.temperature_2m)
        : null;
    const code = typeof wxData.current?.weather_code === 'number' ? wxData.current.weather_code : 2;
    const info = weatherCodeInfo(code);

    const hourlyTimes = wxData.hourly?.time ?? [];
    const precipProbs = wxData.hourly?.precipitation_probability ?? [];
    const cloudCovers = wxData.hourly?.cloud_cover ?? [];
    const hourlyTemps = wxData.hourly?.temperature_2m ?? [];

    const dayHours: Array<{ hour: string; temp: number; rainProb: number; cloud: number }> = [];
    for (let i = 0; i < hourlyTimes.length; i++) {
      const t = hourlyTimes[i];
      if (!t.startsWith(dateKey)) continue;
      const hr = parseInt(t.slice(11, 13), 10);
      if (hr >= 6 && hr <= 19) {
        dayHours.push({
          hour: t.slice(11, 16),
          temp: hourlyTemps[i] ?? 0,
          rainProb: precipProbs[i] ?? 0,
          cloud: cloudCovers[i] ?? 0,
        });
      }
    }

    const morningRain = dayHours.filter((h) => parseInt(h.hour, 10) < 12).map((h) => h.rainProb);
    const afternoonRain = dayHours.filter((h) => parseInt(h.hour, 10) >= 12).map((h) => h.rainProb);
    const maxMorningRain = morningRain.length ? Math.max(...morningRain) : 0;
    const maxAfternoonRain = afternoonRain.length ? Math.max(...afternoonRain) : 0;
    const avgCloud = dayHours.length
      ? Math.round(dayHours.reduce((a, b) => a + b.cloud, 0) / dayHours.length)
      : wxData.current?.cloud_cover ?? 40;

    let filmingNote = '';
    if (ai) {
      try {
        const prompt = `City: ${matched.name}${matched.country ? ', ' + matched.country : ''}.
Current temperature: ${tempC}°C, condition: ${info.label}, cloud cover: ${avgCloud}%.
Morning max rain probability: ${maxMorningRain}%, afternoon max rain probability: ${maxAfternoonRain}%.
Write exactly ONE practical, concise sentence (under 22 words) about outdoor filming, rain, natural light, or timing today. No emojis.`;
        const gemRes = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
        });
        const text = gemRes.text?.trim();
        if (text) filmingNote = text.replace(/\n+/g, ' ');
      } catch {
        // fallback below
      }
    }

    if (!filmingNote) {
      if (maxMorningRain < 25 && maxAfternoonRain >= 50) {
        filmingNote =
          'Best natural light is before noon; rain chances rise in the afternoon so plan outdoor filming early.';
      } else if (maxMorningRain >= 50 || maxAfternoonRain >= 60) {
        filmingNote =
          'High chance of rain today—keep filming indoors near a bright window for even diffused light.';
      } else if (avgCloud >= 65) {
        filmingNote =
          'Soft, even overcast light through most of the day makes outdoor filming comfortable without harsh shadows.';
      } else {
        filmingNote =
          'Clear to partly cloudy windows give steady daylight—mid-morning or late afternoon avoids harsh midday glare.';
      }
    }

    return {
      tempC,
      condition: info.label,
      emoji: info.emoji,
      filmingNote,
      city: matched.name,
      fetchedAt: nowIso,
    };
  } catch (err) {
    return {
      tempC: null,
      condition: 'Weather unavailable',
      emoji: '⛅',
      filmingNote:
        err instanceof Error ? `Weather lookup issue: ${err.message}` : 'Weather lookup failed.',
      city: cleanCity,
      fetchedAt: nowIso,
      error: err instanceof Error ? err.message : 'Weather error',
    };
  }
}

function decodeBase64Url(data: string): string {
  try {
    const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
    return Buffer.from(normalized, 'base64').toString('utf8');
  } catch {
    return '';
  }
}

interface GmailHeader {
  name?: string;
  value?: string;
}

interface GmailPayloadPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPayloadPart[];
}

function extractBodySnippet(payload?: GmailPayloadPart): string {
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64Url(payload.body.data).slice(0, 600);
  }
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      const found = extractBodySnippet(part);
      if (found) return found;
    }
  }
  return '';
}

async function fetchGmailDigest(token: string): Promise<{
  status: 'connected' | 'not_connected' | 'error';
  emails: Array<{
    threadId: string;
    sender: string;
    subject: string;
    summary: string;
    actionTag: string;
    priority: string;
    sourceUrl: string;
  }>;
  coldOutreachSummary: string;
  fetchedAt?: string;
  error?: string;
}> {
  const fetchedAt = new Date().toISOString();
  try {
    const listUrl = new URL('https://gmail.googleapis.com/gmail/v1/users/me/messages');
    listUrl.searchParams.set('q', 'newer_than:2d -in:spam -in:trash');
    listUrl.searchParams.set('maxResults', '25');

    const listRes = await fetch(listUrl.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (listRes.status === 401 || listRes.status === 403) {
      return {
        status: 'not_connected',
        emails: [],
        coldOutreachSummary: '',
        error: 'Gmail permission required or token expired. Reconnect Gmail.',
      };
    }
    if (!listRes.ok) throw new Error(`Gmail API error (${listRes.status})`);

    const listJson = (await listRes.json()) as {
      messages?: Array<{ id: string; threadId: string }>;
    };
    const messageRefs = listJson.messages ?? [];
    if (messageRefs.length === 0) {
      return { status: 'connected', emails: [], coldOutreachSummary: '', fetchedAt };
    }

    const seenThreads = new Set<string>();
    const uniqueThreads: string[] = [];
    for (const m of messageRefs) {
      if (!seenThreads.has(m.threadId)) {
        seenThreads.add(m.threadId);
        uniqueThreads.push(m.threadId);
        if (uniqueThreads.length >= 15) break;
      }
    }

    const threadSummaries: Array<{
      threadId: string;
      sender: string;
      subject: string;
      snippet: string;
      bodyPreview: string;
      lastMessageIsSentByMe: boolean;
      labels: string[];
    }> = [];

    await Promise.all(
      uniqueThreads.map(async (threadId) => {
        if (!VALID_ID_RE.test(threadId)) return;
        const tRes = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/threads/${threadId}?format=full`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!tRes.ok) return;
        const tJson = (await tRes.json()) as {
          messages?: Array<{
            labelIds?: string[];
            snippet?: string;
            payload?: GmailPayloadPart & { headers?: GmailHeader[] };
          }>;
        };
        const msgs = tJson.messages ?? [];
        if (msgs.length === 0) return;
        const latest = msgs[msgs.length - 1];
        const headers = latest.payload?.headers ?? [];
        const from = headers.find((h) => h.name?.toLowerCase() === 'from')?.value ?? 'Unknown';
        const subject =
          headers.find((h) => h.name?.toLowerCase() === 'subject')?.value ?? '(No subject)';
        const labels = latest.labelIds ?? [];
        const lastMessageIsSentByMe = labels.includes('SENT') && !labels.includes('INBOX');
        const bodyPreview = extractBodySnippet(latest.payload);

        threadSummaries.push({
          threadId,
          sender: from.replace(/<[^>]+>/g, '').trim() || from,
          subject,
          snippet: latest.snippet ?? '',
          bodyPreview,
          lastMessageIsSentByMe,
          labels,
        });
      })
    );

    const candidateThreads = threadSummaries.filter(
      (t) => !t.lastMessageIsSentByMe && !t.labels.includes('CATEGORY_PROMOTIONS')
    );

    if (candidateThreads.length === 0) {
      return { status: 'connected', emails: [], coldOutreachSummary: '', fetchedAt };
    }

    if (ai) {
      const prompt = `Review these recent Gmail threads from the last 24-48 hours and extract ONLY unresolved threads that require a reply, review, negotiation, action, or decision.
Prioritize deadlines, contracts, and payments.
Exclude newsletters, routine receipts, automated notifications, and resolved conversations unless they contain an actionable issue.
Group any unanswered cold outreach emails into a single short coldOutreachSummary string (or empty string if none).

Threads JSON:
${JSON.stringify(
  candidateThreads.map((t) => ({
    threadId: t.threadId,
    sender: t.sender,
    subject: t.subject,
    snippet: t.snippet,
    bodyPreview: t.bodyPreview.slice(0, 350),
  }))
)}`;

      const gemRes = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              emails: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    threadId: { type: Type.STRING },
                    sender: { type: Type.STRING },
                    subject: { type: Type.STRING },
                    summary: { type: Type.STRING },
                    actionTag: { type: Type.STRING },
                    priority: { type: Type.STRING },
                  },
                },
              },
              coldOutreachSummary: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = JSON.parse((gemRes.text ?? '{}').trim()) as {
        emails?: Array<{
          threadId: string;
          sender: string;
          subject: string;
          summary: string;
          actionTag: string;
          priority: string;
        }>;
        coldOutreachSummary?: string;
      };

      const validIds = new Set(candidateThreads.map((t) => t.threadId));
      const cleanEmails = (parsed.emails ?? [])
        .filter((e) => validIds.has(e.threadId))
        .slice(0, 10)
        .map((e) => ({
          threadId: e.threadId,
          sender: (e.sender || '').slice(0, 120),
          subject: (e.subject || '').slice(0, 160),
          summary: (e.summary || '').slice(0, 260),
          actionTag: (e.actionTag || 'REPLY').toUpperCase().slice(0, 20),
          priority: ['high', 'medium', 'low'].includes((e.priority || '').toLowerCase())
            ? e.priority.toLowerCase()
            : 'medium',
          sourceUrl: `https://mail.google.com/mail/u/0/#inbox/${e.threadId}`,
        }));

      return {
        status: 'connected',
        emails: cleanEmails,
        coldOutreachSummary: (parsed.coldOutreachSummary ?? '').slice(0, 400),
        fetchedAt,
      };
    }

    return {
      status: 'connected',
      emails: candidateThreads.slice(0, 5).map((t) => ({
        threadId: t.threadId,
        sender: t.sender.slice(0, 120),
        subject: t.subject.slice(0, 160),
        summary: t.snippet.slice(0, 240),
        actionTag: 'REVIEW',
        priority: 'medium',
        sourceUrl: `https://mail.google.com/mail/u/0/#inbox/${t.threadId}`,
      })),
      coldOutreachSummary: '',
      fetchedAt,
    };
  } catch (err) {
    return {
      status: 'error',
      emails: [],
      coldOutreachSummary: '',
      error: err instanceof Error ? err.message : 'Failed to fetch Gmail',
    };
  }
}

async function fetchCalendarEvents(
  token: string,
  dateKey: string,
  timezone: string
): Promise<{
  status: 'connected' | 'not_connected' | 'error';
  events: Array<{
    id: string;
    title: string;
    timeLabel: string;
    startIso: string;
    endIso: string;
    prepNote: string;
    htmlLink: string;
  }>;
  fetchedAt?: string;
  error?: string;
}> {
  const fetchedAt = new Date().toISOString();
  try {
    const { timeMin, timeMax } = getDayBoundsIso(dateKey, timezone);
    const url = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
    url.searchParams.set('timeMin', timeMin);
    url.searchParams.set('timeMax', timeMax);
    url.searchParams.set('singleEvents', 'true');
    url.searchParams.set('orderBy', 'startTime');
    url.searchParams.set('timeZone', timezone);

    const res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (res.status === 401 || res.status === 403) {
      return {
        status: 'not_connected',
        events: [],
        error: 'Calendar permission required or token expired. Reconnect Google Calendar.',
      };
    }
    if (!res.ok) throw new Error(`Calendar API error (${res.status})`);

    const data = (await res.json()) as {
      items?: Array<{
        id: string;
        summary?: string;
        description?: string;
        location?: string;
        htmlLink?: string;
        start?: { dateTime?: string; date?: string };
        end?: { dateTime?: string; date?: string };
        attendees?: Array<{ displayName?: string; email?: string }>;
      }>;
    };

    const events = (data.items ?? []).slice(0, 30).map((ev) => {
      const isAllDay = Boolean(ev.start?.date && !ev.start?.dateTime);
      const startIso = ev.start?.dateTime ?? ev.start?.date ?? '';
      const endIso = ev.end?.dateTime ?? ev.end?.date ?? '';
      const timeLabel = isAllDay ? 'All day' : startIso ? formatTimeInTimezone(startIso, timezone) : '';
      const details: string[] = [];
      if (ev.location) details.push(ev.location.trim());
      if (ev.description) {
        const cleanedDesc = ev.description
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 120);
        if (cleanedDesc) details.push(cleanedDesc);
      } else if (ev.attendees && ev.attendees.length > 1) {
        details.push(`${ev.attendees.length} attendees`);
      }

      return {
        id: ev.id,
        title: (ev.summary || '(Untitled event)').slice(0, 160),
        timeLabel,
        startIso,
        endIso,
        prepNote: details.join(' · ').slice(0, 180),
        htmlLink: ev.htmlLink || '',
      };
    });

    return { status: 'connected', events, fetchedAt };
  } catch (err) {
    return {
      status: 'error',
      events: [],
      error: err instanceof Error ? err.message : 'Failed to fetch Calendar',
    };
  }
}

async function fetchContentCalendar(
  token: string,
  sheetUrl: string,
  customRange: string,
  dateKey: string
): Promise<{
  status: 'connected' | 'not_connected' | 'error';
  items: Array<{
    title: string;
    format: string;
    visualStatus: string;
    captionStatus: string;
    assignee: string;
    needsAttention: boolean;
    note: string;
  }>;
  summary: string;
  fetchedAt?: string;
  error?: string;
}> {
  const spreadsheetId = extractGoogleResourceId(sheetUrl);
  if (!spreadsheetId) return { status: 'not_connected', items: [], summary: '' };
  const fetchedAt = new Date().toISOString();

  try {
    let range = customRange.trim();
    if (!range) {
      const metaRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.title`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (metaRes.status === 401 || metaRes.status === 403) {
        return {
          status: 'not_connected',
          items: [],
          summary: '',
          error: 'Sheets permission required or token expired.',
        };
      }
      if (!metaRes.ok) throw new Error(`Sheets metadata error (${metaRes.status})`);
      const metaJson = (await metaRes.json()) as {
        sheets?: Array<{ properties?: { title?: string } }>;
      };
      const firstTitle = metaJson.sheets?.[0]?.properties?.title ?? 'Sheet1';
      range = `'${firstTitle.replace(/'/g, "''")}'!A1:J200`;
    }

    const valRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!valRes.ok) throw new Error(`Sheets read error (${valRes.status})`);
    const valJson = (await valRes.json()) as { values?: string[][] };
    const rows = valJson.values ?? [];
    if (rows.length < 2) {
      return {
        status: 'connected',
        items: [],
        summary: 'No posts scheduled for today in your connected sheet.',
        fetchedAt,
      };
    }

    const headers = rows[0].map((h) => h.trim());
    const dataRows = rows.slice(1).filter((r) => r.some((cell) => cell && cell.trim()));

    if (ai) {
      const prompt = `Given this content calendar spreadsheet with headers ${JSON.stringify(headers)} and rows ${JSON.stringify(dataRows.slice(0, 120))}:
Find ONLY posts scheduled for date ${dateKey}.
For each matching post, extract: title, format, visualStatus, captionStatus, assignee, needsAttention, and a short note.`;

      const gemRes = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    format: { type: Type.STRING },
                    visualStatus: { type: Type.STRING },
                    captionStatus: { type: Type.STRING },
                    assignee: { type: Type.STRING },
                    needsAttention: { type: Type.BOOLEAN },
                    note: { type: Type.STRING },
                  },
                },
              },
              summary: { type: Type.STRING },
            },
          },
        },
      });
      const parsed = JSON.parse((gemRes.text ?? '{}').trim()) as {
        items?: Array<{
          title: string;
          format: string;
          visualStatus: string;
          captionStatus: string;
          assignee: string;
          needsAttention: boolean;
          note: string;
        }>;
        summary?: string;
      };
      return {
        status: 'connected',
        items: (parsed.items ?? []).slice(0, 20),
        summary: (parsed.summary || '').slice(0, 300),
        fetchedAt,
      };
    }

    const matching = dataRows.filter((r) => r.some((cell) => cell?.includes(dateKey)));
    const items = matching.slice(0, 15).map((r) => ({
      title: r[1] || r[0] || 'Scheduled post',
      format: r[2] || 'Post',
      visualStatus: r[3] || 'Check sheet',
      captionStatus: r[4] || 'Check sheet',
      assignee: r[5] || '',
      needsAttention: true,
      note: 'Review readiness in connected sheet.',
    }));
    return {
      status: 'connected',
      items,
      summary:
        items.length === 0 ? 'No posts scheduled for today.' : `${items.length} post(s) scheduled today.`,
      fetchedAt,
    };
  } catch (err) {
    return {
      status: 'error',
      items: [],
      summary: '',
      error: err instanceof Error ? err.message : 'Failed to read content calendar',
    };
  }
}

async function fetchMonthlyGoals(
  token: string,
  sourceType: string,
  sourceUrl: string,
  sheetRange: string
): Promise<{
  status: 'connected' | 'not_connected' | 'error';
  title: string;
  goals: string[];
  fetchedAt?: string;
  error?: string;
}> {
  if (sourceType === 'none' || !sourceUrl.trim()) {
    return { status: 'not_connected', title: '', goals: [] };
  }
  const resourceId = extractGoogleResourceId(sourceUrl);
  if (!resourceId) {
    return { status: 'error', title: '', goals: [], error: 'Invalid Google Doc or Sheet URL/ID.' };
  }
  const fetchedAt = new Date().toISOString();
  try {
    if (sourceType === 'google_doc') {
      const res = await fetch(`https://docs.googleapis.com/v1/documents/${resourceId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        return {
          status: 'not_connected',
          title: '',
          goals: [],
          error: 'Google Docs permission required or token expired.',
        };
      }
      if (!res.ok) throw new Error(`Docs API error (${res.status})`);
      const docJson = (await res.json()) as {
        title?: string;
        body?: {
          content?: Array<{
            paragraph?: { elements?: Array<{ textRun?: { content?: string } }> };
          }>;
        };
      };
      const lines: string[] = [];
      for (const el of docJson.body?.content ?? []) {
        const text = (el.paragraph?.elements ?? [])
          .map((e) => e.textRun?.content ?? '')
          .join('')
          .trim();
        if (text) lines.push(text.slice(0, 240));
      }
      return {
        status: 'connected',
        title: (docJson.title || 'Monthly goals').slice(0, 120),
        goals: lines.slice(0, 30),
        fetchedAt,
      };
    }

    if (sourceType === 'google_sheet') {
      let range = sheetRange.trim();
      let docTitle = 'Monthly goals';
      const metaRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${resourceId}?fields=properties.title,sheets.properties.title`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (metaRes.status === 401 || metaRes.status === 403) {
        return {
          status: 'not_connected',
          title: '',
          goals: [],
          error: 'Google Sheets permission required or token expired.',
        };
      }
      if (!metaRes.ok) throw new Error(`Sheets API error (${metaRes.status})`);
      const metaJson = (await metaRes.json()) as {
        properties?: { title?: string };
        sheets?: Array<{ properties?: { title?: string } }>;
      };
      if (metaJson.properties?.title) docTitle = metaJson.properties.title;
      if (!range) {
        const firstTab = metaJson.sheets?.[0]?.properties?.title ?? 'Sheet1';
        range = `'${firstTab.replace(/'/g, "''")}'!A1:B30`;
      }
      const valRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${resourceId}/values/${encodeURIComponent(range)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!valRes.ok) throw new Error(`Sheets API error (${valRes.status})`);
      const valJson = (await valRes.json()) as { values?: string[][] };
      const goals = (valJson.values ?? [])
        .map((row) => row.filter((c) => c && c.trim()).join(' — ').trim())
        .filter(Boolean)
        .slice(0, 30);

      return { status: 'connected', title: docTitle.slice(0, 120), goals, fetchedAt };
    }

    return { status: 'not_connected', title: '', goals: [] };
  } catch (err) {
    return {
      status: 'error',
      title: '',
      goals: [],
      error: err instanceof Error ? err.message : 'Failed to load monthly goals',
    };
  }
}

function getWorkspaceRow(clientId: string): Record<string, unknown> | null {
  const row = petalDb.db
    .prepare('SELECT data_json FROM client_workspaces WHERE client_id = ?')
    .get(clientId) as { data_json: string } | undefined;
  return row ? parseJsonSafe<Record<string, unknown>>(row.data_json, {}) : null;
}

function buildPublicUser(session: SessionContext) {
  return {
    id: session.userId,
    username: session.username,
    role: session.role,
    clientId: session.clientId,
    clientName: getClientWorkspaceDisplayName(session.clientId),
    displayName: session.displayName,
    active: session.active,
    googleEmail: session.googleEmail,
  };
}

function awardRewardTx(
  userId: string,
  rewardKey: string,
  label: string,
  xpDelta: number,
  blossomsDelta: number,
  dateKey: string,
  isOnceTaskId?: string
): void {
  if (xpDelta <= 0 && blossomsDelta <= 0) return;
  const db = petalDb.db;
  const now = new Date().toISOString();

  const gardenRow = db.prepare('SELECT data_json FROM gardens WHERE user_id = ?').get(userId) as
    | { data_json: string }
    | undefined;
  const gardenData = gardenRow
    ? parseJsonSafe<{
        uid: string;
        xp: number;
        blossoms: number;
        unlockedDecorations: string[];
        activeDecorations: string[];
        rewardedOnceTaskIds: string[];
      }>(gardenRow.data_json, buildDefaultGarden(userId))
    : buildDefaultGarden(userId);

  if (isOnceTaskId && gardenData.rewardedOnceTaskIds.includes(isOnceTaskId)) {
    return;
  }

  const logRow = db
    .prepare('SELECT data_json FROM daily_logs WHERE user_id = ? AND date_key = ?')
    .get(userId, dateKey) as { data_json: string } | undefined;
  const logData = logRow
    ? parseJsonSafe<{
        uid: string;
        dateKey: string;
        sleepHours: number;
        mood: string;
        energy: number;
        lowEnergyMode: boolean;
        medsStatus: string;
        completedRoutineIds: string[];
        completedRecurringTaskIds: string[];
        rewardedKeys: string[];
      }>(logRow.data_json, {
        uid: userId,
        dateKey,
        sleepHours: 7.5,
        mood: '',
        energy: 70,
        lowEnergyMode: false,
        medsStatus: '',
        completedRoutineIds: [],
        completedRecurringTaskIds: [],
        rewardedKeys: [],
      })
    : {
        uid: userId,
        dateKey,
        sleepHours: 7.5,
        mood: '',
        energy: 70,
        lowEnergyMode: false,
        medsStatus: '',
        completedRoutineIds: [],
        completedRecurringTaskIds: [],
        rewardedKeys: [],
      };

  if (logData.rewardedKeys.includes(rewardKey)) {
    return;
  }

  const nextLog = {
    ...logData,
    rewardedKeys: [...logData.rewardedKeys, rewardKey].slice(-200),
  };
  db.prepare(
    `INSERT INTO daily_logs (user_id, date_key, data_json, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, date_key) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
  ).run(userId, dateKey, JSON.stringify(nextLog), now);

  const nextGarden = {
    ...gardenData,
    xp: (gardenData.xp || 0) + xpDelta,
    blossoms: (gardenData.blossoms || 0) + blossomsDelta,
    rewardedOnceTaskIds: isOnceTaskId
      ? [...gardenData.rewardedOnceTaskIds, isOnceTaskId].slice(-500)
      : gardenData.rewardedOnceTaskIds,
  };
  db.prepare(
    `INSERT INTO gardens (user_id, data_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
  ).run(userId, JSON.stringify(nextGarden), now);

  const histId = makeDbId('rew');
  db.prepare(
    'INSERT INTO reward_history (id, user_id, date_key, data_json, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(
    histId,
    userId,
    dateKey,
    JSON.stringify({
      id: histId,
      uid: userId,
      type: 'earn',
      label: label.slice(0, 200),
      xpDelta,
      blossomsDelta,
      dateKey,
      createdAt: now,
    }),
    now
  );
}

function getUserRewardSettings(userId: string): {
  xpPerTask: number;
  blossomsPerTask: number;
  xpPerRoutine: number;
  blossomsPerRoutine: number;
} {
  const row = petalDb.db.prepare('SELECT data_json FROM profiles WHERE user_id = ?').get(userId) as
    | { data_json: string }
    | undefined;
  if (!row) {
    return { xpPerTask: 20, blossomsPerTask: 5, xpPerRoutine: 10, blossomsPerRoutine: 2 };
  }
  const p = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
  return {
    xpPerTask: typeof p.xpPerTask === 'number' ? p.xpPerTask : 20,
    blossomsPerTask: typeof p.blossomsPerTask === 'number' ? p.blossomsPerTask : 5,
    xpPerRoutine: typeof p.xpPerRoutine === 'number' ? p.xpPerRoutine : 10,
    blossomsPerRoutine: typeof p.blossomsPerRoutine === 'number' ? p.blossomsPerRoutine : 2,
  };
}

function cleanupOldOnboardingPdfs(docId: string, keepFileNames: string[]): void {
  try {
    const keep = new Set(keepFileNames.filter(Boolean));
    const prefix = `${docId}_`;
    for (const entry of fs.readdirSync(ONBOARDING_PDF_DIR)) {
      if (entry.startsWith(prefix) && entry.endsWith('.pdf') && !keep.has(entry)) {
        const oldPath = resolveConfinedPdfPath(ONBOARDING_PDF_DIR, entry);
        if (oldPath && fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
    }
  } catch {
    // ignore cleanup error
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, ownerInitialized: petalDb.isOwnerInitialized() });
  });

  // ---------------------------------------------------------------------------
  // Authentication, Initial Owner Setup & Verified Google Migration
  // ---------------------------------------------------------------------------
  app.get('/api/auth/bootstrap-status', (_req: Request, res: Response) => {
    res.json({ ownerInitialized: petalDb.isOwnerInitialized() });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ user: buildPublicUser(req.session!) });
  });

  app.post('/api/auth/logout', (req: AuthedRequest, res: Response) => {
    const session = resolveRequestSession(req);
    if (session) {
      petalDb.revokeSessionByHash(session.sessionTokenHash);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { username?: unknown; password?: unknown };
    const username = normalizeUsername(typeof body.username === 'string' ? body.username : '');
    const password = typeof body.password === 'string' ? body.password : '';
    if (!username || !password || password.length > 128) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const userRow = petalDb.getUserByUsername(username);
    if (!userRow || !verifyPassword(password, userRow.password_hash, userRow.password_salt)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    if (userRow.active !== 1) {
      res.status(403).json({
        error: 'Your workspace access has been deactivated. Contact Kezia to restore access.',
      });
      return;
    }

    ensureUserPlannerBootstrapped(userRow.id, userRow.display_name);
    const token = petalDb.createSession(userRow.id, SESSION_TTL_DAYS);
    setSessionCookie(req, res, token);

    const sessionCtx: SessionContext = {
      sessionTokenHash: crypto.createHash('sha256').update(token).digest('hex'),
      userId: userRow.id,
      username: userRow.username,
      role: userRow.role,
      clientId: userRow.client_id,
      displayName: userRow.display_name,
      active: userRow.active === 1,
      googleEmail: userRow.google_email,
    };
    res.json({ token, user: buildPublicUser(sessionCtx) });
  });

  app.post('/api/auth/owner-setup', async (req: Request, res: Response) => {
    if (petalDb.isOwnerInitialized()) {
      res.status(409).json({ error: 'Owner account kezia is already set up. Sign in normally.' });
      return;
    }

    const body = (req.body ?? {}) as {
      setupCode?: unknown;
      idToken?: unknown;
      password?: unknown;
      displayName?: unknown;
    };
    const password = typeof body.password === 'string' ? body.password : '';
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    const setupCode = typeof body.setupCode === 'string' ? body.setupCode : '';
    const idToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';

    let verifiedGoogleUid: string | null = null;
    let verifiedGoogleEmail: string | null = null;
    let verifiedDisplayName =
      typeof body.displayName === 'string' && body.displayName.trim()
        ? body.displayName.trim().slice(0, 80)
        : 'Kezia';

    if (idToken) {
      try {
        const decoded = await adminAuth.verifyIdToken(idToken);
        const emailLower = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
        if (decoded.email_verified !== true || emailLower !== 'keziayunda3@gmail.com') {
          res.status(403).json({
            error: 'Google verification must use the Owner account (keziayunda3@gmail.com).',
          });
          return;
        }
        verifiedGoogleUid = decoded.uid;
        verifiedGoogleEmail = emailLower;
        if (typeof decoded.name === 'string' && decoded.name.trim()) {
          verifiedDisplayName = decoded.name.trim().split(' ')[0].slice(0, 80);
        }
      } catch {
        res.status(401).json({ error: 'Invalid Google verification token.' });
        return;
      }
    } else if (!petalDb.verifyOwnerSetupCode(setupCode)) {
      res.status(403).json({
        error: 'Invalid setup verification code. Check private_storage/.owner-setup-code on the server.',
      });
      return;
    }

    const now = new Date().toISOString();
    const ownerId = makeDbId('usr');
    const { hash, salt } = hashPassword(password);

    petalDb.runTransaction(() => {
      if (petalDb.isOwnerInitialized()) {
        throw new Error('OWNER_EXISTS');
      }
      petalDb.db
        .prepare(
          `INSERT INTO users (id, username, role, client_id, display_name, active, password_hash, password_salt, google_uid, google_email, must_change_password, created_at, updated_at)
           VALUES (?, 'kezia', 'owner', NULL, ?, 1, ?, ?, ?, ?, 0, ?, ?)`
        )
        .run(ownerId, verifiedDisplayName, hash, salt, verifiedGoogleUid, verifiedGoogleEmail, now, now);
      petalDb.clearOwnerSetupToken();
    });

    if (idToken && verifiedGoogleUid && verifiedGoogleEmail) {
      try {
        await importFirestoreUserAndWorkspaceData({
          petalDb,
          projectId: FIREBASE_PROJECT_ID,
          databaseId: FIRESTORE_DATABASE_ID,
          googleUid: verifiedGoogleUid,
          emailLower: verifiedGoogleEmail,
          idToken,
          targetUserId: ownerId,
          isOwner: true,
        });
      } catch (err) {
        console.warn('Partial Firestore owner migration warning:', err);
      }
    }

    ensureUserPlannerBootstrapped(ownerId, verifiedDisplayName);
    const token = petalDb.createSession(ownerId, SESSION_TTL_DAYS);
    setSessionCookie(req, res, token);

    const sessionCtx: SessionContext = {
      sessionTokenHash: crypto.createHash('sha256').update(token).digest('hex'),
      userId: ownerId,
      username: 'kezia',
      role: 'owner',
      clientId: null,
      displayName: verifiedDisplayName,
      active: true,
      googleEmail: verifiedGoogleEmail,
    };
    res.json({ token, user: buildPublicUser(sessionCtx) });
  });

  app.post('/api/auth/migrate-google', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      idToken?: unknown;
      username?: unknown;
      password?: unknown;
    };
    const idToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';
    const rawUsername = typeof body.username === 'string' ? body.username : '';
    const username = normalizeUsername(rawUsername);
    const password = typeof body.password === 'string' ? body.password : '';

    if (!idToken) {
      res.status(400).json({ error: 'Google verification token is required.' });
      return;
    }
    if (!isValidUsername(username)) {
      res.status(400).json({
        error: 'Username must be 3–40 characters (letters, numbers, ".", "_", "-").',
      });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    let decoded: { uid: string; email?: string; email_verified?: boolean; name?: string };
    try {
      decoded = await adminAuth.verifyIdToken(idToken);
    } catch {
      res.status(401).json({ error: 'Google verification failed or expired. Please try again.' });
      return;
    }

    if (decoded.email_verified !== true || typeof decoded.email !== 'string') {
      res.status(403).json({ error: 'Verified Google email is required.' });
      return;
    }

    const emailLower = decoded.email.trim().toLowerCase();
    const googleUid = decoded.uid;
    const isOwnerEmail = emailLower === 'keziayunda3@gmail.com';

    const existingByUid = petalDb.getUserByGoogleUid(googleUid);
    const existingByEmail = petalDb.getUserByGoogleEmail(emailLower);
    const existingLinked = existingByUid || existingByEmail;
    if (existingLinked) {
      res.status(409).json({
        error: `This Google account is already linked to "${existingLinked.username}". Sign in with your username and password.`,
      });
      return;
    }

    if (isOwnerEmail) {
      if (username !== 'kezia') {
        res.status(400).json({ error: 'The Owner account must use the username "kezia".' });
        return;
      }
      if (petalDb.isOwnerInitialized()) {
        res.status(409).json({
          error: 'The "kezia" Owner account already exists. Sign in with kezia and password.',
        });
        return;
      }
    } else if (username === 'kezia') {
      res.status(403).json({ error: 'Username "kezia" is reserved for the Owner.' });
      return;
    }

    if (petalDb.getUserByUsername(username)) {
      res.status(409).json({ error: `Username "${username}" is already taken.` });
      return;
    }

    // Match non-owner user to client workspace in SQLite or Firestore
    let matchedClientId: string | null = null;
    if (!isOwnerEmail) {
      const wsRows = petalDb.db
        .prepare('SELECT client_id, data_json FROM client_workspaces')
        .all() as Array<{ client_id: string; data_json: string }>;
      for (const r of wsRows) {
        const wsData = parseJsonSafe<{ assignedEmails?: string[] }>(r.data_json, {});
        if (Array.isArray(wsData.assignedEmails) && wsData.assignedEmails.includes(emailLower)) {
          matchedClientId = r.client_id;
          break;
        }
      }
      if (!matchedClientId) {
        const cliRows = petalDb.db.prepare('SELECT id, data_json FROM clients').all() as Array<{
          id: string;
          data_json: string;
        }>;
        for (const c of cliRows) {
          const cData = parseJsonSafe<{ contactEmail?: string; assignedEmails?: string[] }>(
            c.data_json,
            {}
          );
          if (
            cData.contactEmail?.toLowerCase() === emailLower ||
            (Array.isArray(cData.assignedEmails) && cData.assignedEmails.includes(emailLower))
          ) {
            matchedClientId = c.id;
            break;
          }
        }
      }
      if (!matchedClientId) {
        matchedClientId = await findMatchedClientIdFromFirestore({
          projectId: FIREBASE_PROJECT_ID,
          databaseId: FIRESTORE_DATABASE_ID,
          emailLower,
          idToken,
        });
      }
      if (!matchedClientId) {
        res.status(403).json({
          error: `No client workspace was found for ${emailLower}. Ask Kezia to create your client login in Manage Clients.`,
        });
        return;
      }
    }

    const displayName =
      typeof decoded.name === 'string' && decoded.name.trim()
        ? decoded.name.trim().split(' ')[0].slice(0, 80)
        : isOwnerEmail
          ? 'Kezia'
          : username;

    const newUserId = makeDbId('usr');
    const now = new Date().toISOString();
    const { hash, salt } = hashPassword(password);

    petalDb.runTransaction(() => {
      petalDb.db
        .prepare(
          `INSERT INTO users (id, username, role, client_id, display_name, active, password_hash, password_salt, google_uid, google_email, must_change_password, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, 0, ?, ?)`
        )
        .run(
          newUserId,
          username,
          isOwnerEmail ? 'owner' : 'client',
          matchedClientId,
          displayName,
          hash,
          salt,
          googleUid,
          emailLower,
          now,
          now
        );
      if (isOwnerEmail) {
        petalDb.clearOwnerSetupToken();
      }
    });

    let migrationStats = null;
    try {
      migrationStats = await importFirestoreUserAndWorkspaceData({
        petalDb,
        projectId: FIREBASE_PROJECT_ID,
        databaseId: FIRESTORE_DATABASE_ID,
        googleUid,
        emailLower,
        idToken,
        targetUserId: newUserId,
        isOwner: isOwnerEmail,
      });
    } catch (err) {
      console.warn('Firestore migration note:', err);
    }

    ensureUserPlannerBootstrapped(newUserId, displayName);
    const token = petalDb.createSession(newUserId, SESSION_TTL_DAYS);
    setSessionCookie(req, res, token);

    const sessionCtx: SessionContext = {
      sessionTokenHash: crypto.createHash('sha256').update(token).digest('hex'),
      userId: newUserId,
      username,
      role: isOwnerEmail ? 'owner' : 'client',
      clientId: matchedClientId,
      displayName,
      active: true,
      googleEmail: emailLower,
    };

    res.json({
      token,
      user: buildPublicUser(sessionCtx),
      migrationStats,
    });
  });

  app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res: Response) => {
    const body = (req.body ?? {}) as { currentPassword?: unknown; newPassword?: unknown };
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
      return;
    }

    const userRow = petalDb.getUserById(req.session!.userId);
    if (!userRow || !verifyPassword(currentPassword, userRow.password_hash, userRow.password_salt)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const { hash, salt } = hashPassword(newPassword);
    petalDb.db
      .prepare('UPDATE users SET password_hash = ?, password_salt = ?, updated_at = ? WHERE id = ?')
      .run(hash, salt, new Date().toISOString(), userRow.id);

    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Owner Client User Management Routes
  // ---------------------------------------------------------------------------
  app.get('/api/admin/client-users', requireOwner, (_req: AuthedRequest, res: Response) => {
    const rows = petalDb.db
      .prepare(
        `SELECT id, username, role, client_id, display_name, active, google_email, created_at, updated_at
         FROM users
         WHERE role = 'client'
         ORDER BY created_at DESC`
      )
      .all() as Array<{
      id: string;
      username: string;
      role: 'client';
      client_id: string | null;
      display_name: string;
      active: number;
      google_email: string | null;
      created_at: string;
      updated_at: string;
    }>;

    res.json({
      users: rows.map((u) => ({
        id: u.id,
        username: u.username,
        role: u.role,
        clientId: u.client_id || '',
        displayName: u.display_name,
        active: u.active === 1,
        googleEmail: u.google_email || '',
        createdAt: u.created_at,
        updatedAt: u.updated_at,
      })),
    });
  });

  app.post('/api/admin/client-users', requireOwner, (req: AuthedRequest, res: Response) => {
    const body = (req.body ?? {}) as {
      clientId?: unknown;
      username?: unknown;
      password?: unknown;
      displayName?: unknown;
    };
    const clientId = typeof body.clientId === 'string' ? body.clientId.trim() : '';
    const username = normalizeUsername(typeof body.username === 'string' ? body.username : '');
    const password = typeof body.password === 'string' ? body.password : '';
    const clientRow = petalDb.db.prepare('SELECT id, data_json FROM clients WHERE id = ?').get(clientId) as
      | { id: string; data_json: string }
      | undefined;

    if (!clientRow) {
      res.status(404).json({ error: 'Selected client workspace was not found.' });
      return;
    }
    if (!isValidUsername(username) || username === 'kezia') {
      res.status(400).json({
        error: 'Username must be 3–40 characters (letters, numbers, ".", "_", "-") and cannot be "kezia".',
      });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }
    if (petalDb.getUserByUsername(username)) {
      res.status(409).json({ error: `Username "${username}" is already in use.` });
      return;
    }

    const clientData = parseJsonSafe<{ contactName?: string; name?: string }>(clientRow.data_json, {});
    const displayName =
      typeof body.displayName === 'string' && body.displayName.trim()
        ? body.displayName.trim().slice(0, 80)
        : (clientData.contactName || clientData.name || username).slice(0, 80);

    const id = makeDbId('usr');
    const now = new Date().toISOString();
    const { hash, salt } = hashPassword(password);

    petalDb.db
      .prepare(
        `INSERT INTO users (id, username, role, client_id, display_name, active, password_hash, password_salt, google_uid, google_email, must_change_password, created_at, updated_at)
         VALUES (?, ?, 'client', ?, ?, 1, ?, ?, NULL, NULL, 0, ?, ?)`
      )
      .run(id, username, clientId, displayName, hash, salt, now, now);

    ensureUserPlannerBootstrapped(id, displayName);

    res.json({
      user: {
        id,
        username,
        role: 'client',
        clientId,
        displayName,
        active: true,
        googleEmail: '',
        createdAt: now,
        updatedAt: now,
      },
    });
  });

  app.post('/api/admin/users/:userId/reset-password', requireOwner, (req: AuthedRequest, res: Response) => {
    const userId = typeof req.params.userId === 'string' ? req.params.userId : '';
    const body = (req.body ?? {}) as { password?: unknown };
    const password = typeof body.password === 'string' ? body.password : '';
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
      return;
    }
    const target = petalDb.getUserById(userId);
    if (!target || target.role !== 'client') {
      res.status(404).json({ error: 'Client account not found.' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    petalDb.runTransaction(() => {
      petalDb.db
        .prepare('UPDATE users SET password_hash = ?, password_salt = ?, updated_at = ? WHERE id = ?')
        .run(hash, salt, new Date().toISOString(), userId);
      petalDb.revokeAllSessionsForUser(userId);
    });
    res.json({ ok: true });
  });

  app.patch('/api/admin/users/:userId/status', requireOwner, (req: AuthedRequest, res: Response) => {
    const userId = typeof req.params.userId === 'string' ? req.params.userId : '';
    const body = (req.body ?? {}) as { active?: unknown };
    if (typeof body.active !== 'boolean') {
      res.status(400).json({ error: 'Boolean "active" flag is required.' });
      return;
    }
    const target = petalDb.getUserById(userId);
    if (!target || target.role !== 'client') {
      res.status(404).json({ error: 'Client account not found.' });
      return;
    }

    petalDb.runTransaction(() => {
      petalDb.db
        .prepare('UPDATE users SET active = ?, updated_at = ? WHERE id = ?')
        .run(body.active ? 1 : 0, new Date().toISOString(), userId);
      if (!body.active) {
        petalDb.revokeAllSessionsForUser(userId);
      }
    });
    res.json({ ok: true, active: body.active });
  });

  // ---------------------------------------------------------------------------
  // Personal Planner & Garden API (Scoped strictly to session.userId)
  // ---------------------------------------------------------------------------
  app.get('/api/planner/state', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    ensureUserPlannerBootstrapped(userId, req.session!.displayName);

    const dateKey =
      typeof req.query.dateKey === 'string' && VALID_DATE_RE.test(req.query.dateKey)
        ? req.query.dateKey
        : new Date().toISOString().slice(0, 10);

    const db = petalDb.db;
    const profRow = db.prepare('SELECT data_json FROM profiles WHERE user_id = ?').get(userId) as
      | { data_json: string }
      | undefined;
    const taskRows = db.prepare('SELECT data_json FROM planner_tasks WHERE user_id = ?').all(userId) as Array<{
      data_json: string;
    }>;
    const routineRows = db
      .prepare('SELECT data_json FROM routines WHERE user_id = ? ORDER BY sort_order ASC')
      .all(userId) as Array<{ data_json: string }>;
    const logRow = db
      .prepare('SELECT data_json FROM daily_logs WHERE user_id = ? AND date_key = ?')
      .get(userId, dateKey) as { data_json: string } | undefined;
    const briefRow = db
      .prepare('SELECT data_json FROM morning_briefs WHERE user_id = ? AND date_key = ?')
      .get(userId, dateKey) as { data_json: string } | undefined;
    const remRows = db.prepare('SELECT data_json FROM reminders WHERE user_id = ?').all(userId) as Array<{
      data_json: string;
    }>;
    const noteRows = db
      .prepare('SELECT data_json FROM brain_notes WHERE user_id = ? ORDER BY created_at DESC')
      .all(userId) as Array<{ data_json: string }>;
    const timerRow = db.prepare('SELECT data_json FROM focus_timers WHERE user_id = ?').get(userId) as
      | { data_json: string }
      | undefined;
    const gardenRow = db.prepare('SELECT data_json FROM gardens WHERE user_id = ?').get(userId) as
      | { data_json: string }
      | undefined;
    const histRows = db
      .prepare('SELECT data_json FROM reward_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
      .all(userId) as Array<{ data_json: string }>;

    res.json({
      profile: profRow ? parseJsonSafe(profRow.data_json, buildDefaultProfile(userId, req.session!.displayName)) : buildDefaultProfile(userId, req.session!.displayName),
      tasks: taskRows.map((r) => parseJsonSafe(r.data_json, {})),
      routines: routineRows.map((r) => parseJsonSafe(r.data_json, {})),
      dailyLog: logRow
        ? parseJsonSafe(logRow.data_json, null)
        : {
            uid: userId,
            dateKey,
            sleepHours: 7.5,
            mood: '',
            energy: 70,
            lowEnergyMode: false,
            medsStatus: '',
            completedRoutineIds: [],
            completedRecurringTaskIds: [],
            rewardedKeys: [],
          },
      morningBrief: briefRow ? parseJsonSafe(briefRow.data_json, null) : null,
      reminders: remRows.map((r) => parseJsonSafe(r.data_json, {})),
      notes: noteRows.map((r) => parseJsonSafe(r.data_json, {})),
      focusTimer: timerRow ? parseJsonSafe(timerRow.data_json, buildDefaultFocusTimer(userId)) : buildDefaultFocusTimer(userId),
      garden: gardenRow ? parseJsonSafe(gardenRow.data_json, buildDefaultGarden(userId)) : buildDefaultGarden(userId),
      rewardHistory: histRows.map((r) => parseJsonSafe(r.data_json, {})),
    });
  });

  app.patch('/api/planner/profile', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    ensureUserPlannerBootstrapped(userId, req.session!.displayName);
    const row = petalDb.db.prepare('SELECT data_json FROM profiles WHERE user_id = ?').get(userId) as {
      data_json: string;
    };
    const current = parseJsonSafe<Record<string, unknown>>(
      row.data_json,
      buildDefaultProfile(userId, req.session!.displayName)
    );
    const updates = { ...(req.body ?? {}) } as Record<string, unknown>;
    delete updates.uid;
    delete updates.createdAt;
    if (typeof updates.xpPerTask === 'number')
      updates.xpPerTask = Math.max(0, Math.min(500, Math.round(updates.xpPerTask)));
    if (typeof updates.blossomsPerTask === 'number')
      updates.blossomsPerTask = Math.max(0, Math.min(100, Math.round(updates.blossomsPerTask)));
    if (typeof updates.xpPerRoutine === 'number')
      updates.xpPerRoutine = Math.max(0, Math.min(500, Math.round(updates.xpPerRoutine)));
    if (typeof updates.blossomsPerRoutine === 'number')
      updates.blossomsPerRoutine = Math.max(0, Math.min(100, Math.round(updates.blossomsPerRoutine)));
    if (typeof updates.focusMinutes === 'number')
      updates.focusMinutes = Math.max(1, Math.min(180, Math.round(updates.focusMinutes)));
    if (typeof updates.breakMinutes === 'number')
      updates.breakMinutes = Math.max(1, Math.min(60, Math.round(updates.breakMinutes)));
    if (updates.theme !== undefined && !['light', 'dark', 'system'].includes(String(updates.theme))) {
      updates.theme = 'light';
    }
    if (updates.monthlyGoals !== undefined) {
      updates.monthlyGoals = Array.isArray(updates.monthlyGoals)
        ? updates.monthlyGoals
            .filter((g): g is string => typeof g === 'string')
            .map((g) => g.trim().slice(0, 240))
            .filter(Boolean)
            .slice(0, 20)
        : [];
    }
    if (updates.monthlyGoalsTitle !== undefined) {
      updates.monthlyGoalsTitle =
        typeof updates.monthlyGoalsTitle === 'string'
          ? updates.monthlyGoalsTitle.trim().slice(0, 80)
          : '';
    }
    const next = { ...current, ...updates, uid: userId };
    petalDb.db
      .prepare('UPDATE profiles SET data_json = ?, updated_at = ? WHERE user_id = ?')
      .run(JSON.stringify(next), new Date().toISOString(), userId);
    res.json({ profile: next });
  });

  app.post('/api/planner/tasks', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 240) : '';
    if (!title) {
      res.status(400).json({ error: 'Task title is required.' });
      return;
    }
    const id = makeDbId('tsk');
    const now = new Date().toISOString();
    const task = {
      id,
      uid: userId,
      title,
      priority: ['high', 'medium', 'low', 'none'].includes(String(body.priority)) ? body.priority : 'medium',
      estimatedMinutes:
        typeof body.estimatedMinutes === 'number'
          ? Math.max(0, Math.min(1440, Math.round(body.estimatedMinutes)))
          : 25,
      dueDate: typeof body.dueDate === 'string' ? body.dueDate.slice(0, 16) : now.slice(0, 10),
      isTop3: Boolean(body.isTop3),
      top3Order: typeof body.top3Order === 'number' ? Math.max(0, Math.min(3, Math.round(body.top3Order))) : 0,
      top3Date: typeof body.top3Date === 'string' ? body.top3Date.slice(0, 16) : '',
      recurrence: ['once', 'daily', 'weekdays', 'custom'].includes(String(body.recurrence))
        ? body.recurrence
        : 'once',
      customDays: Array.isArray(body.customDays)
        ? body.customDays.map((n) => Math.round(Number(n) || 0)).slice(0, 7)
        : [],
      completed: Boolean(body.completed),
      completedDate: typeof body.completedDate === 'string' ? body.completedDate.slice(0, 16) : '',
      externalSource: body.externalSource === 'google_tasks' ? 'google_tasks' : 'planner',
      externalTaskId: typeof body.externalTaskId === 'string' ? body.externalTaskId.slice(0, 120) : '',
      externalListId: typeof body.externalListId === 'string' ? body.externalListId.slice(0, 120) : '',
      externalSynced: Boolean(body.externalSynced),
      notes: typeof body.notes === 'string' ? body.notes.slice(0, 1000) : '',
      createdAt: now,
      updatedAt: now,
    };
    petalDb.db
      .prepare('INSERT INTO planner_tasks (id, user_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, userId, JSON.stringify(task), now, now);
    res.json({ task });
  });

  app.patch('/api/planner/tasks/:taskId', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    const taskId = typeof req.params.taskId === 'string' ? req.params.taskId : '';
    const row = petalDb.db
      .prepare('SELECT data_json FROM planner_tasks WHERE id = ? AND user_id = ?')
      .get(taskId, userId) as { data_json: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    const existing = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
    const body = { ...(req.body ?? {}) } as Record<string, unknown>;
    const rewardDateKey =
      typeof body.rewardDateKey === 'string' && VALID_DATE_RE.test(body.rewardDateKey)
        ? body.rewardDateKey
        : new Date().toISOString().slice(0, 10);
    delete body.id;
    delete body.uid;
    delete body.createdAt;
    delete body.rewardDateKey;
    if (typeof body.title === 'string') body.title = body.title.trim().slice(0, 240);
    if (typeof body.estimatedMinutes === 'number')
      body.estimatedMinutes = Math.max(0, Math.min(1440, Math.round(body.estimatedMinutes)));
    if (typeof body.top3Order === 'number')
      body.top3Order = Math.max(0, Math.min(3, Math.round(body.top3Order)));

    const now = new Date().toISOString();
    const next: Record<string, unknown> = { ...existing, ...body, id: taskId, uid: userId, updatedAt: now };

    petalDb.runTransaction(() => {
      petalDb.db
        .prepare('UPDATE planner_tasks SET data_json = ?, updated_at = ? WHERE id = ? AND user_id = ?')
        .run(JSON.stringify(next), now, taskId, userId);

      if (next.recurrence === 'once' && next.completed === true && existing.completed !== true) {
        const rewards = getUserRewardSettings(userId);
        awardRewardTx(
          userId,
          `task:${taskId}`,
          `Completed: ${String(next.title || '')}`,
          rewards.xpPerTask,
          rewards.blossomsPerTask,
          rewardDateKey,
          taskId
        );
      }
    });

    res.json({ task: next });
  });

  app.delete('/api/planner/tasks/:taskId', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    const taskId = typeof req.params.taskId === 'string' ? req.params.taskId : '';
    petalDb.db.prepare('DELETE FROM planner_tasks WHERE id = ? AND user_id = ?').run(taskId, userId);
    res.json({ ok: true });
  });

  app.post('/api/planner/routines', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    const body = (req.body ?? {}) as { period?: string; title?: string; time?: string };
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '';
    if (!title) {
      res.status(400).json({ error: 'Routine title is required.' });
      return;
    }
    const maxRow = petalDb.db
      .prepare('SELECT COALESCE(MAX(sort_order), 0) AS mx FROM routines WHERE user_id = ?')
      .get(userId) as { mx: number };
    const sortOrder = Math.min(1000, (maxRow?.mx ?? 0) + 1);
    const id = makeDbId('rtn');
    const now = new Date().toISOString();
    const routine = {
      id,
      uid: userId,
      period: ['morning', 'workday', 'evening'].includes(String(body.period)) ? body.period : 'morning',
      title,
      time: typeof body.time === 'string' ? body.time.trim().slice(0, 16) : '',
      sortOrder,
      createdAt: now,
      updatedAt: now,
    };
    petalDb.db
      .prepare(
        'INSERT INTO routines (id, user_id, sort_order, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(id, userId, sortOrder, JSON.stringify(routine), now, now);
    res.json({ routine });
  });

  app.patch('/api/planner/routines/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    const row = petalDb.db
      .prepare('SELECT sort_order, data_json FROM routines WHERE id = ? AND user_id = ?')
      .get(id, userId) as { sort_order: number; data_json: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Routine not found' });
      return;
    }
    const existing = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
    const body = { ...(req.body ?? {}) } as Record<string, unknown>;
    if (typeof body.title === 'string') body.title = body.title.trim().slice(0, 200);
    if (typeof body.time === 'string') body.time = body.time.trim().slice(0, 16);
    const now = new Date().toISOString();
    const next = { ...existing, ...body, id, uid: userId, updatedAt: now };
    petalDb.db
      .prepare('UPDATE routines SET data_json = ?, updated_at = ? WHERE id = ? AND user_id = ?')
      .run(JSON.stringify(next), now, id, userId);
    res.json({ routine: next });
  });

  app.delete('/api/planner/routines/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    petalDb.db.prepare('DELETE FROM routines WHERE id = ? AND user_id = ?').run(id, userId);
    res.json({ ok: true });
  });

  app.patch('/api/planner/daily-logs/:dateKey', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    const dateKey = typeof req.params.dateKey === 'string' ? req.params.dateKey : '';
    if (!VALID_DATE_RE.test(dateKey)) {
      res.status(400).json({ error: 'Invalid dateKey' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const now = new Date().toISOString();

    let resultLog: Record<string, unknown> | null = null;
    petalDb.runTransaction(() => {
      const existingRow = petalDb.db
        .prepare('SELECT data_json FROM daily_logs WHERE user_id = ? AND date_key = ?')
        .get(userId, dateKey) as { data_json: string } | undefined;
      const existing = existingRow
        ? parseJsonSafe<Record<string, unknown>>(existingRow.data_json, {})
        : {
            uid: userId,
            dateKey,
            sleepHours: 7.5,
            mood: '',
            energy: 70,
            lowEnergyMode: false,
            medsStatus: '',
            completedRoutineIds: [] as string[],
            completedRecurringTaskIds: [] as string[],
            rewardedKeys: [] as string[],
          };

      const next: Record<string, unknown> = { ...existing, uid: userId, dateKey };
      if (typeof body.sleepHours === 'number')
        next.sleepHours = Math.max(0, Math.min(24, Number(body.sleepHours.toFixed(1))));
      if (typeof body.mood === 'string') next.mood = body.mood;
      if (typeof body.energy === 'number') {
        const clamped = Math.max(0, Math.min(100, Math.round(body.energy)));
        next.energy = clamped;
        if (body.lowEnergyMode === undefined) next.lowEnergyMode = clamped <= 40;
      }
      if (typeof body.lowEnergyMode === 'boolean') next.lowEnergyMode = body.lowEnergyMode;
      if (typeof body.medsStatus === 'string') next.medsStatus = body.medsStatus;
      if (Array.isArray(body.completedRoutineIds))
        next.completedRoutineIds = body.completedRoutineIds.slice(-100);
      if (Array.isArray(body.completedRecurringTaskIds))
        next.completedRecurringTaskIds = body.completedRecurringTaskIds.slice(-100);

      petalDb.db
        .prepare(
          `INSERT INTO daily_logs (user_id, date_key, data_json, updated_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(user_id, date_key) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
        )
        .run(userId, dateKey, JSON.stringify(next), now);

      const rewardClaim = body.rewardClaim as
        | { rewardKey?: string; label?: string; kind?: 'task' | 'routine'; isOnceTaskId?: string }
        | undefined;
      if (rewardClaim?.rewardKey && rewardClaim?.label) {
        const rewards = getUserRewardSettings(userId);
        const isRoutine = rewardClaim.kind === 'routine';
        awardRewardTx(
          userId,
          rewardClaim.rewardKey,
          rewardClaim.label,
          isRoutine ? rewards.xpPerRoutine : rewards.xpPerTask,
          isRoutine ? rewards.blossomsPerRoutine : rewards.blossomsPerTask,
          dateKey,
          rewardClaim.isOnceTaskId
        );
      }

      const fresh = petalDb.db
        .prepare('SELECT data_json FROM daily_logs WHERE user_id = ? AND date_key = ?')
        .get(userId, dateKey) as { data_json: string };
      resultLog = parseJsonSafe(fresh.data_json, next);
    });

    res.json({ dailyLog: resultLog });
  });

  app.post('/api/planner/reminders', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    const body = (req.body ?? {}) as { title?: string; dateKey?: string; recurrence?: string };
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '';
    if (!title) {
      res.status(400).json({ error: 'Reminder title is required' });
      return;
    }
    const id = makeDbId('rem');
    const now = new Date().toISOString();
    const reminder = {
      id,
      uid: userId,
      title,
      dateKey: typeof body.dateKey === 'string' ? body.dateKey.slice(0, 16) : now.slice(0, 10),
      recurrence: ['once', 'daily', 'weekly', 'monthly'].includes(String(body.recurrence))
        ? body.recurrence
        : 'once',
      completed: false,
      completedDates: [],
      createdAt: now,
      updatedAt: now,
    };
    petalDb.db
      .prepare('INSERT INTO reminders (id, user_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, userId, JSON.stringify(reminder), now, now);
    res.json({ reminder });
  });

  app.patch('/api/planner/reminders/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    const row = petalDb.db
      .prepare('SELECT data_json FROM reminders WHERE id = ? AND user_id = ?')
      .get(id, userId) as { data_json: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Reminder not found' });
      return;
    }
    const existing = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
    const body = (req.body ?? {}) as Record<string, unknown>;
    const now = new Date().toISOString();
    const next = { ...existing, ...body, id, uid: userId, updatedAt: now };
    petalDb.db
      .prepare('UPDATE reminders SET data_json = ?, updated_at = ? WHERE id = ? AND user_id = ?')
      .run(JSON.stringify(next), now, id, userId);
    res.json({ reminder: next });
  });

  app.delete('/api/planner/reminders/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    petalDb.db.prepare('DELETE FROM reminders WHERE id = ? AND user_id = ?').run(id, userId);
    res.json({ ok: true });
  });

  app.post('/api/planner/notes', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    const body = (req.body ?? {}) as { content?: string };
    const content = typeof body.content === 'string' ? body.content.trim().slice(0, 2000) : '';
    if (!content) {
      res.status(400).json({ error: 'Note content is required' });
      return;
    }
    const id = makeDbId('note');
    const now = new Date().toISOString();
    const note = { id, uid: userId, content, convertedTaskId: '', createdAt: now, updatedAt: now };
    petalDb.db
      .prepare('INSERT INTO brain_notes (id, user_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, userId, JSON.stringify(note), now, now);
    res.json({ note });
  });

  app.patch('/api/planner/notes/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    const row = petalDb.db
      .prepare('SELECT data_json FROM brain_notes WHERE id = ? AND user_id = ?')
      .get(id, userId) as { data_json: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Note not found' });
      return;
    }
    const existing = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
    const body = (req.body ?? {}) as { content?: string; convertedTaskId?: string };
    const now = new Date().toISOString();
    const next = {
      ...existing,
      content: typeof body.content === 'string' ? body.content.trim().slice(0, 2000) : existing.content,
      convertedTaskId:
        typeof body.convertedTaskId === 'string' ? body.convertedTaskId : existing.convertedTaskId,
      updatedAt: now,
    };
    petalDb.db
      .prepare('UPDATE brain_notes SET data_json = ?, updated_at = ? WHERE id = ? AND user_id = ?')
      .run(JSON.stringify(next), now, id, userId);
    res.json({ note: next });
  });

  app.delete('/api/planner/notes/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    petalDb.db.prepare('DELETE FROM brain_notes WHERE id = ? AND user_id = ?').run(id, userId);
    res.json({ ok: true });
  });

  app.patch('/api/planner/focus', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    const row = petalDb.db.prepare('SELECT data_json FROM focus_timers WHERE user_id = ?').get(userId) as
      | { data_json: string }
      | undefined;
    const current = row ? parseJsonSafe<Record<string, unknown>>(row.data_json, {}) : buildDefaultFocusTimer(userId);
    const nextBody = (req.body ?? {}) as Record<string, unknown>;
    const merged = {
      ...current,
      ...nextBody,
      uid: userId,
      durationSeconds: Math.max(
        60,
        Math.min(10800, Math.round(Number(nextBody.durationSeconds ?? current.durationSeconds ?? 1500)))
      ),
      targetEndAtMs: Math.max(0, Math.round(Number(nextBody.targetEndAtMs ?? current.targetEndAtMs ?? 0))),
      pausedRemainingSeconds: Math.max(
        0,
        Math.min(
          10800,
          Math.round(Number(nextBody.pausedRemainingSeconds ?? current.pausedRemainingSeconds ?? 1500))
        )
      ),
      updatedAt: new Date().toISOString(),
    };
    petalDb.db
      .prepare(
        `INSERT INTO focus_timers (user_id, data_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
      )
      .run(userId, JSON.stringify(merged), new Date().toISOString());
    res.json({ focusTimer: merged });
  });

  app.post('/api/planner/garden/unlock', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    const body = (req.body ?? {}) as { itemId?: string; name?: string; cost?: number; dateKey?: string };
    const itemId = typeof body.itemId === 'string' ? body.itemId : '';
    const name = typeof body.name === 'string' ? body.name.slice(0, 80) : itemId;
    const cost = Math.max(0, Math.round(Number(body.cost) || 0));
    const dateKey =
      typeof body.dateKey === 'string' && VALID_DATE_RE.test(body.dateKey)
        ? body.dateKey
        : new Date().toISOString().slice(0, 10);

    let updatedGarden: Record<string, unknown> | null = null;
    petalDb.runTransaction(() => {
      const gRow = petalDb.db.prepare('SELECT data_json FROM gardens WHERE user_id = ?').get(userId) as
        | { data_json: string }
        | undefined;
      const g = gRow
        ? parseJsonSafe<{
            uid: string;
            xp: number;
            blossoms: number;
            unlockedDecorations: string[];
            activeDecorations: string[];
            rewardedOnceTaskIds: string[];
          }>(gRow.data_json, buildDefaultGarden(userId))
        : buildDefaultGarden(userId);
      if (g.unlockedDecorations.includes(itemId) || g.blossoms < cost) {
        updatedGarden = g;
        return;
      }
      const now = new Date().toISOString();
      const next = {
        ...g,
        blossoms: g.blossoms - cost,
        unlockedDecorations: [...g.unlockedDecorations, itemId].slice(0, 50),
        activeDecorations: [...g.activeDecorations, itemId].slice(0, 50),
      };
      petalDb.db
        .prepare('UPDATE gardens SET data_json = ?, updated_at = ? WHERE user_id = ?')
        .run(JSON.stringify(next), now, userId);

      const histId = makeDbId('rew');
      petalDb.db
        .prepare(
          'INSERT INTO reward_history (id, user_id, date_key, data_json, created_at) VALUES (?, ?, ?, ?, ?)'
        )
        .run(
          histId,
          userId,
          dateKey,
          JSON.stringify({
            id: histId,
            uid: userId,
            type: 'unlock',
            label: `Unlocked ${name}`,
            xpDelta: 0,
            blossomsDelta: -cost,
            dateKey,
            createdAt: now,
          }),
          now
        );
      updatedGarden = next;
    });

    res.json({ garden: updatedGarden });
  });

  app.post('/api/planner/garden/toggle', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId : '';
    const gRow = petalDb.db.prepare('SELECT data_json FROM gardens WHERE user_id = ?').get(userId) as
      | { data_json: string }
      | undefined;
    const g = gRow
      ? parseJsonSafe<{
          uid: string;
          xp: number;
          blossoms: number;
          unlockedDecorations: string[];
          activeDecorations: string[];
          rewardedOnceTaskIds: string[];
        }>(gRow.data_json, buildDefaultGarden(userId))
      : buildDefaultGarden(userId);
    const active = g.activeDecorations.includes(itemId)
      ? g.activeDecorations.filter((id) => id !== itemId)
      : [...g.activeDecorations, itemId].slice(0, 50);
    const next = { ...g, activeDecorations: active };
    petalDb.db
      .prepare('UPDATE gardens SET data_json = ?, updated_at = ? WHERE user_id = ?')
      .run(JSON.stringify(next), new Date().toISOString(), userId);
    res.json({ garden: next });
  });

  // ---------------------------------------------------------------------------
  // Client Workspaces, Onboarding Versioning & Project/Portal State API
  // ---------------------------------------------------------------------------
  app.get('/api/workspace/state', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    const db = petalDb.db;

    if (session.role === 'owner') {
      const clients = db
        .prepare('SELECT data_json FROM clients WHERE owner_user_id = ?')
        .all(session.userId) as Array<{ data_json: string }>;
      const workspaces = db
        .prepare('SELECT data_json FROM client_workspaces WHERE owner_user_id = ?')
        .all(session.userId) as Array<{ data_json: string }>;
      const onboardingDocs = db
        .prepare('SELECT data_json FROM onboarding_docs WHERE owner_user_id = ? ORDER BY sort_order ASC')
        .all(session.userId) as Array<{ data_json: string }>;
      const invoices = db
        .prepare('SELECT data_json FROM client_invoices WHERE owner_user_id = ?')
        .all(session.userId) as Array<{ data_json: string }>;
      const projects = db
        .prepare('SELECT data_json FROM projects WHERE owner_user_id = ?')
        .all(session.userId) as Array<{ data_json: string }>;
      const tasks = db
        .prepare('SELECT data_json FROM project_tasks WHERE owner_user_id = ?')
        .all(session.userId) as Array<{ data_json: string }>;
      const deliverables = db
        .prepare('SELECT data_json FROM project_deliverables WHERE owner_user_id = ?')
        .all(session.userId) as Array<{ data_json: string }>;
      const updates = db
        .prepare('SELECT data_json FROM project_updates WHERE owner_user_id = ?')
        .all(session.userId) as Array<{ data_json: string }>;
      const meetings = db
        .prepare('SELECT data_json FROM project_meetings WHERE owner_user_id = ?')
        .all(session.userId) as Array<{ data_json: string }>;
      const reports = db
        .prepare('SELECT data_json FROM project_reports WHERE owner_user_id = ?')
        .all(session.userId) as Array<{ data_json: string }>;

      const parsedClients = clients
        .map((r) => parseJsonSafe<Record<string, unknown>>(r.data_json, {}))
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
      const parsedWorkspaces = workspaces
        .map((r) => parseJsonSafe<Record<string, unknown>>(r.data_json, {}))
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));

      res.json({
        clients: parsedClients,
        workspaces: parsedWorkspaces,
        onboardingDocs: onboardingDocs.map((r) => parseJsonSafe(r.data_json, {})),
        invoices: invoices
          .map((r) => parseJsonSafe<Record<string, unknown>>(r.data_json, {}))
          .sort((a, b) => String(b.dueDate || '').localeCompare(String(a.dueDate || ''))),
        projects: projects
          .map((r) => parseJsonSafe<Record<string, unknown>>(r.data_json, {}))
          .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))),
        tasks: tasks.map((r) => parseJsonSafe(r.data_json, {})),
        deliverables: deliverables.map((r) => parseJsonSafe(r.data_json, {})),
        updates: updates.map((r) => parseJsonSafe(r.data_json, {})),
        meetings: meetings
          .map((r) => parseJsonSafe<Record<string, unknown>>(r.data_json, {}))
          .sort((a, b) =>
            `${a.dateKey || ''} ${a.timeLabel || ''}`.localeCompare(
              `${b.dateKey || ''} ${b.timeLabel || ''}`
            )
          ),
        reports: reports
          .map((r) => parseJsonSafe<Record<string, unknown>>(r.data_json, {}))
          .sort((a, b) => String(b.dateTo || '').localeCompare(String(a.dateTo || ''))),
      });
      return;
    }

    // Strict Client-scoped response (ONLY matching clientId, ONLY published/client-visible items, NO draft metadata)
    const cid = session.clientId;
    if (!cid) {
      res.json({
        clients: [],
        workspaces: [],
        onboardingDocs: [],
        invoices: [],
        projects: [],
        tasks: [],
        deliverables: [],
        updates: [],
        meetings: [],
        reports: [],
      });
      return;
    }

    const wsRows = db
      .prepare('SELECT data_json FROM client_workspaces WHERE client_id = ?')
      .all(cid) as Array<{ data_json: string }>;
    const obRows = db
      .prepare('SELECT data_json FROM onboarding_docs WHERE client_id = ? ORDER BY sort_order ASC')
      .all(cid) as Array<{ data_json: string }>;
    const invRows = db
      .prepare('SELECT data_json FROM client_invoices WHERE client_id = ?')
      .all(cid) as Array<{ data_json: string }>;
    const projRows = db
      .prepare('SELECT data_json FROM projects WHERE client_id = ?')
      .all(cid) as Array<{ data_json: string }>;
    const taskRows = db
      .prepare('SELECT data_json FROM project_tasks WHERE client_id = ?')
      .all(cid) as Array<{ data_json: string }>;
    const delRows = db
      .prepare('SELECT data_json FROM project_deliverables WHERE client_id = ?')
      .all(cid) as Array<{ data_json: string }>;
    const updRows = db
      .prepare('SELECT data_json FROM project_updates WHERE client_id = ?')
      .all(cid) as Array<{ data_json: string }>;
    const meetRows = db
      .prepare('SELECT data_json FROM project_meetings WHERE client_id = ?')
      .all(cid) as Array<{ data_json: string }>;
    const repRows = db
      .prepare('SELECT data_json FROM project_reports WHERE client_id = ?')
      .all(cid) as Array<{ data_json: string }>;

    // Strip any draft fields from workspace & onboarding docs before returning to client
    const clientWorkspaces = wsRows.map((r) => {
      const w = parseJsonSafe<Record<string, unknown>>(r.data_json, {});
      const { onboardingIntroDraft: _d, onboardingIntroHasDraft: _hd, ...rest } = w;
      return rest;
    });

    const clientOnboardingDocs = obRows
      .map((r) => parseJsonSafe<Record<string, unknown>>(r.data_json, {}))
      .filter((d) => d.published === true)
      .map((d) => {
        const {
          hasDraft: _hd,
          draftTitle: _dt,
          draftDocType: _ddt,
          draftStorageKey: _dsk,
          draftFileName: _dfn,
          draftFileSize: _dfs,
          draftVersion: _dv,
          ...publishedOnly
        } = d;
        return publishedOnly;
      });

    res.json({
      clients: [],
      workspaces: clientWorkspaces,
      onboardingDocs: clientOnboardingDocs,
      invoices: invRows
        .map((r) => parseJsonSafe<Record<string, unknown>>(r.data_json, {}))
        .filter((i) => i.visibleToClient === true)
        .sort((a, b) => String(b.dueDate || '').localeCompare(String(a.dueDate || ''))),
      projects: projRows
        .map((r) => parseJsonSafe<Record<string, unknown>>(r.data_json, {}))
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))),
      tasks: taskRows
        .map((r) => parseJsonSafe<Record<string, unknown>>(r.data_json, {}))
        .filter((t) => t.visibleToClient === true),
      deliverables: delRows
        .map((r) => parseJsonSafe<Record<string, unknown>>(r.data_json, {}))
        .filter((d) => d.visibleToClient === true && d.status !== 'draft'),
      updates: updRows
        .map((r) => parseJsonSafe<Record<string, unknown>>(r.data_json, {}))
        .filter((u) => u.visibleToClient === true && u.kind !== 'internal_note'),
      meetings: meetRows
        .map((r) => parseJsonSafe<Record<string, unknown>>(r.data_json, {}))
        .filter((m) => m.visibleToClient === true)
        .sort((a, b) =>
          `${a.dateKey || ''} ${a.timeLabel || ''}`.localeCompare(
            `${b.dateKey || ''} ${b.timeLabel || ''}`
          )
        ),
      reports: repRows
        .map((r) => parseJsonSafe<Record<string, unknown>>(r.data_json, {}))
        .filter((r) => r.visibleToClient === true && r.status === 'published')
        .sort((a, b) => String(b.dateTo || '').localeCompare(String(a.dateTo || ''))),
    });
  });

  // Owner Client & Workspace CRUD
  app.post('/api/clients', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    if (!name) {
      res.status(400).json({ error: 'Client name is required.' });
      return;
    }
    const rawHub = typeof body.contentHubUrl === 'string' ? body.contentHubUrl.trim() : '';
    if (rawHub && !isSafeHttpUrl(rawHub)) {
      res.status(400).json({ error: 'Content hub URL must start with https:// or http://' });
      return;
    }
    const rawPay = typeof body.paymentLink === 'string' ? body.paymentLink.trim() : '';
    if (rawPay && !isSafeHttpUrl(rawPay)) {
      res.status(400).json({ error: 'Payment link must start with https:// or http://' });
      return;
    }

    const id = makeDbId('cli');
    const now = new Date().toISOString();
    const intro = typeof body.onboardingIntro === 'string' ? body.onboardingIntro.trim().slice(0, 600) : '';
    const client = {
      id,
      ownerUid: ownerId,
      name,
      company: typeof body.company === 'string' ? body.company.trim().slice(0, 120) : '',
      contactName: typeof body.contactName === 'string' ? body.contactName.trim().slice(0, 120) : '',
      contactEmail: typeof body.contactEmail === 'string' ? body.contactEmail.trim().toLowerCase().slice(0, 200) : '',
      notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 2000) : '',
      status: 'active',
      assignedEmails: Array.isArray(body.assignedEmails) ? body.assignedEmails : [],
      onboardingIntro: intro,
      onboardingActive: body.onboardingActive !== undefined ? Boolean(body.onboardingActive) : true,
      contentHubUrl: sanitizeExternalUrl(rawHub),
      billingEnabled: body.billingEnabled !== undefined ? Boolean(body.billingEnabled) : true,
      paymentLink: sanitizeExternalUrl(rawPay),
      createdAt: now,
      updatedAt: now,
    };

    const workspace = {
      id,
      ownerUid: ownerId,
      clientId: id,
      name,
      assignedEmails: client.assignedEmails,
      onboardingIntro: intro,
      onboardingIntroDraft: intro,
      onboardingIntroHasDraft: false,
      onboardingActive: client.onboardingActive,
      contentHubUrl: client.contentHubUrl,
      billingEnabled: client.billingEnabled,
      paymentLink: client.paymentLink,
      createdAt: now,
      updatedAt: now,
    };

    petalDb.runTransaction(() => {
      petalDb.db
        .prepare('INSERT INTO clients (id, owner_user_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
        .run(id, ownerId, JSON.stringify(client), now, now);
      petalDb.db
        .prepare(
          'INSERT INTO client_workspaces (id, owner_user_id, client_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(id, ownerId, id, JSON.stringify(workspace), now, now);
    });

    res.json({ client, workspace });
  });

  app.patch('/api/clients/:clientId', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const clientId = typeof req.params.clientId === 'string' ? req.params.clientId : '';
    const cliRow = petalDb.db
      .prepare('SELECT data_json FROM clients WHERE id = ? AND owner_user_id = ?')
      .get(clientId, ownerId) as { data_json: string } | undefined;
    const wsRow = petalDb.db
      .prepare('SELECT data_json FROM client_workspaces WHERE client_id = ? AND owner_user_id = ?')
      .get(clientId, ownerId) as { data_json: string } | undefined;

    if (!cliRow && !wsRow) {
      res.status(404).json({ error: 'Client workspace not found' });
      return;
    }

    const existingCli = cliRow ? parseJsonSafe<Record<string, unknown>>(cliRow.data_json, {}) : {};
    const existingWs = wsRow ? parseJsonSafe<Record<string, unknown>>(wsRow.data_json, {}) : {};
    const updates = (req.body ?? {}) as Record<string, unknown>;

    if (typeof updates.contentHubUrl === 'string' && updates.contentHubUrl.trim() && !isSafeHttpUrl(updates.contentHubUrl)) {
      res.status(400).json({ error: 'Content hub URL must start with https:// or http://' });
      return;
    }
    if (typeof updates.paymentLink === 'string' && updates.paymentLink.trim() && !isSafeHttpUrl(updates.paymentLink)) {
      res.status(400).json({ error: 'Payment link must start with https:// or http://' });
      return;
    }

    const now = new Date().toISOString();
    const nextName =
      typeof updates.name === 'string'
        ? updates.name.trim().slice(0, 120) || String(existingWs.name || existingCli.name || 'Client')
        : String(existingWs.name || existingCli.name || 'Client');

    const nextLiveIntro =
      typeof updates.onboardingIntro === 'string'
        ? updates.onboardingIntro.trim().slice(0, 600)
        : String(existingWs.onboardingIntro ?? existingCli.onboardingIntro ?? '');
    const nextDraftIntro =
      typeof updates.onboardingIntroDraft === 'string'
        ? updates.onboardingIntroDraft.trim().slice(0, 600)
        : typeof updates.onboardingIntro === 'string'
          ? nextLiveIntro
          : String(existingWs.onboardingIntroDraft ?? nextLiveIntro);
    const nextIntroHasDraft =
      updates.onboardingIntroHasDraft !== undefined
        ? Boolean(updates.onboardingIntroHasDraft)
        : typeof updates.onboardingIntroDraft === 'string'
          ? nextDraftIntro !== nextLiveIntro
          : Boolean(existingWs.onboardingIntroHasDraft);

    const nextCli = {
      ...existingCli,
      id: clientId,
      ownerUid: ownerId,
      name: nextName,
      company: typeof updates.company === 'string' ? updates.company.trim().slice(0, 120) : existingCli.company ?? '',
      contactName:
        typeof updates.contactName === 'string'
          ? updates.contactName.trim().slice(0, 120)
          : existingCli.contactName ?? '',
      contactEmail:
        typeof updates.contactEmail === 'string'
          ? updates.contactEmail.trim().toLowerCase().slice(0, 200)
          : existingCli.contactEmail ?? '',
      notes: typeof updates.notes === 'string' ? updates.notes.trim().slice(0, 2000) : existingCli.notes ?? '',
      status: updates.status === 'archived' || updates.status === 'active' ? updates.status : existingCli.status ?? 'active',
      assignedEmails: Array.isArray(updates.assignedEmails)
        ? updates.assignedEmails
        : existingCli.assignedEmails ?? [],
      onboardingIntro: nextLiveIntro,
      onboardingActive:
        updates.onboardingActive !== undefined
          ? Boolean(updates.onboardingActive)
          : existingWs.onboardingActive ?? existingCli.onboardingActive ?? true,
      contentHubUrl:
        typeof updates.contentHubUrl === 'string'
          ? sanitizeExternalUrl(updates.contentHubUrl)
          : existingWs.contentHubUrl ?? existingCli.contentHubUrl ?? '',
      billingEnabled:
        updates.billingEnabled !== undefined
          ? Boolean(updates.billingEnabled)
          : existingWs.billingEnabled ?? existingCli.billingEnabled ?? true,
      paymentLink:
        typeof updates.paymentLink === 'string'
          ? sanitizeExternalUrl(updates.paymentLink)
          : existingWs.paymentLink ?? existingCli.paymentLink ?? '',
      updatedAt: now,
    };

    const nextWs = {
      ...existingWs,
      id: clientId,
      ownerUid: ownerId,
      clientId,
      name: nextName,
      assignedEmails: nextCli.assignedEmails,
      onboardingIntro: nextLiveIntro,
      onboardingIntroDraft: nextDraftIntro,
      onboardingIntroHasDraft: nextIntroHasDraft,
      onboardingActive: nextCli.onboardingActive,
      contentHubUrl: nextCli.contentHubUrl,
      billingEnabled: nextCli.billingEnabled,
      paymentLink: nextCli.paymentLink,
      updatedAt: now,
    };

    petalDb.runTransaction(() => {
      petalDb.db
        .prepare(
          `INSERT INTO clients (id, owner_user_id, data_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
        )
        .run(clientId, ownerId, JSON.stringify(nextCli), now, now);
      petalDb.db
        .prepare(
          `INSERT INTO client_workspaces (id, owner_user_id, client_id, data_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(client_id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
        )
        .run(clientId, ownerId, clientId, JSON.stringify(nextWs), now, now);
    });

    res.json({ client: nextCli, workspace: nextWs });
  });

  app.post('/api/clients/:clientId/onboarding-intro/publish', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const clientId = typeof req.params.clientId === 'string' ? req.params.clientId : '';
    const wsRow = petalDb.db
      .prepare('SELECT data_json FROM client_workspaces WHERE client_id = ? AND owner_user_id = ?')
      .get(clientId, ownerId) as { data_json: string } | undefined;
    if (!wsRow) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }
    const existingWs = parseJsonSafe<Record<string, unknown>>(wsRow.data_json, {});
    const draft =
      typeof existingWs.onboardingIntroDraft === 'string'
        ? existingWs.onboardingIntroDraft
        : String(existingWs.onboardingIntro ?? '');
    const now = new Date().toISOString();
    const nextWs = {
      ...existingWs,
      onboardingIntro: draft,
      onboardingIntroDraft: draft,
      onboardingIntroHasDraft: false,
      updatedAt: now,
    };
    petalDb.runTransaction(() => {
      petalDb.db
        .prepare('UPDATE client_workspaces SET data_json = ?, updated_at = ? WHERE client_id = ? AND owner_user_id = ?')
        .run(JSON.stringify(nextWs), now, clientId, ownerId);
      const cliRow = petalDb.db
        .prepare('SELECT data_json FROM clients WHERE id = ? AND owner_user_id = ?')
        .get(clientId, ownerId) as { data_json: string } | undefined;
      if (cliRow) {
        const cli = parseJsonSafe<Record<string, unknown>>(cliRow.data_json, {});
        cli.onboardingIntro = draft;
        cli.updatedAt = now;
        petalDb.db
          .prepare('UPDATE clients SET data_json = ?, updated_at = ? WHERE id = ? AND owner_user_id = ?')
          .run(JSON.stringify(cli), now, clientId, ownerId);
      }
    });
    res.json({ workspace: nextWs });
  });

  // Permanent workspace delete (transactional DB + disk PDFs + linked client login users/sessions)
  app.delete('/api/clients/:clientId', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const clientId = typeof req.params.clientId === 'string' ? req.params.clientId : '';
    const cliRow = petalDb.db
      .prepare('SELECT id FROM clients WHERE id = ? AND owner_user_id = ?')
      .get(clientId, ownerId) as { id: string } | undefined;
    if (!cliRow) {
      res.status(404).json({ error: 'Client workspace not found' });
      return;
    }

    const obRows = petalDb.db
      .prepare('SELECT id FROM onboarding_docs WHERE client_id = ? AND owner_user_id = ?')
      .all(clientId, ownerId) as Array<{ id: string }>;
    const invRows = petalDb.db
      .prepare('SELECT id, data_json FROM client_invoices WHERE client_id = ? AND owner_user_id = ?')
      .all(clientId, ownerId) as Array<{ id: string; data_json: string }>;

    petalDb.runTransaction(() => {
      petalDb.db.prepare("DELETE FROM users WHERE role = 'client' AND client_id = ?").run(clientId);
      petalDb.db.prepare('DELETE FROM project_tasks WHERE client_id = ? AND owner_user_id = ?').run(clientId, ownerId);
      petalDb.db.prepare('DELETE FROM project_deliverables WHERE client_id = ? AND owner_user_id = ?').run(clientId, ownerId);
      petalDb.db.prepare('DELETE FROM project_updates WHERE client_id = ? AND owner_user_id = ?').run(clientId, ownerId);
      petalDb.db.prepare('DELETE FROM project_meetings WHERE client_id = ? AND owner_user_id = ?').run(clientId, ownerId);
      petalDb.db.prepare('DELETE FROM project_reports WHERE client_id = ? AND owner_user_id = ?').run(clientId, ownerId);
      petalDb.db.prepare('DELETE FROM onboarding_docs WHERE client_id = ? AND owner_user_id = ?').run(clientId, ownerId);
      petalDb.db.prepare('DELETE FROM client_invoices WHERE client_id = ? AND owner_user_id = ?').run(clientId, ownerId);
      petalDb.db.prepare('DELETE FROM projects WHERE client_id = ? AND owner_user_id = ?').run(clientId, ownerId);
      petalDb.db.prepare('DELETE FROM client_workspaces WHERE client_id = ? AND owner_user_id = ?').run(clientId, ownerId);
      petalDb.db.prepare('DELETE FROM clients WHERE id = ? AND owner_user_id = ?').run(clientId, ownerId);
    });

    for (const d of obRows) {
      cleanupOldOnboardingPdfs(d.id, []);
    }
    for (const inv of invRows) {
      const parsed = parseJsonSafe<{ storageKey?: string }>(inv.data_json, {});
      if (parsed.storageKey) {
        const p = resolveConfinedPdfPath(INVOICE_PDF_DIR, parsed.storageKey);
        if (p && fs.existsSync(p)) fs.unlinkSync(p);
      }
    }

    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Onboarding Docs Versioning & Private PDF Storage
  // ---------------------------------------------------------------------------
  app.post('/api/onboarding/docs', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const body = (req.body ?? {}) as {
      clientId?: string;
      title?: string;
      docType?: string;
      fileName?: string;
      fileSize?: number;
    };
    const clientId = typeof body.clientId === 'string' ? body.clientId : '';
    const ws = getWorkspaceRow(clientId);
    if (!ws) {
      res.status(404).json({ error: 'Select a valid client workspace first.' });
      return;
    }

    const docId = makeDbId('obd');
    const maxRow = petalDb.db
      .prepare('SELECT COALESCE(MAX(sort_order), -1) AS mx FROM onboarding_docs WHERE client_id = ?')
      .get(clientId) as { mx: number };
    const sortOrder = Math.min(500, (maxRow?.mx ?? -1) + 1);
    const now = new Date().toISOString();
    const title = (typeof body.title === 'string' ? body.title.trim() : '') || 'Untitled Onboarding Doc';
    const docType = ['Welcome Packet', 'Service Agreement', 'Project Scope', 'Other'].includes(
      String(body.docType)
    )
      ? body.docType
      : 'Welcome Packet';

    const docRecord = {
      id: docId,
      ownerUid: ownerId,
      clientId,
      assignedEmails: Array.isArray(ws.assignedEmails) ? ws.assignedEmails : [],
      clientViewerEmails: [],
      title: title.slice(0, 180),
      docType,
      sortOrder,
      published: false,
      storageKey: '',
      fileName: '',
      fileSize: 0,
      fileVersion: 0,
      publishedAt: '',
      hasDraft: false,
      draftTitle: title.slice(0, 180),
      draftDocType: docType,
      draftStorageKey: '',
      draftFileName: typeof body.fileName === 'string' ? body.fileName.slice(0, 200) : '',
      draftFileSize: Number(body.fileSize) || 0,
      draftVersion: 0,
      createdAt: now,
      updatedAt: now,
    };

    petalDb.db
      .prepare(
        'INSERT INTO onboarding_docs (id, owner_user_id, client_id, sort_order, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(docId, ownerId, clientId, sortOrder, JSON.stringify(docRecord), now, now);

    res.json({ doc: docRecord });
  });

  app.post(
    '/api/onboarding/pdfs/:docId/upload',
    requireOwner,
    express.raw({ type: 'application/pdf', limit: '25mb' }),
    (req: AuthedRequest, res: Response) => {
      const ownerId = req.session!.userId;
      const docId = typeof req.params.docId === 'string' ? req.params.docId : '';
      if (!VALID_ID_RE.test(docId)) {
        res.status(400).json({ error: 'Invalid document ID' });
        return;
      }
      if (!isValidPdfBuffer(req.body)) {
        res.status(400).json({ error: 'Uploaded file must be a valid PDF document' });
        return;
      }

      const row = petalDb.db
        .prepare('SELECT data_json FROM onboarding_docs WHERE id = ? AND owner_user_id = ?')
        .get(docId, ownerId) as { data_json: string } | undefined;
      if (!row) {
        res.status(404).json({ error: 'Onboarding document record not found' });
        return;
      }

      const existing = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
      const baseVer = Math.max(Number(existing.fileVersion) || 0, Number(existing.draftVersion) || 0);
      const nextVersion = Math.min(200, baseVer + 1);
      const draftStorageKey = `${docId}_draft_v${nextVersion}.pdf`;
      const destPath = resolveConfinedPdfPath(ONBOARDING_PDF_DIR, draftStorageKey);
      if (!destPath) {
        res.status(400).json({ error: 'Invalid storage key' });
        return;
      }

      const tmpPath = `${destPath}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpPath, req.body);
      fs.renameSync(tmpPath, destPath);

      const rawFileName =
        typeof req.query.fileName === 'string' && req.query.fileName.trim()
          ? req.query.fileName.trim()
          : typeof req.headers['x-file-name'] === 'string' && req.headers['x-file-name'].trim()
            ? req.headers['x-file-name'].trim()
            : String(existing.draftFileName || existing.fileName || `${docId}.pdf`);

      const now = new Date().toISOString();
      const updated = {
        ...existing,
        hasDraft: true,
        draftStorageKey,
        draftFileName: rawFileName.slice(0, 200),
        draftFileSize: req.body.length,
        draftVersion: nextVersion,
        updatedAt: now,
      };

      petalDb.db
        .prepare('UPDATE onboarding_docs SET data_json = ?, updated_at = ? WHERE id = ? AND owner_user_id = ?')
        .run(JSON.stringify(updated), now, docId, ownerId);

      // Keep both live storageKey (if published) and new draftStorageKey
      cleanupOldOnboardingPdfs(docId, [String(existing.storageKey || ''), draftStorageKey]);

      res.json({ ok: true, doc: updated });
    }
  );

  app.get('/api/onboarding/pdfs/:docId/file', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    const docId = typeof req.params.docId === 'string' ? req.params.docId : '';
    if (!VALID_ID_RE.test(docId)) {
      res.status(400).json({ error: 'Invalid document ID' });
      return;
    }

    const row = petalDb.db.prepare('SELECT client_id, owner_user_id, data_json FROM onboarding_docs WHERE id = ?').get(docId) as
      | { client_id: string; owner_user_id: string; data_json: string }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }

    const data = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
    const variant = req.query.variant === 'draft' ? 'draft' : 'published';

    if (session.role === 'client') {
      if (variant === 'draft') {
        res.status(403).json({ error: 'Draft documents are not accessible.' });
        return;
      }
      if (row.client_id !== session.clientId || data.published !== true) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
    } else if (row.owner_user_id !== session.userId) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const storageKey =
      variant === 'draft'
        ? String(data.draftStorageKey || data.storageKey || '')
        : String(data.storageKey || '');
    const filePath = resolveConfinedPdfPath(ONBOARDING_PDF_DIR, storageKey);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'PDF file unavailable' });
      return;
    }

    const wantDownload = req.query.download === '1';
    const rawName = variant === 'draft' ? data.draftFileName || data.fileName : data.fileName;
    const safeName = sanitizePdfDownloadName(rawName, `${docId}.pdf`);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `${wantDownload ? 'attachment' : 'inline'}; filename="${safeName}"`
    );
    fs.createReadStream(filePath).pipe(res);
  });

  app.patch('/api/onboarding/docs/:docId', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const docId = typeof req.params.docId === 'string' ? req.params.docId : '';
    const row = petalDb.db
      .prepare('SELECT data_json FROM onboarding_docs WHERE id = ? AND owner_user_id = ?')
      .get(docId, ownerId) as { data_json: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }
    const existing = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
    const body = (req.body ?? {}) as Record<string, unknown>;
    const now = new Date().toISOString();

    const next: Record<string, unknown> = { ...existing, updatedAt: now };
    if (typeof body.draftTitle === 'string') {
      next.draftTitle = body.draftTitle.trim().slice(0, 180) || String(existing.title || '');
      next.hasDraft = true;
      if (!existing.published) {
        next.title = next.draftTitle;
      }
    } else if (typeof body.title === 'string') {
      const clean = body.title.trim().slice(0, 180);
      if (clean) {
        next.draftTitle = clean;
        next.hasDraft = true;
        if (!existing.published) next.title = clean;
      }
    }

    if (typeof body.draftDocType === 'string') {
      next.draftDocType = body.draftDocType;
      next.hasDraft = true;
      if (!existing.published) next.docType = body.draftDocType;
    } else if (typeof body.docType === 'string') {
      next.draftDocType = body.docType;
      next.hasDraft = true;
      if (!existing.published) next.docType = body.docType;
    }

    let sortOrder = Number(existing.sortOrder) || 0;
    if (typeof body.sortOrder === 'number') {
      sortOrder = Math.max(0, Math.min(500, Math.round(body.sortOrder)));
      next.sortOrder = sortOrder;
    }

    if (body.published === false) {
      // Unpublish cleanly moves live values back to draft so nothing is lost
      next.draftTitle = next.draftTitle || next.title;
      next.draftDocType = next.draftDocType || next.docType;
      next.draftStorageKey = next.draftStorageKey || next.storageKey;
      next.draftFileName = next.draftFileName || next.fileName;
      next.draftFileSize = next.draftFileSize || next.fileSize;
      next.draftVersion = next.draftVersion || next.fileVersion;
      next.published = false;
      next.publishedAt = '';
      next.clientViewerEmails = [];
      next.hasDraft = Boolean(next.draftStorageKey || next.storageKey);
    }

    petalDb.db
      .prepare('UPDATE onboarding_docs SET sort_order = ?, data_json = ?, updated_at = ? WHERE id = ? AND owner_user_id = ?')
      .run(sortOrder, JSON.stringify(next), now, docId, ownerId);

    res.json({ doc: next });
  });

  app.post('/api/onboarding/docs/:docId/publish', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const docId = typeof req.params.docId === 'string' ? req.params.docId : '';
    const row = petalDb.db
      .prepare('SELECT data_json FROM onboarding_docs WHERE id = ? AND owner_user_id = ?')
      .get(docId, ownerId) as { data_json: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }
    const existing = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
    const targetStorageKey = String(existing.draftStorageKey || existing.storageKey || '');
    if (!targetStorageKey) {
      res.status(400).json({ error: 'Upload a PDF before publishing this document.' });
      return;
    }

    const now = new Date().toISOString();
    const publishedTitle = String(existing.draftTitle || existing.title || 'Onboarding Document');
    const publishedDocType = String(existing.draftDocType || existing.docType || 'Welcome Packet');
    const publishedFileName = String(existing.draftFileName || existing.fileName || `${docId}.pdf`);
    const publishedFileSize = Number(existing.draftFileSize || existing.fileSize || 0);
    const publishedVersion = Math.max(1, Number(existing.draftVersion || existing.fileVersion || 1));

    const updated = {
      ...existing,
      title: publishedTitle,
      docType: publishedDocType,
      storageKey: targetStorageKey,
      fileName: publishedFileName,
      fileSize: publishedFileSize,
      fileVersion: publishedVersion,
      published: true,
      publishedAt: now,
      clientViewerEmails: Array.isArray(existing.assignedEmails) ? existing.assignedEmails : [],
      hasDraft: false,
      draftTitle: publishedTitle,
      draftDocType: publishedDocType,
      draftStorageKey: '',
      draftFileName: '',
      draftFileSize: 0,
      draftVersion: publishedVersion,
      updatedAt: now,
    };

    petalDb.db
      .prepare('UPDATE onboarding_docs SET data_json = ?, updated_at = ? WHERE id = ? AND owner_user_id = ?')
      .run(JSON.stringify(updated), now, docId, ownerId);

    cleanupOldOnboardingPdfs(docId, [targetStorageKey]);
    res.json({ doc: updated });
  });

  app.post('/api/onboarding/docs/reorder', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const orderedIds = Array.isArray(req.body?.orderedIds) ? (req.body.orderedIds as string[]) : [];
    const now = new Date().toISOString();
    petalDb.runTransaction(() => {
      orderedIds.forEach((id, idx) => {
        const row = petalDb.db
          .prepare('SELECT data_json FROM onboarding_docs WHERE id = ? AND owner_user_id = ?')
          .get(id, ownerId) as { data_json: string } | undefined;
        if (!row) return;
        const d = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
        d.sortOrder = idx;
        d.updatedAt = now;
        petalDb.db
          .prepare('UPDATE onboarding_docs SET sort_order = ?, data_json = ?, updated_at = ? WHERE id = ? AND owner_user_id = ?')
          .run(idx, JSON.stringify(d), now, id, ownerId);
      });
    });
    res.json({ ok: true });
  });

  app.delete('/api/onboarding/docs/:docId', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const docId = typeof req.params.docId === 'string' ? req.params.docId : '';
    petalDb.db.prepare('DELETE FROM onboarding_docs WHERE id = ? AND owner_user_id = ?').run(docId, ownerId);
    cleanupOldOnboardingPdfs(docId, []);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Projects, Tasks, Deliverables, Updates, Meetings, Reports, Invoices CRUD
  // ---------------------------------------------------------------------------
  app.post('/api/projects', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const clientId = typeof body.clientId === 'string' ? body.clientId : '';
    const ws = getWorkspaceRow(clientId);
    if (!ws) {
      res.status(404).json({ error: 'Client workspace not found' });
      return;
    }
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 160) : '';
    if (!name) {
      res.status(400).json({ error: 'Project name is required' });
      return;
    }
    const id = makeDbId('prj');
    const now = new Date().toISOString();
    const project = {
      id,
      ownerUid: ownerId,
      clientId,
      clientName: String(ws.name || 'Client').slice(0, 120),
      assignedEmails: Array.isArray(ws.assignedEmails) ? ws.assignedEmails : [],
      name,
      description: typeof body.description === 'string' ? body.description.trim().slice(0, 2000) : '',
      status: ['planning', 'active', 'on_hold', 'completed', 'archived'].includes(String(body.status))
        ? body.status
        : 'active',
      deadline: typeof body.deadline === 'string' ? body.deadline.trim().slice(0, 16) : '',
      createdAt: now,
      updatedAt: now,
    };
    petalDb.db
      .prepare(
        'INSERT INTO projects (id, owner_user_id, client_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(id, ownerId, clientId, JSON.stringify(project), now, now);
    res.json({ project });
  });

  app.patch('/api/projects/:id', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    const row = petalDb.db
      .prepare('SELECT data_json FROM projects WHERE id = ? AND owner_user_id = ?')
      .get(id, ownerId) as { data_json: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const existing = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
    const updates = { ...(req.body ?? {}) } as Record<string, unknown>;
    delete updates.id;
    delete updates.ownerUid;
    const now = new Date().toISOString();
    const next = { ...existing, ...updates, updatedAt: now };
    petalDb.db
      .prepare('UPDATE projects SET data_json = ?, updated_at = ? WHERE id = ? AND owner_user_id = ?')
      .run(JSON.stringify(next), now, id, ownerId);
    res.json({ project: next });
  });

  app.delete('/api/projects/:id', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    petalDb.runTransaction(() => {
      petalDb.db.prepare('DELETE FROM project_tasks WHERE project_id = ? AND owner_user_id = ?').run(id, ownerId);
      petalDb.db.prepare('DELETE FROM project_deliverables WHERE project_id = ? AND owner_user_id = ?').run(id, ownerId);
      petalDb.db.prepare('DELETE FROM project_updates WHERE project_id = ? AND owner_user_id = ?').run(id, ownerId);
      petalDb.db.prepare('DELETE FROM project_meetings WHERE project_id = ? AND owner_user_id = ?').run(id, ownerId);
      petalDb.db.prepare('DELETE FROM project_reports WHERE project_id = ? AND owner_user_id = ?').run(id, ownerId);
      petalDb.db.prepare('DELETE FROM projects WHERE id = ? AND owner_user_id = ?').run(id, ownerId);
    });
    res.json({ ok: true });
  });

  app.post('/api/project-tasks', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const projectId = typeof body.projectId === 'string' ? body.projectId : '';
    const pRow = petalDb.db
      .prepare('SELECT data_json FROM projects WHERE id = ? AND owner_user_id = ?')
      .get(projectId, ownerId) as { data_json: string } | undefined;
    if (!pRow) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const project = parseJsonSafe<Record<string, unknown>>(pRow.data_json, {});
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 240) : '';
    if (!title) {
      res.status(400).json({ error: 'Task title is required' });
      return;
    }
    const assignedToClient = Boolean(body.assignedToClient);
    const visibleToClient = assignedToClient ? true : Boolean(body.visibleToClient);
    const status = ['todo', 'in_progress', 'blocked', 'done'].includes(String(body.status))
      ? String(body.status)
      : 'todo';
    const completed = status === 'done';
    const now = new Date().toISOString();
    const id = makeDbId('ptsk');
    const task = {
      id,
      ownerUid: ownerId,
      projectId,
      projectName: String(project.name || ''),
      clientId: String(project.clientId || ''),
      assignedEmails: Array.isArray(project.assignedEmails) ? project.assignedEmails : [],
      clientViewerEmails: visibleToClient && Array.isArray(project.assignedEmails) ? project.assignedEmails : [],
      visibleToClient,
      title,
      status,
      priority: ['high', 'medium', 'low', 'none'].includes(String(body.priority)) ? body.priority : 'medium',
      assignee: typeof body.assignee === 'string' ? body.assignee.trim().slice(0, 120) : req.session!.displayName,
      dueDate: typeof body.dueDate === 'string' ? body.dueDate.trim().slice(0, 16) : '',
      estimatedMinutes: Math.max(0, Math.min(1440, Math.round(Number(body.estimatedMinutes) || 30))),
      assignedToClient,
      showInPlanner: Boolean(body.showInPlanner),
      isTop3: false,
      top3Order: 0,
      top3Date: '',
      completed,
      completedDate: completed ? now.slice(0, 10) : '',
      createdAt: now,
      updatedAt: now,
    };
    petalDb.db
      .prepare(
        'INSERT INTO project_tasks (id, owner_user_id, client_id, project_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(id, ownerId, task.clientId, projectId, JSON.stringify(task), now, now);
    res.json({ task });
  });

  app.patch('/api/project-tasks/:id', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    const row = petalDb.db
      .prepare('SELECT data_json FROM project_tasks WHERE id = ? AND owner_user_id = ?')
      .get(id, ownerId) as { data_json: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Project task not found' });
      return;
    }
    const existing = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
    const updates = { ...(req.body ?? {}) } as Record<string, unknown>;
    const rewardDateKey =
      typeof updates.rewardDateKey === 'string' && VALID_DATE_RE.test(updates.rewardDateKey)
        ? updates.rewardDateKey
        : new Date().toISOString().slice(0, 10);
    delete updates.id;
    delete updates.ownerUid;
    delete updates.rewardDateKey;

    const now = new Date().toISOString();
    const next: Record<string, unknown> = { ...existing, ...updates, updatedAt: now };
    if (updates.completed !== undefined && updates.status === undefined) {
      next.status = updates.completed ? 'done' : 'todo';
    } else if (updates.status !== undefined && updates.completed === undefined) {
      next.completed = updates.status === 'done';
    }
    if (next.assignedToClient) next.visibleToClient = true;

    petalDb.runTransaction(() => {
      petalDb.db
        .prepare('UPDATE project_tasks SET data_json = ?, updated_at = ? WHERE id = ? AND owner_user_id = ?')
        .run(JSON.stringify(next), now, id, ownerId);
      if (next.completed === true && existing.completed !== true) {
        const rewards = getUserRewardSettings(ownerId);
        awardRewardTx(
          ownerId,
          `ptask:${id}`,
          `Project task: ${String(next.title || '')}`,
          rewards.xpPerTask,
          rewards.blossomsPerTask,
          rewardDateKey,
          `ptask:${id}`
        );
      }
    });
    res.json({ task: next });
  });

  app.post('/api/project-tasks/:id/toggle', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    const row = petalDb.db
      .prepare('SELECT owner_user_id, client_id, data_json FROM project_tasks WHERE id = ?')
      .get(id) as { owner_user_id: string; client_id: string; data_json: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    const existing = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
    if (session.role === 'client') {
      if (row.client_id !== session.clientId || !existing.visibleToClient || !existing.assignedToClient) {
        res.status(403).json({ error: 'Only tasks assigned to your workspace can be updated.' });
        return;
      }
    } else if (row.owner_user_id !== session.userId) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const nextDone = !Boolean(existing.completed);
    const now = new Date().toISOString();
    const dateKey =
      typeof req.body?.dateKey === 'string' && VALID_DATE_RE.test(req.body.dateKey)
        ? req.body.dateKey
        : now.slice(0, 10);

    const next = {
      ...existing,
      completed: nextDone,
      status: nextDone ? 'done' : 'todo',
      completedDate: nextDone ? dateKey : '',
      updatedAt: now,
    };

    petalDb.runTransaction(() => {
      petalDb.db
        .prepare('UPDATE project_tasks SET data_json = ?, updated_at = ? WHERE id = ?')
        .run(JSON.stringify(next), now, id);
      if (nextDone && session.role === 'owner') {
        const rewards = getUserRewardSettings(session.userId);
        awardRewardTx(
          session.userId,
          `ptask:${id}`,
          `Project task: ${String(existing.title || '')}`,
          rewards.xpPerTask,
          rewards.blossomsPerTask,
          dateKey,
          `ptask:${id}`
        );
      }
    });

    res.json({ task: next });
  });

  app.delete('/api/project-tasks/:id', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    petalDb.db.prepare('DELETE FROM project_tasks WHERE id = ? AND owner_user_id = ?').run(id, ownerId);
    res.json({ ok: true });
  });

  app.post('/api/deliverables', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const projectId = typeof body.projectId === 'string' ? body.projectId : '';
    const pRow = petalDb.db
      .prepare('SELECT data_json FROM projects WHERE id = ? AND owner_user_id = ?')
      .get(projectId, ownerId) as { data_json: string } | undefined;
    if (!pRow) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const project = parseJsonSafe<Record<string, unknown>>(pRow.data_json, {});
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '';
    if (!title) {
      res.status(400).json({ error: 'Deliverable title is required' });
      return;
    }
    const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
    if (rawUrl && !isSafeHttpUrl(rawUrl)) {
      res.status(400).json({ error: 'Deliverable links must start with https:// or http://' });
      return;
    }
    const safeUrl = sanitizeExternalUrl(rawUrl);
    const fileLabel = typeof body.fileLabel === 'string' ? body.fileLabel.trim().slice(0, 120) : '';
    const sendNow = Boolean(body.sendForReviewNow);
    const now = new Date().toISOString();
    const id = makeDbId('del');
    const deliverable = {
      id,
      ownerUid: ownerId,
      projectId,
      projectName: String(project.name || ''),
      clientId: String(project.clientId || ''),
      assignedEmails: Array.isArray(project.assignedEmails) ? project.assignedEmails : [],
      clientViewerEmails: sendNow && Array.isArray(project.assignedEmails) ? project.assignedEmails : [],
      visibleToClient: sendNow,
      title,
      description: typeof body.description === 'string' ? body.description.trim().slice(0, 1000) : '',
      url: safeUrl,
      fileLabel,
      currentVersion: 1,
      status: sendNow ? 'ready_for_review' : 'draft',
      versions: [{ version: 1, url: safeUrl, fileLabel, note: 'Initial version', uploadedAt: now }],
      approvals: sendNow
        ? [
            {
              version: 1,
              decision: 'ready_for_review',
              actorName: req.session!.displayName,
              actorEmail: req.session!.username,
              comment: 'Sent for client review',
              actedAt: now,
            },
          ]
        : [],
      createdAt: now,
      updatedAt: now,
    };
    petalDb.db
      .prepare(
        'INSERT INTO project_deliverables (id, owner_user_id, client_id, project_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(id, ownerId, deliverable.clientId, projectId, JSON.stringify(deliverable), now, now);
    res.json({ deliverable });
  });

  app.patch('/api/deliverables/:id', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    const row = petalDb.db
      .prepare('SELECT data_json FROM project_deliverables WHERE id = ? AND owner_user_id = ?')
      .get(id, ownerId) as { data_json: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Deliverable not found' });
      return;
    }
    const existing = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (typeof body.url === 'string' && body.url.trim() && !isSafeHttpUrl(body.url)) {
      res.status(400).json({ error: 'Deliverable links must start with https:// or http://' });
      return;
    }

    const now = new Date().toISOString();
    let next: Record<string, unknown> = { ...existing, updatedAt: now };

    if (body.newVersion && typeof body.newVersion === 'object') {
      const nv = body.newVersion as { url?: string; fileLabel?: string; note?: string; sendForReview?: boolean };
      const nvUrl = typeof nv.url === 'string' ? nv.url.trim() : '';
      if (nvUrl && !isSafeHttpUrl(nvUrl)) {
        res.status(400).json({ error: 'Deliverable links must start with https:// or http://' });
        return;
      }
      const nextVer = Math.min(100, (Number(existing.currentVersion) || 1) + 1);
      const safeUrl = sanitizeExternalUrl(nvUrl);
      const fileLabel = (nv.fileLabel || '').trim().slice(0, 120);
      const sendNow = nv.sendForReview !== false;
      const versions = Array.isArray(existing.versions) ? [...existing.versions] : [];
      versions.push({
        version: nextVer,
        url: safeUrl,
        fileLabel,
        note: (nv.note || '').trim().slice(0, 240) || `Version ${nextVer}`,
        uploadedAt: now,
      });
      const approvals = Array.isArray(existing.approvals) ? [...existing.approvals] : [];
      if (sendNow) {
        approvals.push({
          version: nextVer,
          decision: 'ready_for_review',
          actorName: req.session!.displayName,
          actorEmail: req.session!.username,
          comment: `Version ${nextVer} sent for review`,
          actedAt: now,
        });
      }
      next = {
        ...next,
        url: safeUrl,
        fileLabel,
        currentVersion: nextVer,
        status: sendNow ? 'ready_for_review' : 'draft',
        visibleToClient: sendNow,
        versions: versions.slice(-30),
        approvals: approvals.slice(-50),
      };
    } else {
      const nextStatus = typeof body.status === 'string' ? body.status : String(existing.status);
      const nextVisible =
        nextStatus === 'draft'
          ? false
          : body.visibleToClient !== undefined
            ? Boolean(body.visibleToClient)
            : Boolean(existing.visibleToClient);
      const approvals = Array.isArray(existing.approvals) ? [...existing.approvals] : [];
      if (body.status === 'ready_for_review' && existing.status !== 'ready_for_review') {
        approvals.push({
          version: Number(existing.currentVersion) || 1,
          decision: 'ready_for_review',
          actorName: req.session!.displayName,
          actorEmail: req.session!.username,
          comment: 'Sent for client review',
          actedAt: now,
        });
      }
      next = {
        ...next,
        title: typeof body.title === 'string' ? body.title.trim().slice(0, 200) : existing.title,
        description:
          typeof body.description === 'string' ? body.description.trim().slice(0, 1000) : existing.description,
        url: typeof body.url === 'string' ? sanitizeExternalUrl(body.url) : existing.url,
        fileLabel:
          typeof body.fileLabel === 'string' ? body.fileLabel.trim().slice(0, 120) : existing.fileLabel,
        status: nextStatus,
        visibleToClient: nextVisible,
        approvals: approvals.slice(-50),
      };
    }

    petalDb.db
      .prepare('UPDATE project_deliverables SET data_json = ?, updated_at = ? WHERE id = ? AND owner_user_id = ?')
      .run(JSON.stringify(next), now, id, ownerId);
    res.json({ deliverable: next });
  });

  app.post('/api/deliverables/:id/respond', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    const row = petalDb.db
      .prepare('SELECT owner_user_id, client_id, data_json FROM project_deliverables WHERE id = ?')
      .get(id) as { owner_user_id: string; client_id: string; data_json: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Deliverable not found' });
      return;
    }
    const existing = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
    if (session.role === 'client') {
      if (row.client_id !== session.clientId || !existing.visibleToClient || existing.status === 'draft') {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
    } else if (row.owner_user_id !== session.userId) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const body = (req.body ?? {}) as { decision?: unknown; comment?: unknown };
    const decision = ['approved', 'changes_requested', 'comment'].includes(String(body.decision))
      ? String(body.decision)
      : 'comment';
    const comment = typeof body.comment === 'string' ? body.comment.trim().slice(0, 1000) : '';
    if (decision === 'changes_requested' && !comment) {
      res.status(400).json({ error: 'A note is required when requesting changes.' });
      return;
    }

    const now = new Date().toISOString();
    const approvals = Array.isArray(existing.approvals) ? [...existing.approvals] : [];
    approvals.push({
      version: Number(existing.currentVersion) || 1,
      decision,
      actorName: session.displayName,
      actorEmail: session.username,
      comment,
      actedAt: now,
    });
    const nextStatus =
      decision === 'comment'
        ? existing.status
        : decision === 'approved'
          ? 'approved'
          : 'changes_requested';

    const next = {
      ...existing,
      status: nextStatus,
      approvals: approvals.slice(-50),
      updatedAt: now,
    };
    petalDb.db
      .prepare('UPDATE project_deliverables SET data_json = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(next), now, id);
    res.json({ deliverable: next });
  });

  app.delete('/api/deliverables/:id', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    petalDb.db.prepare('DELETE FROM project_deliverables WHERE id = ? AND owner_user_id = ?').run(id, ownerId);
    res.json({ ok: true });
  });

  app.post('/api/updates', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const projectId = typeof body.projectId === 'string' ? body.projectId : '';
    const pRow = petalDb.db
      .prepare('SELECT data_json FROM projects WHERE id = ? AND owner_user_id = ?')
      .get(projectId, ownerId) as { data_json: string } | undefined;
    if (!pRow) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const project = parseJsonSafe<Record<string, unknown>>(pRow.data_json, {});
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '';
    if (!title) {
      res.status(400).json({ error: 'Update title is required' });
      return;
    }
    const kind = ['update', 'milestone', 'internal_note'].includes(String(body.kind))
      ? String(body.kind)
      : 'milestone';
    const visibleToClient = kind === 'internal_note' ? false : Boolean(body.visibleToClient ?? true);
    const id = makeDbId('upd');
    const now = new Date().toISOString();
    const update = {
      id,
      ownerUid: ownerId,
      projectId,
      projectName: String(project.name || ''),
      clientId: String(project.clientId || ''),
      assignedEmails: Array.isArray(project.assignedEmails) ? project.assignedEmails : [],
      clientViewerEmails: visibleToClient && Array.isArray(project.assignedEmails) ? project.assignedEmails : [],
      visibleToClient,
      kind,
      title,
      body: typeof body.body === 'string' ? body.body.trim().slice(0, 2000) : '',
      dueDate: typeof body.dueDate === 'string' ? body.dueDate.trim().slice(0, 16) : '',
      completed: Boolean(body.completed),
      createdAt: now,
      updatedAt: now,
    };
    petalDb.db
      .prepare(
        'INSERT INTO project_updates (id, owner_user_id, client_id, project_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(id, ownerId, update.clientId, projectId, JSON.stringify(update), now, now);
    res.json({ update });
  });

  app.patch('/api/updates/:id', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    const row = petalDb.db
      .prepare('SELECT data_json FROM project_updates WHERE id = ? AND owner_user_id = ?')
      .get(id, ownerId) as { data_json: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Update not found' });
      return;
    }
    const existing = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
    const body = { ...(req.body ?? {}) } as Record<string, unknown>;
    delete body.id;
    delete body.ownerUid;
    const now = new Date().toISOString();
    const next: Record<string, unknown> = { ...existing, ...body, updatedAt: now };
    if (next.kind === 'internal_note') next.visibleToClient = false;
    petalDb.db
      .prepare('UPDATE project_updates SET data_json = ?, updated_at = ? WHERE id = ? AND owner_user_id = ?')
      .run(JSON.stringify(next), now, id, ownerId);
    res.json({ update: next });
  });

  app.delete('/api/updates/:id', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    petalDb.db.prepare('DELETE FROM project_updates WHERE id = ? AND owner_user_id = ?').run(id, ownerId);
    res.json({ ok: true });
  });

  app.post('/api/meetings', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const projectId = typeof body.projectId === 'string' ? body.projectId : '';
    const pRow = petalDb.db
      .prepare('SELECT data_json FROM projects WHERE id = ? AND owner_user_id = ?')
      .get(projectId, ownerId) as { data_json: string } | undefined;
    if (!pRow) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const project = parseJsonSafe<Record<string, unknown>>(pRow.data_json, {});
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '';
    if (!title) {
      res.status(400).json({ error: 'Meeting title is required' });
      return;
    }
    const rawLink = typeof body.meetingLink === 'string' ? body.meetingLink.trim() : '';
    if (rawLink && !isSafeHttpUrl(rawLink)) {
      res.status(400).json({ error: 'Meeting links must start with https:// or http://' });
      return;
    }
    const id = makeDbId('mtg');
    const now = new Date().toISOString();
    const visibleToClient = body.visibleToClient !== undefined ? Boolean(body.visibleToClient) : true;
    const meeting = {
      id,
      ownerUid: ownerId,
      projectId,
      projectName: String(project.name || ''),
      clientId: String(project.clientId || ''),
      assignedEmails: Array.isArray(project.assignedEmails) ? project.assignedEmails : [],
      clientViewerEmails: visibleToClient && Array.isArray(project.assignedEmails) ? project.assignedEmails : [],
      visibleToClient,
      title,
      dateKey: typeof body.dateKey === 'string' ? body.dateKey.slice(0, 16) : now.slice(0, 10),
      timeLabel: typeof body.timeLabel === 'string' ? body.timeLabel.trim().slice(0, 40) : '',
      meetingLink: sanitizeExternalUrl(rawLink),
      summaryNotes: typeof body.summaryNotes === 'string' ? body.summaryNotes.trim().slice(0, 3000) : '',
      agenda: typeof body.agenda === 'string' ? body.agenda.trim().slice(0, 2000) : '',
      recap: typeof body.recap === 'string' ? body.recap.trim().slice(0, 3000) : '',
      decisions: Array.isArray(body.decisions) ? body.decisions.slice(0, 30) : [],
      actionItems: Array.isArray(body.actionItems) ? body.actionItems.slice(0, 30) : [],
      externalEventId: typeof body.externalEventId === 'string' ? body.externalEventId : '',
      createdAt: now,
      updatedAt: now,
    };
    petalDb.db
      .prepare(
        'INSERT INTO project_meetings (id, owner_user_id, client_id, project_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(id, ownerId, meeting.clientId, projectId, JSON.stringify(meeting), now, now);
    res.json({ meeting });
  });

  app.patch('/api/meetings/:id', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    const row = petalDb.db
      .prepare('SELECT data_json FROM project_meetings WHERE id = ? AND owner_user_id = ?')
      .get(id, ownerId) as { data_json: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Meeting not found' });
      return;
    }
    const existing = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
    const updates = { ...(req.body ?? {}) } as Record<string, unknown>;
    if (typeof updates.meetingLink === 'string' && updates.meetingLink.trim() && !isSafeHttpUrl(updates.meetingLink)) {
      res.status(400).json({ error: 'Meeting links must start with https:// or http://' });
      return;
    }
    if (typeof updates.meetingLink === 'string') {
      updates.meetingLink = sanitizeExternalUrl(updates.meetingLink);
    }
    delete updates.id;
    delete updates.ownerUid;
    const now = new Date().toISOString();
    const next = { ...existing, ...updates, updatedAt: now };
    petalDb.db
      .prepare('UPDATE project_meetings SET data_json = ?, updated_at = ? WHERE id = ? AND owner_user_id = ?')
      .run(JSON.stringify(next), now, id, ownerId);
    res.json({ meeting: next });
  });

  app.delete('/api/meetings/:id', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    petalDb.db.prepare('DELETE FROM project_meetings WHERE id = ? AND owner_user_id = ?').run(id, ownerId);
    res.json({ ok: true });
  });

  app.post('/api/reports', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const reportId = typeof body.reportId === 'string' ? body.reportId : '';
    const projectId = typeof body.projectId === 'string' ? body.projectId : '';
    const pRow = petalDb.db
      .prepare('SELECT data_json FROM projects WHERE id = ? AND owner_user_id = ?')
      .get(projectId, ownerId) as { data_json: string } | undefined;
    if (!pRow) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const project = parseJsonSafe<Record<string, unknown>>(pRow.data_json, {});
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '';
    if (!title) {
      res.status(400).json({ error: 'Report title is required' });
      return;
    }
    const isPublish = Boolean(body.publish);
    const now = new Date().toISOString();
    const id = reportId || makeDbId('rep');

    const existingRow = reportId
      ? (petalDb.db
          .prepare('SELECT data_json FROM project_reports WHERE id = ? AND owner_user_id = ?')
          .get(reportId, ownerId) as { data_json: string } | undefined)
      : undefined;
    const existing = existingRow ? parseJsonSafe<Record<string, unknown>>(existingRow.data_json, {}) : {};

    const report = {
      ...existing,
      id,
      ownerUid: ownerId,
      projectId,
      projectName: String(project.name || ''),
      clientId: String(project.clientId || ''),
      assignedEmails: Array.isArray(project.assignedEmails) ? project.assignedEmails : [],
      clientViewerEmails: isPublish && Array.isArray(project.assignedEmails) ? project.assignedEmails : [],
      visibleToClient: isPublish,
      status: isPublish ? 'published' : 'draft',
      title,
      dateFrom: typeof body.dateFrom === 'string' ? body.dateFrom : now.slice(0, 10),
      dateTo: typeof body.dateTo === 'string' ? body.dateTo : now.slice(0, 10),
      completedWork: Array.isArray(body.completedWork) ? body.completedWork.slice(0, 60) : [],
      currentTasksAndBlockers: Array.isArray(body.currentTasksAndBlockers)
        ? body.currentTasksAndBlockers.slice(0, 60)
        : [],
      deliverableSummary: Array.isArray(body.deliverableSummary)
        ? body.deliverableSummary.slice(0, 40)
        : [],
      upcomingMilestones: Array.isArray(body.upcomingMilestones)
        ? body.upcomingMilestones.slice(0, 40)
        : [],
      nextSteps: typeof body.nextSteps === 'string' ? body.nextSteps.trim().slice(0, 3000) : '',
      aiSummary: typeof body.aiSummary === 'string' ? body.aiSummary.trim().slice(0, 3000) : '',
      publishedAt: isPublish ? String(existing.publishedAt || now) : '',
      createdAt: existing.createdAt || now,
      updatedAt: now,
    };

    petalDb.db
      .prepare(
        `INSERT INTO project_reports (id, owner_user_id, client_id, project_id, data_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
      )
      .run(id, ownerId, report.clientId, projectId, JSON.stringify(report), now, now);

    res.json({ report });
  });

  app.delete('/api/reports/:id', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    petalDb.db.prepare('DELETE FROM project_reports WHERE id = ? AND owner_user_id = ?').run(id, ownerId);
    res.json({ ok: true });
  });

  app.post('/api/invoices', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const clientId = typeof body.clientId === 'string' ? body.clientId : '';
    const ws = getWorkspaceRow(clientId);
    if (!ws) {
      res.status(404).json({ error: 'Client workspace not found' });
      return;
    }
    const rawPay = typeof body.paymentLink === 'string' ? body.paymentLink.trim() : '';
    if (rawPay && !isSafeHttpUrl(rawPay)) {
      res.status(400).json({ error: 'Payment link must start with https:// or http://' });
      return;
    }
    const id = makeDbId('inv');
    const now = new Date().toISOString();
    const visibleToClient = body.visibleToClient !== undefined ? Boolean(body.visibleToClient) : false;
    const status = ['due', 'paid', 'overdue'].includes(String(body.status)) ? String(body.status) : 'due';
    const invoice = {
      id,
      ownerUid: ownerId,
      clientId,
      clientName: String(ws.name || 'Client').slice(0, 120),
      assignedEmails: Array.isArray(ws.assignedEmails) ? ws.assignedEmails : [],
      clientViewerEmails: visibleToClient && Array.isArray(ws.assignedEmails) ? ws.assignedEmails : [],
      visibleToClient,
      invoiceNumber: typeof body.invoiceNumber === 'string' ? body.invoiceNumber.trim().slice(0, 60) : '',
      title: typeof body.title === 'string' ? body.title.trim().slice(0, 160) : '',
      amount: Math.max(0, Number(body.amount) || 0),
      currency:
        typeof body.currency === 'string' ? body.currency.trim().toUpperCase().slice(0, 12) : 'USD',
      dueDate: typeof body.dueDate === 'string' ? body.dueDate.slice(0, 16) : now.slice(0, 10),
      status,
      paymentLink: sanitizeExternalUrl(rawPay),
      storageKey: '',
      fileName: typeof body.fileName === 'string' ? body.fileName.slice(0, 200) : '',
      paidAt: status === 'paid' ? now : '',
      createdAt: now,
      updatedAt: now,
    };

    petalDb.db
      .prepare(
        'INSERT INTO client_invoices (id, owner_user_id, client_id, data_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(id, ownerId, clientId, JSON.stringify(invoice), now, now);
    res.json({ invoice });
  });

  app.patch('/api/invoices/:id', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    const row = petalDb.db
      .prepare('SELECT data_json FROM client_invoices WHERE id = ? AND owner_user_id = ?')
      .get(id, ownerId) as { data_json: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }
    const existing = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
    const updates = (req.body ?? {}) as Record<string, unknown>;
    if (typeof updates.paymentLink === 'string' && updates.paymentLink.trim() && !isSafeHttpUrl(updates.paymentLink)) {
      res.status(400).json({ error: 'Payment link must start with https:// or http://' });
      return;
    }
    const now = new Date().toISOString();
    const nextStatus =
      ['due', 'paid', 'overdue'].includes(String(updates.status)) ? String(updates.status) : String(existing.status);
    const next = {
      ...existing,
      invoiceNumber:
        typeof updates.invoiceNumber === 'string'
          ? updates.invoiceNumber.trim().slice(0, 60)
          : existing.invoiceNumber,
      title: typeof updates.title === 'string' ? updates.title.trim().slice(0, 160) : existing.title,
      amount: updates.amount !== undefined ? Math.max(0, Number(updates.amount) || 0) : existing.amount,
      currency:
        typeof updates.currency === 'string'
          ? updates.currency.trim().toUpperCase().slice(0, 12)
          : existing.currency,
      dueDate: typeof updates.dueDate === 'string' ? updates.dueDate.slice(0, 16) : existing.dueDate,
      status: nextStatus,
      paymentLink:
        typeof updates.paymentLink === 'string'
          ? sanitizeExternalUrl(updates.paymentLink)
          : existing.paymentLink,
      visibleToClient:
        updates.visibleToClient !== undefined ? Boolean(updates.visibleToClient) : existing.visibleToClient,
      paidAt: nextStatus === 'paid' ? existing.paidAt || now : '',
      updatedAt: now,
    };
    petalDb.db
      .prepare('UPDATE client_invoices SET data_json = ?, updated_at = ? WHERE id = ? AND owner_user_id = ?')
      .run(JSON.stringify(next), now, id, ownerId);
    res.json({ invoice: next });
  });

  app.post(
    '/api/invoices/:invoiceId/upload',
    requireOwner,
    express.raw({ type: 'application/pdf', limit: '25mb' }),
    (req: AuthedRequest, res: Response) => {
      const ownerId = req.session!.userId;
      const invoiceId = typeof req.params.invoiceId === 'string' ? req.params.invoiceId : '';
      if (!VALID_ID_RE.test(invoiceId)) {
        res.status(400).json({ error: 'Invalid invoice ID' });
        return;
      }
      if (!isValidPdfBuffer(req.body)) {
        res.status(400).json({ error: 'Uploaded invoice must be a valid PDF document' });
        return;
      }

      const row = petalDb.db
        .prepare('SELECT data_json FROM client_invoices WHERE id = ? AND owner_user_id = ?')
        .get(invoiceId, ownerId) as { data_json: string } | undefined;
      if (!row) {
        res.status(404).json({ error: 'Invoice record not found' });
        return;
      }

      const existing = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
      const storageKey = `${invoiceId}_v${Date.now().toString(36)}.pdf`;
      const destPath = resolveConfinedPdfPath(INVOICE_PDF_DIR, storageKey);
      if (!destPath) {
        res.status(400).json({ error: 'Invalid storage key' });
        return;
      }

      const tmpPath = `${destPath}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpPath, req.body);
      fs.renameSync(tmpPath, destPath);

      const oldKey = typeof existing.storageKey === 'string' ? existing.storageKey : '';
      if (oldKey && oldKey !== storageKey) {
        const oldPath = resolveConfinedPdfPath(INVOICE_PDF_DIR, oldKey);
        if (oldPath && fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }

      const rawName =
        typeof req.query.fileName === 'string' && req.query.fileName.trim()
          ? req.query.fileName.trim()
          : String(existing.fileName || `${invoiceId}.pdf`);
      const now = new Date().toISOString();
      const updated = {
        ...existing,
        storageKey,
        fileName: rawName.slice(0, 200),
        updatedAt: now,
      };
      petalDb.db
        .prepare('UPDATE client_invoices SET data_json = ?, updated_at = ? WHERE id = ? AND owner_user_id = ?')
        .run(JSON.stringify(updated), now, invoiceId, ownerId);

      res.json({ ok: true, invoice: updated });
    }
  );

  app.get('/api/invoices/:invoiceId/file', requireAuth, (req: AuthedRequest, res: Response) => {
    const session = req.session!;
    const invoiceId = typeof req.params.invoiceId === 'string' ? req.params.invoiceId : '';
    if (!VALID_ID_RE.test(invoiceId)) {
      res.status(400).json({ error: 'Invalid invoice ID' });
      return;
    }
    const row = petalDb.db
      .prepare('SELECT client_id, owner_user_id, data_json FROM client_invoices WHERE id = ?')
      .get(invoiceId) as { client_id: string; owner_user_id: string; data_json: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Invoice not found' });
      return;
    }
    const data = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
    if (session.role === 'client') {
      if (row.client_id !== session.clientId || data.visibleToClient !== true) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
    } else if (row.owner_user_id !== session.userId) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const storageKey = typeof data.storageKey === 'string' ? data.storageKey : '';
    const filePath = resolveConfinedPdfPath(INVOICE_PDF_DIR, storageKey);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Invoice PDF unavailable' });
      return;
    }
    const wantDownload = req.query.download !== '0';
    const safeName = sanitizePdfDownloadName(data.fileName, `${invoiceId}.pdf`);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `${wantDownload ? 'attachment' : 'inline'}; filename="${safeName}"`
    );
    fs.createReadStream(filePath).pipe(res);
  });

  app.delete('/api/invoices/:invoiceId', requireOwner, (req: AuthedRequest, res: Response) => {
    const ownerId = req.session!.userId;
    const invoiceId = typeof req.params.invoiceId === 'string' ? req.params.invoiceId : '';
    const row = petalDb.db
      .prepare('SELECT data_json FROM client_invoices WHERE id = ? AND owner_user_id = ?')
      .get(invoiceId, ownerId) as { data_json: string } | undefined;
    if (row) {
      const parsed = parseJsonSafe<{ storageKey?: string }>(row.data_json, {});
      if (parsed.storageKey) {
        const p = resolveConfinedPdfPath(INVOICE_PDF_DIR, parsed.storageKey);
        if (p && fs.existsSync(p)) fs.unlinkSync(p);
      }
    }
    petalDb.db
      .prepare('DELETE FROM client_invoices WHERE id = ? AND owner_user_id = ?')
      .run(invoiceId, ownerId);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Weather, Independent Calendar & Gmail Morning Brief, Google Tasks & Reports AI
  // ---------------------------------------------------------------------------
  app.get('/api/weather', async (req: Request, res: Response) => {
    const city = typeof req.query.city === 'string' ? req.query.city : '';
    const country = typeof req.query.country === 'string' ? req.query.country : '';
    const timezone = typeof req.query.timezone === 'string' ? req.query.timezone : 'Asia/Jakarta';
    const dateKey =
      typeof req.query.dateKey === 'string' && VALID_DATE_RE.test(req.query.dateKey)
        ? req.query.dateKey
        : new Date().toISOString().slice(0, 10);

    const weather = await fetchRealWeather(city, country, timezone, dateKey);
    res.json(weather);
  });

  app.post('/api/brief/disconnect-source', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    const body = (req.body ?? {}) as { dateKey?: string; source?: string };
    const dateKey =
      typeof body.dateKey === 'string' && VALID_DATE_RE.test(body.dateKey)
        ? body.dateKey
        : new Date().toISOString().slice(0, 10);
    const source = body.source === 'calendar' || body.source === 'gmail' ? body.source : null;
    if (!source) {
      res.status(400).json({ error: 'Invalid source' });
      return;
    }

    const row = petalDb.db
      .prepare('SELECT data_json FROM morning_briefs WHERE user_id = ? AND date_key = ?')
      .get(userId, dateKey) as { data_json: string } | undefined;
    if (!row) {
      res.json({ morningBrief: null });
      return;
    }
    const existing = parseJsonSafe<Record<string, unknown>>(row.data_json, {});
    const now = new Date().toISOString();
    const next: Record<string, unknown> = { ...existing, updatedAt: now };
    if (source === 'calendar') {
      next.events = [];
      next.calendarStatus = 'not_connected';
    } else if (source === 'gmail') {
      next.emails = [];
      next.coldOutreachSummary = '';
      next.emailStatus = 'not_connected';
    }
    petalDb.db
      .prepare('UPDATE morning_briefs SET data_json = ?, updated_at = ? WHERE user_id = ? AND date_key = ?')
      .run(JSON.stringify(next), now, userId, dateKey);

    res.json({ morningBrief: next });
  });

  app.post('/api/brief/refresh', requireAuth, async (req: AuthedRequest, res: Response) => {
    const userId = req.session!.userId;
    const body = (req.body ?? {}) as {
      dateKey?: string;
      timezone?: string;
      city?: string;
      country?: string;
      name?: string;
      sources?: string[];
      tasks?: Array<{
        id: string;
        title: string;
        priority: string;
        dueDate: string;
        completed: boolean;
      }>;
      contentCalendarSheetUrl?: string;
      contentCalendarRange?: string;
      monthlyGoalsSourceType?: string;
      monthlyGoalsSourceUrl?: string;
      monthlyGoalsSheetRange?: string;
    };

    const dateKey =
      typeof body.dateKey === 'string' && VALID_DATE_RE.test(body.dateKey)
        ? body.dateKey
        : new Date().toISOString().slice(0, 10);
    const timezone = typeof body.timezone === 'string' && body.timezone ? body.timezone : 'Asia/Jakarta';
    const city = typeof body.city === 'string' ? body.city : '';
    const country = typeof body.country === 'string' ? body.country : '';
    const userName = typeof body.name === 'string' ? body.name : req.session!.displayName;
    const tasks = Array.isArray(body.tasks) ? body.tasks.slice(0, 40) : [];

    const calToken = typeof req.headers['x-calendar-token'] === 'string' ? req.headers['x-calendar-token'].trim() : '';
    const gmailToken = typeof req.headers['x-gmail-token'] === 'string' ? req.headers['x-gmail-token'].trim() : '';
    const wsToken = typeof req.headers['x-workspace-token'] === 'string' ? req.headers['x-workspace-token'].trim() : '';

    const requestedSources = Array.isArray(body.sources) && body.sources.length > 0
      ? new Set(body.sources)
      : new Set(['weather', 'calendar', 'gmail', 'content', 'goals', 'priorities']);

    const existingRow = petalDb.db
      .prepare('SELECT data_json FROM morning_briefs WHERE user_id = ? AND date_key = ?')
      .get(userId, dateKey) as { data_json: string } | undefined;
    const existingBrief = existingRow
      ? parseJsonSafe<Record<string, unknown>>(existingRow.data_json, {})
      : null;

    const [weather, emailRes, calRes, contentRes, goalsRes] = await Promise.all([
      requestedSources.has('weather')
        ? fetchRealWeather(city, country, timezone, dateKey)
        : Promise.resolve(null),
      requestedSources.has('gmail') && gmailToken
        ? fetchGmailDigest(gmailToken)
        : Promise.resolve(null),
      requestedSources.has('calendar') && calToken
        ? fetchCalendarEvents(calToken, dateKey, timezone)
        : Promise.resolve(null),
      requestedSources.has('content') && wsToken && body.contentCalendarSheetUrl
        ? fetchContentCalendar(
            wsToken,
            body.contentCalendarSheetUrl,
            body.contentCalendarRange ?? '',
            dateKey
          )
        : Promise.resolve(null),
      requestedSources.has('goals') &&
      wsToken &&
      body.monthlyGoalsSourceType &&
      body.monthlyGoalsSourceType !== 'none'
        ? fetchMonthlyGoals(
            wsToken,
            body.monthlyGoalsSourceType,
            body.monthlyGoalsSourceUrl ?? '',
            body.monthlyGoalsSheetRange ?? ''
          )
        : Promise.resolve(null),
    ]);

    const mergedWeather =
      weather ??
      (existingBrief?.weather as WeatherResult | undefined) ??
      (await fetchRealWeather(city, country, timezone, dateKey));
    const mergedEmails = emailRes
      ? emailRes.emails
      : ((existingBrief?.emails as Array<{
          threadId: string;
          sender: string;
          subject: string;
          summary: string;
          actionTag: string;
          priority: string;
          sourceUrl: string;
        }>) ?? []);
    const mergedColdOutreach = emailRes
      ? emailRes.coldOutreachSummary
      : String(existingBrief?.coldOutreachSummary ?? '');
    const mergedEmailStatus = emailRes
      ? emailRes.status
      : ((existingBrief?.emailStatus as 'connected' | 'not_connected' | 'error') ?? 'not_connected');

    const mergedEvents = calRes
      ? calRes.events
      : ((existingBrief?.events as Array<{
          id: string;
          title: string;
          timeLabel: string;
          startIso: string;
          endIso: string;
          prepNote: string;
          htmlLink: string;
        }>) ?? []);
    const mergedCalendarStatus = calRes
      ? calRes.status
      : ((existingBrief?.calendarStatus as 'connected' | 'not_connected' | 'error') ?? 'not_connected');

    const mergedContentItems = contentRes
      ? contentRes.items
      : (existingBrief?.contentItems ?? []);
    const mergedContentStatus = contentRes
      ? contentRes.status
      : (existingBrief?.contentStatus ?? 'not_connected');
    const mergedContentSummary = contentRes
      ? contentRes.summary
      : String(existingBrief?.contentSummary ?? '');

    const mergedGoals = goalsRes ? goalsRes.goals : (existingBrief?.monthlyGoals ?? []);
    const mergedGoalsTitle = goalsRes ? goalsRes.title : String(existingBrief?.monthlyGoalsTitle ?? '');
    const mergedGoalsStatus = goalsRes
      ? goalsRes.status
      : (existingBrief?.monthlyGoalsStatus ?? 'not_connected');

    let suggestedPriorities = (existingBrief?.suggestedPriorities as Array<{
      id: string;
      title: string;
      priority: 'high' | 'medium' | 'low';
      source: string;
      reason: string;
    }>) ?? [];
    let dailyNote = String(existingBrief?.dailyNote ?? '');

    if (requestedSources.has('priorities') || !existingBrief) {
      const activeTasks = tasks.filter((t) => !t.completed);
      const hasInputs = activeTasks.length > 0 || mergedEmails.length > 0 || mergedEvents.length > 0;
      suggestedPriorities = [];

      if (ai && hasInputs) {
        try {
          const prompt = `You are preparing the morning brief for ${userName} on ${dateKey} (${timezone}).
Real active planner tasks: ${JSON.stringify(activeTasks.map((t) => ({ id: t.id, title: t.title, priority: t.priority, dueDate: t.dueDate })))}
Real emails needing action: ${JSON.stringify(mergedEmails.map((e) => ({ sender: e.sender, subject: e.subject, actionTag: e.actionTag, priority: e.priority, summary: e.summary })))}
Real calendar events today: ${JSON.stringify(mergedEvents.map((ev) => ({ time: ev.timeLabel, title: ev.title })))}
1) suggestedPriorities: Pick up to 6 concrete priorities strictly derived from the real tasks and urgent email actions above.
2) dailyNote: Write ONE short grounded encouragement (1-2 brief sentences, under 28 words).`;
          const gemRes = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: prompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  suggestedPriorities: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        title: { type: Type.STRING },
                        priority: { type: Type.STRING },
                        source: { type: Type.STRING },
                        reason: { type: Type.STRING },
                      },
                    },
                  },
                  dailyNote: { type: Type.STRING },
                },
              },
            },
          });
          const parsed = JSON.parse((gemRes.text ?? '{}').trim()) as {
            suggestedPriorities?: Array<{
              id?: string;
              title: string;
              priority: string;
              source: string;
              reason: string;
            }>;
            dailyNote?: string;
          };
          if (Array.isArray(parsed.suggestedPriorities)) {
            suggestedPriorities = parsed.suggestedPriorities.slice(0, 6).map((p, idx) => ({
              id: p.id || `sug_${idx + 1}`,
              title: (p.title || '').slice(0, 200),
              priority:
                p.priority === 'high' || p.priority === 'medium' || p.priority === 'low'
                  ? p.priority
                  : 'medium',
              source: (p.source || 'Planner').slice(0, 40),
              reason: (p.reason || '').slice(0, 140),
            }));
          }
          if (parsed.dailyNote) dailyNote = parsed.dailyNote.trim().slice(0, 400);
        } catch {
          // fallback below
        }
      }

      if (suggestedPriorities.length === 0 && hasInputs) {
        const fromEmails = mergedEmails.slice(0, 3).map((e, i) => ({
          id: `email_${i}`,
          title: `${e.actionTag}: ${e.subject}`,
          priority: (e.priority === 'high' ? 'high' : 'medium') as 'high' | 'medium' | 'low',
          source: 'Gmail',
          reason: `From ${e.sender}`,
        }));
        const fromTasks = activeTasks.slice(0, 6 - fromEmails.length).map((t) => ({
          id: t.id,
          title: t.title,
          priority: (t.priority === 'high' || t.priority === 'low' ? t.priority : 'medium') as
            | 'high'
            | 'medium'
            | 'low',
          source: 'Tasks',
          reason: t.dueDate ? `Due ${t.dueDate}` : 'Active task',
        }));
        suggestedPriorities = [...fromEmails, ...fromTasks].slice(0, 6);
      }

      if (!dailyNote) {
        dailyNote =
          activeTasks.length > 0
            ? 'Start with one clear piece of work before checking everything else; steady pacing carries further than rushing.'
            : 'A lighter slate leaves room to breathe—set two or three honest priorities and move at a calm pace.';
      }
    }

    const lastRefreshed: Record<string, string> = {
      ...((existingBrief?.lastRefreshed as Record<string, string> | undefined) ?? {}),
    };
    if (weather && !weather.error) lastRefreshed.weather = weather.fetchedAt;
    if (emailRes?.fetchedAt) lastRefreshed.gmail = emailRes.fetchedAt;
    if (calRes?.fetchedAt) lastRefreshed.calendar = calRes.fetchedAt;
    if (contentRes?.fetchedAt) lastRefreshed.content = contentRes.fetchedAt;
    if (goalsRes?.fetchedAt) lastRefreshed.goals = goalsRes.fetchedAt;

    const now = new Date().toISOString();
    const morningBrief = {
      uid: userId,
      dateKey,
      weather: mergedWeather,
      contentItems: mergedContentItems,
      contentStatus: mergedContentStatus,
      contentSummary: mergedContentSummary,
      emails: mergedEmails,
      coldOutreachSummary: mergedColdOutreach,
      emailStatus: mergedEmailStatus,
      events: mergedEvents,
      calendarStatus: mergedCalendarStatus,
      suggestedPriorities,
      dailyNote,
      monthlyGoals: mergedGoals,
      monthlyGoalsTitle: mergedGoalsTitle,
      monthlyGoalsStatus: mergedGoalsStatus,
      lastRefreshed,
      updatedAt: now,
    };

    petalDb.db
      .prepare(
        `INSERT INTO morning_briefs (user_id, date_key, data_json, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(user_id, date_key) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`
      )
      .run(userId, dateKey, JSON.stringify(morningBrief), now);

    res.json({
      ...morningBrief,
      errors: {
        gmail: emailRes?.error,
        calendar: calRes?.error,
        content: contentRes?.error,
        goals: goalsRes?.error,
      },
    });
  });

  // Google Tasks proxy routes (authenticated app session + optional X-Workspace-Token)
  function extractWorkspaceOAuthToken(req: Request): string | null {
    const xws = typeof req.headers['x-workspace-token'] === 'string' ? req.headers['x-workspace-token'].trim() : '';
    if (xws) return xws;
    const bearer = extractBearerToken(req);
    if (bearer && !petalDb.validateSession(bearer)) return bearer;
    return null;
  }

  app.get('/api/google-tasks/lists', requireAuth, async (req: AuthedRequest, res: Response) => {
    const token = extractWorkspaceOAuthToken(req);
    if (!token) {
      res.status(401).json({ error: 'Workspace token missing' });
      return;
    }
    try {
      const gRes = await fetch('https://tasks.googleapis.com/tasks/v1/users/@me/lists', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await gRes.json();
      res.status(gRes.status).json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to fetch lists' });
    }
  });

  app.get('/api/google-tasks/tasks', requireAuth, async (req: AuthedRequest, res: Response) => {
    const token = extractWorkspaceOAuthToken(req);
    if (!token) {
      res.status(401).json({ error: 'Workspace token missing' });
      return;
    }
    const listId = typeof req.query.listId === 'string' && req.query.listId ? req.query.listId : '@default';
    if (listId !== '@default' && !VALID_ID_RE.test(listId)) {
      res.status(400).json({ error: 'Invalid task list ID' });
      return;
    }
    try {
      const gRes = await fetch(
        `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks?showCompleted=true&maxResults=100`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await gRes.json();
      res.status(gRes.status).json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to fetch tasks' });
    }
  });

  app.post('/api/google-tasks/sync-complete', requireAuth, async (req: AuthedRequest, res: Response) => {
    const token = extractWorkspaceOAuthToken(req);
    if (!token) {
      res.status(401).json({ error: 'Workspace token missing' });
      return;
    }
    const { listId, taskId, completed } = (req.body ?? {}) as {
      listId?: string;
      taskId?: string;
      completed?: boolean;
    };
    const safeListId = listId && listId !== '@default' ? listId : '@default';
    if ((safeListId !== '@default' && !VALID_ID_RE.test(safeListId)) || !taskId || !VALID_ID_RE.test(taskId)) {
      res.status(400).json({ error: 'Invalid listId or taskId' });
      return;
    }
    try {
      const gRes = await fetch(
        `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(safeListId)}/tasks/${encodeURIComponent(taskId)}`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: completed ? 'completed' : 'needsAction' }),
        }
      );
      const data = await gRes.json();
      if (!gRes.ok) {
        res.status(gRes.status).json(data);
        return;
      }
      res.json({ synced: true, task: data });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update Google Task' });
    }
  });

  app.post('/api/google-tasks/create', requireAuth, async (req: AuthedRequest, res: Response) => {
    const token = extractWorkspaceOAuthToken(req);
    if (!token) {
      res.status(401).json({ error: 'Workspace token missing' });
      return;
    }
    const { listId, title, dueDate, notes } = (req.body ?? {}) as {
      listId?: string;
      title?: string;
      dueDate?: string;
      notes?: string;
    };
    const safeListId = listId && listId !== '@default' ? listId : '@default';
    if ((safeListId !== '@default' && !VALID_ID_RE.test(safeListId)) || !title || typeof title !== 'string') {
      res.status(400).json({ error: 'Invalid task payload' });
      return;
    }
    try {
      const payload: Record<string, string> = { title: title.slice(0, 240) };
      if (dueDate && VALID_DATE_RE.test(dueDate)) payload.due = `${dueDate}T00:00:00.000Z`;
      if (notes && typeof notes === 'string') payload.notes = notes.slice(0, 1000);
      const gRes = await fetch(
        `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(safeListId)}/tasks`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const data = await gRes.json();
      res.status(gRes.status).json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create Google Task' });
    }
  });

  // Grounded AI client report summary drafting (Owner-only)
  app.post('/api/reports/draft', requireOwner, async (req: AuthedRequest, res: Response) => {
    const body = (req.body ?? {}) as {
      projectName?: unknown;
      clientName?: unknown;
      dateFrom?: unknown;
      dateTo?: unknown;
      completedWork?: unknown;
      currentTasksAndBlockers?: unknown;
      deliverableSummary?: unknown;
      upcomingMilestones?: unknown;
      nextSteps?: unknown;
    };

    const projectName = typeof body.projectName === 'string' ? body.projectName.trim().slice(0, 160) : '';
    const clientName = typeof body.clientName === 'string' ? body.clientName.trim().slice(0, 120) : '';
    const dateFrom = typeof body.dateFrom === 'string' && VALID_DATE_RE.test(body.dateFrom) ? body.dateFrom : '';
    const dateTo = typeof body.dateTo === 'string' && VALID_DATE_RE.test(body.dateTo) ? body.dateTo : '';

    if (!projectName || !dateFrom || !dateTo) {
      res.status(400).json({ error: 'Project name and valid date range (YYYY-MM-DD) are required.' });
      return;
    }

    const toStringList = (val: unknown, max: number): string[] =>
      Array.isArray(val)
        ? val
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .map((item) => item.trim().slice(0, 240))
            .slice(0, max)
        : [];

    const completedWork = toStringList(body.completedWork, 40);
    const currentTasksAndBlockers = toStringList(body.currentTasksAndBlockers, 40);
    const deliverableSummary = toStringList(body.deliverableSummary, 30);
    const upcomingMilestones = toStringList(body.upcomingMilestones, 30);
    const nextSteps = typeof body.nextSteps === 'string' ? body.nextSteps.trim().slice(0, 1200) : '';

    if (!ai) {
      res.status(503).json({
        error: 'AI drafting is currently unavailable. You can still write and edit this report manually.',
      });
      return;
    }

    try {
      const prompt = `Draft a clear, calm, client-appropriate executive summary (2-4 concise sentences, under 110 words) for a project progress report.
STRICT GROUNDING RULES:
- Base EVERY statement strictly on the recorded project data below.
- NEVER invent metrics, percentages, client quotes, feedback, or unrecorded outcomes.
- Plain prose only (no markdown headings, no bullet lists, no hype).

Project: ${projectName}${clientName ? ` (Client: ${clientName})` : ''}
Period: ${dateFrom} to ${dateTo}
Recorded completed work: ${JSON.stringify(completedWork)}
Current tasks & blockers: ${JSON.stringify(currentTasksAndBlockers)}
Deliverables & approval statuses: ${JSON.stringify(deliverableSummary)}
Upcoming milestones & meetings: ${JSON.stringify(upcomingMilestones)}
Planned next steps: ${JSON.stringify(nextSteps)}`;

      const gemRes = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
      });

      const summary = (gemRes.text ?? '').trim().slice(0, 2500);
      if (!summary) {
        res.status(502).json({
          error: 'Could not generate a summary right now. Please write or edit the report manually.',
        });
        return;
      }

      res.json({ summary });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? `AI draft failed: ${err.message}. Manual editing remains available.`
            : 'AI draft failed. Manual editing remains available.',
      });
    }
  });

  // Vite dev middleware or static production files
  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
