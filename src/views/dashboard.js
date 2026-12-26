import { runWorkoutMiddleware } from '../engine/aiCoachPipeline.js';
import { store } from '../state/store.js';

/**
 * Parses an uploaded JSON / CSV / GPX / Apple Health XML workout file into metrics.
 */
function parseImportedRun(fileName, text) {
  const lower = fileName.toLowerCase();

  // 1. JSON (e.g. Health Auto Export / iOS Shortcuts)
  if (lower.endsWith('.json')) {
    const data = JSON.parse(text);
    const run = Array.isArray(data) ? data[0] : data.workouts?.[0] || data;
    const distanceKm = Number(run.distanceKm ?? run.distance ?? run.totalDistance ?? 0);
    const avgHR = Number(run.avgHR ?? run.heartRate ?? run.avgHeartRate ?? 0);
    const cadence = Number(run.cadence ?? run.avgCadence ?? 0);
    const avgPace = run.avgPace || run.pace || '5:40 /km';
    return { distanceKm, avgHR, cadence, avgPace };
  }

  // 2. CSV (header: distanceKm,avgHR,cadence,avgPace or similar)
  if (lower.endsWith('.csv')) {
    const lines = text.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length >= 2) {
      const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
      const vals = lines[lines.length - 1].split(',').map((v) => v.trim());
      const get = (keys) => {
        const idx = headers.findIndex((h) => keys.some((k) => h.includes(k)));
        return idx >= 0 ? vals[idx] : undefined;
      };
      return {
        distanceKm: Number(get(['dist', 'km'])) || 0,
        avgHR: Number(get(['hr', 'heart'])) || 0,
        cadence: Number(get(['cadence', 'spm'])) || 0,
        avgPace: get(['pace']) || '5:40 /km',
      };
    }
  }

  // 3. Apple Health export.xml (extract latest HKWorkoutActivityTypeRunning)
  if (lower.endsWith('.xml')) {
    const matches = [...text.matchAll(/<Workout[^>]*workoutActivityType="HKWorkoutActivityTypeRunning"[^>]*>/g)];
    if (matches.length > 0) {
      const last = matches[matches.length - 1][0];
      const distMatch = last.match(/totalDistance="([\d.]+)"/);
      const unitMatch = last.match(/totalDistanceUnit="([^"]+)"/);
      let dist = distMatch ? Number(distMatch[1]) : 0;
      if (unitMatch && unitMatch[1].toLowerCase() === 'mi') dist = Math.round(dist * 1.60934 * 100) / 100;
      return { distanceKm: Math.round(dist * 100) / 100, avgHR: 0, cadence: 0, avgPace: '5:45 /km' };
    }
  }

  return null;
}

