CREATE TABLE joining_requests (
  id TEXT PRIMARY KEY CHECK (length(id) = 64),
  business TEXT NOT NULL,
  location TEXT NOT NULL,
  product_types TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  message TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('he', 'en')),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacting', 'pilot', 'approved', 'products', 'declined', 'withdrawn')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  delivery TEXT NOT NULL DEFAULT 'pending' CHECK (delivery IN ('pending', 'accepted', 'failed', 'unknown')),
  catalog_product_ids TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX joining_requests_date ON joining_requests(created_at DESC, id DESC);
CREATE INDEX joining_requests_status ON joining_requests(status, created_at DESC, id DESC);

CREATE TABLE joining_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id TEXT NOT NULL REFERENCES joining_requests(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX joining_events_request ON joining_events(request_id, id DESC);
