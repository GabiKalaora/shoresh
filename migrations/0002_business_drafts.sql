CREATE TABLE businesses (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL UNIQUE REFERENCES joining_requests(id) ON DELETE CASCADE,
  profile TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  published_snapshot TEXT,
  published_commit TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE business_drafts (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  product TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  rights_confirmed INTEGER NOT NULL CHECK (rights_confirmed IN (0, 1)),
  publication_state TEXT NOT NULL DEFAULT 'draft' CHECK (publication_state IN ('draft', 'publishing', 'published', 'uncertain')),
  published_version INTEGER,
  published_snapshot TEXT,
  published_commit TEXT,
  frozen_payload TEXT,
  attempt_base_commit TEXT,
  attempt_commit TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX business_drafts_business ON business_drafts(business_id, created_at DESC, id DESC);
CREATE UNIQUE INDEX business_one_publication ON business_drafts(business_id)
  WHERE publication_state IN ('publishing', 'uncertain');

-- An installed migration protects in-flight publications even across concurrent request handlers.
CREATE TRIGGER joining_publication_update BEFORE UPDATE OF status ON joining_requests
WHEN NEW.status NOT IN ('approved', 'products') AND EXISTS (
  SELECT 1 FROM businesses b JOIN business_drafts d ON d.business_id = b.id
  WHERE b.request_id = OLD.id AND d.publication_state IN ('publishing', 'uncertain')
)
BEGIN SELECT RAISE(ABORT, 'publication_pending'); END;

CREATE TRIGGER joining_publication_delete BEFORE DELETE ON joining_requests
WHEN EXISTS (
  SELECT 1 FROM businesses b JOIN business_drafts d ON d.business_id = b.id
  WHERE b.request_id = OLD.id AND d.publication_state IN ('publishing', 'uncertain')
)
BEGIN SELECT RAISE(ABORT, 'publication_pending'); END;

CREATE TRIGGER business_publication_edit BEFORE UPDATE OF profile, version ON businesses
WHEN EXISTS (SELECT 1 FROM business_drafts WHERE business_id = OLD.id AND publication_state IN ('publishing', 'uncertain'))
BEGIN SELECT RAISE(ABORT, 'publication_pending'); END;

CREATE TRIGGER draft_publication_edit BEFORE UPDATE OF product, rights_confirmed, version ON business_drafts
WHEN OLD.publication_state IN ('publishing', 'uncertain')
BEGIN SELECT RAISE(ABORT, 'publication_pending'); END;
