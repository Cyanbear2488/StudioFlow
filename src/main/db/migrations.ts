export interface Migration {
  version: number
  name: string
  sql: string
}

/** Migrations append-only : ne jamais modifier une migration publiée. */
export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'schéma initial',
    sql: `
CREATE TABLE channels (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  language TEXT NOT NULL,
  timezone TEXT NOT NULL,
  settings TEXT NOT NULL DEFAULT '{}',
  automation_enabled INTEGER NOT NULL DEFAULT 0 CHECK (automation_enabled IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE skills (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  revision TEXT,
  digest TEXT NOT NULL,
  manifest TEXT NOT NULL DEFAULT '{}',
  approval_state TEXT NOT NULL DEFAULT 'inspected',
  created_at TEXT NOT NULL
);
CREATE TABLE ideas (
  id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  topic TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL
);
CREATE INDEX ideas_channel ON ideas(channel_id, created_at);
CREATE INDEX ideas_fingerprint ON ideas(channel_id, fingerprint);
CREATE TABLE videos (
  id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  idea_id TEXT REFERENCES ideas(id) ON DELETE SET NULL,
  version INTEGER NOT NULL DEFAULT 1,
  parent_id TEXT REFERENCES videos(id) ON DELETE SET NULL,
  settings_snapshot TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE TABLE jobs (
  id TEXT PRIMARY KEY,
  video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  step TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('queued','running','waiting_user','waiting_quota','paused','failed','completed','cancelled')),
  attempt INTEGER NOT NULL DEFAULT 0,
  lease_until TEXT,
  next_run TEXT,
  unique_key TEXT NOT NULL UNIQUE,
  detail TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);
CREATE INDEX jobs_state ON jobs(state, next_run);
CREATE TABLE artifacts (
  id TEXT PRIMARY KEY,
  video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  step TEXT NOT NULL,
  path TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  inputs_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX artifacts_inputs ON artifacts(step, inputs_hash);
CREATE TABLE approvals (
  id TEXT PRIMARY KEY,
  video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  step TEXT NOT NULL,
  artifact_hash TEXT NOT NULL,
  decision TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE publications (
  id TEXT PRIMARY KEY,
  video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  account_ref TEXT NOT NULL,
  scheduled_at TEXT,
  remote_id TEXT,
  state TEXT NOT NULL,
  unique_key TEXT NOT NULL UNIQUE
);
CREATE TABLE metrics (
  publication_id TEXT NOT NULL REFERENCES publications(id) ON DELETE CASCADE,
  measured_at TEXT NOT NULL,
  source TEXT NOT NULL,
  values_json TEXT NOT NULL
);
CREATE TABLE usage_events (
  job_id TEXT REFERENCES jobs(id) ON DELETE SET NULL,
  provider TEXT NOT NULL,
  units REAL NOT NULL,
  cost REAL,
  currency TEXT,
  recorded_at TEXT NOT NULL
);
`
  },
  {
    version: 2,
    name: 'vidéos versionnées',
    sql: `
ALTER TABLE videos ADD COLUMN title TEXT NOT NULL DEFAULT '';
ALTER TABLE videos ADD COLUMN status TEXT NOT NULL DEFAULT 'draft';
ALTER TABLE videos ADD COLUMN script TEXT NOT NULL DEFAULT '[]';
ALTER TABLE videos ADD COLUMN change_note TEXT NOT NULL DEFAULT '';
ALTER TABLE videos ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';
CREATE INDEX videos_channel ON videos(channel_id, created_at);
CREATE INDEX jobs_video ON jobs(video_id);
`
  },
  {
    version: 3,
    name: 'autopilot de production',
    sql: `
CREATE TABLE autopilot (
  channel_id TEXT PRIMARY KEY REFERENCES channels(id) ON DELETE CASCADE,
  settings TEXT NOT NULL DEFAULT '{}',
  checked_until TEXT,
  updated_at TEXT NOT NULL
);
CREATE TABLE autopilot_runs (
  id TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  unique_key TEXT NOT NULL UNIQUE,
  slot_local TEXT NOT NULL,
  slot_at TEXT NOT NULL,
  state TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TEXT,
  idea_id TEXT REFERENCES ideas(id) ON DELETE SET NULL,
  video_id TEXT REFERENCES videos(id) ON DELETE SET NULL,
  characters INTEGER NOT NULL DEFAULT 0,
  message TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX autopilot_runs_channel ON autopilot_runs(channel_id, slot_at);
CREATE INDEX autopilot_runs_state ON autopilot_runs(state, next_attempt_at);
`
  }
]

export const LATEST_VERSION = MIGRATIONS.at(-1)?.version ?? 0
