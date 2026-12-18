import {
  ASSETS,
  DIFFICULTY_META,
  GRAIN_BASE_PRICE,
  buildInitialEspionage,
  buildInitialEventChains,
  buildInitialForeignPowers,
  buildInitialGrainMarket,
  buildInitialProjects,
  buildInitialReignStats,
  createMonthKey,
  getSeasonalGrainFactor,
  getSeasonForMonth,
  hydrateMilitaryState,
} from './initialData';
import type {
  ActiveDynamicEvent,
  ChronicleEntry,
  Consort,
  ConspiracyCase,
  CultivationActivity,
  Department,
  DynamicEventChain,
  EndOfMonthReport,
  EspionageState,
  ForeignPower,
  GameState,
  MaritalStatus,
  MilitaryCampaign,
  MilitaryCorps,
  MilitaryState,
  Official,
  OfficialOffspring,
  PoliticalFaction,
  Province,
  ProvinceDisaster,
  RoyalChild,
} from './types';
import { clamp, deriveRng, getRankLabel, newId, stepRngState, syncDynastyGoalsState } from './common';
import {
  calculateBudgetForecast,
  calculateFoodBalance,
  calculateGrainPrice,
  calculateGranaryCapacity,
  calculateSustainableTroops,
  generateMonthlyMemorials,
} from './economy';
import { applyGlobalTroopDelta, syncMilitaryAggregate } from './military';

