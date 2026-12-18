import {
  buildInitialForeignPowers,
  buildInitialReignStats,
  computeCorpsCombatPower,
  hydrateMilitaryState,
} from './initialData';
import type {
  CampaignTactic,
  CorpsUpgradeType,
  GameState,
  MilitaryCampaign,
  MilitaryCorps,
  MilitaryGeneral,
  MilitaryState,
  RecruitMode,
} from './types';
import {
  clamp,
  computeImperialCombatPower,
  deriveRng,
  getImperialWarMultiplier,
  newId,
  syncDynastyGoalsState,
} from './common';

export function syncMilitaryAggregate(military: MilitaryState): {
  military: MilitaryState;
  totalTroops: number;
} {
  const corps = (military.corps ?? []).map((c) =>
    c.role === 'JINYIWEI'
      ? { ...c, commanderLoyalty: 100, isMutinous: false }
      : c
  );
  const totalTroops = corps.reduce((sum, c) => sum + Math.max(0, c.troops), 0);
  const weightedMorale =
    totalTroops > 0
      ? Math.round(corps.reduce((sum, c) => sum + c.morale * c.troops, 0) / totalTroops)
      : military.morale;
  const weightedTraining =
    totalTroops > 0
      ? Math.round(
          (corps.reduce((sum, c) => sum + c.trainingLevel * 10 * c.troops, 0) / totalTroops)
        )
      : military.training;
  const primaryField = corps.find((c) => c.id === 'corps_north') ?? corps[0];

  return {
    totalTroops,
    military: {
      ...military,
      morale: clamp(weightedMorale, 0, 100),
      training: clamp(weightedTraining, 10, 100),
      commanderName: primaryField?.commanderName ?? military.commanderName,
      corps,
    },
  };
}

export function applyGlobalTroopDelta(
  state: GameState,
  delta: number
): { military: MilitaryState; totalTroops: number } {
  const mil = hydrateMilitaryState(state.military, state.nation.militaryPower);
  if (delta === 0) {
    return syncMilitaryAggregate(mil);
  }
  const corps = [...(mil.corps ?? [])];
  // Tăng quân: chia đều theo tỷ lệ cho các quân đoàn dã chiến (không dồn hết vào
  // một đơn vị, tránh quân lương một quân đoàn phình to bất thường).
  // Giảm quân: rút từ quân đoàn dã chiến đông nhất trước.
  if (delta > 0) {
    const eligible = corps.filter((c) => c.role !== 'JINYIWEI' && c.troops > 0);
    if (eligible.length === 0) return syncMilitaryAggregate(mil);
    const totalEligible = eligible.reduce((sum, c) => sum + c.troops, 0);
    let distributed = 0;
    for (let i = 0; i < corps.length; i++) {
      const c = corps[i];
      if (c.role === 'JINYIWEI' || c.troops <= 0) continue;
      const share =
        i === corps.length - 1
          ? delta - distributed
          : Math.max(1, Math.round((c.troops / Math.max(1, totalEligible)) * delta));
      const add = Math.max(0, Math.min(share, delta - distributed));
      distributed += add;
      corps[i] = { ...c, troops: c.troops + add };
    }
    return syncMilitaryAggregate({ ...mil, corps });
  }

  let remaining = -delta;
  const order = corps
    .map((c, idx) => ({ c, idx }))
    .filter((entry) => entry.c.role !== 'JINYIWEI')
    .sort((a, b) => b.c.troops - a.c.troops);
  for (const entry of order) {
    if (remaining <= 0) break;
    const current = corps[entry.idx];
    const take = Math.min(remaining, Math.max(0, current.troops - 1000));
    corps[entry.idx] = { ...current, troops: current.troops - take };
    remaining -= take;
  }
  return syncMilitaryAggregate({ ...mil, corps });
}

export type MilitaryManagementAction = 'RECRUIT' | 'TRAIN';

