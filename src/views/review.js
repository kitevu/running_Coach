import { reviewPostRun } from '../engine/aiCoachPipeline.js';
import { store } from '../state/store.js';

export function renderReview(container, state) {
  const review = reviewPostRun(state.postRun, state);
  const warnings = review.comparison.filter((c) => c.status === 'warning').length;

  container.innerHTML = `
    <div class="stack-24">
      <h1 class="screen-title">Post-Run Review</h1>

      <div class="tile stack-16">
        <div style="display:flex; justify-content:space-between; align-items:baseline; flex-wrap:wrap; gap:12px;">
          <div>
            <p class="small-muted">Average heart rate</p>
            <p class="hero-metric">${state.postRun.avgHR}<span class="hero-unit">bpm</span></p>
          </div>
          <span class="${warnings > 0 ? 'status-text-warn' : 'status-text-ok'}">
            ${warnings > 0 ? `${warnings} metric warning(s)` : 'All targets met'}
          </span>
        </div>

        <table class="data-table">
          <thead>
            <tr>
              <th>Metric</th>
              <th>Actual</th>
              <th>Playbook target</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${review.comparison
              .map(
                (row) => `
              <tr>
                <td>${row.metric}</td>
                <td class="mono"><strong>${row.actual}</strong></td>
                <td class="mono muted">${row.target}</td>
                <td class="${row.status === 'warning' ? 'status-text-warn' : 'status-text-ok'}">
                  ${row.status === 'warning' ? 'Warning' : 'Pass'}
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>

      <div class="tile stack-12">
        <h2 class="tile-title" style="margin:0;">AI Coach Feedback (Engine-Filtered)</h2>
        ${review.feedback
          .map((line) => {
            const cls = line.includes('HARD OVERRIDE')
              ? 'alert-critical'
              : line.includes('CẢNH BÁO')
                ? 'alert-warning'
                : 'alert-ok';
            return `<div class="alert-row ${cls}">${line}</div>`;
          })
          .join('')}
      </div>

      <div class="tile">
        <h2 class="tile-title">Log / Paste Run Data</h2>
        <div class="form-grid">
          <label class="field">
            <span>Target session type</span>
            <select id="pr-type">
              ${['Zone 2 Easy', 'Long Run', 'Tempo', 'Zone 4 Interval']
                .map((t) => `<option value="${t}" ${state.postRun.targetType === t ? 'selected' : ''}>${t}</option>`)
                .join('')}
            </select>
          </label>
          <label class="field">
            <span>Distance (km)</span>
            <input type="number" step="0.1" id="pr-dist" value="${state.postRun.distanceKm}" />
          </label>
          <label class="field">
            <span>Actual Avg Pace</span>
            <input type="text" id="pr-pace" value="${state.postRun.avgPace}" />
          </label>
          <label class="field">
            <span>Actual Avg HR (bpm)</span>
            <input type="number" id="pr-hr" value="${state.postRun.avgHR}" />
          </label>
          <label class="field">
            <span>Actual Cadence (spm)</span>
            <input type="number" id="pr-cadence" value="${state.postRun.cadence}" />
          </label>
          <label class="field">
            <span>Post-Run Knee Score (1–5)</span>
            <input type="number" min="1" max="5" id="pr-knee" value="${state.postRun.postKneeScore}" />
          </label>
        </div>
        <button type="button" class="btn btn-primary" id="btn-apply-review">Analyze Run</button>
      </div>
    </div>
  `;

  container.querySelector('#btn-apply-review').addEventListener('click', () => {
    store.setState((s) => ({
      ...s,
      postRun: {
        ...s.postRun,
        targetType: container.querySelector('#pr-type').value,
        distanceKm: Number(container.querySelector('#pr-dist').value) || 0,
        avgPace: container.querySelector('#pr-pace').value.trim(),
        avgHR: Number(container.querySelector('#pr-hr').value) || 0,
        cadence: Number(container.querySelector('#pr-cadence').value) || 0,
        postKneeScore: Math.min(5, Math.max(1, Number(container.querySelector('#pr-knee').value) || 4)),
      },
    }));
  });
}
