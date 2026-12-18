import { ASSETS, buildInitialForeignPowers, computeCorpsCombatPower } from './initialData';
import type { ForeignPower, ForeignStance, GameState, Official, PoliticalFaction } from './types';
import { clamp, deriveRng, getRankLabel, newId, syncDynastyGoalsState } from './common';

/**
 * Lễ vật hòa đàm: Mị lực Hoàng đế và Uy vọng quốc gia giảm giá (tối thiểu 60%).
 * Làm tròn 500 lượng để số liệu hiển thị trên UI khớp với engine.
 */
export function calculatePeaceGiftCost(state: GameState, stance: ForeignStance): number {
  const base = stance === 'Giao chiến' ? 35000 : 20000;
  const discount = clamp(
    1 -
      clamp(state.emperor.charisma, 0, 100) / 500 -
      clamp(state.nation.nationalPrestige, 0, 100) / 1000,
    0.6,
    1
  );
  return Math.round((base * discount) / 500) * 500;
}

/** Chi phí khoa cử: Trí tuệ Hoàng đế giảm tối đa 30% (làm tròn 500 lượng). */

export function negotiateForeignPeace(
  state: GameState,
  targetPowerId: string
): { nextState: GameState; message: string; error?: string } {
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để cử sứ giả hòa đàm.' };
  }

  const powers = state.foreignPowers ?? buildInitialForeignPowers();
  const target = powers.find((p) => p.id === targetPowerId);
  if (!target) {
    return { nextState: state, message: '', error: 'Không tìm thấy thế lực này.' };
  }
  if (target.stance === 'Đã quy phục') {
    return { nextState: state, message: '', error: `${target.name} đã quy phục triều đình.` };
  }

  const giftCost = calculatePeaceGiftCost(state, target.stance);
  if (state.nation.treasury < giftCost) {
    return {
      nextState: state,
      message: '',
      error: `Quốc khố cần ${giftCost.toLocaleString('vi-VN')} lượng lễ vật gấm lụa để hòa đàm.`,
    };
  }

  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  const isEndingWar = state.activeCampaign?.targetPowerId === targetPowerId;
  const msg = `Ký kết hòa ước 12 tháng với ${target.name} (tốn ${giftCost.toLocaleString('vi-VN')} lượng lễ vật nhờ uy tín của Bệ hạ). Biên cương tạm yên ổn.`;

  return {
    nextState: {
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
      },
      foreignPowers: powers.map((p) =>
        p.id === targetPowerId
          ? {
              ...p,
              stance: 'Hòa ước' as const,
              relation: clamp(p.relation + 28, -100, 100),
              truceMonthsLeft: 12,
            }
          : p
      ),
      activeCampaign: isEndingWar ? null : state.activeCampaign,
      nation: {
        ...state.nation,
        treasury: state.nation.treasury - giftCost,
        stability: clamp(state.nation.stability + 3, 0, 100),
      },
      chronicle: [
        {
          id: newId('chr_truce'),
          dateLabel,
          category: 'QUÂN SỰ' as const,
          text: msg,
        },
        ...state.chronicle,
      ].slice(0, 60),
    },
    message: msg,
  };
}

export type DiplomaticActionType = 'ENVOY' | 'DEMAND_TRIBUTE' | 'ROYAL_MARRIAGE' | 'TRADE_PACT';

/** Chi phí cử sứ bộ / đòi cống nạp: Mị lực & Uy vọng giảm giá, tối thiểu 65%. */
export function calculateDiplomacyCost(state: GameState, action: DiplomaticActionType): number {
  const base =
    action === 'ENVOY' ? 12000 : action === 'DEMAND_TRIBUTE' ? 25000 : action === 'ROYAL_MARRIAGE' ? 40000 : 18000;
  const discount = clamp(
    1 -
      clamp(state.emperor.charisma, 0, 100) / 600 -
      clamp(state.nation.nationalPrestige, 0, 100) / 1200,
    0.65,
    1
  );
  return Math.round((base * discount) / 500) * 500;
}

