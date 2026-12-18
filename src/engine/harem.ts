import { ASSETS, HAREM_RANKS } from './initialData';
import type { Consort, ConsortTrait, GameState, HaremRankLevel } from './types';
import { clamp, deriveRng, newId } from './common';

export function selectNewConsort(state: GameState): { nextState: GameState; message: string; error?: string } {
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Cần 1 Tinh lực để mở lễ Tuyển tú.' };
  }
  if (state.nation.treasury < 20000) {
    return { nextState: state, message: '', error: 'Quốc khố cần 20.000 lượng bạc cho lễ Tuyển tú.' };
  }
  const existing = state.harem ?? [];
  if (existing.filter((c) => c.isAlive).length >= 12) {
    return { nextState: state, message: '', error: 'Hậu cung đã đạt 12 vị phi tần.' };
  }

  const rng = deriveRng(state, existing.length * 31);
  const candidates =
    state.emperor.gender === 'Nam'
      ? [
          { name: 'Thẩm Nhược Lan', clan: 'Hàng Châu Thẩm Thị', trait: 'Dịu dàng' as ConsortTrait },
          { name: 'Cố Thanh Tuyết', clan: 'Cô Tô Cố Thị', trait: 'Tài hoa' as ConsortTrait },
          { name: 'Dương Ngọc Hoàn', clan: 'Hoằng Nông Dương Thị', trait: 'Cao ngạo' as ConsortTrait },
          { name: 'Vệ Tử Phu', clan: 'Bình Dương Vệ Thị', trait: 'Hiền thục' as ConsortTrait },
          { name: 'Niên Thu Nguyệt', clan: 'Hàn Môn', trait: 'Đố kỵ' as ConsortTrait },
        ]
      : [
          { name: 'Vệ Vô Kỵ', clan: 'Hà Đông Vệ Thị', trait: 'Hiền thục' as ConsortTrait },
          { name: 'Tạ Trường Phong', clan: 'Trần Quận Tạ Thị', trait: 'Tài hoa' as ConsortTrait },
          { name: 'Bùi Ngọc Cẩn', clan: 'Hà Đông Bùi Thị', trait: 'Mưu lược' as ConsortTrait },
        ];

  const pick = candidates[Math.floor(rng() * candidates.length)];
  // Tránh trùng tên phi tần đã có trong hậu cung: ghép thêm tên đệm khác.
  const takenNames = new Set(existing.map((c) => c.name));
  let consortName = pick.name;
  if (takenNames.has(consortName)) {
    const altGiven = ['Nguyệt Hoa', 'Tố Vân', 'Liên Nhi', 'Tuyết Mai', 'Như Ý', 'Bích Trâm', 'Hàm Hương'];
    const surname = pick.name.split(' ')[0];
    for (let i = 0; i < altGiven.length; i++) {
      const alt = `${surname} ${altGiven[(Math.floor(rng() * altGiven.length) + i) % altGiven.length]}`;
      if (!takenNames.has(alt)) {
        consortName = alt;
        break;
      }
    }
    if (takenNames.has(consortName)) {
      consortName = `${surname} Thị ${existing.length + 1}`;
    }
  }
  const rankLevel: HaremRankLevel = rng() < 0.35 ? 7 : 8;
  const newConsort: Consort = {
    id: newId('con'),
    name: consortName,
    age: 17 + Math.floor(rng() * 5),
    birthMonth: ((state.date.month + 5) % 12) + 1,
    portrait: state.emperor.gender === 'Nam' ? ASSETS.emperorFemale : ASSETS.ministerScholar,
    rankLabel: HAREM_RANKS[rankLevel].label,
    rankLevel,
    clanName: pick.clan,
    familyPower: pick.clan === 'Hàn Môn' ? 22 : 45 + Math.floor(rng() * 25),
    charm: 78 + Math.floor(rng() * 20),
    virtue: 72 + Math.floor(rng() * 22),
    favor: 52 + Math.floor(rng() * 14),
    traits: [pick.trait, 'Dịu dàng'],
    pregnancyMonths: 0,
    childrenCount: 0,
    isInColdPalace: false,
    isAlive: true,
  };

  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  const msg = `Tuyển tú thành công! Sắc phong ${newConsort.name} (${newConsort.clanName}) làm ${newConsort.rankLabel}.`;

  return {
    nextState: {
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
      },
      nation: {
        ...state.nation,
        treasury: state.nation.treasury - 20000,
        morale: clamp(state.nation.morale + 1, 0, 100),
      },
      harem: [...existing, newConsort],
      chronicle: [
        {
          id: newId('chr_sel'),
          dateLabel,
          category: 'HẬU CUNG' as const,
          text: msg,
        },
        ...state.chronicle,
      ].slice(0, 60),
    },
    message: msg,
  };
}