export function advanceMonth(state: GameState): { nextState: GameState; blockedReason?: string } {
  const currentKey = createMonthKey(state.date);
  if (state.lastProcessedMonthKey === currentKey) {
    return {
      nextState: state,
      blockedReason: 'Tháng hiện tại đã được xử lý, đang đồng bộ lịch mới.',
    };
  }

  const rng = deriveRng(state, 997);
  const budget = calculateBudgetForecast(state);

  const fromLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;

  // Calculate next calendar date
  const nextTotalMonths = state.date.totalMonthsElapsed + 1;
  let nextMonth = state.date.month + 1;
  let nextYear = state.date.year;
  if (nextMonth > 12) {
    nextMonth = 1;
    nextYear += 1;
  }
  const nextSeason = getSeasonForMonth(nextMonth);
  const toLabel = `${state.date.eraName} năm ${nextYear} · Tháng ${nextMonth}`;

  // Economic & demographic shifts + Difficulty & Active Policies
  const difficulty = state.difficulty ?? 'Thái Bình';
  const diffMeta = DIFFICULTY_META[difficulty];
  const activePolicies = state.activePolicies ?? [];
  const policyUpdates: string[] = [];

  const projects = state.projects ?? buildInitialProjects();
  const foodBalance = calculateFoodBalance(state);
  const rawFoodDelta = foodBalance.delta;
  let nextFoodRaw = state.nation.foodStock + rawFoodDelta;
  let foodSpoilage = 0;
  const granaryCapacity = calculateGranaryCapacity(state);
  if (nextFoodRaw > granaryCapacity) {
    // Vượt sức chứa Thường Bình Thương: hao hụt 8% phần dôi dư mỗi tháng.
    foodSpoilage = Math.round((nextFoodRaw - granaryCapacity) * 0.08);
    nextFoodRaw -= foodSpoilage;
  }
  const foodDelta = rawFoodDelta - foodSpoilage;
  const nextFood = Math.max(0, nextFoodRaw);

  // Morale shifts from tax & treasury crisis & food shortage & policies
  let moraleDelta = 0;
  // Đường cong thuế liên tục: mốc trung tính 18%, mỗi 1% lệch khỏi mốc đổi
  // khoảng 0,22 Dân tâm; giảm thuế có lợi nhưng biên độ nhỏ dần về sàn.
  const taxBalancePoint = 18;
  const taxMoraleRaw = clamp(-(state.nation.taxRate - taxBalancePoint) * 0.22, -6, 2.5);
  const taxMoraleDelta = Number(taxMoraleRaw.toFixed(2));
  moraleDelta += taxMoraleDelta;
  const nextTreasuryRaw = state.nation.treasury + budget.netMonthlyDelta;
  const prevDebt = state.nation.debt ?? 0;
  const prevDeficitMonths = state.deficitMonths ?? 0;

  // Thâm hụt: vay nợ ngắn hạn để trả bổng lộc (không còn kẹp về 0), chịu lãi
  // tháng, và hình phạt Dân tâm/Ổn định tăng dần theo số tháng liên tiếp.
  let nextDebt = prevDebt;
  let deficitMonths = 0;
  let debtInterest = 0;
  let newBorrowing = 0;
  let debtRepayment = 0;
  let debtRecoveryNotice = false;
  let taxTreasuryAfterBorrow = nextTreasuryRaw;
  if (nextTreasuryRaw < 0) {
    newBorrowing = Math.ceil(-nextTreasuryRaw / 1000) * 1000;
    nextDebt = prevDebt + newBorrowing;
    deficitMonths = prevDeficitMonths + 1;
    taxTreasuryAfterBorrow = 0;
  } else if (prevDebt > 0 && nextTreasuryRaw > 0) {
    // Ưu tiên trả nợ khi có dư, nhưng chỉ trả tối đa 25% dư nợ mỗi tháng và giữ
    // lại quỹ dự phòng 50.000 lượng để không rơi ngay vào thâm hụt tháng sau.
    const available = Math.max(0, nextTreasuryRaw - 50000);
    debtRepayment = Math.min(prevDebt, Math.floor(Math.min(available * 0.5, prevDebt * 0.25)));
    // Trả tối thiểu 1.000 nếu dư nợ nhỏ để không kéo dài vô hạn.
    if (debtRepayment === 0 && available > 0 && prevDebt <= available) {
      debtRepayment = Math.min(prevDebt, available);
    }
    nextDebt = prevDebt - debtRepayment;
    taxTreasuryAfterBorrow = nextTreasuryRaw - debtRepayment;
  } else {
    taxTreasuryAfterBorrow = nextTreasuryRaw;
  }
  if (nextDebt > 0) {
    // Lãi nợ 1,2%/tháng, cộng phạt 0,15%/tháng mỗi tháng thâm hụt liên tiếp.
    const interestRate = 0.012 + Math.min(0.012, deficitMonths * 0.0015);
    debtInterest = Math.round(nextDebt * interestRate / 1000) * 1000;
    if (debtInterest > 0 && taxTreasuryAfterBorrow > 0) {
      const payInterest = Math.min(debtInterest, taxTreasuryAfterBorrow);
      debtInterest -= payInterest;
      taxTreasuryAfterBorrow -= payInterest;
    }
    nextDebt += debtInterest;
  }
  const nextTreasury = Math.max(0, taxTreasuryAfterBorrow);
  if (deficitMonths > 0) {
    // Tháng đầu -2 Dân tâm / -2 Ổn định, mỗi tháng tiếp theo nặng thêm tối đa -6.
    moraleDelta -= 2 + Math.min(4, deficitMonths - 1);
  } else if (deficitMonths === 0 && prevDeficitMonths >= 3) {
    debtRecoveryNotice = true;
  }
  if (nextDebt > 0) {
    const debtBurden = Math.min(3, Math.floor(nextDebt / 500000));
    if (debtBurden > 0) moraleDelta -= debtBurden;
  }
  if (nextFood <= 0) moraleDelta -= 8;
  if (activePolicies.includes('LIGHT_TAX_FARM')) {
    moraleDelta += 2;
    policyUpdates.push('Quốc sách Khuyến Nông Miễn Tạp Thuế phát huy hiệu quả (+2 Dân tâm, +10% lương thực).');
  }

  const avgCorruption =
    state.officials
      .filter((o) => o.isAlive && !o.isDismissed)
      .reduce((s, o) => s + o.corruption, 0) /
    Math.max(1, state.officials.filter((o) => o.isAlive && !o.isDismissed).length);

  if (avgCorruption > 38) moraleDelta -= 2;

  const nextMorale = clamp(state.nation.morale + moraleDelta, 0, 100);

  let stabilityDelta = 0;
  if (nextMorale < 35) stabilityDelta -= 4;
  else if (nextMorale > 75) stabilityDelta += 1;
  if (deficitMonths > 0) stabilityDelta -= Math.min(6, 2 + (deficitMonths - 1));
  if (activePolicies.includes('ANTI_CORRUPTION_AUDIT')) {
    stabilityDelta += 1;
    policyUpdates.push('Quốc sách Đốc Sát Thanh Liêm kiềm chế tham nhũng (-2 tham nhũng quan lại, +1 Ổn định).');
  }

  const nextStability = clamp(state.nation.stability + stabilityDelta, 0, 100);

  const clinicMultiplier = activePolicies.includes('IMPERIAL_CLINIC') ? 1.4 : 1.0;
  // Trần dân số gắn với sức chứa lương thực của đất canh tác: sản lượng nông
  // nghiệp quy đổi theo khẩu phần 1/520 dân mỗi tháng. Càng gần trần, tăng
  // trưởng càng chậm (không bao giờ âm vì trần) để tạo cân bằng dài hạn.
  const foodCapacityPop = Math.max(
    1000000,
    Math.floor(Math.max(0, foodBalance.produced - (foodBalance.consumed - Math.round(state.nation.population / 520))) * 520 * 0.82)
  );
  const popHeadroom = clamp(1 - state.nation.population / foodCapacityPop, 0, 1);
  const popGrowthRate =
    nextFood <= 0 || nextMorale <= 40
      ? -0.0012
      : 0.0018 * (0.25 + 0.75 * popHeadroom) * clinicMultiplier;
  const populationDelta = Math.round(state.nation.population * popGrowthRate);
  const nextPopulation = Math.max(1000000, state.nation.population + populationDelta);
  const actualPopulationDelta = nextPopulation - state.nation.population;

  const events: string[] = [];
  const officialUpdates: string[] = [];

  if (deficitMonths > 0) {
    events.push(
      `Ngân khố thâm hụt ${newBorrowing.toLocaleString('vi-VN')} lượng — triều đình phải vay tạm để trả bổng lộc (tháng thâm hụt thứ ${deficitMonths}).`
    );
  } else if (newBorrowing === 0 && debtRepayment > 0) {
    events.push(`Ngân khố có dư, trả bớt ${debtRepayment.toLocaleString('vi-VN')} lượng nợ cũ.`);
  }
  if (debtRecoveryNotice) {
    events.push('Ngân khố đã thoát thâm hụt, triều đình bắt đầu khôi phục lòng tin sau nhiều tháng khó khăn.');
  }
  if (nextDebt > 0) {
    events.push(`Dư nợ quốc gia hiện là ${nextDebt.toLocaleString('vi-VN')} lượng, lãi tháng này ${debtInterest.toLocaleString('vi-VN')} lượng.`);
  }

  // Unresolved urgent memorials carry mild penalty
  const unresolvedUrgent = state.memorials.filter((m) => m.status === 'PENDING' && m.urgency === 'Khẩn');
  if (unresolvedUrgent.length > 0) {
    events.push(`Có ${unresolvedUrgent.length} tấu chương khẩn chưa kịp phê chuẩn trong tháng, khiến chính sự trì trệ.`);
  }

  // Emperor aging & health
  let nextEmpAge = state.emperor.age;
  if (nextMonth === state.emperor.birthMonth) {
    nextEmpAge += 1;
    events.push(`${state.emperor.title} ${state.emperor.name} bước sang tuổi ${nextEmpAge}.`);
  }

  let healthDrift = nextEmpAge > 55 ? -2 : 1;
  if (activePolicies.includes('IMPERIAL_CLINIC')) {
    healthDrift += 1;
  }
  if (rng() < 0.12 * diffMeta.disasterFactor) {
    healthDrift -= 4;
    events.push('Thời tiết giao mùa khiến long thể hơi mệt mỏi, nên chú ý điều dưỡng.');
  }
  const nextEmpHealth = clamp(state.emperor.health + healthDrift, 0, state.emperor.maxHealth);

  // NPC Officials aging, autonomous marriage/offspring/graduation & lifecycle
  const spouseClans = ['Thanh Hà Thôi Thị', 'Hà Đông Bùi Thị', 'Cô Tô Thẩm Thị', 'Lan Lăng Tiêu Thị', 'Hoằng Nông Dương Thị'];
  const boyChildNames = ['Tử An', 'Văn Hạo', 'Minh Triết', 'Quốc Bảo', 'Chính Nghĩa', 'Khải Nguyên'];
  const girlChildNames = ['Uyển Thanh', 'Nhược Lan', 'Ngọc Trâm', 'Minh Nguyệt', 'Tố Tâm'];
  let nextCandidatePool: Official[] = [...(state.candidatePool ?? [])];

  const nextOfficials: Official[] = state.officials.map((o, idx) => {
    if (!o.isAlive || o.isDismissed) return o;
    let age = o.age;
    if (nextMonth === o.birthMonth) {
      age += 1;
    }

    let corruption = o.corruption;
    if (o.traits.includes('Tham lam') && rng() < 0.45) {
      corruption = clamp(corruption + 2 + diffMeta.corruptionDrift, 0, 100);
    } else if (diffMeta.corruptionDrift > 0 && rng() < 0.25) {
      corruption = clamp(corruption + diffMeta.corruptionDrift, 0, 100);
    }
    if (activePolicies.includes('ANTI_CORRUPTION_AUDIT')) {
      corruption = clamp(corruption - 2, 0, 100);
    }

    let loyalty = o.loyalty;
    if (nextTreasuryRaw < 0) {
      loyalty = clamp(loyalty - 3, 0, 100);
    }

    let health = o.health;
    if (age >= 60 && rng() < 0.25) {
      health = clamp(health - 4, 0, 100);
    }

    let maritalStatus: MaritalStatus = o.maritalStatus ?? (age >= 40 ? 'Đã thành thân' : 'Độc thân');
    let spouseClan = o.spouseClan;
    let offspring: OfficialOffspring[] = [...(o.offspring ?? [])].map((kid) => {
      const kAge = nextMonth === kid.birthMonth ? kid.age + 1 : kid.age;
      if (kAge >= 18 && !kid.graduated && nextCandidatePool.length < 10) {
        const isMartial = o.department === 'Thái úy' || o.department === 'Binh bộ';
        const gradCandidate: Official = {
          id: `cand_kid_${nextTotalMonths}_${kid.id}`,
          name: kid.name,
          age: kAge,
          birthMonth: kid.birthMonth,
          gender: kid.gender,
          portrait: isMartial
            ? ASSETS.ministerMartial
            : kid.gender === 'Nữ'
            ? ASSETS.ministerScholar
            : ASSETS.ministerCivil,
          department: o.department,
          rankLabel: 'Chính Ngũ Phẩm',
          rankLevel: 5,
          salary: 1850,
          politics: clamp(Math.round(kid.talent * 0.85 + o.politics * 0.15), 55, 94),
          military: isMartial ? clamp(Math.round(kid.talent * 0.9), 58, 92) : 35,
          intelligence: clamp(Math.round(kid.talent * 0.88), 58, 94),
          loyalty: clamp(o.loyalty + 6, 65, 96),
          corruption: clamp(Math.round(o.corruption * 0.4), 3, 35),
          corruptionKnown: true,
          prestige: 52,
          health: 95,
          clanName: o.clanName,
          faction: o.faction ?? 'Nội Các',
          traits: ['Thông minh', 'Trung thành'],
          goal: `Kế thừa gia phong ${o.clanName}, dốc sức phò tá triều đình.`,
          lifeStage: 'Tại chức',
          isAlive: true,
          isDismissed: false,
          maritalStatus: 'Độc thân',
          offspring: [],
        };
        nextCandidatePool.push(gradCandidate);
        officialUpdates.push(
          `Hậu duệ ${kid.name} của ${o.department} ${o.name} vừa tròn 18 tuổi, gia nhập danh sách Hiền tài dự bị.`
        );
        return { ...kid, age: kAge, graduated: true };
      }
      return { ...kid, age: kAge };
    });

    // Autonomous marriage for young unmarried officials
    if (maritalStatus === 'Độc thân' && age >= 24 && age <= 44 && rng() < 0.12) {
      maritalStatus = 'Đã thành thân';
      spouseClan = spouseClans[(idx + nextTotalMonths) % spouseClans.length];
      officialUpdates.push(`${o.department} ${o.name} thành thân cùng tiểu thư danh gia ${spouseClan}.`);
    }

    // Autonomous birth for married officials
    if (maritalStatus === 'Đã thành thân' && age <= 52 && offspring.length < 2 && rng() < 0.09) {
      const isBoy = rng() < 0.58;
      const surname = o.name.split(' ')[0] || 'Lý';
      const given = isBoy
        ? boyChildNames[Math.floor(rng() * boyChildNames.length)]
        : girlChildNames[Math.floor(rng() * girlChildNames.length)];
      const childFullName = `${surname} ${given}`;
      offspring.push({
        id: `off_kid_${o.id}_${nextTotalMonths}`,
        name: childFullName,
        gender: isBoy ? 'Nam' : 'Nữ',
        age: 0,
        birthMonth: nextMonth,
        talent: clamp(Math.round((o.politics + o.intelligence) * 0.45 + rng() * 18), 55, 95),
        graduated: false,
      });
      officialUpdates.push(`${o.department} ${o.name} vui mừng đón con ${isBoy ? 'trai' : 'gái'} nối dõi tên ${childFullName}.`);
    }

    let isAlive: boolean = o.isAlive;
    let isDismissed: boolean = o.isDismissed;
    if (age >= 68 && health <= 35 && rng() < 0.22) {
      isDismissed = true;
      officialUpdates.push(`${o.department} ${o.name} tuổi cao xin cáo lão hồi hương an hưởng tuổi già.`);
    } else if (age >= 72 && health <= 15 && rng() < 0.35) {
      isAlive = false;
      officialUpdates.push(`${o.department} ${o.name} tuổi cao sức yếu, đã tạ thế ở tuổi ${age}.`);
    }

    return {
      ...o,
      age,
      corruption,
      loyalty,
      health,
      lifeStage: age >= 55 ? 'Lão niên' : 'Tại chức',
      isAlive,
      isDismissed,
      maritalStatus,
      spouseClan,
      offspring,
    };
  });

  // Check if any ministry lost an official to retirement/old age and appoint from candidatePool first
  const activeDepts = new Set(nextOfficials.filter((o) => o.isAlive && !o.isDismissed).map((o) => o.department));
  const missingDepts = (['Thừa tướng', 'Thái úy', 'Lại bộ', 'Hộ bộ', 'Lễ bộ', 'Binh bộ', 'Hình bộ', 'Công bộ'] as Department[]).filter(
    (d) => !activeDepts.has(d)
  );
  for (const missingDept of missingDepts) {
    const poolPick = nextCandidatePool.find((c) => c.department === missingDept) ?? nextCandidatePool[0];
    if (poolPick) {
      nextCandidatePool = nextCandidatePool.filter((c) => c.id !== poolPick.id);
      nextOfficials.push({
        ...poolPick,
        department: missingDept,
        rankLevel: 3,
        rankLabel: getRankLabel(3),
        salary: 2400,
      });
      officialUpdates.push(`Cử hiền tài ${poolPick.name} (${poolPick.clanName}) kế nhiệm chức ${missingDept}.`);
    } else {
      const newId = `off_auto_${nextTotalMonths}_${missingDept}`;
      nextOfficials.push({
        id: newId,
        name: 'Cố Đình Phương',
        age: 38,
        birthMonth: nextMonth,
        gender: 'Nam',
        portrait: ASSETS.ministerCivil,
        department: missingDept,
        rankLabel: 'Chính Tam Phẩm',
        rankLevel: 3,
        salary: 2300,
        politics: 72,
        military: 55,
        intelligence: 75,
        loyalty: 78,
        corruption: 12,
        corruptionKnown: false,
        prestige: 58,
        health: 92,
        clanName: 'Cố Thị',
        faction: 'Nội Các',
        traits: ['Trung thành', 'Thông minh'],
        goal: 'Kế nhiệm trọng trách triều đình giao phó.',
        lifeStage: 'Tại chức',
        isAlive: true,
        isDismissed: false,
        maritalStatus: 'Đã thành thân',
        spouseClan: 'Thẩm Thị',
        offspring: [],
      });
      officialUpdates.push(`Bổ nhiệm Cố Đình Phương kế nhiệm chức vụ ${missingDept}.`);
    }
  }

  // Faction Competition & Political Balance Updates
  const factionUpdates: string[] = [];
  const activeAfterLifecycle = nextOfficials.filter((o) => o.isAlive && !o.isDismissed);
  const factionCounts: Record<PoliticalFaction, number> = {
    'Nội Các': 0,
    'Huân Quý': 0,
    'Thanh Lưu': 0,
    'Hàn Lâm': 0,
  };
  for (const o of activeAfterLifecycle) {
    const f = o.faction ?? 'Nội Các';
    factionCounts[f] += 1;
  }
  const dominantFaction = (Object.keys(factionCounts) as PoliticalFaction[]).find((f) => factionCounts[f] >= 4);
  if (dominantFaction && nextTotalMonths % 2 === 0) {
    factionUpdates.push(
      `Phe ${dominantFaction} hiện nắm ${factionCounts[dominantFaction]}/8 ghế trọng yếu, các phe còn lại bắt đầu dè chừng và gây áp lực cân bằng.`
    );
  }
  const restlessOfficial = activeAfterLifecycle.find((o) => o.loyalty < 45);
  if (restlessOfficial) {
    factionUpdates.push(
      `${restlessOfficial.department} ${restlessOfficial.name} (${restlessOfficial.faction ?? 'Nội Các'}) có dấu hiệu bất mãn (Trung thành ${restlessOfficial.loyalty}), nên sớm ban thưởng hoặc điều chỉnh nhân sự.`
    );
  }

  // Harem pregnancies, births & aging
  const haremUpdates: string[] = [];
  const nextChildrenList: RoyalChild[] = [...(state.children ?? [])].map((child) => {
    if (!child.isAlive) return child;
    let age = child.age;
    if (nextMonth === child.birthMonth) {
      age += 1;
    }
    const grow = age >= 5 && age <= 18 ? 1 : 0;
    return {
      ...child,
      age,
      politics: clamp(child.politics + (grow && rng() < 0.45 ? 1 : 0), 0, 100),
      military: clamp(child.military + (grow && rng() < 0.4 ? 1 : 0), 0, 100),
      intelligence: clamp(child.intelligence + (grow && rng() < 0.5 ? 1 : 0), 0, 100),
    };
  });

  const princeNames = ['Thừa Hựu', 'Quang Nghĩa', 'Dận Chân', 'Hoằng Lịch', 'Vĩnh Thành', 'Thiệu Phong'];
  const princessNames = ['Thái Bình', 'An Lạc', 'Chiêu Dương', 'Gia Nghi', 'Ngọc Ninh', 'Văn Thành'];
  const surname = state.emperor.name.split(' ')[0] || 'Triệu';

  const nextHarem: Consort[] = (state.harem ?? []).map((c, cIdx) => {
    if (!c.isAlive) return c;
    let age = c.age;
    if (nextMonth === c.birthMonth) age += 1;

    let pregnancyMonths = c.pregnancyMonths;
    let childrenCount = c.childrenCount;
    let favor = c.favor;
    let familyPower = c.familyPower;

    if (pregnancyMonths > 0) {
      pregnancyMonths += 1;
      if (pregnancyMonths >= 9) {
        const isBoy = rng() < 0.56;
        const given = isBoy
          ? princeNames[Math.floor(rng() * princeNames.length)]
          : princessNames[Math.floor(rng() * princessNames.length)];
        const childName = `${surname} ${given}`;
        const newChild: RoyalChild = {
          id: newId(`child_${nextTotalMonths}_${cIdx}`),
          name: childName,
          gender: isBoy ? 'Nam' : 'Nữ',
          age: 0,
          birthMonth: nextMonth,
          portrait: isBoy ? ASSETS.emperorMale : ASSETS.emperorFemale,
          title: isBoy ? 'Hoàng tử' : 'Công chúa',
          motherId: c.id,
          motherName: c.name,
          motherClan: c.clanName,
          talent: Math.round(55 + (c.virtue + c.charm) * 0.2 + rng() * 14),
          politics: 14,
          military: 12,
          intelligence: 18,
          ambition: 25 + Math.floor(rng() * 45),
          successionSupport: clamp(Math.round(c.familyPower * 0.6 + (9 - c.rankLevel) * 4), 15, 95),
          isAlive: true,
        };
        nextChildrenList.push(newChild);
        pregnancyMonths = 0;
        childrenCount += 1;
        favor = clamp(favor + 10, 0, 100);
        familyPower = clamp(familyPower + 6, 0, 100);
        haremUpdates.push(
          `${c.rankLabel} ${c.name} thuận lợi hạ sinh ${isBoy ? 'Hoàng tử' : 'Công chúa'} ${childName}!`
        );
      }
    }

    return {
      ...c,
      age,
      pregnancyMonths,
      childrenCount,
      favor,
      familyPower,
    };
  });

  // Random benign / atmospheric imperial world event
  if (events.length === 0) {
    const flavorEvents = [
      `Mùa ${nextSeason.toLowerCase()} mưa thuận gió hòa, thương buôn các lộ tấp nập về kinh thành.`,
      'Hàn Lâm Viện trình lên tập sử liệu biên niên mới hoàn thành.',
      'Các châu phủ phía Nam báo về vụ mùa ổn định, dân chúng an cư.',
    ];
    events.push(flavorEvents[Math.floor(rng() * flavorEvents.length)]);
  }

  const nextMemorials = generateMonthlyMemorials(
    {
      ...state,
      nation: {
        ...state.nation,
        treasury: nextTreasury,
        morale: nextMorale,
        stability: nextStability,
      },
      officials: nextOfficials,
    },
    nextMonth,
    nextYear,
    nextTotalMonths
  );

  // Provinces lifecycle: governed provinces gain stability, disaster provinces drift or spark new events
  const activeProvinces = state.provinces ?? [];
  const nextProvinces: Province[] = activeProvinces.map((p, pIdx) => {
    let stability = p.stability;
    let population = p.population;
    let disaster: ProvinceDisaster = p.disaster;

    if (disaster !== 'Bình an') {
      stability = clamp(stability - 3, 20, 100);
      population = Math.max(250000, Math.round(population * 0.9985));
    } else {
      if (p.governorId) {
        stability = clamp(stability + 1, 20, 100);
      }
      population = Math.round(population * (nextMorale >= 45 ? 1.0018 : 0.999));
      // Rare seasonal regional event if project levels aren't high
      const disasterChance = (projects.IRRIGATION >= 2 ? 0.015 : 0.035) * diffMeta.disasterFactor;
      if (rng() < disasterChance && pIdx > 0) {
        const pool: ProvinceDisaster[] = ['Hạn hán', 'Lũ lụt', 'Đạo tặc', 'Mất mùa'];
        disaster = pool[Math.floor(rng() * pool.length)];
        events.push(`Châu ${p.name} xuất hiện tình trạng ${disaster.toLowerCase()}, cần triều đình cứu trợ hoặc tiễu trừ.`);
      }
    }

    return {
      ...p,
      stability,
      population,
      disaster,
    };
  });

  // Foreign Powers Truce Decay, Corps Supply / Loyalty / Mutiny & Active Campaign
  const militaryUpdates: string[] = [];
  const baseMilitary: MilitaryState = hydrateMilitaryState(state.military, state.nation.militaryPower);
  const hasSilverDeficit = nextTreasuryRaw < 0;
  const hasGrainDeficit = nextFoodRaw < 0;
  const hasEliteDrill = activePolicies.includes('ELITE_DRILL');
  let mutinyStabilityPenalty = 0;
  let mutinyMoralePenalty = 0;

  if (hasSilverDeficit || hasGrainDeficit) {
    militaryUpdates.push(
      `Quân lương tháng này thiếu hụt (${hasSilverDeficit ? 'ngân khố âm' : ''}${hasSilverDeficit && hasGrainDeficit ? ', ' : ''}${hasGrainDeficit ? 'kho lương cạn' : ''}), lòng quân biên trấn dao động!`
    );
  }

  const nextCorps: MilitaryCorps[] = (baseMilitary.corps ?? []).map((corps) => {
    if (corps.role === 'JINYIWEI') {
      return {
        ...corps,
        morale: clamp(corps.morale + (hasSilverDeficit ? -2 : hasEliteDrill ? 2 : 0), 60, 100),
        commanderLoyalty: 100,
        isMutinous: false,
      };
    }

    let loyalty = corps.commanderLoyalty;
    let morale = corps.morale;
    let isMutinous = corps.isMutinous;

    if (hasSilverDeficit) {
      loyalty = clamp(loyalty - (corps.role === 'FIELD_ARMY' ? 9 : 4), 0, 100);
      morale = clamp(morale - (corps.role === 'FIELD_ARMY' ? 7 : 4), 0, 100);
    }
    if (hasGrainDeficit) {
      loyalty = clamp(loyalty - (corps.role === 'FIELD_ARMY' ? 11 : 5), 0, 100);
      morale = clamp(morale - (corps.role === 'FIELD_ARMY' ? 9 : 5), 0, 100);
    }

    if (!hasSilverDeficit && !hasGrainDeficit) {
      if (!isMutinous) {
        loyalty = clamp(loyalty + 1, 0, 100);
        morale = clamp(morale + (hasEliteDrill ? 3 : 1), 0, 100);
      }
    }

    const mutinyThreshold = corps.role === 'CAPITAL_GUARD' ? 20 : 30;
    if (!isMutinous && loyalty <= mutinyThreshold) {
      isMutinous = true;
      const alertText = `CẢNH BÁO BINH BIẾN: ${corps.name} dưới quyền ${corps.commanderName} bất mãn dấy loạn tại ${corps.garrisonLabel}! Hãy điều Cẩm Y Vệ trấn áp.`;
      militaryUpdates.push(alertText);
      events.push(alertText);
    }

    if (isMutinous) {
      mutinyStabilityPenalty += 3;
      mutinyMoralePenalty += 2;
      militaryUpdates.push(
        `${corps.name} đang trong tình trạng binh biến tại ${corps.garrisonLabel}, gây bất ổn triều chính (-3 Ổn định, -2 Dân tâm).`
      );
    }

    return {
      ...corps,
      commanderLoyalty: loyalty,
      morale,
      isMutinous,
    };
  });

  const syncedMilitary = syncMilitaryAggregate({
    ...baseMilitary,
    corps: nextCorps,
  });

  // Quân số vượt sức chịu đựng lương thảo: binh sĩ đói kém đào ngũ dần,
  // giữ quân đội trong giới hạn nền kinh tế có thể nuôi (trừ quân Cẩm Y Vệ).
  const sustainableTroops = calculateSustainableTroops(state);
  let nextMilitary = syncedMilitary.military;
  let desertionCount = 0;
  const activeCampaignCorpsId = state.activeCampaign?.corpsId ?? null;
  const troopEligible = (syncedMilitary.military.corps ?? []).filter((c) => c.role !== 'JINYIWEI');
  const potentialActive = troopEligible.reduce(
    (sum, c) => sum + (activeCampaignCorpsId === c.id ? 0 : c.troops),
    0
  );
  if (potentialActive > sustainableTroops && sustainableTroops > 0) {
    const overflow = potentialActive - sustainableTroops;
    const desertionUrgent = hasGrainDeficit ? 0.1 : 0.06;
    desertionCount = Math.max(1000, Math.round((overflow * desertionUrgent) / 500) * 500);
    let remainingDesertion = desertionCount;
    const nextCorpsAfterDesertion = (syncedMilitary.military.corps ?? []).map((c) => {
      if (c.role === 'JINYIWEI' || remainingDesertion <= 0) return c;
      if (activeCampaignCorpsId === c.id) return c;
      const canLeave = Math.max(0, Math.min(remainingDesertion, c.troops - 1000));
      if (canLeave <= 0) return c;
      remainingDesertion -= canLeave;
      return {
        ...c,
        troops: c.troops - canLeave,
        morale: clamp(c.morale - 3, 0, 100),
      };
    });
    const afterDesertion = syncMilitaryAggregate({
      ...syncedMilitary.military,
      corps: nextCorpsAfterDesertion,
    });
    nextMilitary = afterDesertion.military;
    desertionCount -= remainingDesertion;
    if (desertionCount > 0) {
      militaryUpdates.push(
        `Quân số ${(troopEligible.reduce((sum, c) => sum + c.troops, 0) + desertionCount).toLocaleString(
          'vi-VN'
        )} vượt quá sức nuôi dưỡng của quốc gia (~${sustainableTroops.toLocaleString(
          'vi-VN'
        )} binh): ${desertionCount.toLocaleString(
          'vi-VN'
        )} binh sĩ đói kém đào ngũ, sĩ khí suy giảm. Hãy nâng Nông nghiệp, mở đồn điền hoặc mua lương tại Chợ Lương.`
      );
    }
  }

  if (hasEliteDrill) {
    policyUpdates.push('Quốc sách Thao Luyện Tinh Binh tăng sĩ khí toàn quân (+2/tháng).');
  }
  // Triều cống ngoại bang (tự động 3 tháng khi đã quy phục) & cập nhật bang giao
  const baseForeignPowers = state.foreignPowers ?? buildInitialForeignPowers();
  let nextActiveCampaign: MilitaryCampaign | null = state.activeCampaign ?? null;

  // Triều cống chư hầu: mỗi tháng nạp cống theo mức đã định; hết kỳ 12 tháng
  // thì triều đình cử sứ bộ gia hạn, chư hầu tiếp tục tiến cống.
  let tributeIncome = 0;
  const nextForeignPowers: ForeignPower[] = baseForeignPowers.map((fp) => {
    if (fp.stance === 'Đã quy phục') {
      let monthsLeft = fp.tributeMonthsLeft ?? 0;
      let perMonth = fp.tributePerMonth ?? 0;
      if (perMonth <= 0) {
        perMonth = Math.max(3000, Math.round((fp.lootSilver * 0.08) / 1000) * 1000);
      }
      if (monthsLeft <= 0) {
        monthsLeft = 12;
      }
      tributeIncome += perMonth;
      return {
        ...fp,
        tributeMonthsLeft: monthsLeft - 1,
        tributePerMonth: perMonth,
      };
    }
    let truceMonthsLeft = fp.truceMonthsLeft;
    let stance = fp.stance;
    if (truceMonthsLeft > 0) {
      truceMonthsLeft -= 1;
      if (truceMonthsLeft === 0) {
        stance = fp.relation >= 0 ? 'Hòa hiếu' : 'Căng thẳng';
        militaryUpdates.push(`Hòa ước với ${fp.name} đã hết hạn, biên ải chuyển về trạng thái ${stance}.`);
      }
    } else if (fp.stance === 'Căng thẳng' && rng() < 0.08 && !nextActiveCampaign) {
      militaryUpdates.push(`Kỵ binh ${fp.name} quấy nhiễu vùng giáp ranh, phòng thủ biên cương cần cảnh giác.`);
    }
    return {
      ...fp,
      truceMonthsLeft,
      stance,
    };
  });

  const diplomacyUpdates: string[] = [];
  if (tributeIncome > 0) {
    diplomacyUpdates.push(
      `Triều cống chư hầu tháng ${nextMonth}: nạp ${tributeIncome.toLocaleString('vi-VN')} lượng bạc vào quốc khố.`
    );
  }
  if (tributeIncome > 0 && (state.nation.morale < 55 || state.nation.stability < 50)) {
    diplomacyUpdates.push(
      'Dân chúng thấy chư hầu tiến cống nhưng đời sống còn khó khăn, triều đình cần chăm lo nội trị hơn nữa.'
    );
  }

  if (nextActiveCampaign && nextActiveCampaign.status === 'Đang tiến hành') {
    nextActiveCampaign = {
      ...nextActiveCampaign,
      monthsActive: nextActiveCampaign.monthsActive + 1,
      playerMorale: clamp(nextActiveCampaign.playerMorale - 3, 15, 100),
      roundLog: [
        `Tháng ${nextMonth}: Tiền tuyến cầm cự tại ${nextActiveCampaign.targetName}, sĩ khí tiêu hao nhẹ (-3).`,
        ...nextActiveCampaign.roundLog,
      ].slice(0, 12),
    };
    militaryUpdates.push(
      `Chiến dịch ${nextActiveCampaign.targetName} bước sang tháng thứ ${nextActiveCampaign.monthsActive}. Hãy vào Quân Cơ Xứ chỉ huy công thành.`
    );
  }

  // Dynamic Multi-Month Event Chain Progression
  const existingChains = state.eventChains ?? buildInitialEventChains();
  const dynamicEval = evaluateDynamicEventForMonth(
    {
      ...state,
      military: nextMilitary,
      foreignPowers: nextForeignPowers,
      officials: nextOfficials,
      provinces: nextProvinces,
      nation: {
        ...state.nation,
        treasury: nextTreasury,
        morale: nextMorale,
        stability: nextStability,
        foodStock: nextFood,
      },
    },
    existingChains,
    state.pendingDynamicEvent ?? null,
    nextTotalMonths
  );
  if (dynamicEval.spawnedEvent) {
    events.push(`Khởi phát Sự kiện Động (${dynamicEval.spawnedEvent.stage}/${dynamicEval.spawnedEvent.totalStages}): ${dynamicEval.spawnedEvent.title}.`);
  }

  // Check end-game or multi-generation succession conditions
  let gameOverReason: string | undefined;
  let pendingSuccession = false;
  const livingPrinces = nextChildrenList.filter((c) => c.isAlive && c.gender === 'Nam');

  if (nextEmpHealth <= 0 || nextEmpAge >= state.emperor.lifespan) {
    if (livingPrinces.length > 0) {
      pendingSuccession = true;
      events.push(
        `${state.emperor.title} ${state.emperor.name} long thể cạn kiệt, băng hà ở tuổi ${nextEmpAge}. Triều đình chuẩn bị lễ kế vị Tân Vương!`
      );
    } else {
      gameOverReason = `${state.emperor.title} ${state.emperor.name} đã băng hà vào năm ${state.date.eraName} thứ ${nextYear} (thọ ${nextEmpAge} tuổi) khi chưa có người kế vị. Triều đại khép lại.`;
    }
  } else if (nextStability <= 8 && nextMorale <= 12) {
    gameOverReason = 'Dân tâm ly tán, triều chính sụp đổ vì ngân khố kiệt quệ và bạo loạn khắp nơi.';
  }

  // Dong Xuong Secret Bureau & Conspiracies Monthly Tick
  const espionageUpdates: string[] = [];
  const prevEspionage = state.espionage ?? buildInitialEspionage();
  let treasuryAfterPlots = nextTreasury + tributeIncome;
  let stabilityAfterPlots = nextStability;
  let moraleAfterPlots = nextMorale;
  let plotsTriggeredPenalty = 0;

  const progressedPlots: ConspiracyCase[] = [];
  for (const plot of prevEspionage.activeConspiracies) {
    const stillActiveOfficial = nextOfficials.find(
      (o) => o.id === plot.officialId && o.isAlive && !o.isDismissed
    );
    if (!stillActiveOfficial) continue;

    const nextMonths = plot.monthsRemaining - 1;
    if (nextMonths <= 0) {
      plotsTriggeredPenalty += 1;
      if (plot.plotType === 'Biển thủ công quỹ') {
        const loss = 35000 + Math.round(plot.severity * 250);
        treasuryAfterPlots = Math.max(0, treasuryAfterPlots - loss);
        espionageUpdates.push(
          `Đông Xưởng cấp báo: Âm mưu biển thủ của ${plot.department} ${plot.officialName} đã bùng phát, quốc khố thất thoát ${loss.toLocaleString('vi-VN')} lượng!`
        );
      } else if (plot.plotType === 'Kết bè mưu phản') {
        stabilityAfterPlots = clamp(stabilityAfterPlots - 7, 0, 100);
        moraleAfterPlots = clamp(moraleAfterPlots - 4, 0, 100);
        espionageUpdates.push(
          `Biến động phe phái: ${plot.officialName} (${plot.faction}) ngầm cấu kết gây rối triều cương, Ổn định -7!`
        );
      } else {
        stabilityAfterPlots = clamp(stabilityAfterPlots - 4, 0, 100);
        espionageUpdates.push(
          `Mật báo biên ải: ${plot.officialName} lén lút thông đồng ngoại bang, làm lộ quân cơ (Ổn định -4).`
        );
      }
    } else {
      const autoDiscovered = plot.discovered || prevEspionage.alertLevel >= 85;
      if (!plot.discovered && autoDiscovered) {
        espionageUpdates.push(
          `Mật thám Đông Xưởng phát hiện dấu hiệu ${plot.plotType.toLowerCase()} liên quan tới ${plot.officialName}!`
        );
      }
      progressedPlots.push({
        ...plot,
        discovered: autoDiscovered,
        monthsRemaining: nextMonths,
      });
    }
  }

  // Spawn a new conspiracy plot if fewer than 2 active and risky officials exist
  if (progressedPlots.length < 2 && rng() < 0.28 * diffMeta.disasterFactor) {
    const suspect = activeAfterLifecycle.find(
      (o) =>
        (o.corruption >= 34 || o.loyalty < 65 || o.traits.includes('Tham vọng')) &&
        !progressedPlots.some((p) => p.officialId === o.id)
    );
    if (suspect) {
      const plotType =
        suspect.corruption >= 38
          ? ('Biển thủ công quỹ' as const)
          : suspect.department === 'Binh bộ' || suspect.department === 'Thái úy'
          ? ('Thông đồng ngoại bang' as const)
          : ('Kết bè mưu phản' as const);
      const discoveredNow = prevEspionage.alertLevel >= 78 && rng() < 0.55;
      progressedPlots.push({
        id: `plot_${nextTotalMonths}_${suspect.id}`,
        officialId: suspect.id,
        officialName: suspect.name,
        department: suspect.department,
        faction: suspect.faction ?? 'Nội Các',
        plotType,
        severity: clamp(Math.round((suspect.corruption + (100 - suspect.loyalty)) / 2), 30, 95),
        discovered: discoveredNow,
        monthsRemaining: difficulty === 'Loạn Thế' ? 3 : 4,
      });
      if (discoveredNow) {
        espionageUpdates.push(
          `Đông Xưởng đánh hơi thấy nghi án ${plotType.toLowerCase()} mới từ phủ của ${suspect.name}.`
        );
      }
    }
  }

  const nextEspionage: EspionageState = {
    ...prevEspionage,
    alertLevel: clamp(prevEspionage.alertLevel - (plotsTriggeredPenalty > 0 ? 6 : 2), 30, 100),
    activeConspiracies: progressedPlots,
  };

  if (activePolicies.includes('MERIT_EXAM') && nextTotalMonths % 3 === 0) {
    policyUpdates.push('Quốc sách Chiêu Hiền Bất Câu Môn Đệ giúp uy vọng triều đình lan xa (+2 Uy vọng).');
  }

  const finalMorale = clamp(moraleAfterPlots - mutinyMoralePenalty, 0, 100);
  const finalStability = clamp(stabilityAfterPlots - mutinyStabilityPenalty, 0, 100);

  // Chợ Lương: áp lực giá dịu dần mỗi tháng, phiên giao dịch mới mở lại.
  const prevMarket = state.grainMarket ?? buildInitialGrainMarket(nextMonth);
  const marketUpdates: string[] = [];
  if (Math.abs(prevMarket.pricePressure) > 0.001) {
    marketUpdates.push(
      `Giá lương ${prevMarket.pricePressure > 0 ? 'hạ nhiệt' : 'hồi phục'} sau phiên chợ tháng trước (${calculateGrainPrice(state)} → dự kiến ${Math.max(
        10,
        Math.round(GRAIN_BASE_PRICE * getSeasonalGrainFactor(nextMonth))
      )} lượng/thạch).`
    );
  }
  if (nextMonth === 9) {
    marketUpdates.push('Vụ mùa chính vừa gặt, giá lương thực bước vào mùa rẻ nhất năm — thời điểm tốt để tích kho.');
  } else if (nextMonth === 2) {
    marketUpdates.push('Giáp hạt đầu năm, giá lương thực tăng vọt — nên bán bớt thóc tồn hoặc hạn chế mua đắt.');
  }
  if (foodSpoilage > 0) {
    marketUpdates.push(
      `Kho lương vượt sức chứa Thường Bình Thương (${granaryCapacity.toLocaleString('vi-VN')} thạch), ${foodSpoilage.toLocaleString('vi-VN')} thạch bị ẩm mốc hao hụt.`
    );
  }

  const report: EndOfMonthReport = {
    fromLabel,
    toLabel,
    taxIncome: budget.monthlyTaxIncome,
    commerceIncome: budget.monthlyCommerceIncome,
    corruptionLoss: budget.monthlyCorruptionLoss,
    officialSalaries: budget.monthlyOfficialSalaries,
    militaryUpkeep: budget.monthlyMilitaryUpkeep,
    netTreasuryDelta: budget.netMonthlyDelta + tributeIncome,
    moraleDelta: moraleDelta - mutinyMoralePenalty,
    stabilityDelta: stabilityDelta - mutinyStabilityPenalty,
    populationDelta: actualPopulationDelta,
    foodDelta,
    foodStockAfter: nextFood,
    tributeIncome,
    debt: nextDebt,
    deficitMonths,
    debtInterest,
    grainPrice: calculateGrainPrice(state),
    events,
    officialUpdates,
    haremUpdates,
    militaryUpdates,
    factionUpdates,
    espionageUpdates,
    policyUpdates,
    diplomacyUpdates,
    marketUpdates,
  };

  const monthChronicle: ChronicleEntry = {
    id: `chr_m_${nextTotalMonths}`,
    dateLabel: toLabel,
    category:
      espionageUpdates.length > 0
        ? 'MẬT VỤ'
        : haremUpdates.length > 0
        ? 'HOÀNG THẤT'
        : militaryUpdates.length > 0
        ? 'QUÂN SỰ'
        : 'BIẾN CỐ',
    text: espionageUpdates[0] ?? haremUpdates[0] ?? militaryUpdates[0] ?? events[0],
  };

  const baseNextState: GameState = {
    ...state,
    turnSequenceId: state.turnSequenceId + 1,
    lastProcessedMonthKey: currentKey,
    date: {
      year: nextYear,
      month: nextMonth,
      day: 1,
      season: nextSeason,
      eraName: state.date.eraName,
      totalMonthsElapsed: nextTotalMonths,
    },
    emperor: {
      ...state.emperor,
      age: nextEmpAge,
      health: nextEmpHealth,
      prestige: clamp(
        state.emperor.prestige + (activePolicies.includes('MERIT_EXAM') && nextTotalMonths % 3 === 0 ? 2 : 0),
        0,
        100
      ),
      actionPoints: state.emperor.maxActionPoints,
      isAlive: !gameOverReason && !pendingSuccession,
    },
    officials: nextOfficials,
    candidatePool: nextCandidatePool,
    harem: nextHarem,
    children: nextChildrenList,
    provinces: nextProvinces,
    military: nextMilitary,
    foreignPowers: nextForeignPowers,
    activeCampaign: nextActiveCampaign,
    eventChains: dynamicEval.nextChains,
    pendingDynamicEvent: dynamicEval.nextPendingEvent,
    espionage: nextEspionage,
    grainMarket: {
      ...prevMarket,
      lastMonthPrice: prevMarket.pricePerThach,
      pricePerThach: calculateGrainPrice(state, {
        month: nextMonth,
        pressure: prevMarket.pricePressure * 0.55,
      }),
      pricePressure: Number((prevMarket.pricePressure * 0.55).toFixed(3)),
      tradesThisMonth: 0,
      priceHistory: [
        ...prevMarket.priceHistory.slice(-11),
        calculateGrainPrice(state, { month: nextMonth, pressure: prevMarket.pricePressure * 0.55 }),
      ],
    },
    pendingSuccession,
    nation: {
      ...state.nation,
      treasury: treasuryAfterPlots,
      morale: finalMorale,
      stability: finalStability,
      population: nextPopulation,
      foodStock: nextFood,
      militaryPower: (nextMilitary.corps ?? []).reduce((sum, c) => sum + c.troops, 0),
      debt: nextDebt,
    },
    rngState: stepRngState(state.rngState ?? state.seed),
    deficitMonths,
    memorials: nextMemorials,
    chronicle: [monthChronicle, ...state.chronicle].slice(0, 60),
    lastMonthReport: report,
    gameOverReason,
    reignStats: {
      ...(state.reignStats ?? buildInitialReignStats()),
      tributeReceived: (state.reignStats?.tributeReceived ?? 0) + tributeIncome,
    },
  };

  return {
    nextState: syncDynastyGoalsState(baseNextState),
  };
}

