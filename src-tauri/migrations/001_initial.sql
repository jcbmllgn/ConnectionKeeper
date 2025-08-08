-- Initial schema for ConnectionKeeper metrics storage
CREATE TABLE metrics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp INTEGER NOT NULL,           -- Unix timestamp for fast filtering
    metric_type TEXT NOT NULL,           -- 'ping' or 'speed'
    ping_ms REAL,
    download_mbps REAL,
    upload_mbps REAL,
    packet_loss REAL,
    is_online BOOLEAN NOT NULL DEFAULT 1,
    created_at INTEGER DEFAULT (strftime('%s','now'))
);

-- Composite index for time-based queries (most common pattern)
CREATE INDEX idx_timestamp_type ON metrics(timestamp, metric_type);
CREATE INDEX idx_created_at ON metrics(created_at);