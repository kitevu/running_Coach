/**
 * AI COACH MIDDLEWARE & DATA PIPELINE
 * Flow: [User Input / Health Data] -> [AI Proposal] -> [Hardcoded Engine Middleware] -> [Safe UI Output]
 */

import {
  checkInjuryStatus,
  validateWorkoutVolume,
  calculateHRZones,
  checkLegDayIntegration,
  evaluateCadence,
} from './hardcodedEngine.js';

/**
 * Runs an AI-proposed workout through all 5 Hardcoded Engine safety gates.
 * Any safety violation immediately overrides the LLM proposal.
 */
export function runWorkoutMiddleware(proposedWorkout, userState) {
  const hrProfile = calculateHRZones(userState.profile.maxHR, userState.profile.restingHR);
  const z2 = hrProfile.zones.find((z) => z.zone === 2);
  const z4 = hrProfile.zones.find((z) => z.zone === 4);
  const z5 = hrProfile.zones.find((z) => z.zone === 5);

  const injuryCheck = checkInjuryStatus(userState.today.kneeScore);
  const legDayCheck = checkLegDayIntegration(userState.today.yesterdayWorkoutType, proposedWorkout.type);
  const cadenceCheck = evaluateCadence(userState.gait.cadence);

  let finalWorkout = { ...proposedWorkout };
  const overrides = [];
  let lockedHardWorkouts = false;

  // Gate 1: Knee Injury Safety (Highest Priority)
  if (injuryCheck.isOverride) {
    lockedHardWorkouts = true;
    finalWorkout = {
      ...finalWorkout,
      ...injuryCheck.overrideWorkout,
      originalTitle: proposedWorkout.title,
      originalDistanceKm: proposedWorkout.distanceKm,
      wasOverridden: true,
    };
    overrides.push({
      gate: 'checkInjuryStatus',
      severity: 'critical',
      message: injuryCheck.reason,
    });
  } else if (legDayCheck.mustOverride) {
    // Gate 2: Leg Day Integration
    lockedHardWorkouts = true;
    finalWorkout = {
      ...finalWorkout,
      ...legDayCheck.recommendedAlternative,
      targetHR: `${z2.min}–${z2.max} bpm (Z2 ≤ ${z2.max})`,
      originalTitle: proposedWorkout.title,
      originalDistanceKm: proposedWorkout.distanceKm,
      wasOverridden: true,
    };
    overrides.push({
      gate: 'checkLegDayIntegration',
      severity: 'warning',
      message: legDayCheck.reason,
    });
  }

  // Gate 3: +10% Volume Limit (Applies to any running workout)
  const volumeCheck = validateWorkoutVolume(finalWorkout.distanceKm, userState.profile.history30Days);
  if (volumeCheck.wasCapped && finalWorkout.type !== 'Recovery Walk' && finalWorkout.type !== 'Rest') {
    finalWorkout = {
      ...finalWorkout,
      distanceKm: volumeCheck.validatedDist,
      originalDistanceKm: volumeCheck.originalDist,
      volumeCapped: true,
      capLimitKm: volumeCheck.capLimit,
    };
    overrides.push({
      gate: 'validateWorkoutVolume',
      severity: 'warning',
      message: volumeCheck.reason,
    });
  }

  // Gate 4: Attach Hardcoded HR Target (Zone 2 <= 140 bpm)
  if (!finalWorkout.targetHR) {
    if (finalWorkout.type.includes('Easy') || finalWorkout.type === 'Long Run') {
      finalWorkout.targetHR = `${z2.min}–${z2.max} bpm (Z2 ≤ ${z2.max})`;
    } else if (finalWorkout.type.includes('Tempo') || finalWorkout.type.includes('Threshold')) {
      finalWorkout.targetHR = `${z4.min}–${z4.max} bpm (Z4)`;
    } else if (finalWorkout.type.includes('Interval')) {
      finalWorkout.targetHR = `${z5.min}–${z5.max} bpm (Z5)`;
    } else {
      finalWorkout.targetHR = `< ${z2.max} bpm`;
    }
  }

  // Gate 5: Cadence Warning
  if (cadenceCheck.warning) {
    overrides.push({
      gate: 'evaluateCadence',
      severity: 'info',
      message: cadenceCheck.message,
    });
  }

  return {
    finalWorkout,
    overrides,
    lockedHardWorkouts,
    hrProfile,
    volumeCheck,
    injuryCheck,
    legDayCheck,
    cadenceCheck,
  };
}

/**
 * Evaluates a 7-day weekly schedule through volume & Leg Day middleware.
 */
