require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const { Pool } = require('pg');

const app = express();
app.use(helmet());
app.use(express.json({ limit: '2mb' }));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && process.env.DATABASE_URL.includes('railway.app') ? { rejectUnauthorized: false } : false
});

const tokenSet = new Set(
  (process.env.AUTH_TOKENS || '')
    .split(',')
    .map(t => t.trim())
    .filter(Boolean)
);

const requireAuth = (req, res, next) => {
  const auth = req.headers.authorization || '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match) return res.status(401).json({ error: 'Missing bearer token' });
  if (!tokenSet.has(match[1])) return res.status(403).json({ error: 'Invalid token' });
  next();
};

app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', time: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ status: 'db_error', message: err.message });
  }
});

app.post('/api/register', requireAuth, async (req, res) => {
  const { external_user_id, username } = req.body || {};
  if (!external_user_id) return res.status(400).json({ error: 'external_user_id is required' });

  const result = await pool.query(
    `INSERT INTO users (external_user_id, username)
     VALUES ($1, $2)
     ON CONFLICT (external_user_id)
     DO UPDATE SET username = COALESCE(EXCLUDED.username, users.username)
     RETURNING id, external_user_id, username, created_at`,
    [String(external_user_id), username ? String(username) : null]
  );
  return res.json({ user: result.rows[0] });
});

app.post('/api/upload', requireAuth, async (req, res) => {
  const payload = req.body || {};
  const {
    external_user_id,
    username,
    script_version,
    payload_timestamp,
    processed_logs,
    debts_data,
    rewards_data,
    redemption_history,
    panel_state,
    api_key_present,
    source
  } = payload;

  if (!external_user_id) return res.status(400).json({ error: 'external_user_id is required' });
  if (!script_version) return res.status(400).json({ error: 'script_version is required' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const userResult = await client.query(
      `INSERT INTO users (external_user_id, username)
       VALUES ($1, $2)
       ON CONFLICT (external_user_id)
       DO UPDATE SET username = COALESCE(EXCLUDED.username, users.username)
       RETURNING id`,
      [String(external_user_id), username ? String(username) : null]
    );

    const payloadSize = Buffer.byteLength(JSON.stringify(payload), 'utf8');

    const uploadResult = await client.query(
      `INSERT INTO halo_uploads (
        user_id, uploaded_at, payload_timestamp, script_version,
        processed_logs_json, debts_data_json, rewards_data_json,
        redemption_history_json, panel_state_json, api_key_present,
        payload_size, source
      ) VALUES (
        $1, NOW(), $2, $3,
        $4::jsonb, $5::jsonb, $6::jsonb,
        $7::jsonb, $8::jsonb, $9,
        $10, $11
      ) RETURNING id, uploaded_at`,
      [
        userResult.rows[0].id,
        payload_timestamp || null,
        String(script_version),
        JSON.stringify(processed_logs || {}),
        JSON.stringify(debts_data || {}),
        JSON.stringify(rewards_data || {}),
        JSON.stringify(redemption_history || []),
        JSON.stringify(panel_state || {}),
        Boolean(api_key_present),
        payloadSize,
        source || 'tampermonkey'
      ]
    );

    await client.query('COMMIT');

    res.json({ ok: true, upload_id: uploadResult.rows[0].id, uploaded_at: uploadResult.rows[0].uploaded_at });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: 'upload_failed', message: err.message });
  } finally {
    client.release();
  }
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => {
  console.log(`HALO POINTS backend listening on ${port}`);
});
