import {
  ASSETS,
  GRAIN_BASE_PRICE,
  NATIONAL_POLICIES_META,
  NATIONAL_PROJECTS_META,
  buildInitialGrainMarket,
  buildInitialProjects,
  buildInitialReignStats,
  createMonthKey,
  getSeasonalGrainFactor,
  hydrateMilitaryState,
} from './initialData';
import type {
  BudgetForecast,
  ChronicleEntry,
  Department,
  GameState,
  GrainMarketState,
  Memorial,
  NationalProjectId,
  Official,
  PolicyId,
  PoliticalFaction,
} from './types';
import {
  clamp,
  deriveRng,
  getImperialAdminMultiplier,
  getImperialAgriMultiplier,
  getPrestigeCommerceMultiplier,
  getRankLabel,
  newId,
  syncDynastyGoalsState,
} from './common';
import { applyGlobalTroopDelta } from './military';

export interface FoodBalance {
  produced: number;
  consumed: number;
  delta: number;
}

/**
 * Cân đối lương thực hàng tháng: sản lượng theo Nông nghiệp quốc gia (đã gồm
 * thủy lợi, quốc sách và hiệu suất nông chính của Hoàng đế) trừ đi dân số và
 * quân lương. Dùng chung cho dự toán trên UI và cho advanceMonth.
 */
export function calculateFoodBalance(state: GameState): FoodBalance {
  const hydratedMil = hydrateMilitaryState(state.military, state.nation.militaryPower);
  const corpsGrainUpkeep = (hydratedMil.corps ?? []).reduce(
    (sum, c) => sum + Math.round((c.troops / 1000) * c.monthlyGrainPer1k),
    0
  );
  const projects = state.projects ?? buildInitialProjects();
  const activePolicies = state.activePolicies ?? [];
  const irrigationBonus =
    1 + (projects.IRRIGATION ?? 0) * 0.12 + (activePolicies.includes('LIGHT_TAX_FARM') ? 0.1 : 0);

  // Địa phương ảnh hưởng trực tiếp: nông nghiệp các châu quận và thiên tai.
  const provinces = state.provinces ?? [];
  const avgProvinceAgri =
    provinces.length > 0
      ? provinces.reduce((sum, p) => sum + p.agriculture, 0) / provinces.length
      : state.nation.agriculture;
  const provinceAgriFactor = clamp(1 + (avgProvinceAgri - 50) / 250, 0.8, 1.2);
  const disasterProvinces = provinces.filter((p) => p.disaster !== 'Bình an').length;
  const disasterFoodPenalty = 1 - Math.min(0.18, disasterProvinces * 0.025);

  const produced = Math.round(
    state.nation.agriculture *
      650 *
      irrigationBonus *
      getImperialAgriMultiplier(state) *
      provinceAgriFactor *
      disasterFoodPenalty
  );
  const consumed = Math.round(state.nation.population / 520) + corpsGrainUpkeep;

  return { produced, consumed, delta: produced - consumed };
}

/** Sức chứa kho lương Thường Bình Thương (thạch). Vượt ngưỡng sẽ ẩm mốc hao hụt. */
export function calculateGranaryCapacity(state: GameState): number {
  const projects = state.projects ?? buildInitialProjects();
  return 450000 + (projects.GRANARY ?? 0) * 150000;
}

/**
 * Quân số tối đa nền kinh tế có thể duy trì: phần lương thực dôi dư sau khi
 * nuôi dân chúng (giữ lại 10% dự phòng), quy đổi theo mức tiêu thụ quân lương
 * bình quân 185 thạch / 1.000 binh / tháng.
 * Vượt ngưỡng này, quân sĩ sẽ đào ngũ vì thiếu lương.
 */
export function calculateSustainableTroops(state: GameState): number {
  const food = calculateFoodBalance(state);
  const civilianConsumption = Math.round(state.nation.population / 520);
  const surplus = Math.max(0, food.produced - civilianConsumption);
  const grainPerThousand = 185;
  const sustainable = (surplus * 0.9 * 1000) / grainPerThousand;
  return Math.max(20000, Math.floor(sustainable / 1000) * 1000);
}

/**
 * Giá lương thực thị trường (lượng bạc / 1 thạch), biến động theo mùa vụ,
 * mức dự trữ kho, tình hình nông nghiệp, uy vọng, chiến tranh và áp lực
 * giao dịch gần đây (pricePressure).
 */
export function calculateGrainPrice(
  state: GameState,
  overrides?: { month?: number; pressure?: number }
): number {
  const market = state.grainMarket ?? buildInitialGrainMarket(state.date.month);
  const month = overrides?.month ?? state.date.month;
  const pressure = overrides?.pressure ?? market.pricePressure;
  const seasonal = getSeasonalGrainFactor(month);
  const food = calculateFoodBalance(state);
  const coverMonths = state.nation.foodStock / Math.max(1, food.consumed);
  const scarcity =
    coverMonths < 1 ? 1.35 : coverMonths < 2.5 ? 1.16 : coverMonths > 10 ? 0.84 : coverMonths > 6 ? 0.93 : 1;
  const agriFactor = state.nation.agriculture >= 75 ? 0.93 : state.nation.agriculture <= 50 ? 1.08 : 1;
  const prestigeDiscount = 1 - clamp(state.nation.nationalPrestige, 0, 100) / 1000;
  const warPremium = (state.foreignPowers ?? []).some((p) => p.stance === 'Giao chiến') ? 1.06 : 1;
  const pressureFactor = 1 + clamp(pressure, -0.35, 0.35);
  const raw =
    GRAIN_BASE_PRICE * seasonal * scarcity * agriFactor * prestigeDiscount * warPremium * pressureFactor;
  return Math.max(10, Math.round(raw));
}

export const GRAIN_TRADE_LIMIT_PER_MONTH = 3;

export const GRAIN_TRADE_MAX_AMOUNT = 60000;

export type GrainTradeDirection = 'BUY' | 'SELL';

/**
 * Giao dịch tại Chợ Lương: mua khi giáp hạt, bán khi được mùa.
 * Mỗi tháng tối đa 3 lệnh, mỗi lệnh tối đa 60.000 thạch, không tốn Tinh lực.
 * Mua nhiều đẩy giá lên (pricePressure +), bán nhiều kéo giá xuống.
 */
