/**
 * HARDCODED SAFETY & MATH ENGINE (Pure JS — Zero LLM Dependency)
 * Enforces non-negotiable safety rules before any workout is rendered to UI.
 */

export const HARD_WORKOUT_TYPES = new Set([
  'Interval',
  'Tempo',
  'Long Run',
  'Zone 4 Interval',
  'Threshold',
  'Repetition',
]);

/**
 * 1. checkInjuryStatus(kneeScore: number)
 * Input: Score 1-5 (1: rất đau, 5: hoàn toàn bình thường)
 * Logic: Nếu kneeScore < 3 -> Override thành "Recovery Walk (20-30 mins)" và khóa các bài tập nặng.
 */
export function checkInjuryStatus(kneeScore) {
  const score = Number(kneeScore);
  if (Number.isNaN(score) || score < 1 || score > 5) {
    throw new RangeError('kneeScore must be a number between 1 and 5');
  }

  if (score < 3) {
    return {
      isOverride: true,
      lockedHardWorkouts: true,
      kneeScore: score,
      overrideWorkout: {
        title: 'Recovery Walk (20-30 mins)',
        type: 'Recovery Walk',
        zone: 'Recovery',
        distanceKm: 2.0,
        durationMin: 25,
        targetHR: '< 115 bpm',
      },
      reason: `Knee Check-in = ${score}/5 (< 3). Hardcoded Safety Engine đã ghi đè buổi tập thành "Recovery Walk (20-30 mins)" và khóa toàn bộ bài tập nặng.`,
    };
  }

  return {
    isOverride: false,
    lockedHardWorkouts: false,
    kneeScore: score,
    overrideWorkout: null,
    reason: `Knee Check-in = ${score}/5. Đủ điều kiện an toàn để chạy theo giáo án.`,
  };
}

/**
 * 2. validateWorkoutVolume(proposedDist: number, history30Days: number[])
 * Logic: Lấy maxDist = max(history30Days).
 * Nếu proposedDist > maxDist * 1.1 -> Cắt giảm cứng proposedDist = maxDist * 1.1 (+10% Volume Limit).
 */
export function validateWorkoutVolume(proposedDist, history30Days) {
  const proposed = Number(proposedDist);
  const validHistory = Array.isArray(history30Days)
    ? history30Days.map(Number).filter((n) => !Number.isNaN(n) && n > 0)
    : [];

  if (validHistory.length === 0) {
    return {
      originalDist: proposed,
      validatedDist: proposed,
      maxDist30Days: 0,
      capLimit: proposed,
      wasCapped: false,
      reason: 'Chưa có lịch sử 30 ngày để áp trần +10%.',
    };
  }

  const maxDist = Math.max(...validHistory);
  const capLimit = Math.round(maxDist * 1.1 * 100) / 100;

  if (proposed > capLimit) {
    return {
      originalDist: proposed,
      validatedDist: capLimit,
      maxDist30Days: maxDist,
      capLimit,
      wasCapped: true,
      reason: `Cự ly đề xuất (${proposed} km) vượt trần +10% so với mốc cao nhất 30 ngày (${maxDist} km -> trần ${capLimit} km). Đã cắt giảm cứng xuống ${capLimit} km.`,
    };
  }

  return {
    originalDist: proposed,
    validatedDist: proposed,
    maxDist30Days: maxDist,
    capLimit,
    wasCapped: false,
    reason: `Cự ly ${proposed} km hợp lệ (trần +10%: ${capLimit} km).`,
  };
}

/**
 * 3. calculateHRZones(maxHR: number, restingHR: number)
 * Thuật toán Karvonen/Daniels tính 5 Vùng nhịp tim theo HRmax cá nhân.
 * Trần Easy Run (Zone 2) khóa theo ngưỡng 79% HRmax của Jack Daniels (VD: HRmax 202 -> Z2 ≤ 160 bpm).
 */