export type HaremActionType = 'VISIT' | 'REWARD' | 'PROMOTE' | 'DEMOTE' | 'COLD_PALACE';

export function performHaremAction(
  state: GameState,
  consortId: string,
  action: HaremActionType
): { nextState: GameState; message: string; error?: string } {
  const harem = state.harem ?? [];
  const target = harem.find((c) => c.id === consortId && c.isAlive);
  if (!target) {
    return { nextState: state, message: '', error: 'Không tìm thấy phi tần này.' };
  }
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Không đủ Tinh lực trong tháng.' };
  }

  if (action === 'REWARD' && state.nation.treasury < 12000) {
    return { nextState: state, message: '', error: 'Quốc khố không đủ 12.000 lượng ban thưởng.' };
  }
  if (action === 'VISIT' && target.isInColdPalace) {
    return { nextState: state, message: '', error: `${target.name} đang ở Lãnh cung, hãy ân xá trước.` };
  }
  if (action === 'PROMOTE' && target.rankLevel <= 1) {
    return { nextState: state, message: '', error: `${target.name} đã ở ngôi Hoàng hậu.` };
  }
  if (action === 'PROMOTE' && target.rankLevel === 2) {
    const existingEmpress = harem.find((c) => c.isAlive && c.rankLevel === 1 && c.id !== consortId);
    if (existingEmpress) {
      return {
        nextState: state,
        message: '',
        error: `Đã có Hoàng hậu ${existingEmpress.name} đương vị. Cần giáng vị trước khi lập hậu mới.`,
      };
    }
  }
  if (action === 'DEMOTE' && target.rankLevel >= 8) {
    return { nextState: state, message: '', error: `${target.name} đã ở bậc Đáp ứng thấp nhất.` };
  }

  const rng = deriveRng(state, 313);
  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  let nextTreasury = state.nation.treasury;
  let nextStability = state.nation.stability;
  let nextPrestige = state.emperor.prestige;
  let message = '';
  let chronicleText = '';

  const nextHarem = harem.map((c) => {
    if (c.id !== consortId) {
      // Mild jealousy ripple on visit
      if (action === 'VISIT' && c.traits.includes('Đố kỵ') && !c.isInColdPalace) {
        return { ...c, favor: clamp(c.favor - 4, 0, 100) };
      }
      return c;
    }

    switch (action) {
      case 'VISIT': {
        const conceived = c.pregnancyMonths === 0 && c.age <= 38 && rng() < 0.36;
        message = conceived
          ? `Thị tẩm ${c.rankLabel} ${c.name} viên mãn — Thái y chẩn ra hỷ mạch (mang long thai)!`
          : `Bệ hạ ghé thăm cung của ${c.rankLabel} ${c.name}, ân sủng tăng lên đáng kể.`;
        chronicleText = conceived
          ? `${c.rankLabel} ${c.name} mang hỷ mạch sau đêm thị tẩm.`
          : '';
        return {
          ...c,
          favor: clamp(c.favor + 14, 0, 100),
          pregnancyMonths: conceived ? 1 : c.pregnancyMonths,
        };
      }
      case 'REWARD': {
        nextTreasury -= 12000;
        nextStability = clamp(nextStability + 1, 0, 100);
        message = `Ban 12.000 lượng gấm vóc châu báu cho ${c.rankLabel} ${c.name}, gia tộc ${c.clanName} cảm kích.`;
        chronicleText = `Ban thưởng hậu hĩnh cho ${c.rankLabel} ${c.name}.`;
        return {
          ...c,
          favor: clamp(c.favor + 12, 0, 100),
          familyPower: clamp(c.familyPower + 3, 0, 100),
        };
      }
      case 'PROMOTE': {
        const nextLevel = (c.rankLevel - 1) as HaremRankLevel;
        const nextLabel = HAREM_RANKS[nextLevel].label;
        nextPrestige = clamp(nextPrestige + (nextLevel === 1 ? 5 : 2), 0, 100);
        nextStability = clamp(nextStability + (nextLevel === 1 ? 4 : 1), 0, 100);
        message = `Sắc phong ${c.name} tấn phong ${nextLabel}, uy thế ${c.clanName} tăng mạnh.`;
        chronicleText = `Hạ chỉ sắc phong ${c.name} làm ${nextLabel}.`;
        return {
          ...c,
          rankLevel: nextLevel,
          rankLabel: nextLabel,
          favor: clamp(c.favor + 10, 0, 100),
          familyPower: clamp(c.familyPower + 8, 0, 100),
          isInColdPalace: false,
        };
      }
      case 'DEMOTE': {
        const nextLevel = (c.rankLevel + 1) as HaremRankLevel;
        const nextLabel = HAREM_RANKS[nextLevel].label;
        nextStability = clamp(nextStability - 2, 0, 100);
        message = `Giáng vị ${c.name} xuống bậc ${nextLabel}.`;
        chronicleText = `Giáng vị ${c.name} xuống làm ${nextLabel}.`;
        return {
          ...c,
          rankLevel: nextLevel,
          rankLabel: nextLabel,
          favor: clamp(c.favor - 14, 0, 100),
          familyPower: clamp(c.familyPower - 6, 0, 100),
        };
      }
      case 'COLD_PALACE': {
        const nextCold = !c.isInColdPalace;
        nextStability = clamp(nextStability + (nextCold ? -3 : 2), 0, 100);
        message = nextCold
          ? `Đưa ${c.name} vào Lãnh cung tĩnh tâm tự xét.`
          : `Ân xá cho ${c.name} rời Lãnh cung trở về hậu cung.`;
        chronicleText = message;
        return {
          ...c,
          isInColdPalace: nextCold,
          favor: clamp(c.favor + (nextCold ? -25 : 8), 0, 100),
          familyPower: clamp(c.familyPower + (nextCold ? -10 : 4), 0, 100),
        };
      }
    }
  });

  const nextChronicle = chronicleText
    ? [
        {
          id: newId('chr_har'),
          dateLabel,
          category: 'HẬU CUNG' as const,
          text: chronicleText,
        },
        ...state.chronicle,
      ].slice(0, 60)
    : state.chronicle;

  return {
    nextState: {
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
        prestige: nextPrestige,
      },
      nation: {
        ...state.nation,
        treasury: nextTreasury,
        stability: nextStability,
      },
      harem: nextHarem,
      chronicle: nextChronicle,
    },
    message,
  };
}