export function tradeGrain(
  state: GameState,
  direction: GrainTradeDirection,
  amount: number
): { nextState: GameState; message: string; error?: string } {
  const qty = Math.round(amount);
  if (!Number.isFinite(qty) || qty <= 0) {
    return { nextState: state, message: '', error: 'Số lượng lương thực giao dịch phải lớn hơn 0.' };
  }
  if (qty > GRAIN_TRADE_MAX_AMOUNT) {
    return {
      nextState: state,
      message: '',
      error: `Mỗi lệnh chỉ giao dịch tối đa ${GRAIN_TRADE_MAX_AMOUNT.toLocaleString('vi-VN')} thạch.`,
    };
  }
  const market: GrainMarketState = state.grainMarket ?? buildInitialGrainMarket(state.date.month);
  if (market.tradesThisMonth >= GRAIN_TRADE_LIMIT_PER_MONTH) {
    return {
      nextState: state,
      message: '',
      error: `Chợ Lương đã nhận tối đa ${GRAIN_TRADE_LIMIT_PER_MONTH} lệnh trong tháng này, chờ sang tháng sau.`,
    };
  }

  const unitPrice = calculateGrainTradePrice(state, direction);
  const totalSilver = unitPrice * qty;

  if (direction === 'BUY') {
    if (state.nation.treasury < totalSilver) {
      return {
        nextState: state,
        message: '',
        error: `Quốc khố cần ${totalSilver.toLocaleString('vi-VN')} lượng để mua ${qty.toLocaleString('vi-VN')} thạch (giá ${unitPrice} lượng/thạch).`,
      };
    }
    const capacity = calculateGranaryCapacity(state);
    const pressureStep = Math.round((qty / GRAIN_TRADE_MAX_AMOUNT) * 4) / 100; // tối đa +0.04
    const nextMarket: GrainMarketState = {
      ...market,
      tradesThisMonth: market.tradesThisMonth + 1,
      totalBought: market.totalBought + qty,
      pricePressure: clamp(Number((market.pricePressure + pressureStep).toFixed(3)), -0.35, 0.35),
    };
    const msg = `Mua nhập ${qty.toLocaleString('vi-VN')} thạch lương tại Chợ Lương (${unitPrice} lượng/thạch), xuất ${totalSilver.toLocaleString('vi-VN')} lượng.`;
    const overflowNote =
      state.nation.foodStock + qty > capacity
        ? ' Lưu ý: vượt sức chứa Thường Bình Thương, phần dư sẽ hao hụt dần.'
        : '';
    return {
      nextState: syncDynastyGoalsState({
        ...state,
        turnSequenceId: state.turnSequenceId + 1,
        grainMarket: nextMarket,
        nation: {
          ...state.nation,
          treasury: state.nation.treasury - totalSilver,
          foodStock: state.nation.foodStock + qty,
          commerce: clamp(state.nation.commerce + (qty >= 20000 ? 1 : 0), 0, 100),
        },
        reignStats: {
          ...(state.reignStats ?? buildInitialReignStats()),
          grainTrades: (state.reignStats?.grainTrades ?? 0) + 1,
        },
      }),
      message: msg + overflowNote,
    };
  }

  // SELL
  if (state.nation.foodStock < qty) {
    return {
      nextState: state,
      message: '',
      error: `Kho chỉ còn ${state.nation.foodStock.toLocaleString('vi-VN')} thạch, không đủ để bán ${qty.toLocaleString('vi-VN')} thạch.`,
    };
  }
  const pressureStep = Math.round((qty / GRAIN_TRADE_MAX_AMOUNT) * 4) / 100;
  const nextMarket: GrainMarketState = {
    ...market,
    tradesThisMonth: market.tradesThisMonth + 1,
    totalSold: market.totalSold + qty,
    pricePressure: clamp(Number((market.pricePressure - pressureStep).toFixed(3)), -0.35, 0.35),
  };
  const msg = `Bán xuất ${qty.toLocaleString('vi-VN')} thạch lương tại Chợ Lương (${unitPrice} lượng/thạch), thu về ${totalSilver.toLocaleString('vi-VN')} lượng.`;
  return {
    nextState: syncDynastyGoalsState({
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      grainMarket: nextMarket,
      nation: {
        ...state.nation,
        treasury: state.nation.treasury + totalSilver,
        foodStock: state.nation.foodStock - qty,
        commerce: clamp(state.nation.commerce + (qty >= 20000 ? 1 : 0), 0, 100),
      },
      reignStats: {
        ...(state.reignStats ?? buildInitialReignStats()),
        grainTrades: (state.reignStats?.grainTrades ?? 0) + 1,
      },
    }),
    message: msg,
  };
}

/** Giá mua / bán thực tế tại Chợ Lương (đã gồm phí giao dịch 3%). */
export function calculateGrainTradePrice(
  state: GameState,
  direction: GrainTradeDirection
): number {
  const base = calculateGrainPrice(state);
  return direction === 'BUY' ? Math.round(base * 1.03) : Math.max(1, Math.round(base * 0.97));
}

/**
 * Lễ vật hòa đàm: Mị lực Hoàng đế và Uy vọng quốc gia giảm giá (tối thiểu 60%).
 * Làm tròn 500 lượng để số liệu hiển thị trên UI khớp với engine.
 */

export function calculateBudgetForecast(state: GameState): BudgetForecast {
  const activeOfficials = state.officials.filter((o) => o.isAlive && !o.isDismissed);

  const revenueMinister = activeOfficials.find((o) => o.department === 'Hộ bộ');
  const adminEfficiency = revenueMinister
    ? 0.85 + (revenueMinister.politics + revenueMinister.intelligence) / 600
    : 0.78;

  const stabilityFactor = 0.65 + (state.nation.stability / 100) * 0.45;
  const moraleFactor = 0.7 + (state.nation.morale / 100) * 0.35;

  const projects = state.projects ?? buildInitialProjects();
  const activePolicies = state.activePolicies ?? [];
  const hasMaritimeTrade = activePolicies.includes('MARITIME_TRADE');
  const tradeBonus = 1 + (projects.TRADE_ROADS ?? 0) * 0.1 + (hasMaritimeTrade ? 0.18 : 0);

  const popUnits = state.nation.population / 1000000; // millions
  const baseTax =
    popUnits *
    (state.nation.taxRate * 480) *
    (0.75 + state.nation.agriculture / 180) *
    adminEfficiency *
    getImperialAdminMultiplier(state) *
    stabilityFactor *
    moraleFactor;

  const commerceIncome =
    popUnits *
    (state.nation.commerce * 62) *
    (1 + state.nation.taxRate / 120) *
    getPrestigeCommerceMultiplier(state) *
    stabilityFactor *
    tradeBonus;

  const avgCorruption =
    activeOfficials.length > 0
      ? activeOfficials.reduce((acc, o) => acc + o.corruption, 0) / activeOfficials.length
      : 0;

  const grossIncome = Math.round(baseTax + commerceIncome);
  const corruptionLoss = Math.round(grossIncome * clamp(avgCorruption / 240, 0.02, 0.38));

  const officialSalaries = activeOfficials.reduce((sum, o) => sum + o.salary, 0);
  const policyUpkeep = activePolicies.reduce((sum, pid) => {
    const meta = NATIONAL_POLICIES_META.find((p) => p.id === pid);
    return sum + (meta?.upkeepMonthly ?? 0);
  }, 0);

  const hydratedMil = hydrateMilitaryState(state.military, state.nation.militaryPower);
  const corpsSilverUpkeep = (hydratedMil.corps ?? []).reduce(
    (sum, c) => sum + Math.round((c.troops / 1000) * c.monthlySilverPer1k),
    0
  );
  const militaryUpkeep = corpsSilverUpkeep + policyUpkeep;

  const netMonthlyDelta =
    Math.round(baseTax) +
    Math.round(commerceIncome) -
    corruptionLoss -
    officialSalaries -
    militaryUpkeep;

  const foodBalance = calculateFoodBalance(state);

  // Dự toán triều cống chư hầu: cộng riêng ngoài netMonthlyDelta để không bị
  // tính trùng (advanceMonth cộng trực tiếp vào ngân khố sau âm mưu).
  const monthlyTributeIncome = (state.foreignPowers ?? []).reduce((sum, fp) => {
    if (fp.stance !== 'Đã quy phục') return sum;
    const perMonth =
      (fp.tributePerMonth ?? 0) > 0
        ? fp.tributePerMonth ?? 0
        : Math.max(3000, Math.round((fp.lootSilver * 0.08) / 1000) * 1000);
    return sum + perMonth;
  }, 0);

  return {
    monthlyTaxIncome: Math.round(baseTax),
    monthlyCommerceIncome: Math.round(commerceIncome),
    monthlyCorruptionLoss: corruptionLoss,
    monthlyOfficialSalaries: officialSalaries,
    monthlyMilitaryUpkeep: militaryUpkeep,
    monthlyTributeIncome,
    netMonthlyDelta,
    netAnnualDelta: (netMonthlyDelta + monthlyTributeIncome) * 12,
    monthlyFoodProduced: foodBalance.produced,
    monthlyFoodConsumed: foodBalance.consumed,
    netFoodDelta: foodBalance.delta,
  };
}