/** Xác suất thành công đòi cống nạp: dựa trên chênh lệch quân lực & uy vọng. */
export function computeTributeDemandChance(state: GameState, power: ForeignPower): number {
  const imperialPower = Math.max(
    1,
    (state.military?.corps ?? []).reduce((sum, c) => sum + computeCorpsCombatPower(c), 0)
  );
  const enemyPower = Math.max(1, Math.round(power.troops * (1 + power.wallDefense / 150)));
  const ratio = imperialPower / enemyPower;
  // Lợi thế quân lực có hiệu suất giảm dần, tối đa +45%.
  const ratioBoost = clamp((ratio - 1) * 0.18, -0.25, 0.45);
  const prestigeBoost = clamp(state.nation.nationalPrestige, 0, 100) / 600;
  const charismaBoost = clamp(state.emperor.charisma, 0, 100) / 600;
  return clamp(0.1 + ratioBoost + prestigeBoost + charismaBoost, 0.06, 0.85);
}

export function performDiplomaticAction(
  state: GameState,
  powerId: string,
  action: DiplomaticActionType,
  princessId?: string
): { nextState: GameState; message: string; error?: string } {
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để điều động Lễ bộ bang giao.' };
  }

  const powers = state.foreignPowers ?? buildInitialForeignPowers();
  const target = powers.find((p) => p.id === powerId);
  if (!target) {
    return { nextState: state, message: '', error: 'Không tìm thấy thế lực bang giao này.' };
  }

  const cost = calculateDiplomacyCost(state, action);
  if (state.nation.treasury < cost) {
    return {
      nextState: state,
      message: '',
      error: `Quốc khố cần ${cost.toLocaleString('vi-VN')} lượng cho sứ bộ ${action === 'ROYAL_MARRIAGE' ? 'liên hôn' : 'bang giao'}.`,
    };
  }

  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  const rng = deriveRng(state, target.relation);
  let message = '';
  let nextPowers = powers;
  let nextChildren = state.children;
  let nextNation = {
    ...state.nation,
    treasury: state.nation.treasury - cost,
  };
  let nextEmperorPrestige = state.emperor.prestige;

  if (action === 'ENVOY') {
    const gain = 10 + Math.round(clamp(state.emperor.charisma, 0, 100) / 12) + Math.floor(rng() * 6);
    const nextRelation = clamp(target.relation + gain, -100, 100);
    const softened: ForeignStance =
      nextRelation >= 25 && target.stance === 'Căng thẳng' ? 'Hòa hiếu' : target.stance;
    nextPowers = powers.map((p) =>
      p.id === powerId ? { ...p, relation: nextRelation, stance: softened } : p
    );
    nextNation = {
      ...nextNation,
      nationalPrestige: clamp(nextNation.nationalPrestige + 1, 0, 100),
    };
    message = `Sứ bộ do Lễ bộ dẫn đầu đến ${target.name}, dâng lễ vật và đàm đạo (tốn ${cost.toLocaleString(
      'vi-VN'
    )} lượng). Quan hệ cải thiện +${gain} (${nextRelation}).`;
  } else if (action === 'TRADE_PACT') {
    if (target.stance === 'Đã quy phục' || target.relation < -20) {
      return {
        nextState: state,
        message: '',
        error:
          target.relation < -20
            ? `${target.name} đang thù địch, chưa thể ký thông thương điều ước. Hãy cử sứ bộ cải thiện quan hệ trước.`
            : `${target.name} đã là chư hầu, thông thương đã mở.`,
      };
    }
    const bonus = 4 + Math.round(clamp(target.relation, -100, 100) / 20);
    nextPowers = powers.map((p) =>
      p.id === powerId ? { ...p, relation: clamp(p.relation + 8, -100, 100) } : p
    );
    nextNation = {
      ...nextNation,
      commerce: clamp(nextNation.commerce + bonus, 0, 100),
      nationalPrestige: clamp(nextNation.nationalPrestige + 2, 0, 100),
    };
    message = `Ký Thông Thương Điều Ước với ${target.name}: thương nghiệp quốc gia +${bonus}, quan hệ +8.`;
  } else if (action === 'DEMAND_TRIBUTE') {
    const chance = computeTributeDemandChance(state, target);
    const roll = rng();
    if (roll < chance) {
      const tributePerMonth = Math.max(
        3000,
        Math.round(
          (target.lootSilver * (0.05 + clamp(state.nation.nationalPrestige, 0, 100) / 2000)) / 1000
        ) * 1000
      );
      nextPowers = powers.map((p) =>
        p.id === powerId
          ? {
              ...p,
              stance: 'Đã quy phục' as const,
              relation: 20,
              truceMonthsLeft: 0,
              troops: Math.max(2000, Math.round(p.troops * 0.55)),
              tributeMonthsLeft: 24,
              tributePerMonth,
            }
          : p
      );
      nextNation = {
        ...nextNation,
        stability: clamp(nextNation.stability + 4, 0, 100),
        nationalPrestige: clamp(nextNation.nationalPrestige + 6, 0, 100),
      };
      nextEmperorPrestige = clamp(state.emperor.prestige + 5, 0, 100);
      message = `Uy chấn tứ phương! ${target.name} chấp nhận quy phục, mỗi tháng tiến cống ${tributePerMonth.toLocaleString(
        'vi-VN'
      )} lượng bạc trong 24 tháng.`;
    } else {
      const backlash = 25 + Math.floor(rng() * 10);
      nextPowers = powers.map((p) =>
        p.id === powerId
          ? {
              ...p,
              relation: clamp(p.relation - backlash, -100, 100),
              stance: p.stance === 'Đã quy phục' ? p.stance : ('Căng thẳng' as const),
            }
          : p
      );
      nextNation = {
        ...nextNation,
        stability: clamp(nextNation.stability - 3, 0, 100),
      };
      message = `${target.name} khước từ tối hậu thư của thiên triều (khả năng thành công ${Math.round(
        chance * 100
      )}%). Quan hệ xấu đi -${backlash}, biên ải căng thẳng hơn.`;
    }
  } else {
    // ROYAL MARRIAGE
    const princess = (state.children ?? []).find(
      (c) => c.id === princessId && c.isAlive && c.gender === 'Nữ' && !c.marriedToPowerId
    );
    if (!princess) {
      return {
        nextState: state,
        message: '',
        error: 'Cần chọn một Công chúa chưa xuất giá để kết thân cùng ngoại bang.',
      };
    }
    if (target.stance === 'Đã quy phục') {
      return {
        nextState: state,
        message: '',
        error: `${target.name} đã là chư hầu, không cần liên hôn nữa.`,
      };
    }
    nextChildren = (state.children ?? []).map((c) =>
      c.id === princess.id
        ? { ...c, marriedToPowerId: target.id, marriedToPowerName: target.name, successionSupport: clamp(c.successionSupport - 8, 0, 100) }
        : c
    );
    nextPowers = powers.map((p) =>
      p.id === powerId
        ? {
            ...p,
            relation: clamp(p.relation + 45, -100, 100),
            stance: p.stance === 'Giao chiến' ? ('Hòa ước' as const) : ('Hòa hiếu' as const),
            truceMonthsLeft: Math.max(p.truceMonthsLeft, 18),
          }
        : p
    );
    nextNation = {
      ...nextNation,
      stability: clamp(nextNation.stability + 4, 0, 100),
      nationalPrestige: clamp(nextNation.nationalPrestige + 5, 0, 100),
      morale: clamp(nextNation.morale - 2, 0, 100),
    };
    message = `Gả Công chúa ${princess.name} cho ${target.leaderName} nước ${target.name}. Quan hệ +45, hòa ước 18 tháng, uy vọng tăng. Dân gian tiếc thương bậc kim chi ngọc diệp (-2 Dân tâm).`;
  }

  return {
    nextState: syncDynastyGoalsState({
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
        prestige: nextEmperorPrestige,
      },
      foreignPowers: nextPowers,
      children: nextChildren,
      nation: nextNation,
      chronicle: [
        {
          id: newId('chr_dip'),
          dateLabel,
          category: 'BIẾN CỐ' as const,
          text: message,
        },
        ...state.chronicle,
      ].slice(0, 60),
    }),
    message,
  };
}

