import { store } from './state/store.js';
import { renderDashboard } from './views/dashboard.js';
import { renderSchedule } from './views/schedule.js';
import { renderReview } from './views/review.js';
import { renderGait } from './views/gait.js';

const VIEWS = {
  dashboard: renderDashboard,
  schedule: renderSchedule,
  review: renderReview,
  gait: renderGait,
};

function renderApp(state) {
  const main = document.getElementById('app-main');
  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.nav === state.activeView);
  });
  const renderer = VIEWS[state.activeView] || renderDashboard;
  renderer(main, state);
}

document.querySelectorAll('[data-nav]').forEach((btn) => {
  btn.addEventListener('click', () => {
    store.setState({ activeView: btn.dataset.nav });
  });
});

document.getElementById('btn-reset')?.addEventListener('click', () => {
  store.reset();
});

store.subscribe(renderApp);
renderApp(store.getState());