export function resolveMemorialOption(
  state: GameState,
  memorialId: string,
  optionId: string
): { nextState: GameState; error?: string } {
  const memIndex = state.memorials.findIndex((m) => m.id === memorialId);
  if (memIndex === -1) {
    return { nextState: state, error: 'Không tìm thấy tấu chương này.' };
  }

  const memorial = state.memorials[memIndex];
  if (memorial.status === 'RESOLVED') {
    return { nextState: state, error: 'Tấu chương này đã được phê chuẩn trong tháng.' };
  }

  const option = memorial.options.find((o) => o.id === optionId);
  if (!option) {
    return { nextState: state, error: 'Phương án xử lý không hợp lệ.' };
  }

  const { effect } = option;
  if (state.emperor.actionPoints < effect.apCost) {
    return {
      nextState: state,
      error: `Không đủ Tinh lực (cần ${effect.apCost} điểm). Hãy kết thúc tháng để hồi phục.`,
    };
  }

  if (effect.treasuryDelta < 0 && state.nation.treasury + effect.treasuryDelta < 0) {
    return {
      nextState: state,
      error: `Quốc khố không đủ ${Math.abs(effect.treasuryDelta).toLocaleString('vi-VN')} lượng bạc để thi hành.`,
    };
  }

  const nextOfficials = state.officials.map((o) => {
    if (o.id !== memorial.authorId) return o;
    return {
      ...o,
      loyalty: clamp(o.loyalty + effect.officialLoyaltyDelta, 0, 100),
      corruption: clamp(o.corruption + effect.officialCorruptionDelta, 0, 100),
    };
  });

  const nextMemorials = state.memorials.map((m) =>
    m.id === memorialId
      ? {
          ...m,
          status: 'RESOLVED' as const,
          chosenOptionId: optionId,
          chosenLabel: option.label,
        }
      : m
  );

  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  const newChronicle: ChronicleEntry = {
    id: newId('chr'),
    dateLabel,
    category: 'TRIỀU CHÍNH',
    text: effect.chronicleNote,
  };

  const prevStats = state.reignStats ?? buildInitialReignStats();
  const milUpdated = applyGlobalTroopDelta(state, effect.militaryDelta);
  const updatedState: GameState = {
    ...state,
    turnSequenceId: state.turnSequenceId + 1,
    emperor: {
      ...state.emperor,
      actionPoints: state.emperor.actionPoints - effect.apCost,
      prestige: clamp(state.emperor.prestige + effect.prestigeDelta, 0, 100),
    },
    military: milUpdated.military,
    nation: {
      ...state.nation,
      treasury: Math.max(0, state.nation.treasury + effect.treasuryDelta),
      morale: clamp(state.nation.morale + effect.moraleDelta, 0, 100),
      stability: clamp(state.nation.stability + effect.stabilityDelta, 0, 100),
      agriculture: clamp(state.nation.agriculture + effect.agricultureDelta, 0, 100),
      commerce: clamp(state.nation.commerce + effect.commerceDelta, 0, 100),
      militaryPower: milUpdated.totalTroops,
      foodStock: Math.max(0, state.nation.foodStock + effect.foodDelta),
      nationalPrestige: clamp(state.nation.nationalPrestige + Math.round(effect.prestigeDelta / 2), 0, 100),
    },
    officials: nextOfficials,
    memorials: nextMemorials,
    reignStats: {
      ...prevStats,
      memorialsResolved: prevStats.memorialsResolved + 1,
    },
    chronicle: [newChronicle, ...state.chronicle].slice(0, 60),
  };

  return {
    nextState: syncDynastyGoalsState(updatedState),
  };
}

export type OfficialActionType =
  | 'REWARD'
  | 'INVESTIGATE'
  | 'REPRIMAND'
  | 'PROMOTE'
  | 'DEMOTE'
  | 'DISMISS';

export function performOfficialAction(
  state: GameState,
  officialId: string,
  action: OfficialActionType
): { nextState: GameState; message: string; error?: string } {
  const target = state.officials.find((o) => o.id === officialId && o.isAlive && !o.isDismissed);
  if (!target) {
    return { nextState: state, message: '', error: 'Không tìm thấy đại thần đang tại chức.' };
  }

  if (state.emperor.actionPoints < 1) {
    return {
      nextState: state,
      message: '',
      error: 'Tinh lực tháng này đã cạn. Hãy kết thúc tháng để tiếp tục triều chính.',
    };
  }

  if (action === 'REWARD' && state.nation.treasury < 15000) {
    return { nextState: state, message: '', error: 'Quốc khố không đủ 15.000 lượng bạc.' };
  }
  if (action === 'PROMOTE' && target.rankLevel <= 1) {
    return { nextState: state, message: '', error: `${target.name} đã ở phẩm cấp cao nhất.` };
  }
  if (action === 'PROMOTE' && state.nation.treasury < 10000) {
    return { nextState: state, message: '', error: 'Quốc khố không đủ 10.000 lượng lễ phong.' };
  }
  if (action === 'DEMOTE' && target.rankLevel >= 9) {
    return { nextState: state, message: '', error: `${target.name} đã ở phẩm cấp thấp nhất.` };
  }

  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  let nextTreasury = state.nation.treasury;
  let nextStability = state.nation.stability;
  let nextMorale = state.nation.morale;
  let nextPrestige = state.emperor.prestige;
  let factionRipple = 0;
  let message = '';
  let chronicleText = '';

  const nextOfficials = state.officials.map((o) => {
    if (o.id !== officialId) return o;

    switch (action) {
      case 'REWARD': {
        nextTreasury -= 15000;
        nextPrestige = clamp(nextPrestige + 2, 0, 100);
        factionRipple = 2;
        message = `Đã ban thưởng 15.000 lượng bạc cho ${o.name}, phe ${o.faction ?? 'triều đình'} thêm phần gắn bó.`;
        chronicleText = `Ban thưởng 15.000 lượng cho ${o.department} ${o.name}.`;
        return {
          ...o,
          loyalty: clamp(o.loyalty + 12, 0, 100),
          prestige: clamp(o.prestige + 4, 0, 100),
        };
      }
      case 'INVESTIGATE': {
        message =
          o.corruption >= 40
            ? `Phát hiện ${o.name} có dấu hiệu tham nhũng nghiêm trọng (Mức ${o.corruption}/100)!`
            : `Kết quả điều tra cho thấy ${o.name} thanh liêm giữ phép (Tham nhũng ${o.corruption}/100).`;
        chronicleText = `Sai Hình bộ mật tra hành trạng của ${o.name}.`;
        return {
          ...o,
          corruptionKnown: true,
          loyalty: clamp(o.loyalty - (o.corruption >= 40 ? 10 : 3), 0, 100),
        };
      }
      case 'REPRIMAND': {
        const recovered = o.corruption >= 35 ? Math.round(o.corruption * 600) : 0;
        nextTreasury += recovered;
        nextStability = clamp(nextStability + 2, 0, 100);
        factionRipple = -2;
        message =
          recovered > 0
            ? `Quở trách ${o.name} trước triều, thu hồi ${recovered.toLocaleString('vi-VN')} lượng tang vật.`
            : `Đã răn đe ${o.name}, kỷ cương triều đình được siết chặt.`;
        chronicleText = `Khiển trách ${o.department} ${o.name} tại triều đường.`;
        return {
          ...o,
          corruptionKnown: true,
          corruption: clamp(o.corruption - 15, 0, 100),
          loyalty: clamp(o.loyalty - 8, 0, 100),
        };
      }
      case 'PROMOTE': {
        nextTreasury -= 10000;
        const newRankLevel = o.rankLevel - 1;
        const newRankLabel = getRankLabel(newRankLevel);
        const newSalary = o.salary + 700;
        factionRipple = 3;
        message = `Thăng ${o.name} lên ${newRankLabel}, bổng lộc thành ${newSalary.toLocaleString('vi-VN')} lượng/tháng.`;
        chronicleText = `Thăng phẩm trật cho ${o.name} lên ${newRankLabel}.`;
        return {
          ...o,
          rankLevel: newRankLevel,
          rankLabel: newRankLabel,
          salary: newSalary,
          loyalty: clamp(o.loyalty + 14, 0, 100),
          prestige: clamp(o.prestige + 8, 0, 100),
        };
      }
      case 'DEMOTE': {
        const newRankLevel = o.rankLevel + 1;
        const newRankLabel = getRankLabel(newRankLevel);
        const newSalary = Math.max(800, o.salary - 500);
        nextStability = clamp(nextStability + 1, 0, 100);
        factionRipple = -3;
        message = `Giáng chức ${o.name} xuống ${newRankLabel}, giảm bổng lộc còn ${newSalary.toLocaleString('vi-VN')} lượng/tháng.`;
        chronicleText = `Giáng phẩm trật của ${o.department} ${o.name} xuống ${newRankLabel}.`;
        return {
          ...o,
          rankLevel: newRankLevel,
          rankLabel: newRankLabel,
          salary: newSalary,
          loyalty: clamp(o.loyalty - 12, 0, 100),
          prestige: clamp(o.prestige - 6, 0, 100),
        };
      }
      case 'DISMISS': {
        const seized = o.corruption >= 40 ? o.corruption * 1200 : 0;
        nextTreasury += seized;
        nextStability = clamp(nextStability + (o.corruption >= 40 ? 4 : -6), 0, 100);
        nextMorale = clamp(nextMorale + (o.corruption >= 40 ? 5 : -3), 0, 100);
        factionRipple = o.corruption >= 40 ? -1 : -5;
        message =
          seized > 0
            ? `Bãi chức và tịch thu gia sản tham quan ${o.name}, sung công ${seized.toLocaleString('vi-VN')} lượng bạc!`
            : `Đã bãi nhiệm ${o.name} khỏi chức vụ ${o.department}.`;
        chronicleText = `Bãi miễn chức vụ ${o.department} của ${o.name}${seized > 0 ? ', tịch thu ' + seized.toLocaleString('vi-VN') + ' lượng' : ''}.`;
        return {
          ...o,
          isDismissed: true,
        };
      }
    }
  });

  // Apply faction ripple across active peers
  const rippledOfficials = nextOfficials.map((o) => {
    if (
      factionRipple !== 0 &&
      o.id !== officialId &&
      o.isAlive &&
      !o.isDismissed &&
      target.faction &&
      o.faction === target.faction
    ) {
      return {
        ...o,
        loyalty: clamp(o.loyalty + factionRipple, 0, 100),
      };
    }
    return o;
  });

  // If dismissed, appoint from candidatePool first if available, else create clean junior replacement
  let finalOfficials = rippledOfficials;
  let nextCandidatePool = state.candidatePool ?? [];

  if (action === 'DISMISS') {
    const matchingCandidate =
      nextCandidatePool.find((c) => c.department === target.department) ?? nextCandidatePool[0];
    if (matchingCandidate) {
      const appointed: Official = {
        ...matchingCandidate,
        department: target.department,
        rankLevel: 3,
        rankLabel: getRankLabel(3),
        salary: 2400,
      };
      nextCandidatePool = nextCandidatePool.filter((c) => c.id !== matchingCandidate.id);
      finalOfficials = [...rippledOfficials, appointed];
      message += ` Bổ nhiệm ${appointed.name} từ danh sách hiền tài kế nhiệm ${target.department}.`;
    } else {
      const rng = deriveRng(state, 101);
      const replacementNames = ['Trình Dực', 'Hứa Văn Chương', 'Dương Tố Thanh', 'Phạm Trọng Yêm'];
      const repName = replacementNames[Math.floor(rng() * replacementNames.length)];
      const replacement: Official = {
        id: `off_rep_${state.turnSequenceId}_${target.department}`,
        name: repName,
        age: 34 + Math.floor(rng() * 10),
        birthMonth: ((state.date.month + 4) % 12) + 1,
        gender: 'Nam',
        portrait:
          target.department === 'Thái úy' || target.department === 'Binh bộ'
            ? ASSETS.ministerMartial
            : ASSETS.ministerScholar,
        department: target.department,
        rankLabel: 'Chính Tam Phẩm',
        rankLevel: 3,
        salary: 2200,
        politics: 68 + Math.floor(rng() * 14),
        military: target.department === 'Binh bộ' || target.department === 'Thái úy' ? 76 : 42,
        intelligence: 72 + Math.floor(rng() * 12),
        loyalty: 80,
        corruption: 8 + Math.floor(rng() * 14),
        corruptionKnown: false,
        prestige: 52,
        health: 90,
        clanName: 'Hàn Môn',
        faction: 'Hàn Lâm',
        traits: ['Trung thành', 'Thông minh'],
        goal: 'Tận tụy chứng minh năng lực sau khi được tân vương trọng dụng.',
        lifeStage: 'Tại chức',
        isAlive: true,
        isDismissed: false,
      };
      finalOfficials = [...rippledOfficials, replacement];
      message += ` Bổ nhiệm ${repName} tạm quyền ${target.department}.`;
    }
  }

  return {
    nextState: {
      ...state,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
        prestige: nextPrestige,
      },
      nation: {
        ...state.nation,
        treasury: nextTreasury,
        stability: nextStability,
        morale: nextMorale,
      },
      officials: finalOfficials,
      candidatePool: nextCandidatePool,
      chronicle: [
        {
          id: newId('chr_off'),
          dateLabel,
          category: 'NHÂN SỰ' as const,
          text: chronicleText,
        },
        ...state.chronicle,
      ].slice(0, 60),
    },
    message,
  };
}