export function recruitCorpsTroops(
  state: GameState,
  corpsId: string,
  mode: RecruitMode
): { nextState: GameState; message: string; error?: string } {
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để hạ chiếu tuyển binh.' };
  }

  const military = hydrateMilitaryState(state.military, state.nation.militaryPower);
  const corps = (military.corps ?? []).find((c) => c.id === corpsId);
  if (!corps) {
    return { nextState: state, message: '', error: 'Không tìm thấy quân đoàn mục tiêu.' };
  }
  if (corps.isMutinous) {
    return {
      nextState: state,
      message: '',
      error: `${corps.name} đang binh biến! Phải điều Cẩm Y Vệ trấn áp trước mới có thể tuyển quân.`,
    };
  }

  if (corps.role === 'JINYIWEI') {
    if (mode === 'CONSCRIPT') {
      return {
        nextState: state,
        message: '',
        error: 'Quân Cẩm Y Vệ chỉ tuyển chọn tinh anh tự nguyện trung thành, tuyệt đối không bắt lính ép buộc.',
      };
    }
    const cost = 28000;
    if (state.nation.treasury < cost) {
      return {
        nextState: state,
        message: '',
        error: 'Cần 28.000 lượng bạc để tuyển chọn 1.500 tinh binh Cẩm Y Vệ.',
      };
    }
    const nextCorpsList = (military.corps ?? []).map((c) =>
      c.id === corpsId ? { ...c, troops: c.troops + 1500, morale: clamp(c.morale + 2, 0, 100) } : c
    );
    const synced = syncMilitaryAggregate({ ...military, corps: nextCorpsList });
    const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
    const msg = 'Tuyển chọn 1.500 tinh anh gia nhập Quân Cẩm Y Vệ, bảo vệ ngự tiền hoàng cung.';
    return {
      nextState: syncDynastyGoalsState({
        ...state,
        turnSequenceId: state.turnSequenceId + 1,
        emperor: {
          ...state.emperor,
          actionPoints: state.emperor.actionPoints - 1,
          prestige: clamp(state.emperor.prestige + 1, 0, 100),
        },
        military: synced.military,
        nation: {
          ...state.nation,
          treasury: state.nation.treasury - cost,
          militaryPower: synced.totalTroops,
          population: Math.max(1000000, state.nation.population - 1500),
        },
        chronicle: [
          { id: newId('chr_jyw'), dateLabel, category: 'QUÂN SỰ' as const, text: msg },
          ...state.chronicle,
        ].slice(0, 60),
      }),
      message: msg,
    };
  }

  const isVoluntary = mode === 'VOLUNTARY';
  const silverCost = isVoluntary ? 28000 : 9000;
  const troopsAdded = isVoluntary ? 4000 : 6500;
  if (state.nation.treasury < silverCost) {
    return {
      nextState: state,
      message: '',
      error: `Quốc khố cần ${silverCost.toLocaleString('vi-VN')} lượng bạc để tuyển quân.`,
    };
  }

  const nextCorpsList = (military.corps ?? []).map((c) => {
    if (c.id !== corpsId) return c;
    return {
      ...c,
      troops: c.troops + troopsAdded,
      morale: clamp(c.morale + (isVoluntary ? 2 : -6), 0, 100),
      commanderLoyalty: clamp(c.commanderLoyalty + (isVoluntary ? 1 : -4), 0, 100),
    };
  });
  const synced = syncMilitaryAggregate({ ...military, corps: nextCorpsList });
  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  const msg = isVoluntary
    ? `Mộ binh tình nguyện bổ sung ${troopsAdded.toLocaleString('vi-VN')} binh lính cho ${corps.name} (Dân tâm +1, Sĩ khí +2).`
    : `Lệnh bắt lính ép buộc bổ sung ${troopsAdded.toLocaleString('vi-VN')} binh lính cho ${corps.name} (Dân tâm -4, Ổn định -2).`;

  return {
    nextState: syncDynastyGoalsState({
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
      },
      military: synced.military,
      nation: {
        ...state.nation,
        treasury: state.nation.treasury - silverCost,
        militaryPower: synced.totalTroops,
        morale: clamp(state.nation.morale + (isVoluntary ? 1 : -4), 0, 100),
        stability: clamp(state.nation.stability + (isVoluntary ? 0 : -2), 0, 100),
        population: Math.max(1000000, state.nation.population - troopsAdded),
      },
      chronicle: [
        { id: newId('chr_rec'), dateLabel, category: 'QUÂN SỰ' as const, text: msg },
        ...state.chronicle,
      ].slice(0, 60),
    }),
    message: msg,
  };
}

