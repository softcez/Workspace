import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface DbUserRow {
  id: string;
  username: string;
  role: 'owner' | 'client';
  client_id: string | null;
  display_name: string;
  active: number;
  password_hash: string;
  password_salt: string;
  google_uid: string | null;
  google_email: string | null;
  must_change_password: number;
  created_at: string;
  updated_at: string;
}

export interface SessionContext {
  sessionTokenHash: string;
  userId: string;
  username: string;
  role: 'owner' | 'client';
  clientId: string | null;
  displayName: string;
  active: boolean;
  googleEmail: string | null;
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidUsername(username: string): boolean {
  return /^[a-z0-9][a-z0-9._-]{2,39}$/.test(username);
}

export function hashPassword(password: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return { hash: derived.toString('hex'), salt };
}

export function verifyPassword(password: string, storedHash: string, storedSalt: string): boolean {
  if (!password || !storedHash || !storedSalt) return false;
  try {
    const derived = crypto.scryptSync(password, storedSalt, 64, { N: 16384, r: 8, p: 1 });
    const expected = Buffer.from(storedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

export function makeDbId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

export class PetalDatabase {
  public readonly db: DatabaseSync;
  public readonly setupCodeFilePath: string;

  constructor(privateStorageRoot: string) {
    fs.mkdirSync(privateStorageRoot, { recursive: true });
    const dbPath = path.resolve(privateStorageRoot, 'petal.db');
    this.setupCodeFilePath = path.resolve(privateStorageRoot, '.owner-setup-code');
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        role TEXT NOT NULL CHECK(role IN ('owner', 'client')),
        client_id TEXT,
        display_name TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        google_uid TEXT,
        google_email TEXT,
        must_change_password INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_uid
        ON users(google_uid) WHERE google_uid IS NOT NULL;

      CREATE INDEX IF NOT EXISTS idx_users_client_id
        ON users(client_id);

      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        revoked_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

      CREATE TABLE IF NOT EXISTS profiles (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        data_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS planner_tasks (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_planner_tasks_user ON planner_tasks(user_id);

      CREATE TABLE IF NOT EXISTS routines (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        sort_order INTEGER NOT NULL DEFAULT 0,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_routines_user ON routines(user_id, sort_order);

      CREATE TABLE IF NOT EXISTS daily_logs (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        date_key TEXT NOT NULL,
        data_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (user_id, date_key)
      );

      CREATE TABLE IF NOT EXISTS morning_briefs (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        date_key TEXT NOT NULL,
        data_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (user_id, date_key)
      );

      CREATE TABLE IF NOT EXISTS reminders (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_reminders_user ON reminders(user_id);

      CREATE TABLE IF NOT EXISTS brain_notes (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_brain_notes_user ON brain_notes(user_id);

      CREATE TABLE IF NOT EXISTS focus_timers (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        data_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS gardens (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        data_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS reward_history (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        date_key TEXT NOT NULL,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_reward_history_user ON reward_history(user_id, created_at);

      CREATE TABLE IF NOT EXISTS clients (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS client_workspaces (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        client_id TEXT NOT NULL UNIQUE,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        client_id TEXT NOT NULL,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_projects_client ON projects(client_id);

      CREATE TABLE IF NOT EXISTS project_tasks (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        client_id TEXT NOT NULL,
        project_id TEXT NOT NULL,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_project_tasks_client ON project_tasks(client_id);

      CREATE TABLE IF NOT EXISTS project_deliverables (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        client_id TEXT NOT NULL,
        project_id TEXT NOT NULL,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_project_deliverables_client ON project_deliverables(client_id);

      CREATE TABLE IF NOT EXISTS project_updates (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        client_id TEXT NOT NULL,
        project_id TEXT NOT NULL,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_project_updates_client ON project_updates(client_id);

      CREATE TABLE IF NOT EXISTS project_meetings (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        client_id TEXT NOT NULL,
        project_id TEXT NOT NULL,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_project_meetings_client ON project_meetings(client_id);

      CREATE TABLE IF NOT EXISTS project_reports (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        client_id TEXT NOT NULL,
        project_id TEXT NOT NULL,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_project_reports_client ON project_reports(client_id);

      CREATE TABLE IF NOT EXISTS onboarding_docs (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        client_id TEXT NOT NULL,
        sort_order INTEGER NOT NULL DEFAULT 0,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_onboarding_docs_client ON onboarding_docs(client_id, sort_order);

      CREATE TABLE IF NOT EXISTS client_invoices (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        client_id TEXT NOT NULL,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_client_invoices_client ON client_invoices(client_id);
    `);
  }

  public isOwnerInitialized(): boolean {
    const row = this.db
      .prepare("SELECT id FROM users WHERE role = 'owner' LIMIT 1")
      .get() as { id: string } | undefined;
    return Boolean(row);
  }

  public getOwnerUser(): DbUserRow | null {
    const row = this.db
      .prepare("SELECT * FROM users WHERE role = 'owner' LIMIT 1")
      .get() as DbUserRow | undefined;
    return row ?? null;
  }

  public ensureOwnerSetupToken(): string | null {
    if (this.isOwnerInitialized()) {
      this.clearOwnerSetupToken();
      return null;
    }

    const existingHashRow = this.db
      .prepare("SELECT value FROM app_meta WHERE key = 'owner_setup_token_hash'")
      .get() as { value: string } | undefined;

    if (existingHashRow && fs.existsSync(this.setupCodeFilePath)) {
      const code = fs.readFileSync(this.setupCodeFilePath, 'utf8').trim();
      if (code && timingSafeEqualStr(sha256Hex(code), existingHashRow.value)) {
        return code;
      }
    }

    const code = crypto.randomBytes(12).toString('base64url');
    const hash = sha256Hex(code);
    this.db
      .prepare(
        "INSERT INTO app_meta (key, value) VALUES ('owner_setup_token_hash', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      )
      .run(hash);

    fs.writeFileSync(this.setupCodeFilePath, `${code}\n`, { mode: 0o600 });
    return code;
  }

  public verifyOwnerSetupCode(candidate: string): boolean {
    const row = this.db
      .prepare("SELECT value FROM app_meta WHERE key = 'owner_setup_token_hash'")
      .get() as { value: string } | undefined;
    if (!row || !candidate.trim()) return false;
    return timingSafeEqualStr(sha256Hex(candidate.trim()), row.value);
  }

  public clearOwnerSetupToken(): void {
    this.db.prepare("DELETE FROM app_meta WHERE key = 'owner_setup_token_hash'").run();
    try {
      if (fs.existsSync(this.setupCodeFilePath)) {
        fs.unlinkSync(this.setupCodeFilePath);
      }
    } catch {
      // ignore cleanup error
    }
  }

  public getUserById(userId: string): DbUserRow | null {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as
      | DbUserRow
      | undefined;
    return row ?? null;
  }

  public getUserByUsername(username: string): DbUserRow | null {
    const clean = normalizeUsername(username);
    const row = this.db.prepare('SELECT * FROM users WHERE username = ?').get(clean) as
      | DbUserRow
      | undefined;
    return row ?? null;
  }

  public getUserByGoogleUid(googleUid: string): DbUserRow | null {
    const row = this.db.prepare('SELECT * FROM users WHERE google_uid = ?').get(googleUid) as
      | DbUserRow
      | undefined;
    return row ?? null;
  }

  public getUserByGoogleEmail(googleEmail: string): DbUserRow | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE LOWER(google_email) = ? LIMIT 1')
      .get(googleEmail.trim().toLowerCase()) as DbUserRow | undefined;
    return row ?? null;
  }

  public createSession(userId: string, ttlDays: number = 7): string {
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = sha256Hex(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000);
    this.db
      .prepare(
        'INSERT INTO sessions (token_hash, user_id, created_at, expires_at, revoked_at) VALUES (?, ?, ?, ?, NULL)'
      )
      .run(tokenHash, userId, now.toISOString(), expiresAt.toISOString());
    return rawToken;
  }

  public validateSession(rawToken: string): SessionContext | null {
    if (!rawToken || rawToken.length > 512) return null;
    const tokenHash = sha256Hex(rawToken);
    const row = this.db
      .prepare(
        `SELECT s.token_hash, s.expires_at, s.revoked_at,
                u.id AS user_id, u.username, u.role, u.client_id, u.display_name, u.active, u.google_email
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      )
      .get(tokenHash) as
      | {
          token_hash: string;
          expires_at: string;
          revoked_at: string | null;
          user_id: string;
          username: string;
          role: 'owner' | 'client';
          client_id: string | null;
          display_name: string;
          active: number;
          google_email: string | null;
        }
      | undefined;

    if (!row) return null;
    if (row.revoked_at) return null;
    if (row.active !== 1) return null;
    if (Date.parse(row.expires_at) <= Date.now()) return null;

    return {
      sessionTokenHash: row.token_hash,
      userId: row.user_id,
      username: row.username,
      role: row.role,
      clientId: row.client_id,
      displayName: row.display_name,
      active: row.active === 1,
      googleEmail: row.google_email,
    };
  }

  public revokeSessionByHash(tokenHash: string): void {
    this.db
      .prepare('UPDATE sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL')
      .run(new Date().toISOString(), tokenHash);
  }

  public revokeAllSessionsForUser(userId: string): void {
    this.db
      .prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
      .run(new Date().toISOString(), userId);
  }

  public revokeSessionsForClient(clientId: string): void {
    this.db
      .prepare(
        `UPDATE sessions SET revoked_at = ?
         WHERE revoked_at IS NULL AND user_id IN (SELECT id FROM users WHERE client_id = ?)`
      )
      .run(new Date().toISOString(), clientId);
  }

  public runTransaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }
}