export function holdImperialExam(state: GameState): { nextState: GameState; message: string; error?: string } {
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để mở Khoa cử tuyển sĩ.' };
  }
  const examCost = calculateImperialExamCost(state);
  if (state.nation.treasury < examCost) {
    return {
      nextState: state,
      message: '',
      error: `Quốc khố cần ${examCost.toLocaleString('vi-VN')} lượng bạc tổ chức trường thi.`,
    };
  }

  const existingPool = state.candidatePool ?? [];
  if (existingPool.length >= 8) {
    return {
      nextState: state,
      message: '',
      error: 'Kho hiền tài dự bị đã đủ 8 nhân sĩ, hãy bổ nhiệm trước khi mở khoa thi mới.',
    };
  }

  const rng = deriveRng(state, 103 + existingPool.length * 19);
  const scholarPool = [
    { name: 'Ôn Ngạn Bác', clan: 'Thái Nguyên Ôn Thị', gender: 'Nam' as const, faction: 'Hàn Lâm' as PoliticalFaction },
    { name: 'Thẩm Quát', clan: 'Tiền Đường Thẩm Thị', gender: 'Nam' as const, faction: 'Thanh Lưu' as PoliticalFaction },
    { name: 'Thượng Quan Uyển', clan: 'Thiểm Châu Thượng Quan', gender: 'Nữ' as const, faction: 'Hàn Lâm' as PoliticalFaction },
    { name: 'Địch Nhân Kiệt', clan: 'Tịnh Châu Địch Thị', gender: 'Nam' as const, faction: 'Thanh Lưu' as PoliticalFaction },
    { name: 'Tân Khí Tật', clan: 'Tế Nam Tân Thị', gender: 'Nam' as const, faction: 'Huân Quý' as PoliticalFaction },
    { name: 'Tạ Đạo Uẩn', clan: 'Trần Quận Tạ Thị', gender: 'Nữ' as const, faction: 'Thanh Lưu' as PoliticalFaction },
  ];
  const depts: Department[] = ['Lại bộ', 'Hộ bộ', 'Lễ bộ', 'Binh bộ', 'Hình bộ', 'Công bộ'];

  const picks: Official[] = [];
  for (let i = 0; i < 2; i++) {
    const tpl = scholarPool[Math.floor(rng() * scholarPool.length)];
    const dept = depts[Math.floor(rng() * depts.length)];
    const isMil = dept === 'Binh bộ';
    picks.push({
      id: newId(`cand_ex_${state.date.totalMonthsElapsed}_${i}`),
      name: tpl.name,
      age: 24 + Math.floor(rng() * 14),
      birthMonth: ((state.date.month + i * 3) % 12) + 1,
      gender: tpl.gender,
      portrait: isMil
        ? ASSETS.ministerMartial
        : tpl.gender === 'Nữ'
        ? ASSETS.ministerScholar
        : ASSETS.ministerCivil,
      department: dept,
      rankLabel: 'Chính Ngũ Phẩm',
      rankLevel: 5,
      salary: 1800,
      politics: 74 + Math.floor(rng() * 18),
      military: isMil ? 78 + Math.floor(rng() * 16) : 34 + Math.floor(rng() * 25),
      intelligence: 78 + Math.floor(rng() * 18),
      loyalty: 82 + Math.floor(rng() * 12),
      corruption: 4 + Math.floor(rng() * 12),
      corruptionKnown: true,
      prestige: 50 + Math.floor(rng() * 18),
      health: 94,
      clanName: tpl.clan,
      faction: tpl.faction,
      traits: ['Thông minh', 'Trung thành'],
      goal: 'Đem sở học phò tá minh quân qua kỳ thi Đình.',
      lifeStage: 'Tại chức',
      isAlive: true,
      isDismissed: false,
    });
  }

  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  const msg = `Kỳ khoa cử hoàn tất! Tuyển chọn được ${picks[0].name} và ${picks[1].name} vào danh sách hiền tài (chi phí ${examCost.toLocaleString('vi-VN')} lượng nhờ Trí tuệ của Bệ hạ).`;

  return {
    nextState: {
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
        prestige: clamp(state.emperor.prestige + 4, 0, 100),
      },
      nation: {
        ...state.nation,
        treasury: state.nation.treasury - examCost,
        morale: clamp(state.nation.morale + 3, 0, 100),
        nationalPrestige: clamp(state.nation.nationalPrestige + 3, 0, 100),
      },
      candidatePool: [...existingPool, ...picks],
      chronicle: [
        {
          id: newId('chr_exam'),
          dateLabel,
          category: 'NHÂN SỰ' as const,
          text: `Mở khoa cử chiêu hiền, tuyển được ${picks[0].name} và ${picks[1].name}.`,
        },
        ...state.chronicle,
      ].slice(0, 60),
    },
    message: msg,
  };
}