export function upgradeMilitaryCorps(
  state: GameState,
  corpsId: string,
  upgradeType: CorpsUpgradeType
): { nextState: GameState; message: string; error?: string } {
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để rèn đúc hoặc thao luyện quân đoàn.' };
  }

  const military = hydrateMilitaryState(state.military, state.nation.militaryPower);
  const corps = (military.corps ?? []).find((c) => c.id === corpsId);
  if (!corps) {
    return { nextState: state, message: '', error: 'Không tìm thấy quân đoàn.' };
  }
  if (corps.isMutinous) {
    return {
      nextState: state,
      message: '',
      error: `${corps.name} đang binh biến, hãy điều Cẩm Y Vệ trấn áp trước.`,
    };
  }

  let silverCost = 0;
  let foodCost = 0;
  let upgradeLabel = '';
  let nextLevel = 1;

  if (upgradeType === 'TRAIN') {
    if (corps.trainingLevel >= 10) {
      return { nextState: state, message: '', error: `${corps.name} đã đạt kỷ luật Thao luyện tối đa (Cấp 10).` };
    }
    silverCost = 14000 + corps.trainingLevel * 3500;
    foodCost = 4000 + corps.trainingLevel * 1000;
    nextLevel = corps.trainingLevel + 1;
    upgradeLabel = `Thao Luyện lên Cấp ${nextLevel}/10`;
  } else if (upgradeType === 'WEAPON') {
    if (corps.weaponLevel >= 5) {
      return { nextState: state, message: '', error: `Vũ khí của ${corps.name} đã đạt cấp tinh nhuệ tối đa (Cấp 5).` };
    }
    silverCost = 18000 + corps.weaponLevel * 6000;
    nextLevel = corps.weaponLevel + 1;
    upgradeLabel = `Rèn đúc Vũ Khí lên Cấp ${nextLevel}/5`;
  } else if (upgradeType === 'ARMOR') {
    if (corps.armorLevel >= 5) {
      return { nextState: state, message: '', error: `Giáp trụ của ${corps.name} đã đạt cấp tối đa (Cấp 5).` };
    }
    silverCost = 16000 + corps.armorLevel * 5500;
    nextLevel = corps.armorLevel + 1;
    upgradeLabel = `Rèn đúc Giáp Trụ lên Cấp ${nextLevel}/5`;
  } else {
    if (corps.horseLevel >= 5) {
      return { nextState: state, message: '', error: `Chiến mã của ${corps.name} đã đạt cấp tối đa (Cấp 5).` };
    }
    silverCost = 20000 + corps.horseLevel * 6500;
    foodCost = 4000;
    nextLevel = corps.horseLevel + 1;
    upgradeLabel = `Tuyển phối Chiến Mã lên Cấp ${nextLevel}/5`;
  }

  if (state.nation.treasury < silverCost) {
    return {
      nextState: state,
      message: '',
      error: `Quốc khố cần ${silverCost.toLocaleString('vi-VN')} lượng bạc để ${upgradeLabel.toLowerCase()}.`,
    };
  }
  if (state.nation.foodStock < foodCost) {
    return {
      nextState: state,
      message: '',
      error: `Kho lương cần ${foodCost.toLocaleString('vi-VN')} thạch lương thảo.`,
    };
  }

  const nextCorpsList = (military.corps ?? []).map((c) => {
    if (c.id !== corpsId) return c;
    return {
      ...c,
      trainingLevel: upgradeType === 'TRAIN' ? nextLevel : c.trainingLevel,
      weaponLevel: upgradeType === 'WEAPON' ? nextLevel : c.weaponLevel,
      armorLevel: upgradeType === 'ARMOR' ? nextLevel : c.armorLevel,
      horseLevel: upgradeType === 'HORSE' ? nextLevel : c.horseLevel,
      morale: clamp(c.morale + (upgradeType === 'TRAIN' ? 4 : 2), 0, 100),
    };
  });
  const synced = syncMilitaryAggregate({ ...military, corps: nextCorpsList });
  const updatedCorps = nextCorpsList.find((c) => c.id === corpsId)!;
  const newPower = computeCorpsCombatPower(updatedCorps);
  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  const msg = `${corps.name}: ${upgradeLabel} thành công! Chiến lực hiện đạt ${newPower.toLocaleString('vi-VN')}.`;

  return {
    nextState: {
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
        prestige: clamp(state.emperor.prestige + 1, 0, 100),
      },
      military: synced.military,
      nation: {
        ...state.nation,
        treasury: state.nation.treasury - silverCost,
        foodStock: state.nation.foodStock - foodCost,
      },
      chronicle: [
        { id: newId('chr_upg'), dateLabel, category: 'QUÂN SỰ' as const, text: msg },
        ...state.chronicle,
      ].slice(0, 60),
    },
    message: msg,
  };
}

export function rewardMilitaryCorps(
  state: GameState,
  corpsId: string
): { nextState: GameState; message: string; error?: string } {
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để ban thưởng quân đoàn.' };
  }
  const military = hydrateMilitaryState(state.military, state.nation.militaryPower);
  const corps = (military.corps ?? []).find((c) => c.id === corpsId);
  if (!corps) {
    return { nextState: state, message: '', error: 'Không tìm thấy quân đoàn.' };
  }
  if (corps.isMutinous) {
    return {
      nextState: state,
      message: '',
      error: `${corps.name} đã công khai binh biến! Ban thưởng lúc này vô ích, hãy điều Cẩm Y Vệ trấn áp.`,
    };
  }
  const silverCost = 20000;
  const foodCost = 5000;
  if (state.nation.treasury < silverCost || state.nation.foodStock < foodCost) {
    return {
      nextState: state,
      message: '',
      error: 'Cần 20.000 lượng bạc và 5.000 thạch rượu thịt để khao thưởng tam quân.',
    };
  }

  // Mị lực Hoàng đế khiến ban thưởng thêm hiệu quả (tối đa +5 sĩ khí/trung thành).
  const charismaBonus = clamp(Math.round((state.emperor.charisma - 60) / 8), 0, 5);
  const nextCorpsList = (military.corps ?? []).map((c) =>
    c.id === corpsId
      ? {
          ...c,
          commanderLoyalty:
            c.role === 'JINYIWEI' ? 100 : clamp(c.commanderLoyalty + 15 + charismaBonus, 0, 100),
          morale: clamp(c.morale + 10 + charismaBonus, 0, 100),
        }
      : c
  );
  const synced = syncMilitaryAggregate({ ...military, corps: nextCorpsList });
  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  const msg = `Ban thưởng 20.000 lượng và lương thịt khao ${corps.name}: Sĩ khí +${10 + charismaBonus}, Trung thành tướng soái +${15 + charismaBonus} (Mị lực Bệ hạ ${state.emperor.charisma}).`;

  return {
    nextState: {
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
      },
      military: synced.military,
      nation: {
        ...state.nation,
        treasury: state.nation.treasury - silverCost,
        foodStock: state.nation.foodStock - foodCost,
      },
      chronicle: [
        { id: newId('chr_rew'), dateLabel, category: 'QUÂN SỰ' as const, text: msg },
        ...state.chronicle,
      ].slice(0, 60),
    },
    message: msg,
  };
}