// ============================================================================
// PHASE 2: HAREM, ROYAL CLAN & MULTI-GENERATION SUCCESSION ENGINE
// ============================================================================

export function evaluateDynamicEventForMonth(
  state: GameState,
  chains: DynamicEventChain[],
  existingPending: ActiveDynamicEvent | null,
  nextTotalMonths: number
): {
  nextChains: DynamicEventChain[];
  nextPendingEvent: ActiveDynamicEvent | null;
  spawnedEvent: ActiveDynamicEvent | null;
} {
  if (existingPending) {
    return { nextChains: chains, nextPendingEvent: existingPending, spawnedEvent: null };
  }

  const activeOfficials = state.officials.filter((o) => o.isAlive && !o.isDismissed);
  const findByDept = (dept: Department) => activeOfficials.find((o) => o.department === dept) ?? activeOfficials[0];

  const borderChain = chains.find((c) => c.chainId === 'chain_border_ghost');
  const auditChain = chains.find((c) => c.chainId === 'chain_treasury_audit');
  const droughtChain = chains.find((c) => c.chainId === 'chain_drought_omen');

  let spawnedEvent: ActiveDynamicEvent | null = null;

  // Trigger Chain 1: Bóng Ma Thiết Kỵ Bắc Cương (from month 2+)
  if (
    borderChain &&
    borderChain.status === 'Đang diễn tiến' &&
    nextTotalMonths >= 1 &&
    nextTotalMonths - borderChain.lastTriggeredMonth >= 1 &&
    borderChain.currentStage < borderChain.totalStages
  ) {
    const cmd = findByDept('Thái úy');
    const stage = borderChain.currentStage + 1;
    if (stage === 1) {
      spawnedEvent = {
        id: `dyn_border_s1_${nextTotalMonths}`,
        chainId: borderChain.chainId,
        stage: 1,
        totalStages: 3,
        title: 'Hồi 1: Bóng Ma Thiết Kỵ Ngoài Ải Nhạn Môn',
        category: 'BIÊN CƯƠNG',
        narratorName: cmd?.name ?? 'Mộ Dung Thiết',
        narratorDepartment: cmd?.department ?? 'Thái úy',
        summary:
          'Thám mã Bắc cương cấp báo hơn vạn kỵ binh Bắc Địch đang tập trung bên ngoài U Châu, đòi tăng thuế muối lụa thông thương. Triều đình cần định đoạt đối sách mở đầu.',
        options: [
          {
            id: 'opt_b1_fortify',
            label: 'Cấp 35.000 lượng tăng viện thành lũy U Châu',
            stance: 'APPROVE',
            description: 'Củng cố phòng tuyến trước, tăng quân lực +3.000 và lòng tin phái Huân Quý.',
            apCost: 1,
            treasuryDelta: -35000,
            moraleDelta: 2,
            stabilityDelta: 4,
            militaryDelta: 3000,
            foodDelta: 0,
            prestigeDelta: 4,
            factionImpact: { faction: 'Huân Quý', loyaltyDelta: 6 },
            nextBranchKey: 'BORDER_FORTIFY',
            chronicleNote: 'Cấp bạc tăng phòng tuyến U Châu đối phó kỵ binh Bắc Địch.',
          },
          {
            id: 'opt_b1_envoy',
            label: 'Sai sứ mang 20.000 lượng lụa thăm dò hòa hiếu',
            stance: 'MODIFY',
            description: 'Tránh va chạm quân sự sớm, giữ ổn định thương lộ.',
            apCost: 1,
            treasuryDelta: -20000,
            moraleDelta: 3,
            stabilityDelta: 2,
            militaryDelta: 0,
            foodDelta: 0,
            prestigeDelta: -1,
            factionImpact: { faction: 'Nội Các', loyaltyDelta: 5 },
            nextBranchKey: 'BORDER_ENVOY',
            chronicleNote: 'Sai sứ giả hòa hiếu lên Bắc Cương thăm dò ý đồ Khả Hãn.',
          },
        ],
      };
    } else if (stage === 2) {
      const wasFortify = borderChain.chosenBranchKey === 'BORDER_FORTIFY';
      spawnedEvent = {
        id: `dyn_border_s2_${nextTotalMonths}`,
        chainId: borderChain.chainId,
        stage: 2,
        totalStages: 3,
        title: wasFortify
          ? 'Hồi 2: Bắc Địch Khêu Chiến Dưới Chân Thành'
          : 'Hồi 2: Sứ Đoàn Gặp Yêu Sách Cống Nạp',
        category: 'BIÊN CƯƠNG',
        narratorName: cmd?.name ?? 'Mộ Dung Thiết',
        narratorDepartment: cmd?.department ?? 'Thái úy',
        summary: wasFortify
          ? 'Thấy quân ta chuẩn bị vững vàng, tiên phong Bắc Địch chia toán nhỏ áp sát cướp lương thảo dọc đường U Châu.'
          : 'Khả Hãn Bắc Địch nhận lễ vật nhưng lại đòi triều đình cắt nhượng hai khu chợ biên giới để đổi lấy hòa bình.',
        options: [
          {
            id: 'opt_b2_counter',
            label: 'Mật lệnh phục kích toán tiên phong (25.000 lượng)',
            stance: 'APPROVE',
            description: 'Giáng đòn cảnh cáo dứt khoát, nâng uy vọng và sĩ khí toàn quân.',
            apCost: 1,
            treasuryDelta: -25000,
            moraleDelta: 4,
            stabilityDelta: 3,
            militaryDelta: 2000,
            foodDelta: 0,
            prestigeDelta: 6,
            factionImpact: { faction: 'Huân Quý', loyaltyDelta: 5 },
            nextBranchKey: 'BORDER_VICTORY_TRACK',
            chronicleNote: 'Phục kích thắng lợi toán kỵ binh tiên phong của Bắc Địch.',
          },
          {
            id: 'opt_b2_concede',
            label: 'Mở chợ giao thương có kiểm soát thu thuế',
            stance: 'MODIFY',
            description: 'Tránh đại chiến, thu 25.000 lượng tiền thuế chợ biên ải.',
            apCost: 1,
            treasuryDelta: 25000,
            moraleDelta: -2,
            stabilityDelta: 2,
            militaryDelta: 0,
            foodDelta: 0,
            prestigeDelta: -3,
            factionImpact: { faction: 'Thanh Lưu', loyaltyDelta: -4 },
            nextBranchKey: 'BORDER_TRADE_TRACK',
            chronicleNote: 'Mở chợ thông thương biên giới dưới sự giám sát của Binh bộ.',
          },
        ],
      };
    } else {
      const isVictoryTrack = borderChain.chosenBranchKey === 'BORDER_VICTORY_TRACK';
      spawnedEvent = {
        id: `dyn_border_s3_${nextTotalMonths}`,
        chainId: borderChain.chainId,
        stage: 3,
        totalStages: 3,
        title: 'Hồi Kết: Định Đoạt Vận Mệnh Bắc Cương',
        category: 'BIÊN CƯƠNG',
        narratorName: cmd?.name ?? 'Mộ Dung Thiết',
        narratorDepartment: cmd?.department ?? 'Thái úy',
        summary: isVictoryTrack
          ? 'Sau trận phục kích tổn thất nặng, các bộ lạc thảo nguyên chia rẽ. Đã đến lúc quyết định giữ thế hòa ước lâu dài hay chuẩn bị đại quân bình định.'
          : 'Hoạt động chợ biên ải mang lại bạc nhưng quân Bắc Địch vẫn dòm ngó. Bách quan tranh luận gay gắt về quốc sách biên phòng.',
        options: [
          {
            id: 'opt_b3_tribute',
            label: 'Định ước hòa bình, nhận ngựa chiến cống nạp',
            stance: 'APPROVE',
            description: 'Kết thúc biến cố trong vinh quang: Uy vọng +6, Ổn định +6, thêm 3.500 kỵ binh.',
            apCost: 1,
            treasuryDelta: 30000,
            moraleDelta: 5,
            stabilityDelta: 6,
            militaryDelta: 3500,
            foodDelta: 0,
            prestigeDelta: 6,
            nextBranchKey: 'COMPLETED_PEACE',
            chronicleNote: 'Bắc Địch ký minh ước hòa hiếu, triều cống chiến mã cho thiên triều.',
          },
          {
            id: 'opt_b3_rally',
            label: 'Ban thưởng tam quân, sẵn sàng đại chiến chinh phạt',
            stance: 'MODIFY',
            description: 'Chi 30.000 lượng củng cố binh bị: Quân lực +6.000, Uy vọng +5.',
            apCost: 1,
            treasuryDelta: -30000,
            moraleDelta: 2,
            stabilityDelta: 4,
            militaryDelta: 6000,
            foodDelta: 0,
            prestigeDelta: 5,
            factionImpact: { faction: 'Huân Quý', loyaltyDelta: 6 },
            nextBranchKey: 'COMPLETED_WAR_READY',
            chronicleNote: 'Chấn chỉnh quân uy Bắc cương, sẵn sàng cho các chiến dịch lớn.',
          },
        ],
      };
    }
  } else if (
    auditChain &&
    auditChain.status === 'Đang diễn tiến' &&
    nextTotalMonths >= 3 &&
    nextTotalMonths - auditChain.lastTriggeredMonth >= 2 &&
    auditChain.currentStage < auditChain.totalStages
  ) {
    const jus = findByDept('Hình bộ');
    const stage = auditChain.currentStage + 1;
    if (stage === 1) {
      spawnedEvent = {
        id: `dyn_audit_s1_${nextTotalMonths}`,
        chainId: auditChain.chainId,
        stage: 1,
        totalStages: 3,
        title: 'Hồi 1: Sổ Sách Khuyết Thiếu Tại Kho Bạc Kinh Thành',
        category: 'TRIỀU ĐÌNH',
        narratorName: jus?.name ?? 'Vũ Văn Trực',
        narratorDepartment: 'Hình bộ',
        summary:
          'Ngự sử đài phát hiện khoản chênh lệch hơn 60.000 lượng bạc trong đợt vận chuyển lương thực qua kho Hộ bộ, dính líu tới nhiều phe phái thế gia.',
        options: [
          {
            id: 'opt_a1_strict',
            label: 'Giao Hình bộ & Thanh Lưu niêm phong điều tra tới cùng',
            stance: 'APPROVE',
            description: 'Tạo thế chấn chỉnh liêm chính nhưng làm phật ý phe Nội Các.',
            apCost: 1,
            treasuryDelta: -10000,
            moraleDelta: 4,
            stabilityDelta: 2,
            militaryDelta: 0,
            foodDelta: 0,
            prestigeDelta: 4,
            factionImpact: { faction: 'Thanh Lưu', loyaltyDelta: 8 },
            nextBranchKey: 'AUDIT_STRICT',
            chronicleNote: 'Hạ chỉ niêm phong sổ sách Hộ bộ để Hình bộ mật tra.',
          },
          {
            id: 'opt_a1_internal',
            label: 'Cho phép Nội Các tự khắc phục, âm thầm bù ngân khố',
            stance: 'MODIFY',
            description: 'Thu hồi ngay 45.000 lượng và giữ hòa khí triều đình.',
            apCost: 1,
            treasuryDelta: 45000,
            moraleDelta: -2,
            stabilityDelta: 3,
            militaryDelta: 0,
            foodDelta: 0,
            prestigeDelta: -2,
            factionImpact: { faction: 'Nội Các', loyaltyDelta: 6 },
            nextBranchKey: 'AUDIT_INTERNAL',
            chronicleNote: 'Để Nội Các âm thầm truy thu phần bạc thất thoát về kho.',
          },
        ],
      };
    } else if (stage === 2) {
      const strict = auditChain.chosenBranchKey === 'AUDIT_STRICT';
      spawnedEvent = {
        id: `dyn_audit_s2_${nextTotalMonths}`,
        chainId: auditChain.chainId,
        stage: 2,
        totalStages: 3,
        title: strict ? 'Hồi 2: Lộ Diện Mạng Lưới Móc Ngoặc Thế Gia' : 'Hồi 2: Dư Luận Triều Đường Dậy Sóng',
        category: 'TRIỀU ĐÌNH',
        narratorName: jus?.name ?? 'Vũ Văn Trực',
        narratorDepartment: 'Hình bộ',
        summary: strict
          ? 'Cuộc điều tra lần ra đầu mối các thương hội lớn móc ngoặc với lại mục kho bạc. Một số đại thần lên tiếng xin ân giảm để tránh làm triều đình rung chuyển.'
          : 'Phái Thanh Lưu bất bình vì vụ án khép lại quá nhẹ, dâng sớ đàn hặc quan giữ kho thiếu trách nhiệm.',
        options: [
          {
            id: 'opt_a2_purge',
            label: 'Truy thu toàn bộ tang vật, răn đe bách quan',
            stance: 'APPROVE',
            description: 'Sung công 75.000 lượng bạc, nâng cao dân tâm và uy nghiêm pháp độ.',
            apCost: 1,
            treasuryDelta: 75000,
            moraleDelta: 6,
            stabilityDelta: 3,
            militaryDelta: 0,
            foodDelta: 0,
            prestigeDelta: 5,
            factionImpact: { faction: 'Nội Các', loyaltyDelta: -6 },
            nextBranchKey: 'AUDIT_PURGE_DONE',
            chronicleNote: 'Xử nghiêm án tham ô kho bạc, sung công 75.000 lượng.',
          },
          {
            id: 'opt_a2_balance',
            label: 'Phạt bổng bù ngân sách, ổn định cục diện các phe',
            stance: 'MODIFY',
            description: 'Thu 35.000 lượng và giữ yên 4 phe phái triều đình.',
            apCost: 1,
            treasuryDelta: 35000,
            moraleDelta: 2,
            stabilityDelta: 5,
            militaryDelta: 0,
            foodDelta: 0,
            prestigeDelta: 2,
            factionImpact: { faction: 'Hàn Lâm', loyaltyDelta: 5 },
            nextBranchKey: 'AUDIT_BALANCED',
            chronicleNote: 'Phạt bổng nhắc nhở quan giữ kho, giữ hòa khí bách quan.',
          },
        ],
      };
    } else {
      spawnedEvent = {
        id: `dyn_audit_s3_${nextTotalMonths}`,
        chainId: auditChain.chainId,
        stage: 3,
        totalStages: 3,
        title: 'Hồi Kết: Cải Tổ Pháp Độ Ngân Khố',
        category: 'TRIỀU ĐÌNH',
        narratorName: jus?.name ?? 'Vũ Văn Trực',
        narratorDepartment: 'Hình bộ',
        summary: 'Sau vụ án ngân khố, Hàn Lâm Viện và Hình bộ cùng dâng sớ kiến nghị quy chế kiểm toán định kỳ hàng năm cho lục bộ.',
        options: [
          {
            id: 'opt_a3_law',
            label: 'Ban hành Hoàng Triều Kiểm Toán Luật',
            stance: 'APPROVE',
            description: 'Tăng Ổn định +6, Uy vọng +5, nâng lòng tin sĩ phu Hàn Lâm & Thanh Lưu.',
            apCost: 1,
            treasuryDelta: -15000,
            moraleDelta: 4,
            stabilityDelta: 6,
            militaryDelta: 0,
            foodDelta: 0,
            prestigeDelta: 5,
            factionImpact: { faction: 'Thanh Lưu', loyaltyDelta: 6 },
            nextBranchKey: 'COMPLETED_LAW',
            chronicleNote: 'Ban hành quy chế kiểm toán thường niên nhằm bịt lỗ hổng ngân khố.',
          },
        ],
      };
    }
  } else if (
    droughtChain &&
    droughtChain.status === 'Đang diễn tiến' &&
    nextTotalMonths >= 4 &&
    nextTotalMonths - droughtChain.lastTriggeredMonth >= 2 &&
    droughtChain.currentStage < droughtChain.totalStages
  ) {
    const chan = findByDept('Thừa tướng');
    const stage = droughtChain.currentStage + 1;
    if (stage === 1) {
      spawnedEvent = {
        id: `dyn_dr_s1_${nextTotalMonths}`,
        chainId: droughtChain.chainId,
        stage: 1,
        totalStages: 3,
        title: 'Hồi 1: Nắng Hạn Kéo Dài Tại Các Châu Miền Tây',
        category: 'DÂN SINH',
        narratorName: chan?.name ?? 'Tư Mã Cảnh',
        narratorDepartment: 'Thừa tướng',
        summary: 'Báo cáo từ các châu cho thấy mực nước sông xuống thấp, ruộng đồng khô nẻ và giá gạo ngoài chợ bắt đầu tăng mạnh.',
        options: [
          {
            id: 'opt_d1_granary',
            label: 'Mở kho phát gạo giá bình ổn (30.000 thạch)',
            stance: 'APPROVE',
            description: 'Dân tâm tăng +7, dập tắt nguy cơ đầu cơ tích trữ.',
            apCost: 1,
            treasuryDelta: -15000,
            moraleDelta: 7,
            stabilityDelta: 4,
            militaryDelta: 0,
            foodDelta: -30000,
            prestigeDelta: 5,
            nextBranchKey: 'DROUGHT_RELIEF',
            chronicleNote: 'Mở kho bình ổn giá gạo giúp dân chúng vượt hạn hán.',
          },
          {
            id: 'opt_d1_canal',
            label: 'Chi 40.000 lượng huy động đào kênh dẫn thủy',
            stance: 'MODIFY',
            description: 'Tốn bạc nhưng giữ được vụ mùa và nâng cao ổn định lâu dài.',
            apCost: 1,
            treasuryDelta: -40000,
            moraleDelta: 5,
            stabilityDelta: 5,
            militaryDelta: 0,
            foodDelta: 10000,
            prestigeDelta: 4,
            nextBranchKey: 'DROUGHT_CANAL',
            chronicleNote: 'Cấp bạc đào kênh dẫn nước cứu hạn vùng đồng bằng.',
          },
        ],
      };
    } else if (stage === 2) {
      spawnedEvent = {
        id: `dyn_dr_s2_${nextTotalMonths}`,
        chainId: droughtChain.chainId,
        stage: 2,
        totalStages: 3,
        title: 'Hồi 2: Lời Đồn Dân Gian & Lễ Cầu Mưa',
        category: 'DÂN SINH',
        narratorName: chan?.name ?? 'Tư Mã Cảnh',
        narratorDepartment: 'Lễ bộ',
        summary: 'Dù triều đình đã ứng cứu, một số hương thân địa phương xin Hoàng đế chủ trì đại lễ kỳ vũ và miễn giảm phu dịch mùa này.',
        options: [
          {
            id: 'opt_d2_pray',
            label: 'Chủ trì lễ cầu mưa & miễn phu dịch 1 mùa',
            stance: 'APPROVE',
            description: 'Lòng dân cảm kích, Dân tâm +6, Ổn định +4.',
            apCost: 1,
            treasuryDelta: -18000,
            moraleDelta: 6,
            stabilityDelta: 4,
            militaryDelta: 0,
            foodDelta: 0,
            prestigeDelta: 5,
            nextBranchKey: 'DROUGHT_MERCY',
            chronicleNote: 'Thân chinh cầu mưa và miễn giảm phu dịch cứu dân.',
          },
        ],
      };
    } else {
      spawnedEvent = {
        id: `dyn_dr_s3_${nextTotalMonths}`,
        chainId: droughtChain.chainId,
        stage: 3,
        totalStages: 3,
        title: 'Hồi Kết: Mưa Vàng Xuống Khắp Giang Sơn',
        category: 'DÂN SINH',
        narratorName: chan?.name ?? 'Tư Mã Cảnh',
        narratorDepartment: 'Thừa tướng',
        summary: 'Những cơn mưa lớn đã đổ xuống khắp vùng hạ lưu. Đồng ruộng xanh tốt trở lại, dân chúng khắp nơi ca ngợi ân đức triều đình.',
        options: [
          {
            id: 'opt_d3_harvest',
            label: 'Phát giống lúa mới, mừng mùa màng hồi sinh',
            stance: 'APPROVE',
            description: 'Hoàn tất chuỗi sự kiện: Lương thực +25.000 thạch, Dân tâm +5, Uy vọng +5.',
            apCost: 1,
            treasuryDelta: 0,
            moraleDelta: 5,
            stabilityDelta: 5,
            militaryDelta: 0,
            foodDelta: 25000,
            prestigeDelta: 5,
            nextBranchKey: 'COMPLETED_HARVEST',
            chronicleNote: 'Mưa thuận gió hòa trở lại, cấp giống lúa mới phục hồi sản xuất.',
          },
        ],
      };
    }
  }

  if (!spawnedEvent) {
    return { nextChains: chains, nextPendingEvent: null, spawnedEvent: null };
  }

  return {
    nextChains: chains.map((c) =>
      c.chainId === spawnedEvent!.chainId
        ? { ...c, lastTriggeredMonth: nextTotalMonths }
        : c
    ),
    nextPendingEvent: spawnedEvent,
    spawnedEvent,
  };
}

