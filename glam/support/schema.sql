CREATE TABLE IF NOT EXISTS support_requests (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  submission TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  kind TEXT NOT NULL,
  topic TEXT NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'queued',
  reply TEXT,
  proposal TEXT,
  revision INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  UNIQUE (actor, submission)
);
CREATE INDEX IF NOT EXISTS support_requests_actor ON support_requests(actor, created DESC, id DESC);
CREATE INDEX IF NOT EXISTS support_requests_order ON support_requests(created DESC, id DESC);

CREATE TABLE IF NOT EXISTS support_screenshots (
  request_id TEXT PRIMARY KEY REFERENCES support_requests(id),
  mime TEXT NOT NULL,
  encoded TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS support_jobs (
  request_id TEXT PRIMARY KEY REFERENCES support_requests(id),
  state TEXT NOT NULL DEFAULT 'queued',
  attempts INTEGER NOT NULL DEFAULT 0,
  due INTEGER NOT NULL,
  lease TEXT,
  lease_until INTEGER
);
CREATE INDEX IF NOT EXISTS support_jobs_due ON support_jobs(state, due);

CREATE TABLE IF NOT EXISTS support_events (
  event_id TEXT PRIMARY KEY,
  request_id TEXT REFERENCES support_requests(id),
  kind TEXT NOT NULL,
  detail TEXT,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS support_events_case ON support_events(request_id, created DESC);

CREATE TABLE IF NOT EXISTS support_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  paused INTEGER NOT NULL DEFAULT 0,
  daily_micros INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO support_settings(id) VALUES(1);

CREATE TABLE IF NOT EXISTS support_charges (
  request_id TEXT PRIMARY KEY REFERENCES support_requests(id),
  day TEXT NOT NULL,
  held_micros INTEGER NOT NULL,
  state TEXT NOT NULL,
  input_tokens INTEGER,
  output_tokens INTEGER
);
CREATE INDEX IF NOT EXISTS support_charges_day ON support_charges(day);

CREATE TABLE IF NOT EXISTS support_releases (
  request_id TEXT PRIMARY KEY REFERENCES support_requests(id),
  base_sha TEXT NOT NULL,
  previous_id TEXT NOT NULL,
  phase TEXT NOT NULL,
  pull INTEGER,
  head_sha TEXT,
  merge_sha TEXT,
  deployment_id TEXT,
  lease_until INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS support_rollbacks (
  request_id TEXT PRIMARY KEY REFERENCES support_releases(request_id),
  current_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  state TEXT NOT NULL,
  lease_until INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL
);
