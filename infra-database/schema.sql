-- ============================================================
-- Marketing AutoPilot Dashboard — database schema
--
-- Target: SQLite (development) / PostgreSQL-compatible.
--
-- The dashboard currently persists its queue to browser localStorage.
-- This schema is the server-side shape that replaces it once the
-- backend takes ownership of scheduling.
--
-- Apply with:
--     sqlite3 infra-database/autopilot.db < infra-database/schema.sql
-- ============================================================

PRAGMA foreign_keys = ON;

-- ------------------------------------------------------------
-- Social accounts the team publishes to
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS accounts (
    id            INTEGER PRIMARY KEY,
    platform      TEXT    NOT NULL CHECK (platform IN ('facebook', 'tiktok')),
    handle        TEXT    NOT NULL,
    display_name  TEXT    NOT NULL,
    access_token  TEXT,                       -- store encrypted at rest
    token_expires TEXT,
    created_at    TEXT    NOT NULL DEFAULT (datetime('now')),

    UNIQUE (platform, handle)
);

-- ------------------------------------------------------------
-- Scheduled / published posts  (mirrors the dashboard queue)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS posts (
    id            TEXT    PRIMARY KEY,        -- matches the client-side uid
    name          TEXT    NOT NULL,
    caption       TEXT    NOT NULL DEFAULT '',
    platform      TEXT    NOT NULL CHECK (platform IN ('facebook', 'tiktok', 'both')),
    scheduled_at  TEXT    NOT NULL,           -- ISO-8601 UTC
    status        TEXT    NOT NULL DEFAULT 'scheduled'
                          CHECK (status IN ('scheduled', 'pending', 'posted', 'failed')),
    published_at  TEXT,
    error_message TEXT,
    created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
    updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_posts_due
    ON posts (status, scheduled_at);

-- ------------------------------------------------------------
-- Media attached to a post (1 post -> many files)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS post_media (
    id         INTEGER PRIMARY KEY,
    post_id    TEXT    NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
    kind       TEXT    NOT NULL CHECK (kind IN ('image', 'video')),
    file_path  TEXT    NOT NULL,              -- object-storage key or local path
    thumbnail  TEXT,                          -- small JPEG data URL for the table
    position   INTEGER NOT NULL DEFAULT 0,    -- 0 = cover

    UNIQUE (post_id, position)
);

-- ------------------------------------------------------------
-- Hashtags, normalised so we can report on what performs
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS hashtags (
    id    INTEGER PRIMARY KEY,
    tag   TEXT    NOT NULL UNIQUE COLLATE NOCASE
);

CREATE TABLE IF NOT EXISTS post_hashtags (
    post_id    TEXT    NOT NULL REFERENCES posts (id)    ON DELETE CASCADE,
    hashtag_id INTEGER NOT NULL REFERENCES hashtags (id) ON DELETE CASCADE,

    PRIMARY KEY (post_id, hashtag_id)
);

-- ------------------------------------------------------------
-- Audit trail — who scheduled what, and what the platform said
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS publish_log (
    id          INTEGER PRIMARY KEY,
    post_id     TEXT    NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
    platform    TEXT    NOT NULL,
    attempted_at TEXT   NOT NULL DEFAULT (datetime('now')),
    succeeded   INTEGER NOT NULL DEFAULT 0,   -- 0 / 1
    response    TEXT                          -- raw API response, for debugging
);

CREATE INDEX IF NOT EXISTS idx_publish_log_post
    ON publish_log (post_id, attempted_at);