export function resolveDynamicEventOption(
  state: GameState,
  optionId: string
): { nextState: GameState; message: string; error?: string } {
  const evt = state.pendingDynamicEvent;
  if (!evt) {
    return { nextState: state, message: '', error: 'Hiện không có sự kiện động nào chờ xử lý.' };
  }
  const opt = evt.options.find((o) => o.id === optionId);
  if (!opt) {
    return { nextState: state, message: '', error: 'Lựa chọn không hợp lệ.' };
  }
  if (state.emperor.actionPoints < opt.apCost) {
    return { nextState: state, message: '', error: `Cần ${opt.apCost} Tinh lực để quyết đoán biến cố này.` };
  }
  if (opt.treasuryDelta < 0 && state.nation.treasury + opt.treasuryDelta < 0) {
    return {
      nextState: state,
      message: '',
      error: `Quốc khố không đủ ${Math.abs(opt.treasuryDelta).toLocaleString('vi-VN')} lượng bạc.`,
    };
  }
  if (opt.foodDelta < 0 && state.nation.foodStock + opt.foodDelta < 0) {
    return {
      nextState: state,
      message: '',
      error: `Kho lương không đủ ${Math.abs(opt.foodDelta).toLocaleString('vi-VN')} thạch lương thực.`,
    };
  }

  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  const chains = state.eventChains ?? buildInitialEventChains();
  const nextChains = chains.map((c) => {
    if (c.chainId !== evt.chainId) return c;
    const completed = evt.stage >= evt.totalStages;
    return {
      ...c,
      currentStage: evt.stage,
      status: completed ? ('Đã kết thúc' as const) : ('Đang diễn tiến' as const),
      chosenBranchKey: opt.nextBranchKey,
      lastTriggeredMonth: state.date.totalMonthsElapsed,
    };
  });

  const nextOfficials = opt.factionImpact
    ? state.officials.map((o) =>
        o.isAlive && !o.isDismissed && o.faction === opt.factionImpact!.faction
          ? { ...o, loyalty: clamp(o.loyalty + opt.factionImpact!.loyaltyDelta, 0, 100) }
          : o
      )
    : state.officials;

  // On final completion of Drought event, clear drought disaster in Dunhuang/other provinces if helpful
  const nextProvinces =
    evt.chainId === 'chain_drought_omen' && evt.stage >= evt.totalStages
      ? (state.provinces ?? []).map((p) =>
          p.disaster === 'Hạn hán' || p.disaster === 'Mất mùa'
            ? { ...p, disaster: 'Bình an' as const, stability: clamp(p.stability + 8, 0, 100) }
            : p
        )
      : state.provinces;

  const milDyn = applyGlobalTroopDelta(state, opt.militaryDelta);

  return {
    nextState: syncDynastyGoalsState({
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - opt.apCost,
        prestige: clamp(state.emperor.prestige + opt.prestigeDelta, 0, 100),
      },
      officials: nextOfficials,
      provinces: nextProvinces,
      military: milDyn.military,
      eventChains: nextChains,
      pendingDynamicEvent: null,
      nation: {
        ...state.nation,
        treasury: Math.max(0, state.nation.treasury + opt.treasuryDelta),
        morale: clamp(state.nation.morale + opt.moraleDelta, 0, 100),
        stability: clamp(state.nation.stability + opt.stabilityDelta, 0, 100),
        militaryPower: milDyn.totalTroops,
        foodStock: Math.max(0, state.nation.foodStock + opt.foodDelta),
        nationalPrestige: clamp(state.nation.nationalPrestige + Math.round(opt.prestigeDelta / 2), 0, 100),
      },
      chronicle: [
        {
          id: newId('chr_dyn'),
          dateLabel,
          category: evt.category === 'BIÊN CƯƠNG' ? ('QUÂN SỰ' as const) : ('BIẾN CỐ' as const),
          text: opt.chronicleNote,
        },
        ...state.chronicle,
      ].slice(0, 60),
    }),
    message: opt.chronicleNote,
  };
}
// ============================================================================
// PHASE 5: DONG XUONG ESPIONAGE, CULTIVATION, POLICIES, GOALS & REIGN SUMMARY
// ============================================================================