export function arrangeOfficialMarriage(
  state: GameState,
  officialId: string
): { nextState: GameState; message: string; error?: string } {
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để ban chỉ tứ hôn.' };
  }
  const target = state.officials.find((o) => o.id === officialId && o.isAlive && !o.isDismissed);
  if (!target) {
    return { nextState: state, message: '', error: 'Không tìm thấy đại thần này.' };
  }
  if (target.maritalStatus === 'Đã thành thân') {
    return { nextState: state, message: '', error: `${target.name} đã thành gia lập thất.` };
  }
  if (state.nation.treasury < 10000) {
    return { nextState: state, message: '', error: 'Quốc khố cần 10.000 lượng bạc làm lễ vật tứ hôn.' };
  }

  const clans = ['Thanh Hà Thôi Thị', 'Hà Đông Bùi Thị', 'Cô Tô Thẩm Thị', 'Lan Lăng Tiêu Thị'];
  const spouseClan = clans[Math.floor((state.turnSequenceId + target.age) % clans.length)];
  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  const msg = `Ban chỉ tứ hôn cho ${target.name} kết duyên cùng ${spouseClan}, Trung thành +10!`;

  return {
    nextState: {
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
        prestige: clamp(state.emperor.prestige + 2, 0, 100),
      },
      nation: {
        ...state.nation,
        treasury: state.nation.treasury - 10000,
      },
      officials: state.officials.map((o) =>
        o.id === officialId
          ? {
              ...o,
              maritalStatus: 'Đã thành thân' as const,
              spouseClan,
              loyalty: clamp(o.loyalty + 10, 0, 100),
              prestige: clamp(o.prestige + 4, 0, 100),
            }
          : o
      ),
      chronicle: [
        {
          id: newId('chr_mar'),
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

export function retireOfficialHonorably(
  state: GameState,
  officialId: string
): { nextState: GameState; message: string; error?: string } {
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để chuẩn y cáo lão.' };
  }
  const target = state.officials.find((o) => o.id === officialId && o.isAlive && !o.isDismissed);
  if (!target) {
    return { nextState: state, message: '', error: 'Không tìm thấy đại thần tại chức.' };
  }
  if (target.age < 55) {
    return {
      nextState: state,
      message: '',
      error: `${target.name} mới ${target.age} tuổi (cần từ 55 tuổi trở lên mới đủ lệ cáo lão hồi hương).`,
    };
  }
  if (state.nation.treasury < 12000) {
    return { nextState: state, message: '', error: 'Quốc khố cần 12.000 lượng bạc ban ân dưỡng lão.' };
  }

  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  let nextPool = [...(state.candidatePool ?? [])];
  const offspring = target.offspring ?? [];
  const eligibleKid = offspring.find((k) => !k.graduated && k.age >= 16);

  let nextOfficials = state.officials.map((o) =>
    o.id === officialId ? { ...o, isDismissed: true } : o
  );

  let successorMsg = '';
  if (eligibleKid) {
    const isMartial = target.department === 'Thái úy' || target.department === 'Binh bộ';
    const childRep: Official = {
      id: newId('off_heir'),
      name: eligibleKid.name,
      age: Math.max(18, eligibleKid.age),
      birthMonth: eligibleKid.birthMonth,
      gender: eligibleKid.gender,
      portrait: isMartial ? ASSETS.ministerMartial : ASSETS.ministerScholar,
      department: target.department,
      rankLabel: 'Chính Tứ Phẩm',
      rankLevel: 4,
      salary: 2200,
      politics: clamp(Math.round(eligibleKid.talent * 0.9), 62, 92),
      military: isMartial ? 78 : 40,
      intelligence: clamp(Math.round(eligibleKid.talent * 0.9), 65, 92),
      loyalty: 86,
      corruption: 8,
      corruptionKnown: true,
      prestige: 54,
      health: 95,
      clanName: target.clanName,
      faction: target.faction ?? 'Nội Các',
      traits: ['Trung thành', 'Thông minh'],
      goal: `Thay cha tiếp nối trọng trách ${target.department}.`,
      lifeStage: 'Tại chức',
      isAlive: true,
      isDismissed: false,
      maritalStatus: 'Độc thân',
      offspring: [],
    };
    nextOfficials = [...nextOfficials, childRep];
    successorMsg = ` Con trai ${eligibleKid.name} được ân chuẩn tập ấm nhậm chức ${target.department}!`;
  } else if (nextPool.length > 0) {
    const pick = nextPool.find((c) => c.department === target.department) ?? nextPool[0];
    nextPool = nextPool.filter((c) => c.id !== pick.id);
    nextOfficials = [
      ...nextOfficials,
      { ...pick, department: target.department, rankLevel: 3, rankLabel: getRankLabel(3), salary: 2400 },
    ];
    successorMsg = ` Hiền tài ${pick.name} từ kho dự bị lên kế nhiệm.`;
  } else {
    nextOfficials = [
      ...nextOfficials,
      {
        id: newId('off_ret'),
        name: 'Tống Tử Kinh',
        age: 36,
        birthMonth: state.date.month,
        gender: 'Nam',
        portrait: target.department === 'Thái úy' || target.department === 'Binh bộ' ? ASSETS.ministerMartial : ASSETS.ministerCivil,
        department: target.department,
        rankLabel: 'Chính Tam Phẩm',
        rankLevel: 3,
        salary: 2200,
        politics: 74,
        military: 58,
        intelligence: 75,
        loyalty: 80,
        corruption: 10,
        corruptionKnown: false,
        prestige: 55,
        health: 92,
        clanName: 'Tống Thị',
        faction: 'Thanh Lưu',
        traits: ['Trung thành'],
        goal: 'Giữ nghiêm kỷ cương nha môn mới nhận.',
        lifeStage: 'Tại chức',
        isAlive: true,
        isDismissed: false,
        maritalStatus: 'Đã thành thân',
        spouseClan: 'Thẩm Thị',
        offspring: [],
      },
    ];
    successorMsg = ' Cử Tống Tử Kinh tạm quyền tiếp quản bộ vụ.';
  }

  const msg = `Chuẩn y cho ${target.name} cáo lão hồi hương (thưởng 12.000 lượng), Dân tâm +2, Ổn định +3.${successorMsg}`;

  return {
    nextState: {
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
        prestige: clamp(state.emperor.prestige + 3, 0, 100),
      },
      officials: nextOfficials,
      candidatePool: nextPool,
      nation: {
        ...state.nation,
        treasury: state.nation.treasury - 12000,
        morale: clamp(state.nation.morale + 2, 0, 100),
        stability: clamp(state.nation.stability + 3, 0, 100),
      },
      chronicle: [
        {
          id: newId('chr_retire'),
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

export interface FactionStanding {
  faction: PoliticalFaction;
  count: number;
  powerShare: number;
  avgLoyalty: number;
  avgCorruption: number;
}

export function computeFactionStandings(state: GameState): FactionStanding[] {
  const active = state.officials.filter((o) => o.isAlive && !o.isDismissed);
  const factions: PoliticalFaction[] = ['Nội Các', 'Huân Quý', 'Thanh Lưu', 'Hàn Lâm'];
  const total = Math.max(1, active.length);

  return factions.map((faction) => {
    const members = active.filter((o) => (o.faction ?? 'Nội Các') === faction);
    const count = members.length;
    const avgLoyalty = count
      ? Math.round(members.reduce((s, o) => s + o.loyalty, 0) / count)
      : 0;
    const avgCorruption = count
      ? Math.round(members.reduce((s, o) => s + o.corruption, 0) / count)
      : 0;
    return {
      faction,
      count,
      powerShare: Math.round((count / total) * 100),
      avgLoyalty,
      avgCorruption,
    };
  });
}