/** Chi phí khoa cử: Trí tuệ Hoàng đế giảm tối đa 30% (làm tròn 500 lượng). */
export function calculateImperialExamCost(state: GameState): number {
  const discount = clamp(1 - (clamp(state.emperor.intelligence, 0, 100) - 60) / 400, 0.7, 1);
  return Math.round((35000 * discount) / 500) * 500;
}

export function appointCandidateToDepartment(
  state: GameState,
  candidateId: string,
  targetDept: Department
): { nextState: GameState; message: string; error?: string } {
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để ban chiếu bổ nhiệm.' };
  }

  const pool = state.candidatePool ?? [];
  const candidate = pool.find((c) => c.id === candidateId);
  if (!candidate) {
    return { nextState: state, message: '', error: 'Không tìm thấy hiền tài trong danh sách dự bị.' };
  }

  const incumbent = state.officials.find(
    (o) => o.isAlive && !o.isDismissed && o.department === targetDept
  );

  const promotedRank = targetDept === 'Thừa tướng' || targetDept === 'Thái úy' ? 2 : 3;
  const appointed: Official = {
    ...candidate,
    department: targetDept,
    rankLevel: promotedRank,
    rankLabel: getRankLabel(promotedRank),
    salary: promotedRank === 2 ? 2900 : 2300,
  };

  let nextPool = pool.filter((c) => c.id !== candidateId);
  const nextOfficials = state.officials.map((o) => {
    if (incumbent && o.id === incumbent.id) {
      return { ...o, isDismissed: true };
    }
    return o;
  });

  if (incumbent && incumbent.corruption < 40) {
    // Clean displaced minister waits in reserve pool cleanly
    nextPool = [
      ...nextPool,
      { ...incumbent, isDismissed: false, loyalty: clamp(incumbent.loyalty - 8, 0, 100) },
    ].slice(0, 10);
  }

  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  const msg = incumbent
    ? `Bổ nhiệm ${appointed.name} giữ chức ${targetDept}, thay thế ${incumbent.name}.`
    : `Bổ nhiệm ${appointed.name} nhậm chức ${targetDept}.`;

  return {
    nextState: {
      ...state,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
      },
      officials: [...nextOfficials, appointed],
      candidatePool: nextPool,
      chronicle: [
        {
          id: newId('chr_app'),
          dateLabel,
          category: 'NHÂN SỰ' as const,
          text: msg,
        },
        ...state.chronicle,
      ].slice(0, 60),
    },
    message: msg,
  };
}

export function enactTaxRate(
  state: GameState,
  newRate: number
): { nextState: GameState; error?: string } {
  if (newRate === state.nation.taxRate) {
    return { nextState: state };
  }
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, error: 'Cần 1 điểm Tinh lực để ban hành sắc thuế mới.' };
  }

  // Mỗi tháng chỉ được ban hành một sắc thuế — tránh lách Dân tâm bằng cách
  // nhích thuế nhiều lần trong cùng tháng.
  const currentMonthKey = createMonthKey(state.date);
  if (state.lastTaxChangeMonthKey === currentMonthKey) {
    return {
      nextState: state,
      error: 'Tháng này đã ban hành sắc thuế. Sang tháng sau mới có thể điều chỉnh tiếp.',
    };
  }

  // Biên độ quyết định Dân tâm: giảm 1% chỉ được +0,8; tăng 5% bị −4.
  const rateDelta = newRate - state.nation.taxRate;
  const moraleShift = -rateDelta * 0.8;
  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  const direction = rateDelta > 0 ? 'tăng' : 'giảm';

  return {
    nextState: {
      ...state,
      lastTaxChangeMonthKey: currentMonthKey,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
      },
      nation: {
        ...state.nation,
        taxRate: newRate,
        morale: clamp(state.nation.morale + moraleShift, 0, 100),
      },
      chronicle: [
        {
          id: newId('chr_tax'),
          dateLabel,
          category: 'TÀI CHÍNH' as const,
          text: `Điều chỉnh mức thuế toàn quốc ${direction} ${Math.abs(rateDelta)}% (nay ${newRate}%), Dân tâm ${
            moraleShift >= 0 ? '+' : '−'
          }${Math.abs(moraleShift).toFixed(1)}.`,
        },
        ...state.chronicle,
      ].slice(0, 60),
    },
  };
}

/** Hồi chiêu Phát chẩn / Điều dưỡng (tháng) để tránh bấm lặp lấy Dân tâm/máu. */
export const RELIEF_COOLDOWN_MONTHS = 3;

export const REST_COOLDOWN_MONTHS = 2;

export function enactEmergencyRelief(state: GameState): { nextState: GameState; error?: string } {
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, error: 'Cần 1 điểm Tinh lực để phát chẩn cứu dân.' };
  }
  if (state.nation.treasury < 50000) {
    return { nextState: state, error: 'Quốc khố cần ít nhất 50.000 lượng bạc để phát chẩn.' };
  }

  const now = state.date.totalMonthsElapsed;
  const lastAt = state.lastReliefAtMonth;
  if (typeof lastAt === 'number') {
    const remaining = RELIEF_COOLDOWN_MONTHS - (now - lastAt);
    if (remaining > 0) {
      return {
        nextState: state,
        error: `Kho lương chưa kịp bổ sung — còn ${remaining} tháng nữa mới có thể phát chẩn tiếp.`,
      };
    }
  }

  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  return {
    nextState: {
      ...state,
      lastReliefAtMonth: now,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
        prestige: clamp(state.emperor.prestige + 4, 0, 100),
      },
      nation: {
        ...state.nation,
        treasury: state.nation.treasury - 50000,
        morale: clamp(state.nation.morale + 10, 0, 100),
        stability: clamp(state.nation.stability + 5, 0, 100),
      },
      chronicle: [
        {
          id: newId('chr_rel'),
          dateLabel,
          category: 'TÀI CHÍNH' as const,
          text: 'Xuất 50.000 lượng bạc phát chẩn cứu trợ, ổn định dân tâm.',
        },
        ...state.chronicle,
      ].slice(0, 60),
    },
  };
}

export function imperialRest(state: GameState): { nextState: GameState; error?: string } {
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, error: 'Không còn Tinh lực trong tháng để điều dưỡng.' };
  }

  const now = state.date.totalMonthsElapsed;
  const lastAt = state.lastRestAtMonth;
  if (typeof lastAt === 'number') {
    const remaining = REST_COOLDOWN_MONTHS - (now - lastAt);
    if (remaining > 0) {
      return {
        nextState: state,
        error: `Thái y viện khuyên tĩnh dưỡng từ từ — còn ${remaining} tháng nữa mới nên điều dưỡng lại.`,
      };
    }
  }

  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  return {
    nextState: {
      ...state,
      lastRestAtMonth: now,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
        health: clamp(state.emperor.health + 8, 0, state.emperor.maxHealth),
      },
      chronicle: [
        {
          id: newId('chr_rest'),
          dateLabel,
          category: 'TRIỀU CHÍNH' as const,
          text: 'Tạm gác việc vặt, tĩnh dưỡng long thể tại tẩm cung.',
        },
        ...state.chronicle,
      ].slice(0, 60),
    },
  };
}