export type EspionageActionType =
  | 'PATROL'
  | 'INVESTIGATE_OFFICIAL'
  | 'PURGE_CONSPIRACY'
  | 'SEIZE_CORRUPT';

/** Chi phí mật vụ: Trí tuệ Hoàng đế giảm tối đa 30% (làm tròn 500 lượng). */
export function calculateEspionageCost(state: GameState, action: EspionageActionType): number {
  const base =
    action === 'PATROL' ? 15000 : action === 'INVESTIGATE_OFFICIAL' ? 8000 : 12000;
  const discount = clamp(1 - (clamp(state.emperor.intelligence, 0, 100) - 60) / 400, 0.7, 1);
  return Math.round((base * discount) / 500) * 500;
}

export function performEspionageAction(
  state: GameState,
  action: EspionageActionType,
  targetId?: string
): { nextState: GameState; message: string; error?: string } {
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Không đủ Tinh lực tháng này để điều động Đông Xưởng.' };
  }

  const esp = state.espionage ?? buildInitialEspionage();
  const stats = state.reignStats ?? buildInitialReignStats();
  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;

  if (action === 'PATROL') {
    const patrolCost = calculateEspionageCost(state, 'PATROL');
    if (state.nation.treasury < patrolCost) {
      return {
        nextState: state,
        message: '',
        error: `Quốc khố cần ${patrolCost.toLocaleString('vi-VN')} lượng bạc kinh phí tuần tra mật vụ.`,
      };
    }
    let revealedPlotName = '';
    const nextPlots = esp.activeConspiracies.map((p) => {
      if (!p.discovered && !revealedPlotName) {
        revealedPlotName = `${p.plotType} (${p.officialName})`;
        return { ...p, discovered: true };
      }
      return p;
    });
    const msg = revealedPlotName
      ? `Cẩm Y Vệ mật tuần khắp kinh thành: Phát giác ngay đầu mối ${revealedPlotName}! Cảnh giác +15.`
      : 'Tăng cường tai mắt Đông Xưởng khắp các nha môn, độ cảnh giác tăng +15.';

    return {
      nextState: syncDynastyGoalsState({
        ...state,
        turnSequenceId: state.turnSequenceId + 1,
        emperor: { ...state.emperor, actionPoints: state.emperor.actionPoints - 1 },
        nation: { ...state.nation, treasury: state.nation.treasury - patrolCost },
        espionage: {
          ...esp,
          alertLevel: clamp(esp.alertLevel + 15, 0, 100),
          activeConspiracies: nextPlots,
        },
        chronicle: [
          {
            id: newId('chr_esp'),
            dateLabel,
            category: 'MẬT VỤ' as const,
            text: msg,
          },
          ...state.chronicle,
        ].slice(0, 60),
      }),
      message: msg,
    };
  }

  if (action === 'INVESTIGATE_OFFICIAL') {
    const target = state.officials.find((o) => o.id === targetId && o.isAlive && !o.isDismissed);
    if (!target) {
      return { nextState: state, message: '', error: 'Không tìm thấy đại thần để mật tra.' };
    }
    const investigateCost = calculateEspionageCost(state, 'INVESTIGATE_OFFICIAL');
    if (state.nation.treasury < investigateCost) {
      return {
        nextState: state,
        message: '',
        error: `Cần ${investigateCost.toLocaleString('vi-VN')} lượng phí tình báo mật tra.`,
      };
    }

    let foundPlot = false;
    const nextPlots = esp.activeConspiracies.map((p) => {
      if (p.officialId === target.id && !p.discovered) {
        foundPlot = true;
        return { ...p, discovered: true };
      }
      return p;
    });

    const msg = foundPlot
      ? `Đông Xưởng mật tra ${target.name}: Lộ rõ tham nhũng ${target.corruption}/100 VÀ bắt quả tang âm mưu phản nghịch!`
      : target.corruption >= 35
      ? `Đông Xưởng thu thập sổ sách của ${target.name}: Phát hiện tham ô mức ${target.corruption}/100!`
      : `Mật thám xác minh ${target.name} giữ mình thanh liêm (Tham nhũng ${target.corruption}/100).`;

    return {
      nextState: syncDynastyGoalsState({
        ...state,
        turnSequenceId: state.turnSequenceId + 1,
        emperor: { ...state.emperor, actionPoints: state.emperor.actionPoints - 1 },
        nation: { ...state.nation, treasury: state.nation.treasury - investigateCost },
        officials: state.officials.map((o) =>
          o.id === target.id ? { ...o, corruptionKnown: true } : o
        ),
        espionage: {
          ...esp,
          investigatedOfficialIds: Array.from(new Set([...esp.investigatedOfficialIds, target.id])),
          activeConspiracies: nextPlots,
        },
        chronicle: [
          {
            id: newId('chr_inv'),
            dateLabel,
            category: 'MẬT VỤ' as const,
            text: `Đông Xưởng mật tra hành trạng ${target.department} ${target.name}.`,
          },
          ...state.chronicle,
        ].slice(0, 60),
      }),
      message: msg,
    };
  }

  if (action === 'PURGE_CONSPIRACY') {
    const plot = esp.activeConspiracies.find((p) => p.id === targetId && p.discovered);
    if (!plot) {
      return { nextState: state, message: '', error: 'Không tìm thấy vụ án đã phát giác này.' };
    }
    const purgeCost = calculateEspionageCost(state, 'PURGE_CONSPIRACY');
    if (state.nation.treasury < purgeCost) {
      return {
        nextState: state,
        message: '',
        error: `Cần ${purgeCost.toLocaleString('vi-VN')} lượng chi phí triệt phá mật vụ.`,
      };
    }

    const recovered = plot.plotType === 'Biển thủ công quỹ' ? 28000 : 10000;
    const msg = `Phá tan âm mưu "${plot.plotType}" của ${plot.officialName}! Thu hồi ${recovered.toLocaleString('vi-VN')} lượng, Ổn định +5, Uy vọng +4.`;

    return {
      nextState: syncDynastyGoalsState({
        ...state,
        turnSequenceId: state.turnSequenceId + 1,
        emperor: {
          ...state.emperor,
          actionPoints: state.emperor.actionPoints - 1,
          prestige: clamp(state.emperor.prestige + 4, 0, 100),
        },
        nation: {
          ...state.nation,
          treasury: state.nation.treasury - purgeCost + recovered,
          stability: clamp(state.nation.stability + 5, 0, 100),
          morale: clamp(state.nation.morale + 3, 0, 100),
        },
        officials: state.officials.map((o) =>
          o.id === plot.officialId
            ? {
                ...o,
                corruptionKnown: true,
                corruption: clamp(o.corruption - 20, 0, 100),
                loyalty: clamp(o.loyalty - 10, 0, 100),
              }
            : o
        ),
        espionage: {
          ...esp,
          activeConspiracies: esp.activeConspiracies.filter((p) => p.id !== plot.id),
          foiledPlotsCount: esp.foiledPlotsCount + 1,
        },
        reignStats: {
          ...stats,
          plotsFoiled: stats.plotsFoiled + 1,
        },
        chronicle: [
          {
            id: newId('chr_foil'),
            dateLabel,
            category: 'MẬT VỤ' as const,
            text: msg,
          },
          ...state.chronicle,
        ].slice(0, 60),
      }),
      message: msg,
    };
  }

  // SEIZE_CORRUPT
  const corruptTarget = state.officials.find(
    (o) => o.id === targetId && o.isAlive && !o.isDismissed && o.corruptionKnown && o.corruption >= 35
  );
  if (!corruptTarget) {
    return {
      nextState: state,
      message: '',
      error: 'Cần điều tra làm rõ chứng cứ tham nhũng (≥ 35) trước khi hạ lệnh tịch biên.',
    };
  }

  const seizedSilver = corruptTarget.corruption * 1500;
  let nextPool = [...(state.candidatePool ?? [])];
  let nextOfficials = state.officials.map((o) =>
    o.id === corruptTarget.id ? { ...o, isDismissed: true } : o
  );

  const pick = nextPool.find((c) => c.department === corruptTarget.department) ?? nextPool[0];
  let repText = '';
  if (pick) {
    nextPool = nextPool.filter((c) => c.id !== pick.id);
    nextOfficials = [
      ...nextOfficials,
      { ...pick, department: corruptTarget.department, rankLevel: 3, rankLabel: getRankLabel(3), salary: 2300 },
    ];
    repText = ` Cử hiền tài ${pick.name} tiếp quản ${corruptTarget.department}.`;
  } else {
    nextOfficials = [
      ...nextOfficials,
      {
        id: newId('off_clean'),
        name: 'Bao Chửng Nghĩa',
        age: 37,
        birthMonth: state.date.month,
        gender: 'Nam',
        portrait: ASSETS.ministerCivil,
        department: corruptTarget.department,
        rankLabel: 'Chính Tam Phẩm',
        rankLevel: 3,
        salary: 2200,
        politics: 82,
        military: 44,
        intelligence: 84,
        loyalty: 88,
        corruption: 5,
        corruptionKnown: true,
        prestige: 60,
        health: 94,
        clanName: 'Lư Châu Bao Thị',
        faction: 'Thanh Lưu',
        traits: ['Trung thành', 'Thông minh'],
        goal: 'Chấp pháp nghiêm minh, chấn chỉnh nha môn mới tiếp quản.',
        lifeStage: 'Tại chức',
        isAlive: true,
        isDismissed: false,
        maritalStatus: 'Đã thành thân',
        spouseClan: 'Thẩm Thị',
        offspring: [],
      },
    ];
    repText = ` Cử Bao Chửng Nghĩa thay thế chức ${corruptTarget.department}.`;
  }

  const msg = `Đông Xưởng bắt giam và tịch thu gia sản tham quan ${corruptTarget.name}, sung công ${seizedSilver.toLocaleString('vi-VN')} lượng bạc!${repText}`;

  return {
    nextState: syncDynastyGoalsState({
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
        prestige: clamp(state.emperor.prestige + 5, 0, 100),
      },
      officials: nextOfficials,
      candidatePool: nextPool,
      espionage: {
        ...esp,
        activeConspiracies: esp.activeConspiracies.filter((p) => p.officialId !== corruptTarget.id),
        purgedCorruptCount: esp.purgedCorruptCount + 1,
      },
      reignStats: {
        ...stats,
        corruptPurged: stats.corruptPurged + 1,
      },
      nation: {
        ...state.nation,
        treasury: state.nation.treasury + seizedSilver,
        morale: clamp(state.nation.morale + 5, 0, 100),
        stability: clamp(state.nation.stability + 4, 0, 100),
      },
      chronicle: [
        {
          id: newId('chr_purge'),
          dateLabel,
          category: 'MẬT VỤ' as const,
          text: msg,
        },
        ...state.chronicle,
      ].slice(0, 60),
    }),
    message: msg,
  };
}