export type ChildActionType = 'EDUCATE_POLITICS' | 'EDUCATE_MILITARY' | 'EDUCATE_INTEL' | 'GRANT_TITLE' | 'CROWN_PRINCE';

/** Chi phí giáo dưỡng hoàng tự: Trí tuệ Hoàng đế giảm tối đa 30%. */
export function calculateChildEduCost(state: GameState): number {
  return Math.max(
    4000,
    Math.round((8000 * clamp(1 - (state.emperor.intelligence - 60) / 400, 0.7, 1)) / 500) * 500
  );
}

/** Chi phí phong tước: Mị lực Hoàng đế giảm tối đa 30%. */
export function calculateChildTitleCost(state: GameState): number {
  return Math.max(
    9000,
    Math.round((15000 * clamp(1 - (state.emperor.charisma - 60) / 400, 0.7, 1)) / 500) * 500
  );
}

export function performChildAction(
  state: GameState,
  childId: string,
  action: ChildActionType
): { nextState: GameState; message: string; error?: string } {
  const children = state.children ?? [];
  const target = children.find((c) => c.id === childId && c.isAlive);
  if (!target) {
    return { nextState: state, message: '', error: 'Không tìm thấy hoàng tử hoặc công chúa.' };
  }
  if (state.emperor.actionPoints < 1) {
    return { nextState: state, message: '', error: 'Không đủ Tinh lực trong tháng.' };
  }

  // Chỉ số gia đình ảnh hưởng chi phí & hiệu quả giáo dưỡng
  const isEdu =
    action === 'EDUCATE_POLITICS' || action === 'EDUCATE_MILITARY' || action === 'EDUCATE_INTEL';
  const eduCost = calculateChildEduCost(state);
  const titleCost = calculateChildTitleCost(state);

  if (isEdu && state.nation.treasury < eduCost) {
    return {
      nextState: state,
      message: '',
      error: `Quốc khố cần ${eduCost.toLocaleString('vi-VN')} lượng thỉnh danh sư Thái học cho hoàng tự.`,
    };
  }
  if (action === 'GRANT_TITLE' && state.nation.treasury < titleCost) {
    return {
      nextState: state,
      message: '',
      error: `Quốc khố cần ${titleCost.toLocaleString('vi-VN')} lượng tổ chức lễ phong tước.`,
    };
  }
  if (action === 'CROWN_PRINCE' && target.gender !== 'Nam') {
    return { nextState: state, message: '', error: 'Theo điển chế triều đại, chỉ có Hoàng tử mới được lập làm Thái tử.' };
  }
  if (action === 'CROWN_PRINCE' && target.title === 'Thái tử') {
    return { nextState: state, message: '', error: `${target.name} đã đang là Đông Cung Thái tử.` };
  }

  const dateLabel = `${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}`;
  let nextTreasury = state.nation.treasury;
  let nextStability = state.nation.stability;
  let nextPrestige = state.emperor.prestige;
  let nextCrownPrinceId = state.crownPrinceId;
  let message = '';
  let chronicleText = '';

  const nextChildren = children.map((c) => {
    if (c.id !== childId) {
      if (action === 'CROWN_PRINCE' && c.gender === 'Nam' && c.title === 'Thái tử') {
        return {
          ...c,
          title: 'Thân vương' as const,
          successionSupport: clamp(c.successionSupport - 12, 0, 100),
        };
      }
      if (action === 'CROWN_PRINCE' && c.gender === 'Nam' && c.ambition >= 55) {
        return {
          ...c,
          ambition: clamp(c.ambition + 10, 0, 100),
          successionSupport: clamp(c.successionSupport - 6, 0, 100),
        };
      }
      return c;
    }

    switch (action) {
      case 'EDUCATE_POLITICS': {
        nextTreasury -= eduCost;
        message = `Mời Thái phó giảng Đế vương chính thuật cho ${c.name} (+6 Chính trị) · tốn ${eduCost.toLocaleString('vi-VN')} lượng.`;
        chronicleText = '';
        return {
          ...c,
          politics: clamp(c.politics + 6, 0, 100),
          talent: clamp(c.talent + 1, 0, 100),
        };
      }
      case 'EDUCATE_MILITARY': {
        nextTreasury -= eduCost;
        message = `Mời Đại tướng huấn luyện binh pháp cho ${c.name} (+6 Quân sự) · tốn ${eduCost.toLocaleString('vi-VN')} lượng.`;
        chronicleText = '';
        return {
          ...c,
          military: clamp(c.military + 6, 0, 100),
          talent: clamp(c.talent + 1, 0, 100),
        };
      }
      case 'EDUCATE_INTEL': {
        nextTreasury -= eduCost;
        message = `Khai giảng kinh sử tại Văn Hoa Điện cho ${c.name} (+6 Trí tuệ) · tốn ${eduCost.toLocaleString('vi-VN')} lượng.`;
        chronicleText = '';
        return {
          ...c,
          intelligence: clamp(c.intelligence + 6, 0, 100),
          talent: clamp(c.talent + 1, 0, 100),
        };
      }
      case 'GRANT_TITLE': {
        nextTreasury -= titleCost;
        const nextTitle =
          c.title === 'Hoàng tử'
            ? ('Quận vương' as const)
            : c.title === 'Quận vương'
            ? ('Thân vương' as const)
            : c.title;
        message = `Phong tước ${nextTitle} cho ${c.name}, triều thần ủng hộ tăng +12.`;
        chronicleText = `Ban chiếu phong ${c.name} làm ${nextTitle}.`;
        return {
          ...c,
          title: nextTitle,
          successionSupport: clamp(c.successionSupport + 12, 0, 100),
        };
      }
      case 'CROWN_PRINCE': {
        nextCrownPrinceId = c.id;
        nextStability = clamp(nextStability + 6, 0, 100);
        nextPrestige = clamp(nextPrestige + 5, 0, 100);
        message = `Chính thức sách phong ${c.name} làm Hoàng Thái Tử! Xã tắc vững lòng người kế tự.`;
        chronicleText = `Lập ${c.name} làm Đông Cung Hoàng Thái Tử, bố cáo thiên hạ.`;
        return {
          ...c,
          title: 'Thái tử' as const,
          successionSupport: clamp(c.successionSupport + 18, 0, 100),
        };
      }
    }
  });

  return {
    nextState: {
      ...state,
      turnSequenceId: state.turnSequenceId + 1,
      emperor: {
        ...state.emperor,
        actionPoints: state.emperor.actionPoints - 1,
        prestige: nextPrestige,
      },
      nation: {
        ...state.nation,
        treasury: nextTreasury,
        stability: nextStability,
      },
      children: nextChildren,
      crownPrinceId: nextCrownPrinceId,
      chronicle: chronicleText
        ? [
            {
              id: newId('chr_cln'),
              dateLabel,
              category: 'HOÀNG THẤT' as const,
              text: chronicleText,
            },
            ...state.chronicle,
          ].slice(0, 60)
        : state.chronicle,
    },
    message,
  };
}