export function generateMonthlyMemorials(state: GameState, nextMonth: number, nextYear: number, totalMonths: number): Memorial[] {
  const rng = deriveRng(state, totalMonths * 131);
  const activeOfficials = state.officials.filter((o) => o.isAlive && !o.isDismissed);
  const findByDept = (dept: Department) => activeOfficials.find((o) => o.department === dept) ?? activeOfficials[0];

  const generated: Memorial[] = [];

  // Contextual treasury crisis or surplus memorial
  if (state.nation.treasury < 180000) {
    const rev = findByDept('Hộ bộ');
    generated.push({
      id: `mem_m${totalMonths}_fiscal`,
      department: 'Hộ bộ',
      authorId: rev.id,
      title: `Cảnh báo ngân khố cạn kiệt (Tháng ${nextMonth})`,
      summary: `Quốc khố chỉ còn ${state.nation.treasury.toLocaleString('vi-VN')} lượng. Nếu không tiết giảm hoặc tăng thu, tháng tới có nguy cơ nợ bổng lộc.`,
      urgency: 'Khẩn',
      monthCreated: totalMonths + 1,
      status: 'PENDING',
      options: [
        {
          id: 'opt_sell_titles',
          label: 'Mở quyên nạp tước hiệu hư hàm',
          stance: 'MODIFY',
          description: 'Thu ngay 90.000 lượng từ phú thương nhưng làm giảm nhẹ uy tín triều đình.',
          effect: {
            apCost: 1,
            treasuryDelta: 90000,
            moraleDelta: -2,
            stabilityDelta: -3,
            agricultureDelta: 0,
            commerceDelta: 2,
            militaryDelta: 0,
            foodDelta: 0,
            prestigeDelta: -4,
            officialLoyaltyDelta: -2,
            officialCorruptionDelta: 4,
            chronicleNote: 'Cho phép phú thương quyên nạp hư hàm để cứu nguy ngân khố.',
          },
        },
        {
          id: 'opt_cut_luxury',
          label: 'Tiết giảm chi tiêu cung đình',
          stance: 'APPROVE',
          description: 'Thu hồi 45.000 lượng chi phí nội vụ, nêu gương cần kiệm cho bách quan.',
          effect: {
            apCost: 1,
            treasuryDelta: 45000,
            moraleDelta: 4,
            stabilityDelta: 3,
            agricultureDelta: 0,
            commerceDelta: 0,
            militaryDelta: 0,
            foodDelta: 0,
            prestigeDelta: 5,
            officialLoyaltyDelta: 2,
            officialCorruptionDelta: -3,
            chronicleNote: 'Giảm nửa chi tiêu cung cấm, làm gương liêm khiết trước triều.',
          },
        },
      ],
    });
  } else if (state.nation.morale < 58) {
    const jus = findByDept('Hình bộ');
    generated.push({
      id: `mem_m${totalMonths}_morale`,
      department: 'Hình bộ',
      authorId: jus.id,
      title: `Dân tâm bất ổn tại các châu phủ (Tháng ${nextMonth})`,
      summary: `Chỉ số dân tâm tụt xuống ${state.nation.morale}/100. Nhiều địa phương xuất hiện dân lưu tán và tiếng oán thán nha lại sách nhiễu.`,
      urgency: 'Khẩn',
      monthCreated: totalMonths + 1,
      status: 'PENDING',
      options: [
        {
          id: 'opt_amnesty',
          label: 'Đại xá khinh tội, trừng trị lại mục',
          stance: 'APPROVE',
          description: 'Tốn 30.000 lượng án phí để dẹp bất bình và nâng cao dân tâm.',
          effect: {
            apCost: 1,
            treasuryDelta: -30000,
            moraleDelta: 10,
            stabilityDelta: 5,
            agricultureDelta: 1,
            commerceDelta: 1,
            militaryDelta: 0,
            foodDelta: 0,
            prestigeDelta: 4,
            officialLoyaltyDelta: -2,
            officialCorruptionDelta: -6,
            chronicleNote: 'Ban lệnh đại xá nhẹ tội và trừng trị nha lại nhũng nhiễu dân.',
          },
        },
        {
          id: 'opt_suppress',
          label: 'Tăng cường tuần tra giữ trật tự',
          stance: 'REJECT',
          description: 'Ổn định mặt ngoài nhanh chóng nhưng khiến lòng dân thêm xa cách.',
          effect: {
            apCost: 1,
            treasuryDelta: -15000,
            moraleDelta: -4,
            stabilityDelta: 6,
            agricultureDelta: 0,
            commerceDelta: -2,
            militaryDelta: 0,
            foodDelta: 0,
            prestigeDelta: -2,
            officialLoyaltyDelta: 2,
            officialCorruptionDelta: 2,
            chronicleNote: 'Điều nha dịch tăng cường tuần tra trấn áp bất ổn.',
          },
        },
      ],
    });
  }

  // Seasonal rotating memorials
  const seasonalPool: Array<() => Memorial> = [
    () => {
      const rites = findByDept('Lễ bộ');
      return {
        id: `mem_m${totalMonths}_rites`,
        department: 'Lễ bộ',
        authorId: rites.id,
        title: `Đề án mở khoa thi Hội tuyển nhân tài năm ${nextYear}`,
        summary: 'Lễ bộ xin tổ chức kỳ khảo thí văn học để bổ sung nguồn nhân lực thanh liêm cho các nha môn địa phương.',
        urgency: 'Thường',
        monthCreated: totalMonths + 1,
        status: 'PENDING',
        options: [
          {
            id: 'opt_exam_open',
            label: 'Mở rộng khoa cử không phân xuất thân',
            stance: 'APPROVE',
            description: 'Tốn 35.000 lượng, nâng uy vọng triều đình và giảm tham nhũng dài hạn.',
            effect: {
              apCost: 1,
              treasuryDelta: -35000,
              moraleDelta: 5,
              stabilityDelta: 4,
              agricultureDelta: 0,
              commerceDelta: 2,
              militaryDelta: 0,
              foodDelta: 0,
              prestigeDelta: 6,
              officialLoyaltyDelta: 3,
              officialCorruptionDelta: -4,
              chronicleNote: 'Mở khoa cử chiêu hiền đãi sĩ khắp thiên hạ.',
            },
          },
          {
            id: 'opt_exam_skip',
            label: 'Giữ nguyên lệ tiến cử của thế tộc',
            stance: 'REJECT',
            description: 'Không tốn ngân khố, đại thần hài lòng nhưng dễ sinh bè phái.',
            effect: {
              apCost: 0,
              treasuryDelta: 0,
              moraleDelta: -2,
              stabilityDelta: 1,
              agricultureDelta: 0,
              commerceDelta: 0,
              militaryDelta: 0,
              foodDelta: 0,
              prestigeDelta: -2,
              officialLoyaltyDelta: 4,
              officialCorruptionDelta: 4,
              chronicleNote: 'Duy trì chế độ tiến cử thế gia trong năm nay.',
            },
          },
        ],
      };
    },
    () => {
      const chan = findByDept('Thừa tướng');
      return {
        id: `mem_m${totalMonths}_trade`,
        department: 'Thừa tướng',
        authorId: chan.id,
        title: 'Khơi thông thương lộ Tây Vực và thị trấn cảng',
        summary: 'Thừa tướng trình bày kế hoạch giảm quan thuế nội địa tại các bến cảng lớn để kích thích buôn bán.',
        urgency: 'Thường',
        monthCreated: totalMonths + 1,
        status: 'PENDING',
        options: [
          {
            id: 'opt_trade_boost',
            label: 'Đầu tư 55.000 lượng mở rộng bến cảng',
            stance: 'APPROVE',
            description: 'Tăng mạnh chỉ số Thương nghiệp để sinh nguồn thu thuế lâu dài.',
            effect: {
              apCost: 1,
              treasuryDelta: -55000,
              moraleDelta: 3,
              stabilityDelta: 2,
              agricultureDelta: 0,
              commerceDelta: 8,
              militaryDelta: 0,
              foodDelta: 0,
              prestigeDelta: 4,
              officialLoyaltyDelta: 3,
              officialCorruptionDelta: 1,
              chronicleNote: 'Mở rộng thương cảng, thúc đẩy giao thương bốn phương.',
            },
          },
          {
            id: 'opt_trade_focus_agri',
            label: 'Trọng nông ức thương, giữ vốn cho điền địa',
            stance: 'MODIFY',
            description: 'Chi 25.000 lượng cấp nông cụ, tăng Nông nghiệp và lương thực.',
            effect: {
              apCost: 1,
              treasuryDelta: -25000,
              moraleDelta: 4,
              stabilityDelta: 3,
              agricultureDelta: 6,
              commerceDelta: -2,
              militaryDelta: 0,
              foodDelta: 18000,
              prestigeDelta: 2,
              officialLoyaltyDelta: 2,
              officialCorruptionDelta: -1,
              chronicleNote: 'Thi hành quốc sách trọng nông, tăng dự trữ lương thảo.',
            },
          },
        ],
      };
    },
    () => {
      const cmd = findByDept('Thái úy');
      return {
        id: `mem_m${totalMonths}_defense`,
        department: 'Thái úy',
        authorId: cmd.id,
        title: 'Báo cáo tuần tra biên ải và rèn đúc binh khí',
        summary: 'Các bộ tộc du mục ngoài biên cương có dấu hiệu tập trung kỵ binh. Thái úy xin bổ sung quân giới cho trấn thủ.',
        urgency: 'Thường',
        monthCreated: totalMonths + 1,
        status: 'PENDING',
        options: [
          {
            id: 'opt_arms_fund',
            label: 'Cấp 50.000 lượng rèn đúc quân giới',
            stance: 'APPROVE',
            description: 'Gia tăng quân số tinh nhuệ và củng cố biên phòng.',
            effect: {
              apCost: 1,
              treasuryDelta: -50000,
              moraleDelta: 1,
              stabilityDelta: 4,
              agricultureDelta: 0,
              commerceDelta: 0,
              militaryDelta: 5000,
              foodDelta: -4000,
              prestigeDelta: 5,
              officialLoyaltyDelta: 5,
              officialCorruptionDelta: 0,
              chronicleNote: 'Tăng cường quân giới và bổ sung lực lượng phòng thủ biên cương.',
            },
          },
          {
            id: 'opt_diplo_envoy',
            label: 'Cử sứ giả tặng lụa hòa hiếu',
            stance: 'MODIFY',
            description: 'Chi 20.000 lượng quà tặng ngoại giao để tránh xung đột.',
            effect: {
              apCost: 1,
              treasuryDelta: -20000,
              moraleDelta: 3,
              stabilityDelta: 2,
              agricultureDelta: 1,
              commerceDelta: 3,
              militaryDelta: 0,
              foodDelta: 0,
              prestigeDelta: -1,
              officialLoyaltyDelta: -2,
              officialCorruptionDelta: 0,
              chronicleNote: 'Sai sứ mang lễ vật hòa hiếu với các bộ tộc ngoài biên ải.',
            },
          },
        ],
      };
    },
  ];

  const pickIndex = Math.floor(rng() * seasonalPool.length);
  generated.push(seasonalPool[pickIndex]());
  if (generated.length < 2) {
    generated.push(seasonalPool[(pickIndex + 1) % seasonalPool.length]());
  }

  return generated;
}

