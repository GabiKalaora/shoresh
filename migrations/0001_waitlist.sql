PRAGMA foreign_keys = ON;

CREATE TABLE waitlist_interests (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('customer', 'producer')),
  email TEXT NOT NULL CHECK (length(email) <= 254),
  area TEXT NOT NULL CHECK (length(area) BETWEEN 1 AND 120),
  box_id TEXT NOT NULL,
  business_name TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL CHECK (language IN ('he', 'en')),
  utm_source TEXT NOT NULL DEFAULT '' CHECK (length(utm_source) <= 120),
  utm_medium TEXT NOT NULL DEFAULT '' CHECK (length(utm_medium) <= 120),
  utm_campaign TEXT NOT NULL DEFAULT '' CHECK (length(utm_campaign) <= 120),
  utm_content TEXT NOT NULL DEFAULT '' CHECK (length(utm_content) <= 120),
  utm_term TEXT NOT NULL DEFAULT '' CHECK (length(utm_term) <= 120),
  consent_at INTEGER NOT NULL,
  privacy_version TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'confirmed', 'unsubscribed')),
  created_at INTEGER NOT NULL,
  confirmed_at INTEGER,
  unsubscribed_at INTEGER,
  UNIQUE (kind, email, box_id),
  CHECK (kind != 'producer' OR (box_id = 'any' AND length(business_name) BETWEEN 1 AND 120)),
  CHECK (length(business_name) <= 120 AND length(note) <= 1000)
);

CREATE TABLE waitlist_tokens (
  token_hash TEXT PRIMARY KEY,
  interest_id TEXT NOT NULL REFERENCES waitlist_interests(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('confirm', 'unsubscribe')),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX waitlist_tokens_interest ON waitlist_tokens(interest_id);
CREATE INDEX waitlist_tokens_expiry ON waitlist_tokens(expires_at);
CREATE INDEX waitlist_interests_retention ON waitlist_interests(state, created_at);

CREATE TABLE waitlist_rate_limits (
  key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL CHECK (attempts > 0),
  expires_at INTEGER NOT NULL
);
CREATE INDEX waitlist_rate_limits_expiry ON waitlist_rate_limits(expires_at);