export function renderDashboard(container, state) {
  const result = runWorkoutMiddleware(state.today.proposedWorkout, state);
  const { finalWorkout, overrides, lockedHardWorkouts } = result;

  const isOverridden = finalWorkout.wasOverridden || finalWorkout.volumeCapped;
  const kneeClass = (n) => {
    if (state.today.kneeScore !== n) return '';
    if (n < 3) return 'active-danger';
    if (n === 3) return 'active-warn';
    return 'active-ok';
  };

  container.innerHTML = `
    <div class="stack-24">
      <h1 class="screen-title">Today's Dashboard</h1>

      <div class="tile stack-16">
        <div style="display:flex; justify-content:space-between; align-items:baseline; flex-wrap:wrap; gap:12px;">
          <h2 class="tile-title" style="margin:0;">${finalWorkout.title}</h2>
          <span class="${isOverridden ? 'status-text-danger' : 'status-text-ok'}">
            ${isOverridden ? 'Engine Override Active' : 'Safety Approved'}
          </span>
        </div>

        <p class="hero-metric">
          ${finalWorkout.distanceKm}<span class="hero-unit">km</span>
        </p>

        <div class="metrics-strip">
          <div class="metric-cell">
            <div class="metric-label">Workout type</div>
            <div class="metric-value">${finalWorkout.type}</div>
          </div>
          <div class="metric-cell">
            <div class="metric-label">Duration</div>
            <div class="metric-value">${finalWorkout.durationMin} min</div>
          </div>
          <div class="metric-cell">
            <div class="metric-label">Target HR</div>
            <div class="metric-value">${finalWorkout.targetHR}</div>
          </div>
          <div class="metric-cell">
            <div class="metric-label">Hard sessions</div>
            <div class="metric-value ${lockedHardWorkouts ? 'status-text-danger' : 'status-text-ok'}">
              ${lockedHardWorkouts ? 'Locked' : 'Unlocked'}
            </div>
          </div>
        </div>

        ${
          overrides.length > 0
            ? `<div class="stack-12">
                ${overrides
                  .map(
                    (o) =>
                      `<div class="alert-row alert-${o.severity}"><strong>${o.gate}:</strong> ${o.message}</div>`
                  )
                  .join('')}
              </div>`
            : `<div class="alert-row alert-ok">Tất cả 5 quy tắc an toàn của Hardcoded Engine đều đạt chuẩn.</div>`
        }
      </div>

      <div class="grid-2">
        <div class="tile stack-12">
          <h2 class="tile-title" style="margin:0;">Knee Check-in</h2>
          <p class="muted">1 = rất đau, 5 = bình thường. Điểm dưới 3 sẽ khóa bài nặng và chuyển thành Recovery Walk.</p>
          <div class="knee-scale" id="knee-buttons">
            ${[1, 2, 3, 4, 5]
              .map((n) => `<button type="button" class="knee-btn ${kneeClass(n)}" data-knee="${n}">${n}</button>`)
              .join('')}
          </div>
          <label class="field">
            <span>Yesterday's workout (Leg Day check)</span>
            <select id="yesterday-select">
              ${['Zone 2 Easy', 'Leg Day', 'Rest', 'Tempo']
                .map(
                  (t) =>
                    `<option value="${t}" ${state.today.yesterdayWorkoutType === t ? 'selected' : ''}>${t}</option>`
                )
                .join('')}
            </select>
          </label>
        </div>

        <div class="tile stack-16">
          <h2 class="tile-title" style="margin:0;">Garmin Connect &amp; Run Sync</h2>
          <p class="muted">Đồng bộ tự động 30 ngày chạy, Resting HR &amp; buổi chạy mới nhất từ <strong>Garmin Personal API</strong> (qua VPS), hoặc nhập file GPX/JSON/CSV thủ công.</p>
          <div class="btn-row">
            <button type="button" class="btn btn-primary" id="btn-sync-garmin">Sync Garmin Connect</button>
            <label class="btn file-btn">
              <span>Import File</span>
              <input type="file" id="quick-upload" accept=".xml,.json,.csv,.txt,image/*" />
            </label>
          </div>
          <p class="small-muted mono" id="sync-status">
            ${state.today.lastSync ? state.today.lastSync : 'Chưa có dữ liệu đồng bộ hôm nay.'}
          </p>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-knee]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const score = Number(btn.dataset.knee);
      store.setState((s) => ({ ...s, today: { ...s.today, kneeScore: score } }));
    });
  });

  container.querySelector('#yesterday-select').addEventListener('change', (e) => {
    const val = e.target.value;
    store.setState((s) => ({ ...s, today: { ...s.today, yesterdayWorkoutType: val } }));
  });

  container.querySelector('#btn-sync-garmin').addEventListener('click', async () => {
    const statusEl = container.querySelector('#sync-status');
    statusEl.textContent = 'Đang đồng bộ Garmin Connect Personal API...';
    try {
      const res = await fetch('/api/garmin/sync');
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      const d = json.data;
      const latest = d.latestRun;
      const now = new Date().toLocaleTimeString();
      store.setState((s) => ({
        ...s,
        profile: {
          ...s.profile,
          restingHR: d.restingHR || s.profile.restingHR,
          history30Days: d.history30Days?.length ? d.history30Days : s.profile.history30Days,
        },
        postRun: latest
          ? {
              ...s.postRun,
              distanceKm: latest.distanceKm,
              avgPace: latest.avgPace,
              avgHR: latest.avgHR || s.postRun.avgHR,
              cadence: latest.cadence || s.postRun.cadence,
            }
          : s.postRun,
        gait: latest?.cadence ? { ...s.gait, cadence: latest.cadence } : s.gait,
        today: {
          ...s.today,
          lastSync: latest
            ? `Garmin Synced ${now} • ${d.runCount} runs (30d) • Latest: ${latest.distanceKm} km @ ${latest.avgPace} • HR ${latest.avgHR} bpm • ${latest.cadence} spm`
            : `Garmin Synced ${now} • Không có buổi chạy nào trong 30 ngày qua.`,
        },
      }));
    } catch (err) {
      statusEl.textContent = `Lỗi Sync Garmin: ${err.message}`;
    }
  });

  container.querySelector('#quick-upload').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const now = new Date().toLocaleTimeString();
    try {
      const text = await file.text();
      const parsed = parseImportedRun(file.name, text);
      if (parsed && parsed.distanceKm > 0) {
        store.setState((s) => ({
          ...s,
          today: {
            ...s.today,
            lastSync: `Imported ${file.name} (${now}) • ${parsed.distanceKm} km${parsed.avgHR ? ` • ${parsed.avgHR} bpm` : ''}${parsed.cadence ? ` • ${parsed.cadence} spm` : ''}`,
          },
          profile: {
            ...s.profile,
            history30Days: [...s.profile.history30Days, parsed.distanceKm],
          },
          postRun: {
            ...s.postRun,
            distanceKm: parsed.distanceKm,
            avgHR: parsed.avgHR || s.postRun.avgHR,
            cadence: parsed.cadence || s.postRun.cadence,
            avgPace: parsed.avgPace || s.postRun.avgPace,
          },
          gait: {
            ...s.gait,
            cadence: parsed.cadence || s.gait.cadence,
          },
        }));
      } else {
        store.setState((s) => ({
          ...s,
          today: { ...s.today, lastSync: `Uploaded ${file.name} at ${now} (không đọc được trường chạy tự động — hãy nhập tay ở tab Review)` },
        }));
      }
    } catch {
      store.setState((s) => ({
        ...s,
        today: { ...s.today, lastSync: `Lỗi đọc file ${file.name} lúc ${now}.` },
      }));
    }
  });
}
