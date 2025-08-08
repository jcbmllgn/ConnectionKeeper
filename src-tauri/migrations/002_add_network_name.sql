-- Add network name tracking to metrics table
ALTER TABLE metrics ADD COLUMN network_name TEXT;

-- Add index for network-based queries
CREATE INDEX idx_network_timestamp ON metrics(network_name, timestamp);