export function evaluateWeeklySchedule(schedule, userState) {
  return schedule.map((day, idx) => {
    const prevType = idx > 0 ? schedule[idx - 1].type : userState.today.yesterdayWorkoutType;
    const legCheck = checkLegDayIntegration(prevType, day.type);
    const volCheck =
      day.distanceKm > 0 && day.type !== 'Rest' && day.type !== 'Leg Day' && day.type !== 'Lift'
        ? validateWorkoutVolume(day.distanceKm, userState.profile.history30Days)
        : { wasCapped: false, validatedDist: day.distanceKm, originalDist: day.distanceKm };

    let effectiveType = day.type;
    let effectiveTitle = day.title;
    let effectiveDist = volCheck.validatedDist;
    const flags = [];

    if (legCheck.mustOverride) {
      effectiveType = 'Zone 2 Easy';
      effectiveTitle = 'Easy Run nhẹ (Leg Day Override)';
      effectiveDist = Math.min(effectiveDist || 4.5, 5);
      flags.push('Leg Day Override');
    }
    if (volCheck.wasCapped) {
      flags.push(`+10% Volume Limit (${volCheck.originalDist} km → ${volCheck.validatedDist} km)`);
    }

    return {
      ...day,
      effectiveType,
      effectiveTitle,
      effectiveDist,
      wasCapped: volCheck.wasCapped,
      originalDist: volCheck.originalDist,
      legDayOverridden: legCheck.mustOverride,
      flags,
    };
  });
}

/**
 * Post-Run Review: Compares actual run metrics vs Playbook targets & filters AI feedback through Hardcoded Engine.
 */
export function reviewPostRun(runInput, userState) {
  const hrProfile = calculateHRZones(userState.profile.maxHR, userState.profile.restingHR);
  const z2 = hrProfile.zones.find((z) => z.zone === 2);
  const cadenceCheck = evaluateCadence(runInput.cadence);
  const injuryCheck = checkInjuryStatus(runInput.postKneeScore ?? userState.today.kneeScore);
  const volumeCheck = validateWorkoutVolume(runInput.distanceKm, userState.profile.history30Days);

  const isEasyTarget = runInput.targetType === 'Zone 2 Easy' || runInput.targetType === 'Long Run';
  const targetHRMax = isEasyTarget ? z2.max : hrProfile.zones[3].max;
  const targetHRMin = isEasyTarget ? z2.min : hrProfile.zones[3].min;
  const hrExceeded = runInput.avgHR > targetHRMax;

  const feedback = [];

  if (injuryCheck.isOverride) {
    feedback.push(`[HARD OVERRIDE — AN TOÀN GỐI] ${injuryCheck.reason}`);
  }
  if (hrExceeded) {
    feedback.push(
      `[CẢNH BÁO NHỊP TIM] Avg HR thực tế (${runInput.avgHR} bpm) vượt trần mục tiêu (${targetHRMax} bpm${isEasyTarget ? ` — trần Zone 2 ≤ ${targetHRMax} bpm` : ''}). Theo Playbook (Mục 5), buổi sau cần giảm pace để giữ đúng vùng nhịp tim mục tiêu.`
    );
  } else {
    feedback.push(
      `[NHỊP TIM ĐẠT CHUẨN] Avg HR ${runInput.avgHR} bpm nằm trong vùng mục tiêu (${targetHRMin}–${targetHRMax} bpm).`
    );
  }

  if (volumeCheck.wasCapped) {
    feedback.push(
      `[CẢNH BÁO KHỐI LƯỢNG +10%] Cự ly thực tế (${runInput.distanceKm} km) vượt trần +10% của 30 ngày qua (${volumeCheck.capLimit} km). Không tăng tải thêm trong 3–4 tuần tới (4-Week Adaptation Lock).`
    );
  }

  if (cadenceCheck.warning) {
    feedback.push(`[CẢNH BÁO CADENCE] ${cadenceCheck.message}`);
  } else {
    feedback.push(`[CADENCE TỐT] ${cadenceCheck.message}`);
  }

  return {
    comparison: [
      {
        metric: 'Distance',
        actual: `${runInput.distanceKm} km`,
        target: `≤ ${volumeCheck.capLimit} km (+10% cap)`,
        status: volumeCheck.wasCapped ? 'warning' : 'ok',
      },
      {
        metric: 'Avg Pace',
        actual: `${runInput.avgPace} /km`,
        target: runInput.targetPace || '5:45 /km',
        status: 'ok',
      },
      {
        metric: 'Avg Heart Rate',
        actual: `${runInput.avgHR} bpm`,
        target: `${targetHRMin}–${targetHRMax} bpm`,
        status: hrExceeded ? 'warning' : 'ok',
      },
      {
        metric: 'Cadence',
        actual: `${runInput.cadence} spm`,
        target: '≥ 165 spm (Metronome 168–175)',
        status: cadenceCheck.warning ? 'warning' : 'ok',
      },
    ],
    feedback,
    injuryCheck,
    cadenceCheck,
  };
}
