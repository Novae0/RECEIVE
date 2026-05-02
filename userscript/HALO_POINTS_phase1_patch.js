/*
PHASE 1 SEND-ONLY PATCHES for HALO POINTS v9.3.710
Apply these snippets into your existing userscript.
*/

// 1) ADD NEW STORAGE KEYS (inside STORAGE_KEYS)
RAILWAY_URL: "halo_points_railway_url",
RAILWAY_TOKEN: "halo_points_railway_token",
EXTERNAL_USER_ID: "halo_points_external_user_id",
UPLOAD_STATE: "halo_points_upload_state"

// 2) ADD UPLOADER CONFIG (inside CONFIG)
UPLOAD: {
  DEBOUNCE_MS: 15000,
  COOLDOWN_MS: 20000,
  MAX_RETRIES: 3,
  RETRY_BASE_MS: 5000,
  SOURCE: "tampermonkey"
}

// 3) ADD GLOBAL UPLOAD STATE (near `let store = { ... }`)
let uploadQueueTimer = null;
let uploadInFlight = false;

const uploadStateDefault = {
  lastUploadAt: 0,
  lastAttemptAt: 0,
  lastSuccessAt: 0,
  queued: false,
  retries: 0
};

let uploadState = GM_getValue(STORAGE_KEYS.UPLOAD_STATE, uploadStateDefault);

const saveUploadState = () => GM_setValue(STORAGE_KEYS.UPLOAD_STATE, uploadState);

const safeJsonClone = (obj) => JSON.parse(JSON.stringify(obj ?? null));

const getUploadPayload = () => ({
  external_user_id: GM_getValue(STORAGE_KEYS.EXTERNAL_USER_ID, "unknown"),
  username: null,
  payload_timestamp: new Date().toISOString(),
  script_version: CONFIG.VERSION,
  processed_logs: safeJsonClone(store.processedLogs),
  debts_data: safeJsonClone(store.debtsData),
  rewards_data: safeJsonClone(store.rewardsData),
  redemption_history: safeJsonClone(store.redemptionHistory),
  panel_state: safeJsonClone(store.panelState),
  api_key_present: !!GM_getValue(STORAGE_KEYS.API_KEY, ''),
  source: CONFIG.UPLOAD.SOURCE
});

const shouldSkipUploadCooldown = () => {
  const now = Date.now();
  return now - (uploadState.lastUploadAt || 0) < CONFIG.UPLOAD.COOLDOWN_MS;
};

const sendUploadNow = (manual = false) => {
  const baseUrl = GM_getValue(STORAGE_KEYS.RAILWAY_URL, '').trim();
  const token = GM_getValue(STORAGE_KEYS.RAILWAY_TOKEN, '').trim();

  if (!baseUrl || !token) {
    if (manual) showToast("⚠️ Set Railway URL + token in settings");
    return;
  }

  if (uploadInFlight) return;
  if (!manual && shouldSkipUploadCooldown()) return;

  uploadInFlight = true;
  uploadState.lastAttemptAt = Date.now();
  saveUploadState();

  const payload = getUploadPayload();

  GM_xmlhttpRequest({
    method: "POST",
    url: `${baseUrl.replace(/\/$/, '')}/api/upload`,
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${token}`
    },
    data: JSON.stringify(payload),
    onload: (response) => {
      uploadInFlight = false;
      if (response.status >= 200 && response.status < 300) {
        uploadState.lastUploadAt = Date.now();
        uploadState.lastSuccessAt = Date.now();
        uploadState.queued = false;
        uploadState.retries = 0;
        saveUploadState();
        if (manual) showToast("☁️ Upload successful");
      } else {
        handleUploadFailure(manual);
      }
    },
    onerror: () => {
      uploadInFlight = false;
      handleUploadFailure(manual);
    }
  });
};

const handleUploadFailure = (manual = false) => {
  uploadState.retries = (uploadState.retries || 0) + 1;
  saveUploadState();
  if (manual) showToast("⚠️ Upload failed, retrying...");

  if (uploadState.retries <= CONFIG.UPLOAD.MAX_RETRIES) {
    const delay = CONFIG.UPLOAD.RETRY_BASE_MS * uploadState.retries;
    setTimeout(() => sendUploadNow(manual), delay);
  } else if (manual) {
    showToast("❌ Upload failed after retries");
  }
};

const queueUpload = (reason = "data-change") => {
  uploadState.queued = true;
  saveUploadState();
  clearTimeout(uploadQueueTimer);
  uploadQueueTimer = setTimeout(() => sendUploadNow(false), CONFIG.UPLOAD.DEBOUNCE_MS);
  console.log(`HALO POINTS upload queued: ${reason}`);
};

// 4) PATCH saveAll() to queue upload automatically after local save
// Existing saveAll() function -> add at the bottom:
queueUpload('saveAll');

// 5) ADD SETTINGS INPUTS + MANUAL BUTTON IN createPanel() .halo-api-section HTML
// Insert below API key save button:
<input class="halo-api-input" type="text" id="halo_railway_url" placeholder="Railway URL (https://your-app.up.railway.app)">
<input class="halo-api-input" type="password" id="halo_railway_token" placeholder="Railway upload token">
<input class="halo-api-input" type="text" id="halo_external_user_id" placeholder="Torn User ID">
<button class="halo-api-save" id="halo_upload_now_btn">☁️ Upload Now</button>

// 6) IN init(), wire the controls
const railwayUrlInput = document.getElementById("halo_railway_url");
const railwayTokenInput = document.getElementById("halo_railway_token");
const externalIdInput = document.getElementById("halo_external_user_id");
const uploadNowBtn = document.getElementById("halo_upload_now_btn");

railwayUrlInput.value = GM_getValue(STORAGE_KEYS.RAILWAY_URL, '');
railwayTokenInput.value = GM_getValue(STORAGE_KEYS.RAILWAY_TOKEN, '');
externalIdInput.value = GM_getValue(STORAGE_KEYS.EXTERNAL_USER_ID, '');

const originalApiSave = document.getElementById("halo_api_save").onclick;
document.getElementById("halo_api_save").onclick = () => {
  GM_setValue(STORAGE_KEYS.API_KEY, apiInput.value.trim());
  GM_setValue(STORAGE_KEYS.RAILWAY_URL, railwayUrlInput.value.trim());
  GM_setValue(STORAGE_KEYS.RAILWAY_TOKEN, railwayTokenInput.value.trim());
  GM_setValue(STORAGE_KEYS.EXTERNAL_USER_ID, externalIdInput.value.trim());
  showToast("🔑 Settings Saved");
  apiSection.classList.remove("open");
  refreshData();
  queueUpload('settings-save');
};

uploadNowBtn.onclick = () => sendUploadNow(true);

// 7) ANY direct data mutations should already call saveAll().
// If a code path mutates these without saveAll, add queueUpload():
// - debtsData
// - rewardsData
// - redemptionHistory
// - panelState
// - processedLogs