export function calculateHRZones(maxHR, restingHR) {
  const max = Number(maxHR);
  const rest = Number(restingHR);
  const hrr = Math.max(0, max - rest);

  const karvonen = (pct) => Math.round(rest + hrr * pct);

  const rawZ2Max = karvonen(0.70);
  const danielsEasyCap = Math.round(max * 0.79);
  const z2Max = Math.min(rawZ2Max, danielsEasyCap);
  const z2Min = Math.min(karvonen(0.60), z2Max - 5);

  return {
    maxHR: max,
    restingHR: rest,
    hrr,
    danielsEasyCap,
    zones: [
      {
        zone: 1,
        name: 'Zone 1 — Recovery',
        min: karvonen(0.50),
        max: z2Min - 1,
        purpose: 'Phục hồi chủ động, đi bộ nhanh / jog siêu nhẹ',
      },
      {
        zone: 2,
        name: `Zone 2 — Easy Run (Daniels ≤ 79% HRmax = ${z2Max} bpm)`,
        min: z2Min,
        max: z2Max,
        rawMax: rawZ2Max,
        purpose: 'Nền tảng hiếu khí, mao mạch, ty thể, kháng chấn thương',
      },
      {
        zone: 3,
        name: 'Zone 3 — Marathon / Aerobic',
        min: z2Max + 1,
        max: karvonen(0.80),
        purpose: 'Thích nghi tốc độ Marathon (M pace)',
      },
      {
        zone: 4,
        name: 'Zone 4 — Threshold / Tempo',
        min: karvonen(0.80) + 1,
        max: karvonen(0.90),
        purpose: 'Ngưỡng lactate (T pace), nâng sức bền tốc độ',
      },
      {
        zone: 5,
        name: 'Zone 5 — VO2max / Interval',
        min: karvonen(0.90) + 1,
        max: max,
        purpose: 'Công suất hiếu khí tối đa (I pace / vVO2max)',
      },
    ],
  };
}

/**
 * 4. checkLegDayIntegration(yesterdayWorkoutType: string)
 * Logic: Nếu yesterdayWorkoutType == "Leg Day" -> Cấm xếp Interval/Tempo/Long Run hôm nay;
 * tự động chuyển thành Easy Run nhẹ hoặc Rest Day.
 */
export function checkLegDayIntegration(yesterdayWorkoutType, proposedWorkoutType = '') {
  const yesterday = String(yesterdayWorkoutType || '').trim();
  const isLegDay = yesterday.toLowerCase() === 'leg day';
  const isProposedHard = HARD_WORKOUT_TYPES.has(proposedWorkoutType);

  if (isLegDay) {
    return {
      isLegDayYesterday: true,
      blockedHardWorkouts: true,
      mustOverride: isProposedHard,
      recommendedAlternative: {
        title: 'Easy Run nhẹ (30 mins) hoặc Rest Day',
        type: 'Zone 2 Easy',
        zone: 'Zone 2',
        distanceKm: 4.5,
        durationMin: 30,
      },
      reason:
        'Hôm qua là "Leg Day" (nguy cơ DOMS 24-48h). Hardcoded Engine cấm xếp Interval/Tempo/Long Run hôm nay -> tự động chuyển thành Easy Run nhẹ hoặc Rest Day.',
    };
  }

  return {
    isLegDayYesterday: false,
    blockedHardWorkouts: false,
    mustOverride: false,
    recommendedAlternative: null,
    reason: 'Hôm qua không phải Leg Day. Không có xung đột phục hồi cơ chân.',
  };
}

/**
 * 5. evaluateCadence(cadence: number)
 * Logic: Nếu cadence < 165 spm -> Trả về cảnh báo & gợi ý nhịp Metronome mục tiêu (168-175 spm) để bảo vệ gối.
 */
export function evaluateCadence(cadence) {
  const spm = Number(cadence);
  if (Number.isNaN(spm) || spm <= 0) {
    return {
      cadence: 0,
      status: 'unknown',
      warning: false,
      targetMetronomeRange: [168, 175],
      recommendedBpm: 170,
      overstridingRisk: 'Unknown',
      message: 'Chưa có dữ liệu cadence hợp lệ.',
    };
  }

  if (spm < 165) {
    const recommendedBpm = Math.min(175, Math.max(168, Math.round(spm + 8)));
    return {
      cadence: spm,
      status: 'warning',
      warning: true,
      targetMetronomeRange: [168, 175],
      recommendedBpm,
      overstridingRisk: 'High (Overstriding Risk)',
      message: `CẢNH BÁO: Cadence ${spm} spm (< 165 spm) làm tăng lực va đập lên khớp gối. Hãy bật Metronome mục tiêu 168–175 spm (gợi ý: ${recommendedBpm} bpm) để bảo vệ gối.`,
    };
  }

  return {
    cadence: spm,
    status: 'optimal',
    warning: false,
    targetMetronomeRange: [168, 175],
    recommendedBpm: Math.min(175, Math.max(168, spm)),
    overstridingRisk: spm >= 175 ? 'Low' : 'Moderate-Low',
    message: `Cadence ${spm} spm đạt ngưỡng an toàn (≥ 165 spm). Tiếp tục duy trì tiếp đất gần trọng tâm.`,
  };
}
