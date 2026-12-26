import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkInjuryStatus,
  validateWorkoutVolume,
  calculateHRZones,
  checkLegDayIntegration,
  evaluateCadence,
} from '../src/engine/hardcodedEngine.js';

test('1. checkInjuryStatus overrides to Recovery Walk when kneeScore < 3', () => {
  const res = checkInjuryStatus(2);
  assert.equal(res.isOverride, true);
  assert.equal(res.lockedHardWorkouts, true);
  assert.equal(res.overrideWorkout.title, 'Recovery Walk (20-30 mins)');

  const ok = checkInjuryStatus(4);
  assert.equal(ok.isOverride, false);
  assert.equal(ok.lockedHardWorkouts, false);
});

test('2. validateWorkoutVolume caps proposed distance at max(history30Days) * 1.1', () => {
  const res = validateWorkoutVolume(15, [5, 8, 10, 9]);
  assert.equal(res.wasCapped, true);
  assert.equal(res.maxDist30Days, 10);
  assert.equal(res.validatedDist, 11);

  const ok = validateWorkoutVolume(10.5, [5, 8, 10, 9]);
  assert.equal(ok.wasCapped, false);
  assert.equal(ok.validatedDist, 10.5);
});

test('3. calculateHRZones calculates Karvonen/Daniels Zone 2 ceiling (<= 79% HRmax)', () => {
  const res = calculateHRZones(202, 61);
  const z2 = res.zones.find((z) => z.zone === 2);
  assert.equal(z2.min, 146);
  assert.equal(z2.max, 160);
  assert.ok(z2.min < z2.max);
});

test('4. checkLegDayIntegration blocks Interval/Tempo/Long Run after Leg Day', () => {
  const res = checkLegDayIntegration('Leg Day', 'Interval');
  assert.equal(res.isLegDayYesterday, true);
  assert.equal(res.blockedHardWorkouts, true);
  assert.equal(res.mustOverride, true);

  const ok = checkLegDayIntegration('Zone 2 Easy', 'Interval');
  assert.equal(ok.mustOverride, false);
});

test('5. evaluateCadence warns when cadence < 165 spm and suggests 168-175 spm', () => {
  const warn = evaluateCadence(158);
  assert.equal(warn.warning, true);
  assert.deepEqual(warn.targetMetronomeRange, [168, 175]);
  assert.ok(warn.recommendedBpm >= 168 && warn.recommendedBpm <= 175);

  const ok = evaluateCadence(174);
  assert.equal(ok.warning, false);
});