export type NationalPolicyType = 'BOOST_AGRI' | 'BOOST_COMMERCE' | 'ANTI_CORRUPTION';

export function performNationalPolicy(
  state: GameState,
  policy: NationalPolicyType
): { nextState: GameState; message: string; error?: string } {
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để ban bố quốc sách.' };
  }

  const costs: Record<NationalPolicyType, number> = {
    BOOST_AGRI: 30000,
    BOOST_COMMERCE: 35000,
    ANTI_CORRUPTION: 25000,
  };
  const cost = costs[policy];
  if (state.nation.treasury < cost) {
    return {
      nextState: state,
      message: '',
      error: `Quốc khố cần ${cost.toLocaleString('vi-VN')} lượng bạc để thi hành.`,
    };
  }

  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  let nextTreasury = state.nation.treasury - cost;
  let nextAgri = state.nation.agriculture;
  let nextComm = state.nation.commerce;
  let nextFood = state.nation.foodStock;
  let nextMorale = state.nation.morale;
  let nextStability = state.nation.stability;
  let nextOfficials = state.officials;
  let message = '';
  let chronicleText = '';

  if (policy === 'BOOST_AGRI') {
    nextAgri = clamp(nextAgri + 4, 0, 100);
    nextFood += 15000;
    nextMorale = clamp(nextMorale + 2, 0, 100);
    message = 'Khuyến nông toàn quốc: Nông nghiệp +4, Lương thực +15.000 thạch, Dân tâm +2.';
    chronicleText = 'Ban chiếu khuyến nông miễn giảm thủy lợi phí, tăng lương thực dự trữ.';
  } else if (policy === 'BOOST_COMMERCE') {
    nextComm = clamp(nextComm + 5, 0, 100);
    nextStability = clamp(nextStability + 2, 0, 100);
    message = 'Chấn hưng thương hội & thị trấn: Thương nghiệp +5, Ổn định +2.';
    chronicleText = 'Mở rộng giao thương nội địa và giảm tạp thuế bến cảng.';
  } else {
    // National anti-corruption sweep
    let seized = 0;
    nextOfficials = state.officials.map((o) => {
      if (!o.isAlive || o.isDismissed) return o;
      const isCorrupt = o.corruption >= 35;
      if (isCorrupt) {
        seized += Math.round(o.corruption * 350);
      }
      return {
        ...o,
        corruption: clamp(o.corruption - 10, 0, 100),
        corruptionKnown: o.corruptionKnown || isCorrupt,
        loyalty: clamp(o.loyalty - (isCorrupt ? 6 : 0), 0, 100),
      };
    });
    nextTreasury += seized;
    nextMorale = clamp(nextMorale + 4, 0, 100);
    nextStability = clamp(nextStability + 3, 0, 100);
    message = `Đại kiểm tra liêm chính toàn triều! Thu hồi ${seized.toLocaleString('vi-VN')} lượng tang vật, tham nhũng toàn triều giảm mạnh.`;
    chronicleText = `Phái khâm sai thanh tra tham nhũng toàn quốc, thu hồi ${seized.toLocaleString('vi-VN')} lượng bạc.`;
  }

  return {
    nextState: {
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
      },
      officials: nextOfficials,
      nation: {
        ...state.nation,
        treasury: nextTreasury,
        agriculture: nextAgri,
        commerce: nextComm,
        foodStock: nextFood,
        morale: nextMorale,
        stability: nextStability,
      },
      chronicle: [
        {
          id: newId('chr_nat'),
          dateLabel,
          category: 'TÀI CHÍNH' as const,
          text: chronicleText,
        },
        ...state.chronicle,
      ].slice(0, 60),
    },
    message,
  };
}

export function constructNationalProject(
  state: GameState,
  projectId: NationalProjectId
): { nextState: GameState; message: string; error?: string } {
  const meta = NATIONAL_PROJECTS_META.find((p) => p.id === projectId);
  if (!meta) return { nextState: state, message: '', error: 'Không tìm thấy công trình.' };

  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để khởi công đại dự án.' };
  }

  const projects = state.projects ?? buildInitialProjects();
  const currentLevel = projects[projectId] ?? 0;
  if (currentLevel >= meta.maxLevel) {
    return { nextState: state, message: '', error: `${meta.name} đã hoàn thành cấp tối đa.` };
  }

  const cost = meta.baseCost + currentLevel * 25000;
  if (state.nation.treasury < cost) {
    return {
      nextState: state,
      message: '',
      error: `Quốc khố cần ${cost.toLocaleString('vi-VN')} lượng để nâng cấp ${meta.name}.`,
    };
  }

  const nextLevel = currentLevel + 1;
  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;

  let nextFood = state.nation.foodStock;
  let nextPrestige = state.emperor.prestige;
  let nextOfficials = state.officials;

  if (projectId === 'GRANARY') nextFood += 60000;
  if (projectId === 'ACADEMY') {
    nextPrestige = clamp(nextPrestige + 5, 0, 100);
    nextOfficials = state.officials.map((o) =>
      o.isAlive && !o.isDismissed ? { ...o, corruption: clamp(o.corruption - 4, 0, 100) } : o
    );
  }

  const msg = `Khởi công ${meta.name} lên Cấp ${nextLevel}/${meta.maxLevel} thành công!`;

  return {
    nextState: {
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
        prestige: nextPrestige,
      },
      officials: nextOfficials,
      projects: {
        ...projects,
        [projectId]: nextLevel,
      },
      nation: {
        ...state.nation,
        treasury: state.nation.treasury - cost,
        foodStock: nextFood,
        stability: clamp(state.nation.stability + 3, 0, 100),
      },
      chronicle: [
        {
          id: newId('chr_prj'),
          dateLabel,
          category: 'TRIỀU CHÍNH' as const,
          text: `Xuất ${cost.toLocaleString('vi-VN')} lượng xây dựng ${meta.name} (Cấp ${nextLevel}).`,
        },
        ...state.chronicle,
      ].slice(0, 60),
    },
    message: msg,
  };
}

