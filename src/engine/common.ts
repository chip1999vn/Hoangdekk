import {
  buildInitialDynastyGoals,
  buildInitialEspionage,
  computeCorpsCombatPower,
  mulberry32,
} from './initialData';
import type { DynastyGoal, GameState, MilitaryCorps } from './types';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Sinh ID duy nhất cho biên niên / thực thể. Ưu tiên crypto.randomUUID để
 * tránh trùng khi hai hành động xảy ra trong cùng một mili-giây.
 */
let idCounter = 0;

export function newId(prefix: string): string {
  const cryptoObj = typeof globalThis !== 'undefined' ? (globalThis.crypto as Crypto | undefined) : undefined;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return `${prefix}_${cryptoObj.randomUUID().slice(0, 8)}`;
  }
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}

/**
 * Nguồn RNG của lượt: kết hợp rngState (được lưu trong save) với lượt hiện tại
 * và muối riêng cho từng hành động. Nhờ vậy cùng một save vẫn tái lập được
 * trong phiên, nhưng mỗi lần nạp lại save sẽ có dòng ngẫu nhiên mới.
 */
export function deriveRng(state: GameState, salt: number): () => number {
  const base = state.rngState ?? state.seed;
  return mulberry32((base ^ Math.imul(state.turnSequenceId + 1, 0x9e3779b1) ^ salt) >>> 0);
}

/** Bước tiến trạng thái RNG (dùng khi kết thúc tháng). */
export function stepRngState(prev: number): number {
  const rng = mulberry32(prev >>> 0);
  return Math.floor(rng() * 4294967296) >>> 0;
}

export const RANK_LABELS: Record<number, string> = {
  1: 'Chính Nhất Phẩm',
  2: 'Chính Nhị Phẩm',
  3: 'Chính Tam Phẩm',
  4: 'Chính Tứ Phẩm',
  5: 'Chính Ngũ Phẩm',
  6: 'Chính Lục Phẩm',
  7: 'Chính Thất Phẩm',
  8: 'Chính Bát Phẩm',
  9: 'Chính Cửu Phẩm',
};

export function getRankLabel(level: number): string {
  return RANK_LABELS[clamp(level, 1, 9)] ?? 'Chính Ngũ Phẩm';
}

// ----------------------------------------------------------------------------
// IMPERIAL STAT MODIFIERS
// Bốn chỉ số của Hoàng đế (Chính trị / Quân sự / Trí tuệ / Mị lực) và
// Uy vọng quốc gia đều trực tiếp ảnh hưởng tới các phép tính của engine.
// ----------------------------------------------------------------------------

/** Chính trị 0..100 → hiệu suất nông chính ±10% sản lượng lương thực. */
export function getImperialAgriMultiplier(state: GameState): number {
  return 1 + (clamp(state.emperor.politics, 0, 100) - 50) / 500;
}

/** Chính trị 0..100 → hiệu suất thu thuế ±6% (mốc so sánh 70). */
export function getImperialAdminMultiplier(state: GameState): number {
  return 1 + (clamp(state.emperor.politics, 0, 100) - 70) / 500;
}

/** Uy vọng quốc gia 0..100 → thuế thương nghiệp +0..12,5%. */
export function getPrestigeCommerceMultiplier(state: GameState): number {
  return 1 + clamp(state.nation.nationalPrestige, 0, 100) / 800;
}

/** Quân sự 0..100 → chiến lực chiến dịch ±10% (mốc so sánh 70). */
export function getImperialWarMultiplier(state: GameState): number {
  return clamp(1 + (clamp(state.emperor.military, 0, 100) - 70) / 300, 0.9, 1.15);
}

/** Chiến lực quân đoàn sau khi cộng thêm tài thống soái của Hoàng đế. */
export function computeImperialCombatPower(state: GameState, corps: MilitaryCorps): number {
  return Math.round(computeCorpsCombatPower(corps) * getImperialWarMultiplier(state));
}

export function syncDynastyGoalsState(state: GameState): GameState {
  const existing = state.dynastyGoals ?? buildInitialDynastyGoals();
  const activeOfficials = state.officials.filter((o) => o.isAlive && !o.isDismissed);
  const avgCorruption =
    activeOfficials.length > 0
      ? activeOfficials.reduce((s, o) => s + o.corruption, 0) / activeOfficials.length
      : 0;
  const esp = state.espionage ?? buildInitialEspionage();
  const purgedCount = esp.purgedCorruptCount + (state.reignStats?.corruptPurged ?? 0);
  const subduedCount = (state.foreignPowers ?? []).filter((f) => f.stance === 'Đã quy phục').length;
  const projectSum = Object.values(state.projects ?? {}).reduce((s, v) => s + v, 0);
  const hasHeirOrNextGen = Boolean(state.crownPrinceId) || (state.generation ?? 1) >= 2;
  const tributeReceived = state.reignStats?.tributeReceived ?? 0;
  const grainTrades = state.reignStats?.grainTrades ?? 0;

  const updatedGoals: DynastyGoal[] = existing.map((g) => {
    if (g.completed) return g;
    let met = false;
    switch (g.id) {
      case 'goal_morale_stability':
        met = state.nation.morale >= 85 && state.nation.stability >= 85;
        break;
      case 'goal_clean_court':
        met = avgCorruption < 18 && purgedCount >= 1;
        break;
      case 'goal_subdue_border':
        met = subduedCount >= 2;
        break;
      case 'goal_grand_projects':
        met = projectSum >= 6;
        break;
      case 'goal_dynasty_heir':
        met = hasHeirOrNextGen;
        break;
      case 'goal_tribute_flow':
        met = tributeReceived >= 500000;
        break;
      case 'goal_grain_mastery':
        met = grainTrades >= 12;
        break;
      default:
        met = g.completed;
    }
    return met ? { ...g, completed: true } : g;
  });

  return {
    ...state,
    dynastyGoals: updatedGoals,
  };
}