export function suppressMutiny(
  state: GameState,
  mutinousCorpsId: string
): { nextState: GameState; message: string; error?: string } {
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để điều Cẩm Y Vệ xuất kích trấn áp.' };
  }
  const military = hydrateMilitaryState(state.military, state.nation.militaryPower);
  const corps = military.corps ?? [];
  const target = corps.find((c) => c.id === mutinousCorpsId);
  const jinyiwei = corps.find((c) => c.role === 'JINYIWEI');

  if (!target || !target.isMutinous || target.role === 'JINYIWEI') {
    return { nextState: state, message: '', error: 'Quân đoàn này hiện không có binh biến cần trấn áp.' };
  }
  if (!jinyiwei || jinyiwei.troops < 2000) {
    return {
      nextState: state,
      message: '',
      error: 'Cẩm Y Vệ cần tối thiểu 2.000 tinh binh để trấn áp binh biến biên trấn.',
    };
  }

  const rng = deriveRng(state, 733);
  const jinyiCasualties = Math.round(250 + rng() * 200);
  const targetLosses = Math.round(target.troops * 0.08);
  const loyalNames = ['Triệu Tử Long', 'Vũ Văn Thành', 'Hứa Trữ', 'Hoàng Trung', 'Mã Siêu'];
  const replacementPool = (military.generalsPool ?? []).filter((g) => !g.assignedCorpsId);
  const replacement = replacementPool[0];
  const newGenId = replacement?.id ?? newId('gen_sup');
  const newGenName =
    replacement?.name ?? loyalNames[Math.floor(rng() * loyalNames.length)];
  const newGenMartial = replacement?.martial ?? Math.round(76 + rng() * 10);

  let nextGenerals = (military.generalsPool ?? []).filter((g) => g.id !== target.commanderId);
  if (replacement) {
    nextGenerals = nextGenerals.map((g) =>
      g.id === replacement.id
        ? { ...g, assignedCorpsId: target.id, loyalty: 85 }
        : g
    );
  } else {
    nextGenerals.push({
      id: newGenId,
      name: newGenName,
      age: 33,
      martial: newGenMartial,
      command: newGenMartial - 2,
      loyalty: 85,
      title: 'Phó Tướng Bình Loạn',
      assignedCorpsId: target.id,
    });
  }

  const nextCorpsList = corps.map((c) => {
    if (c.id === jinyiwei.id) {
      return { ...c, troops: Math.max(1000, c.troops - jinyiCasualties) };
    }
    if (c.id === target.id) {
      return {
        ...c,
        troops: Math.max(2000, c.troops - targetLosses),
        morale: 66,
        commanderId: newGenId,
        commanderName: newGenName,
        commanderMartial: newGenMartial,
        commanderLoyalty: 82,
        isMutinous: false,
      };
    }
    return c;
  });

  const synced = syncMilitaryAggregate({
    ...military,
    corps: nextCorpsList,
    generalsPool: nextGenerals,
  });
  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  const msg = `Quân Cẩm Y Vệ tập kích trong đêm, chém phản tướng ${target.commanderName}, dẹp yên binh biến tại ${target.name} và giao ấn cho ${newGenName}!`;

  return {
    nextState: syncDynastyGoalsState({
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
        prestige: clamp(state.emperor.prestige + 4, 0, 100),
      },
      military: synced.military,
      nation: {
        ...state.nation,
        militaryPower: synced.totalTroops,
        stability: clamp(state.nation.stability + 4, 0, 100),
      },
      chronicle: [
        { id: newId('chr_sup'), dateLabel, category: 'QUÂN SỰ' as const, text: msg },
        ...state.chronicle,
      ].slice(0, 60),
    }),
    message: msg,
  };
}

export function holdMartialTournament(
  state: GameState
): { nextState: GameState; message: string; error?: string } {
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để mở Diễn Võ Trường.' };
  }
  const cost = 25000;
  if (state.nation.treasury < cost) {
    return {
      nextState: state,
      message: '',
      error: 'Quốc khố cần 25.000 lượng bạc để tổ chức Diễn Võ Trường kén tướng tài.',
    };
  }

  const military = hydrateMilitaryState(state.military, state.nation.militaryPower);
  const pool = [...(military.generalsPool ?? [])];
  const rng = deriveRng(state, 887);
  const surnames = ['Địch', 'Nhạc', 'Tần', 'Uất Trì', 'Thường', 'Lam', 'Hồ', 'Quách'];
  const givens = ['Thanh', 'Phi', 'Thúc Bảo', 'Kính Đức', 'Ngộ Xuân', 'Ngọc', 'Diên Hựu', 'Tử Nghĩa'];
  const titles = ['Võ Trạng Nguyên', 'Kiêu Kỵ Đô Úy', 'Trấn Quốc Giáo Úy', 'Thần Sách Trung Lang'];

  const fullName = `${surnames[Math.floor(rng() * surnames.length)]} ${givens[Math.floor(rng() * givens.length)]}`;
  // Quân sự của Hoàng đế thu hút nhân tài võ lược hơn (tối đa +6 mỗi chỉ số).
  const martialBonus = clamp(Math.round((state.emperor.military - 60) / 6), 0, 6);
  const martial = Math.round(77 + rng() * 18) + martialBonus;
  const command = Math.round(75 + rng() * 18) + martialBonus;
  const newGeneral: MilitaryGeneral = {
    id: newId('gen_tour'),
    name: fullName,
    age: Math.round(23 + rng() * 14),
    martial: clamp(martial, 0, 100),
    command: clamp(command, 0, 100),
    loyalty: clamp(Math.round(78 + rng() * 15) + Math.round(martialBonus / 2), 0, 100),
    title: titles[Math.floor(rng() * titles.length)],
  };

  const unassignedCount = pool.filter((g) => !g.assignedCorpsId).length;
  if (unassignedCount >= 6) {
    const idxToReplace = pool.findIndex((g) => !g.assignedCorpsId);
    if (idxToReplace >= 0) pool.splice(idxToReplace, 1);
  }
  pool.push(newGeneral);

  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  const msg = `Diễn Võ Trường tỷ thí thành công! Đã chiêu mộ ${newGeneral.title} ${fullName} (Võ ${newGeneral.martial} · Thống ${newGeneral.command} · Trung ${newGeneral.loyalty}).`;

  return {
    nextState: {
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
        prestige: clamp(state.emperor.prestige + 3, 0, 100),
      },
      military: {
        ...military,
        generalsPool: pool,
      },
      nation: {
        ...state.nation,
        treasury: state.nation.treasury - cost,
      },
      chronicle: [
        { id: newId('chr_tour'), dateLabel, category: 'QUÂN SỰ' as const, text: msg },
        ...state.chronicle,
      ].slice(0, 60),
    },
    message: msg,
  };
}

