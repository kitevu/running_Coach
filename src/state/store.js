/**
 * Reactive Application State Store (localStorage-backed)
 */

const STORAGE_KEY = 'ai_running_coach_state_v2';

export const DEFAULT_STATE = {
  activeView: 'dashboard', // 'dashboard' | 'schedule' | 'review' | 'gait'
  profile: {
    name: 'Runner',
    maxHR: 202,
    restingHR: 61,
    vdot: 35,
    history30Days: [4.27, 4.48, 4.31, 4.53], // Week 1 Garmin GPX (21–25 Dec)
  },
  today: {
    kneeScore: 4, // 1..5
    yesterdayWorkoutType: 'Zone 2 Easy', // 'Zone 2 Easy' | 'Leg Day' | 'Rest'
    proposedWorkout: {
      title: 'Week 2 — Zone 2 Easy (Đường phẳng, không bứt tốc)',
      type: 'Zone 2 Easy',
      zone: 'Zone 2',
      distanceKm: 4.5,
      durationMin: 32,
      targetPace: '7:05–7:25 /km',
    },
    lastSync: 'Imported 4 GPX Week 1 (21–25 Dec) • 17.60 km • Avg HR 152–156 bpm',
  },
  weeklySchedule: [
    { day: 'Mon', type: 'Zone 2 Easy', title: 'Easy phẳng + Metronome 172 spm km 1', distanceKm: 4.5 },
    { day: 'Tue', type: 'Lift', title: 'Upper body + Core + Hông (không Leg Day nặng)', distanceKm: 0 },
    { day: 'Wed', type: 'Zone 2 Easy', title: 'Easy đường phẳng, kiểm soát nhịp thở 3-3', distanceKm: 4.7 },
    { day: 'Thu', type: 'Rest', title: 'Nghỉ hoàn toàn phục hồi gân chày sau', distanceKm: 0 },
    { day: 'Fri', type: 'Zone 2 Easy', title: 'Easy phẳng, mũi chân thẳng, Cadence 172 spm', distanceKm: 4.5 },
    { day: 'Sat', type: 'Lift', title: 'Bổ trợ nhẹ (bỏ bật nhảy nếu chân ê)', distanceKm: 0 },
    { day: 'Sun', type: 'Zone 2 Easy', title: 'Easy dài nhẹ nhất tuần (trong trần +10%)', distanceKm: 4.9 },
  ],
  postRun: {
    targetType: 'Zone 2 Easy',
    targetPace: '7:10–7:25 /km',
    distanceKm: 4.53,
    avgPace: '7:20 /km',
    avgHR: 152,
    cadence: 167,
    postKneeScore: 4,
    rawPaste: '',
  },
  gait: {
    cadence: 167,
    overstridingScore: 35,
    metronomeBpm: 172,
  },
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    return { ...structuredClone(DEFAULT_STATE), ...JSON.parse(raw) };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

class Store {
  constructor() {
    this.state = loadState();
    this.listeners = new Set();
  }

  getState() {
    return this.state;
  }

  setState(updater) {
    const next = typeof updater === 'function' ? updater(this.state) : { ...this.state, ...updater };
    this.state = next;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // ignore storage quota errors
    }
    this.listeners.forEach((fn) => fn(this.state));
  }

  reset() {
    this.state = structuredClone(DEFAULT_STATE);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    this.listeners.forEach((fn) => fn(this.state));
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}

export const store = new Store();
