import { calculateHRZones, evaluateCadence } from '../engine/hardcodedEngine.js';
import { metronome } from '../components/metronome.js';
import { store } from '../state/store.js';

export function renderGait(container, state) {
  const cadenceEval = evaluateCadence(state.gait.cadence);
  const hrProfile = calculateHRZones(state.profile.maxHR, state.profile.restingHR);

  const zoneColors = ['#71717A', '#22C55E', '#38BDF8', '#EAB308', '#E53935'];

  container.innerHTML = `
    <div class="stack-24">
      <h1 class="screen-title">Gait Analysis &amp; Settings</h1>

      <div class="grid-2">
        <div class="tile stack-16">
          <div style="display:flex; justify-content:space-between; align-items:baseline;">
            <h2 class="tile-title" style="margin:0;">Form Metrics</h2>
            <span class="${cadenceEval.warning ? 'status-text-warn' : 'status-text-ok'}">
              ${cadenceEval.overstridingRisk}
            </span>
          </div>
          <p class="hero-metric">${state.gait.cadence}<span class="hero-unit">spm</span></p>
          <div class="form-grid" style="margin-bottom:0;">
            <label class="field">
              <span>Cadence (spm)</span>
              <input type="number" id="gait-cadence" value="${state.gait.cadence}" min="120" max="210" />
            </label>
            <label class="field">
              <span>Overstriding score (0–100)</span>
              <input type="number" id="gait-overstride" value="${state.gait.overstridingScore}" min="0" max="100" />
            </label>
          </div>
          <div class="alert-row ${cadenceEval.warning ? 'alert-warning' : 'alert-ok'}">
            ${cadenceEval.message}
          </div>
        </div>

        <div class="tile stack-16">
          <h2 class="tile-title" style="margin:0;">Metronome Controller</h2>
          <p class="muted">Nhịp mục tiêu 168–175 bpm giúp rút ngắn sải chân và giảm lực va đập khớp gối.</p>
          <div class="metro-panel">
            <div>
              <p class="hero-metric" id="metro-bpm-val">${state.gait.metronomeBpm}<span class="hero-unit">bpm</span></p>
              <input type="range" id="metro-bpm" min="168" max="175" value="${state.gait.metronomeBpm}" />
            </div>
            <div id="metro-indicator" class="metro-pulse">BEAT</div>
          </div>
          <button type="button" class="btn btn-primary" id="metro-toggle">
            ${metronome.isPlaying ? 'Stop Metronome' : 'Start Metronome'}
          </button>
        </div>
      </div>

      <div class="tile stack-16">
        <h2 class="tile-title" style="margin:0;">User Profile &amp; Heart Rate Zones</h2>
        <div class="form-grid" style="margin-bottom:0;">
          <label class="field">
            <span>Max HR (bpm)</span>
            <input type="number" id="prof-maxhr" value="${state.profile.maxHR}" />
          </label>
          <label class="field">
            <span>Resting HR (bpm)</span>
            <input type="number" id="prof-resthr" value="${state.profile.restingHR}" />
          </label>
          <label class="field">
            <span>30-Day History Log (km)</span>
            <input type="text" id="prof-history" value="${state.profile.history30Days.join(', ')}" />
          </label>
        </div>
        <div>
          <button type="button" class="btn btn-primary" id="btn-save-profile">Save Profile</button>
        </div>

        <div class="stack-12">
          ${hrProfile.zones
            .map((z, idx) => {
              const pct = Math.round((z.max / hrProfile.maxHR) * 100);
              return `
                <div class="cell">
                  <div style="display:flex; justify-content:space-between; align-items:baseline; gap:8px;">
                    <strong>${z.name}</strong>
                    <span class="mono"><strong>${z.min}–${z.max} bpm</strong></span>
                  </div>
                  <p class="small-muted" style="margin-top:4px;">${z.purpose}</p>
                  <div class="zone-bar-track">
                    <div class="zone-bar-fill" style="width:${pct}%; background:${zoneColors[idx]};"></div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    </div>
  `;

  container.querySelector('#gait-cadence').addEventListener('change', (e) => {
    const val = Number(e.target.value) || 165;
    store.setState((s) => ({ ...s, gait: { ...s.gait, cadence: val } }));
  });

  container.querySelector('#gait-overstride').addEventListener('change', (e) => {
    const val = Number(e.target.value) || 0;
    store.setState((s) => ({ ...s, gait: { ...s.gait, overstridingScore: val } }));
  });

  const bpmInput = container.querySelector('#metro-bpm');
  const bpmVal = container.querySelector('#metro-bpm-val');
  const indicator = container.querySelector('#metro-indicator');

  bpmInput.addEventListener('input', (e) => {
    const bpm = Number(e.target.value);
    bpmVal.innerHTML = `${bpm}<span class="hero-unit">bpm</span>`;
    metronome.setBpm(bpm);
    store.setState((s) => ({ ...s, gait: { ...s.gait, metronomeBpm: bpm } }));
  });

  container.querySelector('#metro-toggle').addEventListener('click', () => {
    if (metronome.isPlaying) {
      metronome.stop();
    } else {
      metronome.setBpm(state.gait.metronomeBpm);
      metronome.start(() => {
        indicator.classList.add('flash');
        setTimeout(() => indicator.classList.remove('flash'), 90);
      });
    }
    container.querySelector('#metro-toggle').textContent = metronome.isPlaying ? 'Stop Metronome' : 'Start Metronome';
  });

  container.querySelector('#btn-save-profile').addEventListener('click', () => {
    const maxHR = Number(container.querySelector('#prof-maxhr').value) || 190;
    const restingHR = Number(container.querySelector('#prof-resthr').value) || 55;
    const history30Days = container
      .querySelector('#prof-history')
      .value.split(',')
      .map((x) => Number(x.trim()))
      .filter((n) => !Number.isNaN(n) && n > 0);

    store.setState((s) => ({
      ...s,
      profile: {
        ...s.profile,
        maxHR,
        restingHR,
        history30Days: history30Days.length ? history30Days : s.profile.history30Days,
      },
    }));
  });
}
