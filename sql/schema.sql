CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  external_user_id TEXT NOT NULL UNIQUE,
  username TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS halo_uploads (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload_timestamp TIMESTAMPTZ,
  script_version TEXT NOT NULL,
  processed_logs_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  debts_data_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  rewards_data_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  redemption_history_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  panel_state_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  api_key_present BOOLEAN NOT NULL DEFAULT FALSE,
  payload_size INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT 'tampermonkey'
);

CREATE INDEX IF NOT EXISTS idx_halo_uploads_user_time ON halo_uploads(user_id, uploaded_at DESC);
CREATE INDEX IF NOT EXISTS idx_halo_uploads_source ON halo_uploads(source);