export function performEmperorCultivation(
  state: GameState,
  activity: CultivationActivity
): { nextState: GameState; message: string; error?: string } {
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Tinh lực tháng này đã cạn, không thể tu dưỡng thêm.' };
  }

  const stats = state.reignStats ?? buildInitialReignStats();
  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;

  if (activity === 'ROYAL_HUNT' && state.nation.treasury < 8000) {
    return { nextState: state, message: '', error: 'Cần 8.000 lượng bạc chuẩn bị trường săn hoàng gia.' };
  }

  let nextEmp = { ...state.emperor, actionPoints: state.emperor.actionPoints - 1 };
  let treasuryDelta = 0;
  let moraleDelta = 0;
  let stabilityDelta = 0;
  let msg = '';

  switch (activity) {
    case 'READ_BOOKS':
      nextEmp.intelligence = clamp(nextEmp.intelligence + 3, 0, 100);
      nextEmp.politics = clamp(nextEmp.politics + 2, 0, 100);
      msg = 'Bệ hạ đọc sử tại Ngự Thư Phòng: Trí tuệ +3, Chính trị +2.';
      break;
    case 'MARTIAL_DRILL':
      nextEmp.military = clamp(nextEmp.military + 3, 0, 100);
      nextEmp.health = clamp(nextEmp.health + 3, 0, nextEmp.maxHealth);
      msg = 'Bệ hạ luyện kiếm bắn cung tại Diễn Võ Trường: Quân sự +3, Sức khỏe +3.';
      break;
    case 'ROYAL_HUNT':
      treasuryDelta = -8000;
      nextEmp.prestige = clamp(nextEmp.prestige + 4, 0, 100);
      nextEmp.military = clamp(nextEmp.military + 2, 0, 100);
      nextEmp.health = clamp(nextEmp.health + 4, 0, nextEmp.maxHealth);
      moraleDelta = 1;
      msg = 'Cuộc đi săn Hoàng gia thu hoạch lớn: Uy vọng +4, Quân sự +2, Sức khỏe +4.';
      break;
    case 'LISTEN_MUSIC':
      nextEmp.health = clamp(nextEmp.health + 6, 0, nextEmp.maxHealth);
      nextEmp.charisma = clamp(nextEmp.charisma + 3, 0, 100);
      stabilityDelta = 1;
      msg = 'Nghe nhã nhạc thanh tâm tại Cẩm Tú Đình: Sức khỏe +6, Mị lực +3, Ổn định +1.';
      break;
  }

  return {
    nextState: syncDynastyGoalsState({
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: nextEmp,
      nation: {
        ...state.nation,
        treasury: state.nation.treasury + treasuryDelta,
        morale: clamp(state.nation.morale + moraleDelta, 0, 100),
        stability: clamp(state.nation.stability + stabilityDelta, 0, 100),
      },
      reignStats: {
        ...stats,
        cultivationCount: stats.cultivationCount + 1,
      },
      chronicle: [
        {
          id: newId('chr_cult'),
          dateLabel,
          category: 'TRIỀU CHÍNH' as const,
          text: msg,
        },
        ...state.chronicle,
      ].slice(0, 60),
    }),
    message: msg,
  };
}

