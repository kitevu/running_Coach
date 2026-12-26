import { evaluateWeeklySchedule } from '../engine/aiCoachPipeline.js';
import { store } from '../state/store.js';

const WORKOUT_TYPES = [
  'Zone 2 Easy',
  'Tempo',
  'Zone 4 Interval',
  'Long Run',
  'Leg Day',
  'Lift',
  'Rest',
];

function badgeColorClass(type) {
  if (type.includes('Easy')) return 'status-text-ok';
  if (type.includes('Interval') || type.includes('Tempo')) return 'status-text-danger';
  if (type.includes('Leg') || type.includes('Long') || type === 'Lift') return 'status-text-warn';
  return 'muted';
}

export function renderSchedule(container, state) {
  const evaluated = evaluateWeeklySchedule(state.weeklySchedule, state);
  const max30 = Math.max(...state.profile.history30Days);
  const cap10 = Math.round(max30 * 1.1 * 100) / 100;
  const totalSafeKm = Math.round(evaluated.reduce((sum, d) => sum + d.effectiveDist, 0) * 10) / 10;
  const chartMax = Math.max(cap10 * 1.25, ...evaluated.map((d) => d.distanceKm), 12);

  const barW = 48;
  const gap = 24;
  const chartH = 140;
  const svgW = evaluated.length * (barW + gap) + 24;
  const capY = chartH - (cap10 / chartMax) * (chartH - 24);

  const barsSvg = `
    <svg viewBox="0 0 ${svgW} ${chartH + 28}" width="100%" style="max-width:${svgW}px; display:block;" role="img" aria-label="7-day volume chart">
      <line x1="0" y1="${capY.toFixed(1)}" x2="${svgW}" y2="${capY.toFixed(1)}" stroke="#EAB308" stroke-width="1.5" stroke-dasharray="5 4" />
      <text x="${svgW - 4}" y="${Math.max(12, capY - 6).toFixed(1)}" text-anchor="end" fill="#EAB308" font-family="JetBrains Mono, monospace" font-size="11">+10% Cap (${cap10} km)</text>
      ${evaluated
        .map((d, i) => {
          const x = 12 + i * (barW + gap);
          const h = Math.max(4, (d.effectiveDist / chartMax) * (chartH - 24));
          const y = chartH - h;
          const fill = d.wasCapped
            ? '#EAB308'
            : d.effectiveType.includes('Interval') || d.effectiveType.includes('Tempo')
              ? '#E53935'
              : d.effectiveType.includes('Easy')
                ? '#22C55E'
                : '#3F3F46';
          return `
            <rect x="${x}" y="${y.toFixed(1)}" width="${barW}" height="${h.toFixed(1)}" rx="6" fill="${fill}" />
            <text x="${x + barW / 2}" y="${(y - 6).toFixed(1)}" text-anchor="middle" fill="#F5F5F7" font-family="JetBrains Mono, monospace" font-size="11">${d.effectiveDist > 0 ? d.effectiveDist : ''}</text>
            <text x="${x + barW / 2}" y="${chartH + 18}" text-anchor="middle" fill="#A1A1AA" font-family="Space Grotesk, sans-serif" font-size="12">${d.day}</text>
          `;
        })
        .join('')}
    </svg>
  `;

  container.innerHTML = `
    <div class="stack-24">
      <h1 class="screen-title">Weekly Schedule</h1>

      <div class="tile stack-16">
        <div style="display:flex; justify-content:space-between; align-items:baseline; flex-wrap:wrap; gap:12px;">
          <div>
            <p class="small-muted">Total safe weekly volume</p>
            <p class="hero-metric">${totalSafeKm}<span class="hero-unit">km</span></p>
          </div>
          <div class="mono small-muted">30-day max: ${max30} km • Cap: ${cap10} km</div>
        </div>
        <div class="chart-wrap">${barsSvg}</div>
      </div>

      <div class="tile stack-12">
        <div style="display:flex; justify-content:space-between; align-items:baseline; flex-wrap:wrap; gap:8px;">
          <h2 class="tile-title" style="margin:0;">7-Day Custom Planner</h2>
          <span class="small-muted">Tự chọn loại bài, ghi chú &amp; cự ly từng ngày — tự động lưu và kiểm tra an toàn.</span>
        </div>
        <div class="chart-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Day</th>
                <th>Category</th>
                <th>Note / Workout</th>
                <th>Proposed (km)</th>
                <th>Final (km)</th>
                <th>Engine status</th>
              </tr>
            </thead>
            <tbody>
              ${evaluated
                .map(
                  (d, idx) => `
                <tr>
                  <td class="mono"><strong>${d.day}</strong></td>
                  <td>
                    <select data-day-type="${idx}" class="inline-input ${badgeColorClass(d.effectiveType)}" style="width:148px;">
                      ${WORKOUT_TYPES.map(
                        (t) => `<option value="${t}" ${d.type === t ? 'selected' : ''}>${t}</option>`
                      ).join('')}
                    </select>
                  </td>
                  <td>
                    <input
                      type="text"
                      value="${d.title.replace(/"/g, '&quot;')}"
                      data-day-note="${idx}"
                      placeholder="Ghi chú bài tập..."
                      class="inline-input"
                      style="width:100%; min-width:180px; font-family:var(--font-body);"
                    />
                    ${d.legDayOverridden ? `<div class="small-muted status-text-warn" style="margin-top:4px;">→ ${d.effectiveTitle}</div>` : ''}
                  </td>
                  <td>
                    <input type="number" step="0.5" min="0" value="${d.distanceKm}" data-day-dist="${idx}" class="inline-input" />
                  </td>
                  <td class="mono"><strong>${d.effectiveDist} km</strong></td>
                  <td class="${d.flags.length ? 'status-text-warn' : 'status-text-ok'}">
                    ${d.flags.length ? d.flags.join(' • ') : 'Pass'}
                  </td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-day-type]').forEach((select) => {
    select.addEventListener('change', (e) => {
      const idx = Number(select.dataset.dayType);
      const nextType = e.target.value;
      store.setState((s) => {
        const next = s.weeklySchedule.map((item, i) => {
          if (i !== idx) return item;
          const dist = nextType === 'Rest' || nextType === 'Leg Day' || nextType === 'Lift' ? 0 : item.distanceKm || 6;
          return { ...item, type: nextType, distanceKm: dist };
        });
        return { ...s, weeklySchedule: next };
      });
    });
  });

  container.querySelectorAll('[data-day-note]').forEach((input) => {
    input.addEventListener('change', (e) => {
      const idx = Number(input.dataset.dayNote);
      const nextTitle = e.target.value.trim();
      store.setState((s) => {
        const next = s.weeklySchedule.map((item, i) => (i === idx ? { ...item, title: nextTitle } : item));
        return { ...s, weeklySchedule: next };
      });
    });
  });

  container.querySelectorAll('[data-day-dist]').forEach((input) => {
    input.addEventListener('change', (e) => {
      const idx = Number(input.dataset.dayDist);
      const val = Math.max(0, Number(e.target.value) || 0);
      store.setState((s) => {
        const next = s.weeklySchedule.map((item, i) => (i === idx ? { ...item, distanceKm: val } : item));
        return { ...s, weeklySchedule: next };
      });
    });
  });
}