export type ProvinceActionType = 'AGRI' | 'TRADE' | 'FORTIFY' | 'RELIEF';

export function performProvinceAction(
  state: GameState,
  provinceId: string,
  action: ProvinceActionType
): { nextState: GameState; message: string; error?: string } {
  const provinces = state.provinces ?? [];
  const target = provinces.find((p) => p.id === provinceId);
  if (!target) return { nextState: state, message: '', error: 'Không tìm thấy châu quận này.' };

  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để ban chỉ địa phương.' };
  }

  const costMap: Record<ProvinceActionType, number> = {
    AGRI: 20000,
    TRADE: 25000,
    FORTIFY: 30000,
    RELIEF: 25000,
  };
  const cost = costMap[action];
  if (state.nation.treasury < cost) {
    return {
      nextState: state,
      message: '',
      error: `Quốc khố cần ${cost.toLocaleString('vi-VN')} lượng bạc cho ${target.name}.`,
    };
  }
  if (action === 'RELIEF' && target.disaster === 'Bình an') {
    return { nextState: state, message: '', error: `${target.name} hiện đang bình an, không có thiên tai hay đạo tặc.` };
  }

  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  let nextFood = state.nation.foodStock;
  let nextNatAgri = state.nation.agriculture;
  let nextNatComm = state.nation.commerce;
  let nextNatMil = state.nation.militaryPower;
  let nextNatMorale = state.nation.morale;
  let message = '';
  let chronicleText = '';

  const nextProvinces = provinces.map((p) => {
    if (p.id !== provinceId) return p;
    switch (action) {
      case 'AGRI': {
        nextNatAgri = clamp(nextNatAgri + 1, 0, 100);
        nextFood += 8000;
        message = `Đầu tư thủy lợi tại ${p.name}: Nông nghiệp vùng +8, Lương thực +8.000 thạch.`;
        return { ...p, agriculture: clamp(p.agriculture + 8, 0, 100) };
      }
      case 'TRADE': {
        nextNatComm = clamp(nextNatComm + 1, 0, 100);
        message = `Mở rộng chợ và thương xá tại ${p.name}: Thương nghiệp vùng +8.`;
        return { ...p, commerce: clamp(p.commerce + 8, 0, 100) };
      }
      case 'FORTIFY': {
        nextNatMil += 2000;
        message = `Gia cố thành quách & tuyển binh đồn trú tại ${p.name}: Phòng thủ +10, Đồn binh +2.000.`;
        chronicleText = `Gia cố phòng thủ và tăng thêm 2.000 quân đồn trú tại ${p.name}.`;
        return {
          ...p,
          defense: clamp(p.defense + 10, 0, 100),
          garrison: p.garrison + 2000,
        };
      }
      case 'RELIEF': {
        nextNatMorale = clamp(nextNatMorale + 3, 0, 100);
        message = `Đã cứu trợ & dẹp yên ${p.disaster.toLowerCase()} tại ${p.name}! Ổn định vùng +12.`;
        chronicleText = `Ban 25.000 lượng cứu trợ, dẹp yên ${p.disaster.toLowerCase()} tại ${p.name}.`;
        return {
          ...p,
          disaster: 'Bình an' as const,
          stability: clamp(p.stability + 12, 0, 100),
        };
      }
    }
  });

  const milProv = action === 'FORTIFY' ? applyGlobalTroopDelta(state, 2000) : applyGlobalTroopDelta(state, 0);

  return {
    nextState: {
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
      },
      military: milProv.military,
      provinces: nextProvinces,
      nation: {
        ...state.nation,
        treasury: state.nation.treasury - cost,
        agriculture: nextNatAgri,
        commerce: nextNatComm,
        foodStock: nextFood,
        militaryPower: action === 'FORTIFY' ? milProv.totalTroops : nextNatMil,
        morale: nextNatMorale,
      },
      chronicle: chronicleText
        ? [
            {
              id: newId('chr_prov'),
              dateLabel,
              category: 'BIẾN CỐ' as const,
              text: chronicleText,
            },
            ...state.chronicle,
          ].slice(0, 60)
        : state.chronicle,
    },
    message,
  };
}

export function appointProvinceGovernor(
  state: GameState,
  provinceId: string,
  candidateId: string
): { nextState: GameState; message: string; error?: string } {
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để điều động Thứ sử địa phương.' };
  }

  const provinces = state.provinces ?? [];
  const targetProv = provinces.find((p) => p.id === provinceId);
  if (!targetProv) return { nextState: state, message: '', error: 'Không tìm thấy châu quận.' };

  const pool = state.candidatePool ?? [];
  const candidate = pool.find((c) => c.id === candidateId);
  if (!candidate) {
    return { nextState: state, message: '', error: 'Hãy tuyển hiền tài qua Khoa cử để bổ nhiệm Thứ sử.' };
  }

  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  const msg = `Bổ nhiệm ${candidate.name} làm Thứ sử trấn nhậm ${targetProv.name}.`;

  return {
    nextState: {
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
      },
      candidatePool: pool.filter((c) => c.id !== candidateId),
      provinces: provinces.map((p) =>
        p.id === provinceId
          ? {
              ...p,
              governorId: candidate.id,
              governorName: candidate.name,
              stability: clamp(p.stability + 6, 0, 100),
            }
          : p
      ),
      chronicle: [
        {
          id: newId('chr_gov'),
          dateLabel,
          category: 'NHÂN SỰ' as const,
          text: msg,
        },
        ...state.chronicle,
      ].slice(0, 60),
    },
    message: msg,
  };
}

// ============================================================================
// PHASE 4: MILITARY WARFARE, NPC FAMILY LIFECYCLE & DYNAMIC EVENT CHAINS
// ============================================================================

export function toggleNationalPolicy(
  state: GameState,
  policyId: PolicyId
): { nextState: GameState; message: string; error?: string } {
  const active = state.activePolicies ?? [];
  const meta = NATIONAL_POLICIES_META.find((p) => p.id === policyId);
  if (!meta) {
    return { nextState: state, message: '', error: 'Không tìm thấy quốc sách này.' };
  }

  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;

  if (active.includes(policyId)) {
    const msg = `Đã bãi bỏ quốc sách "${meta.name}", tiết kiệm ${meta.upkeepMonthly.toLocaleString('vi-VN')} lượng/tháng.`;
    return {
      nextState: syncDynastyGoalsState({
        ...state,
        activePolicies: active.filter((id) => id !== policyId),
        chronicle: [
          {
            id: newId('chr_pol_off'),
            dateLabel,
            category: 'QUỐC SÁCH' as const,
            text: msg,
          },
          ...state.chronicle,
        ].slice(0, 60),
      }),
      message: msg,
    };
  }

  if (active.length >= 3) {
    return {
      nextState: state,
      message: '',
      error: 'Triều đình chỉ có thể thi hành tối đa 3 Quốc Sách đồng thời. Hãy bãi bỏ bớt trước.',
    };
  }
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để ban bố quốc sách mới.' };
  }
  if (state.nation.treasury < 15000) {
    return { nextState: state, message: '', error: 'Quốc khố cần 15.000 lượng phí chuẩn bị ban hành quốc sách.' };
  }

  const msg = `Ban hành quốc sách "${meta.name}" (chi phí duy trì ${meta.upkeepMonthly.toLocaleString('vi-VN')} lượng/tháng).`;
  return {
    nextState: syncDynastyGoalsState({
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
        prestige: clamp(state.emperor.prestige + 2, 0, 100),
      },
      nation: {
        ...state.nation,
        treasury: state.nation.treasury - 15000,
      },
      activePolicies: [...active, policyId],
      chronicle: [
        {
          id: newId('chr_pol_on'),
          dateLabel,
          category: 'QUỐC SÁCH' as const,
          text: msg,
        },
        ...state.chronicle,
      ].slice(0, 60),
    }),
    message: msg,
  };
}