export function claimDynastyGoal(
  state: GameState,
  goalId: string
): { nextState: GameState; message: string; error?: string } {
  const synced = syncDynastyGoalsState(state);
  const goals = synced.dynastyGoals ?? [];
  const goal = goals.find((g) => g.id === goalId);
  if (!goal) {
    return { nextState: state, message: '', error: 'Không tìm thấy mục tiêu triều đại.' };
  }
  if (!goal.completed) {
    return { nextState: state, message: '', error: `Chưa đạt điều kiện: ${goal.targetLabel}.` };
  }
  if (goal.claimed) {
    return { nextState: state, message: '', error: 'Phần thưởng Thiên Mệnh này đã được lĩnh.' };
  }

  const stats = synced.reignStats ?? buildInitialReignStats();
  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  const msg = `Hoàn thành Thiên Mệnh "${goal.title}"! Lĩnh thưởng ${goal.rewardLabel}.`;

  return {
    nextState: {
      ...synced,
      emperor: {
        ...synced.emperor,
        prestige: clamp(synced.emperor.prestige + goal.rewardPrestige, 0, 100),
        actionPoints: synced.emperor.actionPoints + (goal.rewardActionPoints ?? 0),
      },
      nation: {
        ...synced.nation,
        treasury: synced.nation.treasury + goal.rewardTreasury,
        stability: clamp(synced.nation.stability + goal.rewardStability, 0, 100),
        nationalPrestige: clamp(synced.nation.nationalPrestige + goal.rewardPrestige, 0, 100),
      },
      dynastyGoals: goals.map((g) => (g.id === goalId ? { ...g, claimed: true } : g)),
      reignStats: {
        ...stats,
        goalsClaimed: stats.goalsClaimed + 1,
      },
      chronicle: [
        {
          id: newId('chr_goal'),
          dateLabel,
          category: 'TRIỀU CHÍNH' as const,
          text: msg,
        },
        ...synced.chronicle,
      ].slice(0, 60),
    },
    message: msg,
  };
}