export function assignGeneralToCorps(
  state: GameState,
  corpsId: string,
  generalId: string
): { nextState: GameState; message: string; error?: string } {
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để điều động tướng soái.' };
  }

  const military = hydrateMilitaryState(state.military, state.nation.militaryPower);
  const corps = military.corps ?? [];
  const targetCorps = corps.find((c) => c.id === corpsId);
  if (!targetCorps) {
    return { nextState: state, message: '', error: 'Không tìm thấy quân đoàn.' };
  }
  if (targetCorps.role === 'JINYIWEI') {
    return {
      nextState: state,
      message: '',
      error: 'Quân Cẩm Y Vệ chỉ nghe lệnh trực tiếp của Hoàng Đế, không thay đổi tướng ngoài triều.',
    };
  }
  if (targetCorps.isMutinous) {
    return {
      nextState: state,
      message: '',
      error: `${targetCorps.name} đang binh biến! Phải dùng Cẩm Y Vệ trấn áp trước khi đổi tướng.`,
    };
  }

  const general = (military.generalsPool ?? []).find((g) => g.id === generalId);
  if (!general) {
    return { nextState: state, message: '', error: 'Không tìm thấy danh tướng được chọn.' };
  }

  const nextGenerals = (military.generalsPool ?? []).map((g) => {
    if (g.id === generalId) {
      return { ...g, assignedCorpsId: corpsId };
    }
    if (g.assignedCorpsId === corpsId) {
      return { ...g, assignedCorpsId: undefined };
    }
    return g;
  });

  const nextCorpsList = corps.map((c) => {
    if (c.id === corpsId) {
      return {
        ...c,
        commanderId: general.id,
        commanderName: general.name,
        commanderMartial: general.martial,
        commanderLoyalty: general.loyalty,
        morale: clamp(c.morale + (general.martial >= 85 ? 4 : 2), 0, 100),
      };
    }
    if (c.commanderId === general.id) {
      return {
        ...c,
        commanderId: undefined,
        commanderName: 'Phó Tướng Tạm Quyền',
        commanderMartial: 65,
        commanderLoyalty: 72,
      };
    }
    return c;
  });

  const synced = syncMilitaryAggregate({
    ...military,
    corps: nextCorpsList,
    generalsPool: nextGenerals,
  });
  const roleTitle = targetCorps.role === 'CAPITAL_GUARD' ? 'Hộ Vệ Kinh Sư' : 'Đại Tướng Quân';
  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  const msg = `Bổ nhiệm ${general.name} (Võ ${general.martial}) làm ${roleTitle} chỉ huy ${targetCorps.name}.`;

  return {
    nextState: {
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
      },
      military: synced.military,
      activeCampaign:
        state.activeCampaign && state.activeCampaign.corpsId === corpsId
          ? {
              ...state.activeCampaign,
              commanderId: general.id,
              commanderName: general.name,
            }
          : state.activeCampaign,
      chronicle: [
        { id: newId('chr_asg'), dateLabel, category: 'QUÂN SỰ' as const, text: msg },
        ...state.chronicle,
      ].slice(0, 60),
    },
    message: msg,
  };
}

export function performMilitaryManagement(
  state: GameState,
  action: MilitaryManagementAction
): { nextState: GameState; message: string; error?: string } {
  return action === 'RECRUIT'
    ? recruitCorpsTroops(state, 'corps_north', 'VOLUNTARY')
    : upgradeMilitaryCorps(state, 'corps_north', 'TRAIN');
}

export function assignMilitaryCommander(
  state: GameState,
  officialId: string
): { nextState: GameState; message: string; error?: string } {
  return assignGeneralToCorps(state, 'corps_north', officialId);
}

