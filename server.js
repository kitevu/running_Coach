import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT) || 5173;
const GARMIN_BASE = 'https://personal.connectapi.garmin.com';

// Load optional .env file (keeps GARMIN_API_KEY private on server/VPS)
function loadEnvFile() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (k && !process.env[k]) process.env[k] = v;
  }
}
loadEnvFile();

let cachedToken = { value: null, expiresAt: 0 };

async function getGarminBearerToken() {
  const apiKey = process.env.GARMIN_API_KEY;
  if (!apiKey) {
    throw new Error('Chưa cấu hình GARMIN_API_KEY trong file .env trên VPS.');
  }
  if (cachedToken.value && Date.now() < cachedToken.expiresAt) {
    return cachedToken.value;
  }
  const res = await fetch(`${GARMIN_BASE}/personalapitoken-service/personal-api/personal-api-key/token`, {
    method: 'POST',
    headers: { Authorization: `ApiKey ${apiKey}` },
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Garmin token exchange failed (${res.status}): ${txt.slice(0, 200)}`);
  }
  const text = await res.text();
  let token = text.trim();
  try {
    const json = JSON.parse(text);
    token = json.access_token || json.token || json.accessToken || token;
  } catch {
    // plain text token
  }
  cachedToken = { value: token, expiresAt: Date.now() + 23 * 3600 * 1000 };
  return token;
}

function fmtPaceFromSpeed(mps) {
  if (!mps || mps <= 0) return '7:00 /km';
  const secPerKm = 1000 / mps;
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  return `${m}:${String(s === 60 ? 0 : s).padStart(2, '0')} /km`;
}

async function syncGarminData() {
  const token = await getGarminBearerToken();
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' };

  const today = new Date();
  const start30 = new Date(today.getTime() - 30 * 24 * 3600 * 1000);
  const isoToday = today.toISOString().slice(0, 10);
  const isoStart = start30.toISOString().slice(0, 10);

  // 1. Fetch last 30 days activities
  const actUrl = `${GARMIN_BASE}/activitylist-service/activities/search/activities?start=0&limit=30&startDate=${isoStart}&endDate=${isoToday}`;
  const actRes = await fetch(actUrl, { headers });
  if (!actRes.ok) {
    throw new Error(`Garmin activities fetch failed (${actRes.status})`);
  }
  const activities = await actRes.json();
  const list = Array.isArray(activities) ? activities : activities.activities || [];

  const runs = list
    .filter((a) => {
      const t = String(a.activityType?.typeKey || a.activityType || '').toLowerCase();
      return t.includes('run');
    })
    .map((a) => {
      const distKm = Math.round(((Number(a.distance) || 0) / 1000) * 100) / 100;
      const rawCad = Number(a.averageRunningCadenceInStepsPerMinute || a.averageRunCadence || 0);
      const cadence = rawCad > 0 && rawCad < 115 ? Math.round(rawCad * 2) : Math.round(rawCad);
      return {
        name: a.activityName || 'Garmin Run',
        date: a.startTimeLocal || a.startTimeGMT || '',
        distanceKm: distKm,
        durationMin: Math.round((Number(a.duration) || 0) / 60),
        avgPace: fmtPaceFromSpeed(Number(a.averageSpeed)),
        avgHR: Math.round(Number(a.averageHR) || 0),
        maxHR: Math.round(Number(a.maxHR) || 0),
        cadence,
      };
    })
    .filter((r) => r.distanceKm > 0);

  // 2. Fetch today's daily summary for Resting HR (best-effort)
  let restingHR = null;
  try {
    const dailyRes = await fetch(`${GARMIN_BASE}/usersummary-service/usersummary/daily?calendarDate=${isoToday}`, {
      headers,
    });
    if (dailyRes.ok) {
      const daily = await dailyRes.json();
      const rhr = Number(daily.restingHeartRate || daily.lastSevenDaysAvgRestingHeartRate || 0);
      if (rhr >= 35 && rhr <= 110) restingHR = Math.round(rhr);
    }
  } catch {
    // optional
  }

  return {
    syncedAt: new Date().toISOString(),
    runCount: runs.length,
    history30Days: runs.map((r) => r.distanceKm),
    latestRun: runs[0] || null,
    restingHR,
    runs: runs.slice(0, 10),
  };
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/api/garmin/sync') {
    try {
      const data = await syncGarminData();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, data }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
    return;
  }

  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const fullPath = path.join(__dirname, rel);

  if (!fullPath.startsWith(__dirname) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const ext = path.extname(fullPath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(fullPath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`AI Running Coach running at http://${HOST}:${PORT}`);
});