export interface DynastyReignReport {
  score: number;
  templeName: string;
  posthumousTitle: string;
  rankLabel: string;
  rankDescription: string;
  subduedCount: number;
  projectLevels: number;
  goalsCompleted: number;
  difficultyMultiplier: number;
}

export function computeDynastyRankReport(state: GameState): DynastyReignReport {
  const difficulty = state.difficulty ?? 'Thái Bình';
  const mult = DIFFICULTY_META[difficulty].scoreMultiplier;
  const stats = state.reignStats ?? buildInitialReignStats();
  const subduedCount = (state.foreignPowers ?? []).filter((f) => f.stance === 'Đã quy phục').length;
  const projectLevels = Object.values(state.projects ?? {}).reduce((s, v) => s + v, 0);
  const goalsCompleted = (state.dynastyGoals ?? []).filter((g) => g.completed).length;
  const generations = state.generation ?? 1;

  const rawScore =
    state.date.totalMonthsElapsed * 18 +
    generations * 260 +
    state.nation.morale * 8 +
    state.nation.stability * 8 +
    state.emperor.prestige * 9 +
    subduedCount * 320 +
    projectLevels * 140 +
    goalsCompleted * 240 +
    stats.corruptPurged * 120 +
    stats.plotsFoiled * 130 +
    stats.cultivationCount * 45 +
    Math.min(1200, Math.round(state.nation.treasury / 1500));

  const score = Math.round(rawScore * mult);
  const surname = state.emperor.name.split(' ')[0] || 'Thái';

  let templeName = `${surname} Thành Tổ`;
  let posthumousTitle = 'Văn Vũ Đại Đế';
  let rankLabel = 'Thánh Quân Thiên Cổ';
  let rankDescription =
    'Quốc thái dân an, tứ phương quy phục, cơ nghiệp truyền đời rạng rỡ sử xanh.';

  if (score < 1600 || (state.nation.stability <= 12 && state.nation.morale <= 15)) {
    templeName = `${state.nation.dynastyName} Mạt Đế`;
    posthumousTitle = 'Ai Đế';
    rankLabel = 'Hôn Quân Vong Quốc';
    rankDescription = 'Triều cương rối ren, lòng dân ly tán khiến giang sơn khép lại trong tiếc nuối.';
  } else if (score < 2800) {
    templeName = `${surname} Thái Tông`;
    posthumousTitle = 'Bình Đế';
    rankLabel = 'Trung Chủ Thủ Thành';
    rankDescription = 'Giữ vững giang sơn cơ bản, tuy chưa lập đại công nhưng vẫn giữ được nền nếp triều đình.';
  } else if (score < 4200) {
    templeName = `${surname} Nhân Tông`;
    posthumousTitle = 'Chiêu Minh Đại Đế';
    rankLabel = 'Minh Quân Khai Thịnh';
    rankDescription = 'Nội trị thanh liêm, kinh tế hưng vượng, bách tính an cư lạc nghiệp nhiều năm.';
  }

  return {
    score,
    templeName,
    posthumousTitle,
    rankLabel,
    rankDescription,
    subduedCount,
    projectLevels,
    goalsCompleted,
    difficultyMultiplier: mult,
  };
}