export function confirmSuccession(
  state: GameState,
  heirId: string,
  newEraName: string
): { nextState: GameState; error?: string } {
  const children = state.children ?? [];
  const heir = children.find((c) => c.id === heirId && c.isAlive && c.gender === 'Nam');
  if (!heir) {
    return { nextState: state, error: 'Không tìm thấy người kế vị hợp lệ.' };
  }

  const rng = deriveRng(state, 509);
  const cleanEra = newEraName.trim() || 'Vĩnh Lịch';
  const nextGen = (state.generation ?? 1) + 1;
  const remainingChildren = children.filter((c) => c.id !== heir.id);

  // Surviving senior consorts become Dowagers with reset pregnancies
  const nextHarem: Consort[] = (state.harem ?? []).map((c) => ({
    ...c,
    pregnancyMonths: 0,
    favor: 40,
  }));

  const heirAge = Math.max(16, heir.age);

  return {
    nextState: {
      ...state,
      generation: nextGen,
      pendingSuccession: false,
      crownPrinceId: undefined,
      date: {
        ...state.date,
        year: 1,
        eraName: cleanEra,
      },
      emperor: {
        id: `emp_gen_${nextGen}`,
        name: heir.name,
        dynastyName: state.nation.dynastyName,
        title: 'Hoàng thượng',
        gender: 'Nam',
        portrait: heir.portrait,
        age: heirAge,
        birthMonth: heir.birthMonth,
        birthDay: 12,
        lifespan: 68 + Math.floor(rng() * 12),
        health: 96,
        maxHealth: 100,
        politics: clamp(heir.politics + 25, 45, 95),
        military: clamp(heir.military + 20, 40, 95),
        intelligence: clamp(heir.intelligence + 25, 50, 96),
        charisma: clamp(65 + Math.round(heir.talent / 4), 55, 95),
        prestige: clamp(58 + Math.round(heir.successionSupport / 3), 50, 95),
        actionPoints: 6,
        maxActionPoints: 6,
        focus: heir.military >= heir.politics ? 'Võ công' : 'Văn trị',
        traits: ['Thông minh', 'Trung thành'],
        isAlive: true,
      },
      harem: nextHarem,
      children: remainingChildren,
      nation: {
        ...state.nation,
        stability: clamp(state.nation.stability - (heir.title === 'Thái tử' ? 4 : 10), 25, 100),
      },
      chronicle: [
        {
          id: newId(`chr_succ_${nextGen}`),
          dateLabel: `${cleanEra} năm 1 · Tháng ${state.date.month}`,
          category: 'HOÀNG THẤT' as const,
          text: `Đời thứ ${nextGen}: Tân vương ${heir.name} đăng cơ kế vị, cải niên hiệu thành ${cleanEra}.`,
        },
        ...state.chronicle,
      ].slice(0, 60),
    },
  };
}

// ============================================================================
// PHASE 3: NATION POLICY, GRAND PROJECTS & INTERACTIVE PROVINCE MAP ENGINE
// ============================================================================