export function launchMilitaryCampaign(
  state: GameState,
  targetPowerId: string,
  corpsId: string
): { nextState: GameState; message: string; error?: string } {
  if (state.activeCampaign && state.activeCampaign.status === 'Đang tiến hành') {
    return {
      nextState: state,
      message: '',
      error: `Đang có chiến dịch tại ${state.activeCampaign.targetName}. Hãy hoàn tất hoặc rút quân trước.`,
    };
  }
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để hạ chiếu xuất chinh.' };
  }
  if (state.nation.treasury < 30000 || state.nation.foodStock < 20000) {
    return {
      nextState: state,
      message: '',
      error: 'Cần 30.000 lượng quân phí và 20.000 thạch lương thảo để phát động chiến dịch.',
    };
  }

  const powers = state.foreignPowers ?? buildInitialForeignPowers();
  const target = powers.find((p) => p.id === targetPowerId);
  if (!target) {
    return { nextState: state, message: '', error: 'Không tìm thấy thế lực mục tiêu.' };
  }
  if (target.stance === 'Đã quy phục') {
    return { nextState: state, message: '', error: `${target.name} đã quy phục triều đình.` };
  }
  if (target.truceMonthsLeft > 0) {
    return {
      nextState: state,
      message: '',
      error: `Đang trong kỳ hòa ước với ${target.name} (còn ${target.truceMonthsLeft} tháng).`,
    };
  }

  const military = hydrateMilitaryState(state.military, state.nation.militaryPower);
  const chosenCorps = (military.corps ?? []).find((c) => c.id === corpsId);
  if (!chosenCorps) {
    return { nextState: state, message: '', error: 'Hãy chọn một quân đoàn hợp lệ để xuất chinh.' };
  }
  if (chosenCorps.role === 'JINYIWEI') {
    return {
      nextState: state,
      message: '',
      error: 'Cẩm Y Vệ là thân binh bảo vệ Hoàng Đế và trấn áp nội loạn, không điều đi viễn chinh ngoại bang.',
    };
  }
  if (chosenCorps.isMutinous) {
    return {
      nextState: state,
      message: '',
      error: `${chosenCorps.name} đang binh biến! Không thể điều động xuất chinh.`,
    };
  }
  if (chosenCorps.troops < 8000) {
    return {
      nextState: state,
      message: '',
      error: `${chosenCorps.name} hiện chỉ có ${chosenCorps.troops.toLocaleString('vi-VN')} binh (cần tối thiểu 8.000 binh để xuất chinh).`,
    };
  }

  const playerCombatPower = computeImperialCombatPower(state, chosenCorps);
  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  const msg = `Điều ${chosenCorps.name} (${chosenCorps.troops.toLocaleString('vi-VN')} binh · Chiến lực ${playerCombatPower.toLocaleString('vi-VN')} nhờ tài thống soái của Bệ hạ) do ${chosenCorps.commanderName} chỉ huy tiến đánh ${target.name}!`;

  const campaign: MilitaryCampaign = {
    id: newId('camp'),
    corpsId: chosenCorps.id,
    corpsName: chosenCorps.name,
    targetPowerId: target.id,
    targetName: target.name,
    commanderId: chosenCorps.commanderId ?? 'gen_field_1',
    commanderName: chosenCorps.commanderName,
    deployedTroops: chosenCorps.troops,
    playerCombatPower,
    enemyTroops: target.troops,
    enemyWall: target.wallDefense,
    playerMorale: chosenCorps.morale,
    monthsActive: 1,
    roundLog: [msg],
    status: 'Đang tiến hành',
  };

  return {
    nextState: {
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
        prestige: clamp(state.emperor.prestige + 3, 0, 100),
      },
      military,
      foreignPowers: powers.map((p) =>
        p.id === targetPowerId
          ? { ...p, stance: 'Giao chiến' as const, relation: clamp(p.relation - 35, -100, 100) }
          : p
      ),
      activeCampaign: campaign,
      nation: {
        ...state.nation,
        treasury: state.nation.treasury - 30000,
        foodStock: state.nation.foodStock - 20000,
      },
      chronicle: [
        {
          id: newId('chr_war'),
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

export function executeCampaignTactic(
  state: GameState,
  tactic: CampaignTactic
): { nextState: GameState; message: string; error?: string } {
  const camp = state.activeCampaign;
  if (!camp || camp.status !== 'Đang tiến hành') {
    return { nextState: state, message: '', error: 'Hiện không có chiến dịch nào đang giao tranh.' };
  }

  const powers = state.foreignPowers ?? buildInitialForeignPowers();
  const targetPower = powers.find((p) => p.id === camp.targetPowerId);
  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;

  if (tactic === 'RETREAT') {
    const msg = `Thu quân hồi triều từ mặt trận ${camp.targetName}, bảo toàn ${camp.deployedTroops.toLocaleString('vi-VN')} binh mã.`;
    return {
      nextState: {
        ...state,
        turnSequenceId: state.turnSequenceId + 1,
        activeCampaign: null,
        foreignPowers: powers.map((p) =>
          p.id === camp.targetPowerId
            ? {
                ...p,
                troops: Math.max(4000, camp.enemyTroops),
                wallDefense: Math.max(15, camp.enemyWall),
                stance: 'Căng thẳng' as const,
              }
            : p
        ),
        nation: {
          ...state.nation,
          stability: clamp(state.nation.stability - 2, 0, 100),
        },
        chronicle: [
          {
            id: newId('chr_ret'),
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

  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để truyền mật lệnh ra tiền tuyến.' };
  }

  const costTreasury = tactic === 'ASSAULT' ? 15000 : tactic === 'AMBUSH' ? 10000 : 0;
  const costFood = tactic === 'SIEGE' ? 12000 : 0;

  if (state.nation.treasury < costTreasury) {
    return {
      nextState: state,
      message: '',
      error: `Quốc khố cần ${costTreasury.toLocaleString('vi-VN')} lượng bạc cho chiến thuật này.`,
    };
  }
  if (state.nation.foodStock < costFood) {
    return {
      nextState: state,
      message: '',
      error: `Kho lương cần ${costFood.toLocaleString('vi-VN')} thạch để duy trì vòng vây.`,
    };
  }

  const military = hydrateMilitaryState(state.military, state.nation.militaryPower);
  const deployedCorps =
    (military.corps ?? []).find((c) => c.id === camp.corpsId) ??
    (military.corps ?? []).find((c) => c.role === 'FIELD_ARMY') ??
    (military.corps ?? [])[0];

  const armorMitigation = deployedCorps ? Math.max(0.62, 1 - (deployedCorps.armorLevel - 1) * 0.08) : 1;
  const cmdMil = deployedCorps?.commanderMartial ?? 82;
  const horseBonus = deployedCorps ? (deployedCorps.horseLevel - 1) * 0.08 : 0;
  const currentCorpsForPower: MilitaryCorps = deployedCorps
    ? { ...deployedCorps, troops: camp.deployedTroops, morale: camp.playerMorale }
    : {
        id: 'tmp',
        name: camp.corpsName ?? 'Chủ Lực',
        role: 'FIELD_ARMY',
        garrisonLabel: '',
        troops: camp.deployedTroops,
        morale: camp.playerMorale,
        trainingLevel: 4,
        weaponLevel: 2,
        armorLevel: 2,
        horseLevel: 2,
        commanderName: camp.commanderName,
        commanderMartial: cmdMil,
        commanderLoyalty: 80,
        monthlySilverPer1k: 420,
        monthlyGrainPer1k: 180,
        isMutinous: false,
      };
  // Tài thống soái của Hoàng đế trực tiếp nâng hiệu quả chiến thuật ngoài chiến lực quân đoàn.
  const imperialWarBonus = getImperialWarMultiplier(state);
  const combatPowerUnits = (computeCorpsCombatPower(currentCorpsForPower) / 1000) * imperialWarBonus;

  const rng = deriveRng(state, camp.monthsActive * 37);
  let wallDamage = 0;
  let enemyCasualties = 0;
  let playerCasualties = 0;
  let moraleChange = 0;
  let roundSummary = '';

  if (tactic === 'ASSAULT') {
    wallDamage = Math.round(16 + combatPowerUnits * 0.25 + rng() * 8);
    enemyCasualties = Math.round(3200 + combatPowerUnits * 110 + rng() * 1400);
    playerCasualties = Math.round(
      (1650 + (camp.enemyTroops / 1000) * 52 + camp.enemyWall * 16) * armorMitigation
    );
    moraleChange = 2;
    roundSummary = `Tổng công thành ${camp.targetName}: Phá ${wallDamage}% thành, diệt ${enemyCasualties.toLocaleString('vi-VN')} địch, quân ta hao ${playerCasualties.toLocaleString('vi-VN')} binh.`;
  } else if (tactic === 'SIEGE') {
    wallDamage = Math.round(14 + cmdMil * 0.14);
    enemyCasualties = Math.round(2400 + combatPowerUnits * 35 + rng() * 1000);
    playerCasualties = Math.round((420 + rng() * 300) * armorMitigation);
    moraleChange = -1;
    roundSummary = `Vây hãm cắt lương: Thành lũy giảm ${wallDamage}%, địch hao ${enemyCasualties.toLocaleString('vi-VN')} quân, quân ta tổn thất nhẹ ${playerCasualties.toLocaleString('vi-VN')}.`;
  } else {
    wallDamage = Math.round(9 + cmdMil * 0.1);
    enemyCasualties = Math.round(3400 + combatPowerUnits * 88 * (1 + horseBonus) + rng() * 1200);
    playerCasualties = Math.round((580 + rng() * 380) * armorMitigation);
    moraleChange = 6;
    roundSummary = `Tướng ${camp.commanderName} tập kích tốc chiến: Địch thiệt hại ${enemyCasualties.toLocaleString('vi-VN')} quân, sĩ khí quân ta +6!`;
  }

  const nextEnemyWall = Math.max(0, camp.enemyWall - wallDamage);
  const nextEnemyTroops = Math.max(0, camp.enemyTroops - enemyCasualties);
  const nextDeployed = Math.max(1000, camp.deployedTroops - playerCasualties);
  const nextMorale = clamp(camp.playerMorale + moraleChange, 0, 100);

  const updateCorpsAfterBattle = (corpsList: MilitaryCorps[], extraMorale: number, extraLoyalty: number) =>
    corpsList.map((c) =>
      c.id === (camp.corpsId ?? deployedCorps?.id)
        ? {
            ...c,
            troops: nextDeployed,
            morale: clamp(nextMorale + extraMorale, 0, 100),
            commanderLoyalty:
              c.role === 'JINYIWEI' ? 100 : clamp(c.commanderLoyalty + extraLoyalty, 0, 100),
          }
        : c
    );

  // Victory Check
  if (nextEnemyWall <= 0 || nextEnemyTroops <= 2500) {
    const loot = targetPower?.lootSilver ?? 75000;
    const victoryMsg = `Đại thắng! ${camp.corpsName ?? 'Chủ lực'} dưới trướng ${camp.commanderName} hạ thành ${camp.targetName}, thu ${loot.toLocaleString('vi-VN')} lượng bạc và buộc đối phương quy phục.`;
    const nextProvinces = (state.provinces ?? []).map((p) =>
      p.id === targetPower?.linkedProvinceId
        ? {
            ...p,
            disaster: 'Bình an' as const,
            stability: clamp(p.stability + 14, 0, 100),
            defense: clamp(p.defense + 8, 0, 100),
          }
        : p
    );

    const syncedWin = syncMilitaryAggregate({
      ...military,
      corps: updateCorpsAfterBattle(military.corps ?? [], 8, 5),
    });
    const prevStats = state.reignStats ?? buildInitialReignStats();
    return {
      nextState: syncDynastyGoalsState({
        ...state,
        turnSequenceId: state.turnSequenceId + 1,
        emperor: {
          ...state.emperor,
          actionPoints: state.emperor.actionPoints - 1,
          prestige: clamp(state.emperor.prestige + 8, 0, 100),
        },
        military: syncedWin.military,
        foreignPowers: powers.map((p) =>
          p.id === camp.targetPowerId
            ? {
                ...p,
                troops: 0,
                wallDefense: 0,
                stance: 'Đã quy phục' as const,
                relation: 30,
                truceMonthsLeft: 0,
                tributeMonthsLeft: 12,
                tributePerMonth: Math.max(3000, Math.round((p.lootSilver * 0.08) / 1000) * 1000),
              }
            : p
        ),
        provinces: nextProvinces,
        activeCampaign: null,
        reignStats: {
          ...prevStats,
          campaignsWon: prevStats.campaignsWon + 1,
        },
        nation: {
          ...state.nation,
          treasury: state.nation.treasury - costTreasury + loot,
          foodStock: state.nation.foodStock - costFood,
          militaryPower: syncedWin.totalTroops,
          stability: clamp(state.nation.stability + 5, 0, 100),
          morale: clamp(state.nation.morale + 6, 0, 100),
          nationalPrestige: clamp(state.nation.nationalPrestige + 10, 0, 100),
        },
        chronicle: [
          {
            id: newId('chr_vic'),
            dateLabel,
            category: 'QUÂN SỰ' as const,
            text: victoryMsg,
          },
          ...state.chronicle,
        ].slice(0, 60),
      }),
      message: victoryMsg,
    };
  }

  // Defeat Check
  if (nextDeployed < 2500 || nextMorale <= 12) {
    const defeatMsg = `Chiến dịch ${camp.targetName} thất lợi, tàn quân ${camp.corpsName ?? ''} phải rút về biên ải chấn chỉnh.`;
    const syncedLoss = syncMilitaryAggregate({
      ...military,
      corps: updateCorpsAfterBattle(military.corps ?? [], -8, -5),
    });
    return {
      nextState: {
        ...state,
        turnSequenceId: state.turnSequenceId + 1,
        emperor: {
          ...state.emperor,
          actionPoints: state.emperor.actionPoints - 1,
          prestige: clamp(state.emperor.prestige - 6, 0, 100),
        },
        military: syncedLoss.military,
        foreignPowers: powers.map((p) =>
          p.id === camp.targetPowerId
            ? { ...p, troops: Math.max(5000, nextEnemyTroops), wallDefense: nextEnemyWall, stance: 'Căng thẳng' as const }
            : p
        ),
        activeCampaign: null,
        nation: {
          ...state.nation,
          treasury: state.nation.treasury - costTreasury,
          foodStock: state.nation.foodStock - costFood,
          militaryPower: syncedLoss.totalTroops,
          stability: clamp(state.nation.stability - 5, 0, 100),
        },
        chronicle: [
          {
            id: newId('chr_def'),
            dateLabel,
            category: 'QUÂN SỰ' as const,
            text: defeatMsg,
          },
          ...state.chronicle,
        ].slice(0, 60),
      },
      message: defeatMsg,
    };
  }

  const syncedMid = syncMilitaryAggregate({
    ...military,
    corps: updateCorpsAfterBattle(military.corps ?? [], 0, 0),
  });
  const updatedPower = computeCorpsCombatPower({
    ...currentCorpsForPower,
    troops: nextDeployed,
    morale: nextMorale,
  });

  return {
    nextState: {
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
      },
      military: syncedMid.military,
      foreignPowers: powers.map((p) =>
        p.id === camp.targetPowerId
          ? { ...p, troops: nextEnemyTroops, wallDefense: nextEnemyWall }
          : p
      ),
      activeCampaign: {
        ...camp,
        deployedTroops: nextDeployed,
        playerCombatPower: updatedPower,
        enemyTroops: nextEnemyTroops,
        enemyWall: nextEnemyWall,
        playerMorale: nextMorale,
        roundLog: [roundSummary, ...camp.roundLog].slice(0, 12),
      },
      nation: {
        ...state.nation,
        treasury: state.nation.treasury - costTreasury,
        foodStock: state.nation.foodStock - costFood,
        militaryPower: syncedMid.totalTroops,
      },
    },
    message: roundSummary,
  };
}
