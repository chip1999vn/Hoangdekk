import type {
  CharacterTrait,
  Consort,
  Department,
  DifficultyMode,
  DynamicEventChain,
  DynastyCreationConfig,
  DynastyGoal,
  EspionageState,
  ForeignPower,
  GameDate,
  GameState,
  GrainMarketState,
  HaremRankLevel,
  MaritalStatus,
  Memorial,
  MilitaryCorps,
  MilitaryGeneral,
  MilitaryState,
  NationalProjectId,
  Official,
  OfficialOffspring,
  PolicyId,
  PoliticalFaction,
  Province,
  ReignStats,
  RoyalChild,
  Season,
} from './types';

export const ASSETS = {
  titleBackdrop: '/src/assets/images/title_forbidden_city_1795643218786.jpg',
  palaceThroneHall: '/assets/aistudio/file_00000000d36882068306ec1303f85981_66931f48.png',
  emperorMale: '/src/assets/images/portrait_emperor_male_1795643219925.jpg',
  emperorFemale: '/src/assets/images/portrait_emperor_female_1795643221074.jpg',
  ministerElder: '/src/assets/images/portrait_minister_elder_1795643221411.jpg',
  ministerMartial: '/src/assets/images/portrait_minister_martial_1795643221548.jpg',
  ministerCivil: '/src/assets/images/portrait_minister_civil_1795643238446.jpg',
  ministerScholar: '/src/assets/images/portrait_minister_scholar_1795643238511.jpg',
} as const;

export const HAREM_RANKS: Record<HaremRankLevel, { label: string; prestigeBonus: number; stipend: number }> = {
  1: { label: 'Hoàng hậu', prestigeBonus: 8, stipend: 4000 },
  2: { label: 'Hoàng quý phi', prestigeBonus: 5, stipend: 3000 },
  3: { label: 'Quý phi', prestigeBonus: 4, stipend: 2400 },
  4: { label: 'Phi', prestigeBonus: 3, stipend: 1800 },
  5: { label: 'Tần', prestigeBonus: 2, stipend: 1300 },
  6: { label: 'Quý nhân', prestigeBonus: 1, stipend: 900 },
  7: { label: 'Thường tại', prestigeBonus: 0, stipend: 600 },
  8: { label: 'Đáp ứng', prestigeBonus: 0, stipend: 400 },
};

export const FACTION_DESC: Record<PoliticalFaction, string> = {
  'Nội Các': 'Phái trọng thần nắm giữ quyền điều phối Lục bộ.',
  'Huân Quý': 'Phái công thần khai quốc và tướng lĩnh thế tập.',
  'Thanh Lưu': 'Phái văn thần liêm chính trọng lễ nghi và giám sát.',
  'Hàn Lâm': 'Phái sĩ tử khoa cử xuất thân hàn môn.',
};

export const DEPARTMENT_ORDER: Department[] = [
  'Thừa tướng',
  'Thái úy',
  'Lại bộ',
  'Hộ bộ',
  'Lễ bộ',
  'Binh bộ',
  'Hình bộ',
  'Công bộ',
];

export const DEPARTMENT_DESC: Record<Department, string> = {
  'Thừa tướng': 'Đứng đầu bách quan, điều phối chính sự và ổn định triều cương.',
  'Thái úy': 'Thống lĩnh cấm quân và việc quân cơ tối mật.',
  'Lại bộ': 'Quản lý khảo hạch, bổ nhiệm, thăng giáng quan lại toàn quốc.',
  'Hộ bộ': 'Chưởng quản điền thổ, hộ tịch, thuế khóa và ngân khố quốc gia.',
  'Lễ bộ': 'Chủ trì lễ nghi, khoa cử, bang giao và văn hóa giáo hóa.',
  'Binh bộ': 'Quản lý binh chế, tuyển quân, võ bị và biên phòng.',
  'Hình bộ': 'Chấp pháp, điều tra tham nhũng, xét xử án kiện toàn triều.',
  'Công bộ': 'Xây dựng đê điều, thành trì, thủy lợi và công trình quốc gia.',
};

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getSeasonForMonth(month: number): Season {
  if (month >= 1 && month <= 3) return 'Xuân';
  if (month >= 4 && month <= 6) return 'Hạ';
  if (month >= 7 && month <= 9) return 'Thu';
  return 'Đông';
}

export function formatImperialDate(date: GameDate): string {
  return `${date.eraName} năm thứ ${date.year} · Tháng ${date.month} · ${date.season}`;
}

export function createMonthKey(date: GameDate): string {
  return `${date.year}-${date.month}-${date.totalMonthsElapsed}`;
}

function buildInitialOfficials(rng: () => number): Official[] {
  const templates: Array<{
    id: string;
    name: string;
    age: number;
    gender: 'Nam' | 'Nữ';
    portrait: string;
    department: Department;
    rankLabel: string;
    rankLevel: number;
    salary: number;
    politics: number;
    military: number;
    intelligence: number;
    loyalty: number;
    corruption: number;
    clanName: string;
    faction: PoliticalFaction;
    traits: CharacterTrait[];
    goal: string;
  }> = [
    {
      id: 'off_chancellor',
      name: 'Tư Mã Cảnh',
      age: 56,
      gender: 'Nam',
      portrait: ASSETS.ministerElder,
      department: 'Thừa tướng',
      rankLabel: 'Chính Nhất Phẩm',
      rankLevel: 1,
      salary: 4200,
      politics: 88,
      military: 48,
      intelligence: 86,
      loyalty: 82,
      corruption: 14,
      clanName: 'Tư Mã Thị',
      faction: 'Nội Các',
      traits: ['Trung thành', 'Bảo thủ'],
      goal: 'Giữ vững thể chế triều đình và cân bằng thế lực lục bộ.',
    },
    {
      id: 'off_grand_commandant',
      name: 'Mộ Dung Thiết',
      age: 44,
      gender: 'Nam',
      portrait: ASSETS.ministerMartial,
      department: 'Thái úy',
      rankLabel: 'Chính Nhất Phẩm',
      rankLevel: 1,
      salary: 4000,
      politics: 58,
      military: 91,
      intelligence: 72,
      loyalty: 78,
      corruption: 18,
      clanName: 'Mộ Dung Thị',
      faction: 'Huân Quý',
      traits: ['Trung thành', 'Tàn nhẫn'],
      goal: 'Củng cố binh lực biên ải và tăng ngân sách quân bị.',
    },
    {
      id: 'off_personnel',
      name: 'Thẩm Thanh Hà',
      age: 39,
      gender: 'Nữ',
      portrait: ASSETS.ministerScholar,
      department: 'Lại bộ',
      rankLabel: 'Chính Nhị Phẩm',
      rankLevel: 2,
      salary: 3100,
      politics: 84,
      military: 35,
      intelligence: 88,
      loyalty: 85,
      corruption: 8,
      clanName: 'Thẩm Thị Giang Nam',
      faction: 'Hàn Lâm',
      traits: ['Thông minh', 'Nhân từ'],
      goal: 'Đề bạt nhân tài hàn môn qua kỳ khoa cử sắp tới.',
    },
    {
      id: 'off_revenue',
      name: 'Lục Vô Khuyết',
      age: 48,
      gender: 'Nam',
      portrait: ASSETS.ministerCivil,
      department: 'Hộ bộ',
      rankLabel: 'Chính Nhị Phẩm',
      rankLevel: 2,
      salary: 3200,
      politics: 79,
      military: 30,
      intelligence: 81,
      loyalty: 61,
      corruption: 54,
      clanName: 'Lục Thị Quan Trung',
      faction: 'Nội Các',
      traits: ['Tham lam', 'Thông minh'],
      goal: 'Nắm quyền điều phối ngân khố và mở rộng đặc quyền thương hội gia tộc.',
    },
    {
      id: 'off_rites',
      name: 'Thôi Minh Viễn',
      age: 52,
      gender: 'Nam',
      portrait: ASSETS.ministerElder,
      department: 'Lễ bộ',
      rankLabel: 'Chính Nhị Phẩm',
      rankLevel: 2,
      salary: 2900,
      politics: 76,
      military: 28,
      intelligence: 80,
      loyalty: 75,
      corruption: 22,
      clanName: 'Thanh Hà Thôi Thị',
      faction: 'Thanh Lưu',
      traits: ['Bảo thủ', 'Trung thành'],
      goal: 'Khôi phục cổ lễ đại triều và mở rộng Quốc Tử Giám.',
    },
    {
      id: 'off_war',
      name: 'Bùi Chấn Vũ',
      age: 37,
      gender: 'Nam',
      portrait: ASSETS.ministerMartial,
      department: 'Binh bộ',
      rankLabel: 'Chính Nhị Phẩm',
      rankLevel: 2,
      salary: 3150,
      politics: 62,
      military: 85,
      intelligence: 70,
      loyalty: 74,
      corruption: 29,
      clanName: 'Hà Đông Bùi Thị',
      faction: 'Huân Quý',
      traits: ['Tham vọng', 'Thông minh'],
      goal: 'Lập công biên thùy để tiến vào hàng ngũ trụ quốc đại tướng.',
    },
    {
      id: 'off_justice',
      name: 'Vũ Văn Trực',
      age: 43,
      gender: 'Nam',
      portrait: ASSETS.ministerCivil,
      department: 'Hình bộ',
      rankLabel: 'Chính Nhị Phẩm',
      rankLevel: 2,
      salary: 3000,
      politics: 82,
      military: 54,
      intelligence: 83,
      loyalty: 86,
      corruption: 6,
      clanName: 'Vũ Văn Thị',
      faction: 'Thanh Lưu',
      traits: ['Đa nghi', 'Trung thành'],
      goal: 'Thanh trừng quan tham và giữ nghiêm pháp độ triều đình.',
    },
    {
      id: 'off_works',
      name: 'Tống Hạc Niên',
      age: 46,
      gender: 'Nam',
      portrait: ASSETS.ministerScholar,
      department: 'Công bộ',
      rankLabel: 'Chính Nhị Phẩm',
      rankLevel: 2,
      salary: 2850,
      politics: 74,
      military: 42,
      intelligence: 79,
      loyalty: 67,
      corruption: 41,
      clanName: 'Tống Thị Lạc Dương',
      faction: 'Nội Các',
      traits: ['Tham vọng', 'Tham lam'],
      goal: 'Trúng thầu tu bổ Hoàng Hà và mở rộng ảnh hưởng trong giới công tượng.',
    },
  ];

  return templates.map((t, index) => {
    const defaultMarital: MaritalStatus = t.age >= 42 ? 'Đã thành thân' : index % 2 === 0 ? 'Đã thành thân' : 'Độc thân';
    const defaultSpouseClan =
      defaultMarital === 'Đã thành thân'
        ? ['Thanh Hà Thôi Thị', 'Hà Đông Bùi Thị', 'Cô Tô Thẩm Thị', 'Hoằng Nông Dương Thị'][index % 4]
        : undefined;
    const defaultOffspring: OfficialOffspring[] =
      t.age >= 46
        ? [
            {
              id: `kid_${t.id}_1`,
              name: `${t.name.split(' ')[0]} Tử Khiêm`,
              gender: 'Nam',
              age: t.age - 29,
              birthMonth: ((index + 4) % 12) + 1,
              talent: 72 + Math.floor(rng() * 18),
              graduated: false,
            },
          ]
        : [];

    return {
      ...t,
      birthMonth: ((index * 2 + Math.floor(rng() * 3)) % 12) + 1,
      corruptionKnown: false,
      prestige: 65 + Math.floor(rng() * 20),
      health: 82 + Math.floor(rng() * 14),
      lifeStage: t.age >= 55 ? 'Lão niên' : 'Tại chức',
      isAlive: true,
      isDismissed: false,
      maritalStatus: defaultMarital,
      spouseClan: defaultSpouseClan,
      offspring: defaultOffspring,
    };
  });
}

export function buildInitialCandidatePool(): Official[] {
  return [
    {
      id: 'cand_1',
      name: 'Trương Cư Chính',
      age: 34,
      birthMonth: 5,
      gender: 'Nam',
      portrait: ASSETS.ministerCivil,
      department: 'Hộ bộ',
      rankLabel: 'Chính Tứ Phẩm',
      rankLevel: 4,
      salary: 2100,
      politics: 87,
      military: 45,
      intelligence: 90,
      loyalty: 84,
      corruption: 9,
      corruptionKnown: true,
      prestige: 62,
      health: 95,
      clanName: 'Giang Lăng Trương Thị',
      faction: 'Hàn Lâm',
      traits: ['Thông minh', 'Trung thành'],
      goal: 'Cải cách thuế điền thổ và tinh giản bộ máy quan lại.',
      lifeStage: 'Tại chức',
      isAlive: true,
      isDismissed: false,
    },
    {
      id: 'cand_2',
      name: 'Nhạc Vân Tiêu',
      age: 31,
      birthMonth: 9,
      gender: 'Nam',
      portrait: ASSETS.ministerMartial,
      department: 'Binh bộ',
      rankLabel: 'Tòng Tam Phẩm',
      rankLevel: 3,
      salary: 2300,
      politics: 64,
      military: 89,
      intelligence: 76,
      loyalty: 90,
      corruption: 5,
      corruptionKnown: true,
      prestige: 66,
      health: 96,
      clanName: 'Tương Châu Nhạc Thị',
      faction: 'Huân Quý',
      traits: ['Trung thành', 'Nhân từ'],
      goal: 'Huấn luyện kỵ binh tinh nhuệ bảo vệ biên cương.',
      lifeStage: 'Tại chức',
      isAlive: true,
      isDismissed: false,
    },
    {
      id: 'cand_3',
      name: 'Liễu Như Yên',
      age: 29,
      birthMonth: 2,
      gender: 'Nữ',
      portrait: ASSETS.ministerScholar,
      department: 'Lễ bộ',
      rankLabel: 'Chính Ngũ Phẩm',
      rankLevel: 5,
      salary: 1850,
      politics: 81,
      military: 32,
      intelligence: 86,
      loyalty: 82,
      corruption: 11,
      corruptionKnown: true,
      prestige: 55,
      health: 94,
      clanName: 'Cô Tô Liễu Thị',
      faction: 'Thanh Lưu',
      traits: ['Thông minh', 'Trung thành'],
      goal: 'Chấn hưng Quốc Tử Giám và chỉnh đốn văn phong khoa cử.',
      lifeStage: 'Tại chức',
      isAlive: true,
      isDismissed: false,
    },
  ];
}

export function buildInitialHarem(emperorGender: 'Nam' | 'Nữ'): Consort[] {
  if (emperorGender === 'Nữ') {
    return [
      {
        id: 'con_1',
        name: 'Trưởng Tôn Vô Cực',
        age: 23,
        birthMonth: 4,
        portrait: ASSETS.emperorMale,
        rankLabel: 'Hoàng hậu',
        rankLevel: 1,
        clanName: 'Trưởng Tôn Thị',
        familyPower: 74,
        charm: 86,
        virtue: 88,
        favor: 72,
        traits: ['Hiền thục', 'Mưu lược'],
        pregnancyMonths: 0,
        childrenCount: 1,
        isInColdPalace: false,
        isAlive: true,
      },
      {
        id: 'con_2',
        name: 'Tiêu Cảnh Hành',
        age: 20,
        birthMonth: 8,
        portrait: ASSETS.ministerScholar,
        rankLabel: 'Quý phi',
        rankLevel: 3,
        clanName: 'Lan Lăng Tiêu Thị',
        familyPower: 66,
        charm: 90,
        virtue: 74,
        favor: 64,
        traits: ['Tài hoa', 'Cao ngạo'],
        pregnancyMonths: 0,
        childrenCount: 0,
        isInColdPalace: false,
        isAlive: true,
      },
    ];
  }

  return [
    {
      id: 'con_1',
      name: 'Trưởng Tôn Vô Cấu',
      age: 21,
      birthMonth: 4,
      portrait: ASSETS.emperorFemale,
      rankLabel: 'Hoàng hậu',
      rankLevel: 1,
      clanName: 'Trưởng Tôn Thị',
      familyPower: 76,
      charm: 88,
      virtue: 92,
      favor: 75,
      traits: ['Hiền thục', 'Mưu lược'],
      pregnancyMonths: 0,
      childrenCount: 1,
      isInColdPalace: false,
      isAlive: true,
    },
    {
      id: 'con_2',
      name: 'Tiêu Mị Nương',
      age: 19,
      birthMonth: 8,
      portrait: ASSETS.ministerScholar,
      rankLabel: 'Quý phi',
      rankLevel: 3,
      clanName: 'Lan Lăng Tiêu Thị',
      familyPower: 68,
      charm: 93,
      virtue: 72,
      favor: 66,
      traits: ['Tài hoa', 'Cao ngạo'],
      pregnancyMonths: 0,
      childrenCount: 0,
      isInColdPalace: false,
      isAlive: true,
    },
    {
      id: 'con_3',
      name: 'Tô Uyển Nhi',
      age: 18,
      birthMonth: 11,
      portrait: ASSETS.emperorFemale,
      rankLabel: 'Tần',
      rankLevel: 5,
      clanName: 'Cô Tô Tô Thị',
      familyPower: 42,
      charm: 85,
      virtue: 86,
      favor: 58,
      traits: ['Dịu dàng', 'Hiền thục'],
      pregnancyMonths: 0,
      childrenCount: 0,
      isInColdPalace: false,
      isAlive: true,
    },
  ];
}

export function buildInitialChildren(dynastyName: string): RoyalChild[] {
  return [
    {
      id: 'child_1',
      name: `${dynastyName.startsWith('Đại ') ? 'Triệu' : 'Lý'} Thừa Càn`,
      gender: 'Nam',
      age: 4,
      birthMonth: 6,
      portrait: ASSETS.emperorMale,
      title: 'Hoàng tử',
      motherId: 'con_1',
      motherName: 'Trưởng Tôn Vô Cấu',
      motherClan: 'Trưởng Tôn Thị',
      talent: 82,
      politics: 28,
      military: 24,
      intelligence: 34,
      ambition: 45,
      successionSupport: 58,
      isAlive: true,
    },
  ];
}

export const NATIONAL_PROJECTS_META: Array<{
  id: NationalProjectId;
  name: string;
  maxLevel: number;
  baseCost: number;
  effectSummary: string;
}> = [
  {
    id: 'IRRIGATION',
    name: 'Thủy Lợi & Đê Điều Hoàng Hà',
    maxLevel: 3,
    baseCost: 60000,
    effectSummary: 'Mỗi cấp tăng sản lượng lương thực tháng +12% và giảm nguy cơ lũ lụt.',
  },
  {
    id: 'GRANARY',
    name: 'Hệ Thống Thường Bình Thương',
    maxLevel: 3,
    baseCost: 50000,
    effectSummary:
      'Tăng sức chứa kho lương thêm 150.000 thạch mỗi cấp (nền 450.000), hạn chế hao hụt ẩm mốc và ổn định giá Chợ Lương.',
  },
  {
    id: 'TRADE_ROADS',
    name: 'Quan Đạo Thông Thương Bốn Phương',
    maxLevel: 3,
    baseCost: 70000,
    effectSummary: 'Mỗi cấp tăng thuế thương nghiệp toàn quốc +10% và thúc đẩy giao thương.',
  },
  {
    id: 'ACADEMY',
    name: 'Mở Rộng Quốc Tử Giám',
    maxLevel: 3,
    baseCost: 55000,
    effectSummary: 'Nâng cao uy vọng triều đình và giảm tham nhũng quan lại theo thời gian.',
  },
];

export function buildInitialProjects(): Record<NationalProjectId, number> {
  return {
    IRRIGATION: 0,
    GRANARY: 0,
    TRADE_ROADS: 0,
    ACADEMY: 0,
  };
}

export function buildInitialProvinces(): Province[] {
  return [
    {
      id: 'prov_changan',
      name: 'Kinh Triệu · Trường An',
      region: 'Quan Trung',
      specialty: 'Kinh đô văn vật & thủ công nghiệp',
      mapX: 46,
      mapY: 42,
      population: 2250000,
      agriculture: 66,
      commerce: 82,
      defense: 84,
      stability: 86,
      garrison: 22000,
      disaster: 'Bình an',
    },
    {
      id: 'prov_luoyang',
      name: 'Hà Nam · Lạc Dương',
      region: 'Trung Nguyên',
      specialty: 'Lúa mì châu thổ & giao lộ thiên hạ',
      mapX: 60,
      mapY: 44,
      population: 2100000,
      agriculture: 74,
      commerce: 72,
      defense: 70,
      stability: 78,
      garrison: 14000,
      disaster: 'Bình an',
    },
    {
      id: 'prov_suzhou',
      name: 'Giang Nam · Tô Châu',
      region: 'Đông Nam',
      specialty: 'Tơ lụa, trà, lúa gạo & thủy vận',
      mapX: 77,
      mapY: 58,
      population: 2650000,
      agriculture: 84,
      commerce: 86,
      defense: 60,
      stability: 82,
      garrison: 10000,
      disaster: 'Bình an',
    },
    {
      id: 'prov_yanzhou',
      name: 'U Châu · Phạm Dương',
      region: 'Biên Ải Bắc',
      specialty: 'Chiến mã, thiết khí & trọng trấn phòng thủ',
      mapX: 72,
      mapY: 24,
      population: 1250000,
      agriculture: 48,
      commerce: 46,
      defense: 78,
      stability: 68,
      garrison: 18000,
      disaster: 'Đạo tặc',
    },
    {
      id: 'prov_chengdu',
      name: 'Ích Châu · Thành Đô',
      region: 'Tây Nam',
      specialty: 'Thiên phủ chi quốc, gấm Thục & muối mỏ',
      mapX: 34,
      mapY: 62,
      population: 1750000,
      agriculture: 78,
      commerce: 60,
      defense: 74,
      stability: 79,
      garrison: 9000,
      disaster: 'Bình an',
    },
    {
      id: 'prov_guangzhou',
      name: 'Lĩnh Nam · Quảng Châu',
      region: 'Duyên Hải Nam',
      specialty: 'Hải cảng thông thương & hương liệu',
      mapX: 64,
      mapY: 81,
      population: 1350000,
      agriculture: 58,
      commerce: 76,
      defense: 56,
      stability: 73,
      garrison: 7000,
      disaster: 'Bình an',
    },
    {
      id: 'prov_dunhuang',
      name: 'Lũng Tây · Đôn Hoàng',
      region: 'Tây Vực',
      specialty: 'Con đường tơ lụa & biên thùy tây',
      mapX: 20,
      mapY: 32,
      population: 1050000,
      agriculture: 38,
      commerce: 68,
      defense: 69,
      stability: 66,
      garrison: 5000,
      disaster: 'Hạn hán',
    },
  ];
}

export function computeCorpsCombatPower(corps: MilitaryCorps): number {
  if (corps.troops <= 0) return 0;
  const upgradeBonus =
    (corps.trainingLevel - 1) * 0.08 +
    (corps.weaponLevel - 1) * 0.14 +
    (corps.armorLevel - 1) * 0.12 +
    (corps.horseLevel - 1) * 0.1;
  const roleBonus = corps.role === 'JINYIWEI' ? 0.25 : corps.role === 'CAPITAL_GUARD' ? 0.08 : 0;
  const martialBonus = corps.commanderMartial / 240;
  const moraleFactor = 0.65 + (corps.morale / 100) * 0.45;
  const mutinyPenalty = corps.isMutinous ? 0.45 : 1;
  return Math.round(
    corps.troops * (1 + upgradeBonus + roleBonus + martialBonus) * moraleFactor * mutinyPenalty
  );
}

export function buildInitialMilitary(targetTotalTroops = 85000): MilitaryState {
  const baseCorps: MilitaryCorps[] = [
    {
      id: 'corps_capital',
      name: 'Ngự Lâm Quân Đế Đô',
      role: 'CAPITAL_GUARD',
      garrisonLabel: 'Kinh Thành · Hoàng Thành',
      troops: 22000,
      morale: 82,
      trainingLevel: 4,
      weaponLevel: 2,
      armorLevel: 2,
      horseLevel: 2,
      commanderId: 'gen_ho_ve_1',
      commanderName: 'Trần Khắc Chung',
      commanderMartial: 84,
      commanderLoyalty: 88,
      monthlySilverPer1k: 460,
      monthlyGrainPer1k: 190,
      isMutinous: false,
    },
    {
      id: 'corps_jinyiwei',
      name: 'Quân Cẩm Y Vệ',
      role: 'JINYIWEI',
      garrisonLabel: 'Nội Đình · Ngự Tiền',
      troops: 8000,
      morale: 94,
      trainingLevel: 6,
      weaponLevel: 3,
      armorLevel: 3,
      horseLevel: 3,
      commanderId: 'gen_cym_1',
      commanderName: 'Thẩm Luyện (Ngự Tiền Chỉ Huy)',
      commanderMartial: 89,
      commanderLoyalty: 100,
      monthlySilverPer1k: 720,
      monthlyGrainPer1k: 240,
      isMutinous: false,
    },
    {
      id: 'corps_north',
      name: 'Bắc Cương Thiết Quân',
      role: 'FIELD_ARMY',
      garrisonLabel: 'Biên Ải · Yến Châu',
      troops: 24000,
      morale: 78,
      trainingLevel: 4,
      weaponLevel: 2,
      armorLevel: 2,
      horseLevel: 3,
      commanderId: 'gen_field_1',
      commanderName: 'Mộ Dung Thiết',
      commanderMartial: 90,
      commanderLoyalty: 78,
      monthlySilverPer1k: 420,
      monthlyGrainPer1k: 180,
      isMutinous: false,
    },
    {
      id: 'corps_west',
      name: 'Tây Vực Trấn Quân',
      role: 'FIELD_ARMY',
      garrisonLabel: 'Tây Vực · Đôn Hoàng',
      troops: 17000,
      morale: 74,
      trainingLevel: 3,
      weaponLevel: 2,
      armorLevel: 1,
      horseLevel: 2,
      commanderId: 'gen_field_2',
      commanderName: 'Lý Quảng Lợi',
      commanderMartial: 83,
      commanderLoyalty: 72,
      monthlySilverPer1k: 400,
      monthlyGrainPer1k: 175,
      isMutinous: false,
    },
    {
      id: 'corps_south',
      name: 'Nam Hải Thủy Trại',
      role: 'FIELD_ARMY',
      garrisonLabel: 'Duyên Hải · Quảng Châu',
      troops: 14000,
      morale: 76,
      trainingLevel: 3,
      weaponLevel: 2,
      armorLevel: 2,
      horseLevel: 1,
      commanderId: 'gen_field_3',
      commanderName: 'Trịnh Thành Long',
      commanderMartial: 81,
      commanderLoyalty: 75,
      monthlySilverPer1k: 390,
      monthlyGrainPer1k: 170,
      isMutinous: false,
    },
  ];

  const baseSum = 85000;
  let corps = baseCorps;
  if (targetTotalTroops > 0 && targetTotalTroops !== baseSum) {
    const ratio = targetTotalTroops / baseSum;
    corps = baseCorps.map((c) => ({
      ...c,
      troops: Math.max(2000, Math.round(c.troops * ratio)),
    }));
    const actualSum = corps.reduce((s, c) => s + c.troops, 0);
    const diff = targetTotalTroops - actualSum;
    corps[2] = { ...corps[2], troops: Math.max(2000, corps[2].troops + diff) };
  }

  const generalsPool: MilitaryGeneral[] = [
    {
      id: 'gen_ho_ve_1',
      name: 'Trần Khắc Chung',
      age: 38,
      martial: 84,
      command: 82,
      loyalty: 88,
      title: 'Hộ Vệ Kinh Sư',
      assignedCorpsId: 'corps_capital',
    },
    {
      id: 'gen_field_1',
      name: 'Mộ Dung Thiết',
      age: 42,
      martial: 90,
      command: 88,
      loyalty: 78,
      title: 'Bắc Cương Đại Tướng Quân',
      assignedCorpsId: 'corps_north',
    },
    {
      id: 'gen_field_2',
      name: 'Lý Quảng Lợi',
      age: 36,
      martial: 83,
      command: 79,
      loyalty: 72,
      title: 'Tây Vực Đại Tướng Quân',
      assignedCorpsId: 'corps_west',
    },
    {
      id: 'gen_field_3',
      name: 'Trịnh Thành Long',
      age: 34,
      martial: 81,
      command: 80,
      loyalty: 75,
      title: 'Thủy Sư Đô Đốc',
      assignedCorpsId: 'corps_south',
    },
    {
      id: 'gen_res_1',
      name: 'Bùi Đắc Tuyên',
      age: 29,
      martial: 86,
      command: 84,
      loyalty: 84,
      title: 'Võ Trạng Nguyên Dự Bị',
    },
    {
      id: 'gen_res_2',
      name: 'Tiêu Anh Tuấn',
      age: 27,
      martial: 80,
      command: 78,
      loyalty: 86,
      title: 'Phó Tướng Diễn Võ Trường',
    },
  ];

  return {
    morale: 79,
    training: 40,
    commanderId: 'off_grand_commandant',
    commanderName: 'Mộ Dung Thiết',
    corps,
    generalsPool,
  };
}

export function hydrateMilitaryState(
  raw: Partial<MilitaryState> | undefined,
  targetTotalTroops = 85000
): MilitaryState {
  const defaults = buildInitialMilitary(targetTotalTroops);
  if (!raw || !Array.isArray(raw.corps) || raw.corps.length === 0) {
    return {
      ...defaults,
      morale: typeof raw?.morale === 'number' ? raw.morale : defaults.morale,
      training: typeof raw?.training === 'number' ? raw.training : defaults.training,
      commanderId: raw?.commanderId ?? defaults.commanderId,
      commanderName: raw?.commanderName ?? defaults.commanderName,
    };
  }

  const normalizedCorps: MilitaryCorps[] = raw.corps.map((c) => {
    const isJinyiwei = c.role === 'JINYIWEI';
    return {
      ...c,
      troops: Math.max(0, Math.round(c.troops ?? 0)),
      morale: Math.max(0, Math.min(100, Math.round(c.morale ?? 75))),
      trainingLevel: Math.max(1, Math.min(10, Math.round(c.trainingLevel ?? 3))),
      weaponLevel: Math.max(1, Math.min(5, Math.round(c.weaponLevel ?? 1))),
      armorLevel: Math.max(1, Math.min(5, Math.round(c.armorLevel ?? 1))),
      horseLevel: Math.max(1, Math.min(5, Math.round(c.horseLevel ?? 1))),
      commanderLoyalty: isJinyiwei
        ? 100
        : Math.max(0, Math.min(100, Math.round(c.commanderLoyalty ?? 75))),
      isMutinous: isJinyiwei ? false : Boolean(c.isMutinous),
    };
  });

  const generalsPool =
    Array.isArray(raw.generalsPool) && raw.generalsPool.length > 0
      ? raw.generalsPool
      : defaults.generalsPool;

  return {
    morale: raw.morale ?? defaults.morale,
    training: raw.training ?? defaults.training,
    commanderId: raw.commanderId ?? defaults.commanderId,
    commanderName: raw.commanderName ?? defaults.commanderName,
    corps: normalizedCorps,
    generalsPool,
  };
}

export function buildInitialForeignPowers(): ForeignPower[] {
  return [
    {
      id: 'fp_beidi',
      name: 'Bắc Địch Thiết Kỵ',
      leaderName: 'Khả Hãn A Sử Na',
      regionLabel: 'Thảo Nguyên Bắc Cương',
      linkedProvinceId: 'prov_yanzhou',
      relation: -48,
      stance: 'Căng thẳng',
      troops: 46000,
      wallDefense: 75,
      truceMonthsLeft: 0,
      lootSilver: 95000,
      tributeMonthsLeft: 0,
      tributePerMonth: 0,
    },
    {
      id: 'fp_xikang',
      name: 'Tây Khương Bộ Lạc',
      leaderName: 'Tán Phổ Thổ Phồn',
      regionLabel: 'Cao Nguyên Tây Vực',
      linkedProvinceId: 'prov_dunhuang',
      relation: -22,
      stance: 'Hòa hiếu',
      troops: 32000,
      wallDefense: 68,
      truceMonthsLeft: 0,
      lootSilver: 70000,
      tributeMonthsLeft: 0,
      tributePerMonth: 0,
    },
    {
      id: 'fp_nanzhao',
      name: 'Nam Chiếu Sơn Trại',
      leaderName: 'Mông Xá Vương',
      regionLabel: 'Rừng Núi Tây Nam',
      linkedProvinceId: 'prov_chengdu',
      relation: 8,
      stance: 'Hòa hiếu',
      troops: 26000,
      wallDefense: 62,
      truceMonthsLeft: 0,
      lootSilver: 60000,
      tributeMonthsLeft: 0,
      tributePerMonth: 0,
    },
    {
      id: 'fp_haikou',
      name: 'Đông Hải Hải Tặc',
      leaderName: 'Thuyền Trưởng Lôi Công',
      regionLabel: 'Duyên Hải Đông Nam',
      linkedProvinceId: 'prov_guangzhou',
      relation: -35,
      stance: 'Căng thẳng',
      troops: 21000,
      wallDefense: 54,
      truceMonthsLeft: 0,
      lootSilver: 85000,
      tributeMonthsLeft: 0,
      tributePerMonth: 0,
    },
  ];
}

/** Giá lương cơ sở theo mùa: Thu hoạch rẻ, giáp hạt đắt. */
export function getSeasonalGrainFactor(month: number): number {
  // 1..12
  if (month >= 9 && month <= 10) return 0.78; // chính vụ thu hoạch
  if (month === 11) return 0.86;
  if (month === 12 || month === 1) return 1.02;
  if (month >= 2 && month <= 4) return 1.18; // giáp hạt
  if (month >= 5 && month <= 7) return 1.08;
  return 0.94;
}

export const GRAIN_BASE_PRICE = 22;

export function buildInitialGrainMarket(month = 1): GrainMarketState {
  const price = Math.round(GRAIN_BASE_PRICE * getSeasonalGrainFactor(month));
  return {
    pricePerThach: price,
    lastMonthPrice: price,
    tradesThisMonth: 0,
    totalBought: 0,
    totalSold: 0,
    priceHistory: [price],
    pricePressure: 0,
  };
}

export function buildInitialEventChains(): DynamicEventChain[] {
  return [
    {
      chainId: 'chain_border_ghost',
      title: 'Bóng Ma Thiết Kỵ Bắc Cương',
      category: 'BIÊN CƯƠNG',
      currentStage: 0,
      totalStages: 3,
      status: 'Đang diễn tiến',
      chosenBranchKey: 'INIT',
      lastTriggeredMonth: 0,
    },
    {
      chainId: 'chain_treasury_audit',
      title: 'Nghi Án Thất Thoát Ngân Khố',
      category: 'TRIỀU ĐÌNH',
      currentStage: 0,
      totalStages: 3,
      status: 'Đang diễn tiến',
      chosenBranchKey: 'INIT',
      lastTriggeredMonth: 0,
    },
    {
      chainId: 'chain_drought_omen',
      title: 'Đại Hạn Trung Nguyên & Lòng Dân',
      category: 'DÂN SINH',
      currentStage: 0,
      totalStages: 3,
      status: 'Đang diễn tiến',
      chosenBranchKey: 'INIT',
      lastTriggeredMonth: 0,
    },
  ];
}

export const DIFFICULTY_META: Record<
  DifficultyMode,
  {
    label: string;
    desc: string;
    treasuryStart: number;
    scoreMultiplier: number;
    disasterFactor: number;
    corruptionDrift: number;
  }
> = {
  'An Nhàn': {
    label: 'An Nhàn',
    desc: 'Ngân khố 1.050.000 lượng · Ít thiên tai & tham nhũng, phù hợp trải nghiệm cốt truyện.',
    treasuryStart: 1050000,
    scoreMultiplier: 0.9,
    disasterFactor: 0.65,
    corruptionDrift: 0,
  },
  'Thái Bình': {
    label: 'Thái Bình',
    desc: 'Ngân khố 850.000 lượng · Cân bằng chuẩn mực giữa nội trị, mật vụ và chiến tranh.',
    treasuryStart: 850000,
    scoreMultiplier: 1.0,
    disasterFactor: 1.0,
    corruptionDrift: 1,
  },
  'Loạn Thế': {
    label: 'Loạn Thế',
    desc: 'Ngân khố 650.000 lượng · Thiên tai dồn dập, quan tham manh động, điểm Niên hiệu x1.35.',
    treasuryStart: 650000,
    scoreMultiplier: 1.35,
    disasterFactor: 1.45,
    corruptionDrift: 2,
  },
};

export const NATIONAL_POLICIES_META: Array<{
  id: PolicyId;
  name: string;
  category: 'Kinh tế' | 'Triều chính' | 'Quân sự' | 'Dân sinh';
  upkeepMonthly: number;
  effectSummary: string;
}> = [
  {
    id: 'LIGHT_TAX_FARM',
    name: 'Khuyến Nông Miễn Tạp Thuế',
    category: 'Dân sinh',
    upkeepMonthly: 6000,
    effectSummary: 'Mỗi tháng Dân tâm +2, sản lượng lương thực +10% trên toàn quốc.',
  },
  {
    id: 'ANTI_CORRUPTION_AUDIT',
    name: 'Đốc Sát Thanh Liêm Triều Chính',
    category: 'Triều chính',
    upkeepMonthly: 8000,
    effectSummary: 'Tự động giảm tham nhũng quan viên (-2/tháng) và tăng Ổn định +1.',
  },
  {
    id: 'ELITE_DRILL',
    name: 'Thao Luyện Tinh Binh Thường Trực',
    category: 'Quân sự',
    upkeepMonthly: 10000,
    effectSummary: 'Huấn luyện & Sĩ khí quân đội tăng +2 mỗi tháng, tăng phòng thủ biên ải.',
  },
  {
    id: 'MARITIME_TRADE',
    name: 'Khai Hải Thông Thương Quốc Tế',
    category: 'Kinh tế',
    upkeepMonthly: 5000,
    effectSummary: 'Thuế thương nghiệp hàng tháng tăng thêm +18%, gia tăng giao thương.',
  },
  {
    id: 'MERIT_EXAM',
    name: 'Chiêu Hiền Bất Câu Môn Đệ',
    category: 'Triều chính',
    upkeepMonthly: 4500,
    effectSummary: 'Nâng Uy vọng triều đình và thu hút nhân tài phe Hàn Lâm mỗi quý.',
  },
  {
    id: 'IMPERIAL_CLINIC',
    name: 'Thái Y Viện Nghĩa Chẩn Bách Tính',
    category: 'Dân sinh',
    upkeepMonthly: 7000,
    effectSummary: 'Tốc độ tăng dân số +40%, hỗ trợ long thể Hoàng đế hồi phục +1/tháng.',
  },
];

export function buildInitialEspionage(): EspionageState {
  return {
    alertLevel: 72,
    investigatedOfficialIds: [],
    activeConspiracies: [
      {
        id: 'plot_initial_tax',
        officialId: 'off_revenue',
        officialName: 'Lục Vô Khuyết',
        department: 'Hộ bộ',
        faction: 'Nội Các',
        plotType: 'Biển thủ công quỹ',
        severity: 45,
        discovered: false,
        monthsRemaining: 4,
      },
    ],
    purgedCorruptCount: 0,
    foiledPlotsCount: 0,
  };
}

export function buildInitialDynastyGoals(): DynastyGoal[] {
  return [
    {
      id: 'goal_morale_stability',
      title: 'An Dân Khai Thịnh',
      description: 'Đưa Dân tâm đạt 85/100 và Ổn định đạt 85/100 cùng lúc.',
      targetLabel: 'Dân tâm ≥ 85 · Ổn định ≥ 85',
      rewardLabel: '+80.000 lượng · +6 Uy vọng',
      rewardTreasury: 80000,
      rewardPrestige: 6,
      rewardStability: 3,
      completed: false,
      claimed: false,
    },
    {
      id: 'goal_clean_court',
      title: 'Triều Đường Thanh Liêm',
      description: 'Điều tra hoặc thanh trừng quan tham để giữ tham nhũng trung bình dưới 18/100.',
      targetLabel: 'Tham nhũng TB < 18 · Ít nhất 1 vụ thanh trừng',
      rewardLabel: '+60.000 lượng · +8 Ổn định',
      rewardTreasury: 60000,
      rewardPrestige: 5,
      rewardStability: 8,
      completed: false,
      claimed: false,
    },
    {
      id: 'goal_subdue_border',
      title: 'Uy Chấn Tứ Phương',
      description: 'Bình định ít nhất 2 thế lực ngoại bang quy phục thiên triều.',
      targetLabel: 'Quy phục ≥ 2 thế lực ngoại bang',
      rewardLabel: '+120.000 lượng · +10 Uy vọng · +2 Tinh lực',
      rewardTreasury: 120000,
      rewardPrestige: 10,
      rewardStability: 5,
      rewardActionPoints: 2,
      completed: false,
      claimed: false,
    },
    {
      id: 'goal_grand_projects',
      title: 'Kỳ Tích Hưng Quốc',
      description: 'Nâng tổng cấp độ 4 đại công trình quốc gia đạt từ 6 cấp trở lên.',
      targetLabel: 'Tổng cấp công trình ≥ 6',
      rewardLabel: '+100.000 lượng · +8 Uy vọng',
      rewardTreasury: 100000,
      rewardPrestige: 8,
      rewardStability: 4,
      completed: false,
      claimed: false,
    },
    {
      id: 'goal_dynasty_heir',
      title: 'Giang Sơn Vững Bền',
      description: 'Hoàn tất sách lập Thái tử hoặc chuyển giao vương vị sang Đời thứ 2.',
      targetLabel: 'Đã lập Thái tử hoặc Đời ≥ 2',
      rewardLabel: '+70.000 lượng · +6 Ổn định · +6 Uy vọng',
      rewardTreasury: 70000,
      rewardPrestige: 6,
      rewardStability: 6,
      completed: false,
      claimed: false,
    },
    {
      id: 'goal_tribute_flow',
      title: 'Vạn Bang Lai Triều',
      description:
        'Xây dựng uy thế thiên triều đủ mạnh để chư hầu tiến cống đều đặn: nhận tổng cộng 500.000 lượng triều cống.',
      targetLabel: 'Tổng triều cống đã nhận ≥ 500.000 lượng',
      rewardLabel: '+150.000 lượng · +12 Uy vọng · +2 Tinh lực',
      rewardTreasury: 150000,
      rewardPrestige: 12,
      rewardStability: 5,
      rewardActionPoints: 2,
      completed: false,
      claimed: false,
    },
    {
      id: 'goal_grain_mastery',
      title: 'Thương Cốc Tế Dân',
      description:
        'Làm chủ Chợ Lương: thực hiện 12 phiên giao dịch lương thực để bình ổn giá và tích trữ quốc khố.',
      targetLabel: 'Đã giao dịch ≥ 12 lệnh tại Chợ Lương',
      rewardLabel: '+90.000 lượng · +5 Ổn định · +6 Uy vọng',
      rewardTreasury: 90000,
      rewardPrestige: 6,
      rewardStability: 5,
      completed: false,
      claimed: false,
    },
  ];
}

export function buildInitialReignStats(): ReignStats {
  return {
    cultivationCount: 0,
    campaignsWon: 0,
    corruptPurged: 0,
    plotsFoiled: 0,
    goalsClaimed: 0,
    memorialsResolved: 0,
    tributeReceived: 0,
    grainTrades: 0,
  };
}

export function buildMonthOneMemorials(eraName: string): Memorial[] {
  return [
    {
      id: 'mem_m1_revenue',
      department: 'Hộ bộ',
      authorId: 'off_revenue',
      title: `Sớ điều chỉnh thuế vụ đầu niên hiệu ${eraName}`,
      summary:
        'Tân triều vừa lập, ngân khố cần sung túc để chi cho bổng lộc và phòng thủ, song dân chúng miền Trung Nguyên mới qua chiến loạn vẫn mong được khoan sức.',
      urgency: 'Khẩn',
      monthCreated: 1,
      status: 'PENDING',
      options: [
        {
          id: 'opt_tax_light',
          label: 'Giảm thuế đầu xuân an dân',
          stance: 'MODIFY',
          description: 'Hạ thuế suất xuống 12%, trích 40.000 lượng khuyến nông để thu phục lòng dân.',
          effect: {
            apCost: 1,
            treasuryDelta: -40000,
            moraleDelta: 8,
            stabilityDelta: 4,
            agricultureDelta: 4,
            commerceDelta: 2,
            militaryDelta: 0,
            foodDelta: 12000,
            prestigeDelta: 5,
            officialLoyaltyDelta: 2,
            officialCorruptionDelta: -2,
            chronicleNote: 'Hạ chỉ giảm thuế đầu xuân, khoan sức dân miền Trung Nguyên.',
          },
        },
        {
          id: 'opt_tax_standard',
          label: 'Thu thuế định mức, chấn chỉnh sổ sách',
          stance: 'APPROVE',
          description: 'Giữ mức thuế hiện hành và kiểm tra hộ tịch nhằm hạn chế thất thoát.',
          effect: {
            apCost: 1,
            treasuryDelta: 25000,
            moraleDelta: -2,
            stabilityDelta: 2,
            agricultureDelta: 1,
            commerceDelta: 2,
            militaryDelta: 0,
            foodDelta: 0,
            prestigeDelta: 2,
            officialLoyaltyDelta: -1,
            officialCorruptionDelta: -4,
            chronicleNote: 'Chuẩn y định mức thuế vụ và siết chặt sổ điền thổ.',
          },
        },
        {
          id: 'opt_tax_heavy',
          label: 'Tăng thu bổ sung quốc khố',
          stance: 'REJECT',
          description: 'Tăng phụ thu thương nghiệp 80.000 lượng vào nội khố ngay lập tức.',
          effect: {
            apCost: 1,
            treasuryDelta: 80000,
            moraleDelta: -9,
            stabilityDelta: -4,
            agricultureDelta: 0,
            commerceDelta: -3,
            militaryDelta: 0,
            foodDelta: 0,
            prestigeDelta: -3,
            officialLoyaltyDelta: 4,
            officialCorruptionDelta: 5,
            chronicleNote: 'Thu phụ thu thương nghiệp bổ sung ngân khố tân triều.',
          },
        },
      ],
    },
    {
      id: 'mem_m1_works',
      department: 'Công bộ',
      authorId: 'off_works',
      title: 'Tấu xin tu bổ đê điều hạ lưu Hoàng Hà',
      summary:
        'Mùa xuân băng tuyết tan nhanh, một số đoạn đê cũ ở Hà Nam có dấu hiệu sụt lún. Công bộ xin xuất ngân khố tu sửa trước mùa lũ hạ.',
      urgency: 'Khẩn',
      monthCreated: 1,
      status: 'PENDING',
      options: [
        {
          id: 'opt_works_full',
          label: 'Xuất 60.000 lượng gia cố toàn tuyến',
          stance: 'APPROVE',
          description: 'Phòng chống lũ triệt để, bảo vệ mùa màng và tăng cường ổn định nông thôn.',
          effect: {
            apCost: 1,
            treasuryDelta: -60000,
            moraleDelta: 6,
            stabilityDelta: 5,
            agricultureDelta: 6,
            commerceDelta: 1,
            militaryDelta: 0,
            foodDelta: 8000,
            prestigeDelta: 4,
            officialLoyaltyDelta: 4,
            officialCorruptionDelta: 2,
            chronicleNote: 'Xuất 60.000 lượng bạc cho Công bộ gia cố đê Hoàng Hà.',
          },
        },
        {
          id: 'opt_works_audit',
          label: 'Cấp 35.000 lượng kèm Ngự sử giám sát',
          stance: 'MODIFY',
          description: 'Tiết kiệm ngân sách và ngăn chặn thất thoát công quỹ từ đầu.',
          effect: {
            apCost: 1,
            treasuryDelta: -35000,
            moraleDelta: 4,
            stabilityDelta: 4,
            agricultureDelta: 4,
            commerceDelta: 0,
            militaryDelta: 0,
            foodDelta: 4000,
            prestigeDelta: 5,
            officialLoyaltyDelta: -3,
            officialCorruptionDelta: -6,
            chronicleNote: 'Phái Ngự sử giám sát tu sửa đê điều, ngừa tệ tham ô.',
          },
        },
        {
          id: 'opt_works_delay',
          label: 'Hoãn thi công, giữ bạc trong kho',
          stance: 'REJECT',
          description: 'Không tốn tiền và tinh lực tháng này, nhưng rủi ro thiên tai mùa hạ tăng lên.',
          effect: {
            apCost: 0,
            treasuryDelta: 0,
            moraleDelta: -4,
            stabilityDelta: -3,
            agricultureDelta: -3,
            commerceDelta: 0,
            militaryDelta: 0,
            foodDelta: 0,
            prestigeDelta: -2,
            officialLoyaltyDelta: -2,
            officialCorruptionDelta: 0,
            chronicleNote: 'Hoãn đề án tu bổ đê Hoàng Hà để dồn ngân khố.',
          },
        },
      ],
    },
    {
      id: 'mem_m1_military',
      department: 'Binh bộ',
      authorId: 'off_war',
      title: 'Thỉnh chỉ chỉnh đốn cấm quân và đồn điền biên ải',
      summary:
        'Binh bộ tâu trình tình trạng quân ngũ sau lễ đăng cơ cần được thao luyện lại kỷ luật, đồng thời mở đồn điền tự cấp lương thảo ở Bắc cương.',
      urgency: 'Thường',
      monthCreated: 1,
      status: 'PENDING',
      options: [
        {
          id: 'opt_mil_train',
          label: 'Cấp 45.000 lượng thao luyện tinh binh',
          stance: 'APPROVE',
          description: 'Nâng cao sức chiến đấu và uy vọng quân đội, tăng cường phòng thủ biên cương.',
          effect: {
            apCost: 1,
            treasuryDelta: -45000,
            moraleDelta: 1,
            stabilityDelta: 4,
            agricultureDelta: 0,
            commerceDelta: 0,
            militaryDelta: 4500,
            foodDelta: -3000,
            prestigeDelta: 6,
            officialLoyaltyDelta: 5,
            officialCorruptionDelta: 0,
            chronicleNote: 'Chỉnh đốn cấm quân, thưởng quân sĩ để chấn hưng võ bị.',
          },
        },
        {
          id: 'opt_mil_farm',
          label: 'Thực thi chính sách đồn điền tự túc',
          stance: 'MODIFY',
          description: 'Vừa giữ binh lực vừa gia tăng sản lượng lương thực vùng biên.',
          effect: {
            apCost: 1,
            treasuryDelta: -20000,
            moraleDelta: 3,
            stabilityDelta: 3,
            agricultureDelta: 3,
            commerceDelta: 0,
            militaryDelta: 1500,
            foodDelta: 15000,
            prestigeDelta: 3,
            officialLoyaltyDelta: 2,
            officialCorruptionDelta: -2,
            chronicleNote: 'Mở đồn điền tại Bắc cương, quân dân kết hợp sản xuất lương thảo.',
          },
        },
      ],
    },
  ];
}

export function createNewDynasty(config: DynastyCreationConfig): GameState {
  const seed = Date.now() & 0x7fffffff;
  const rng = mulberry32(seed);

  const dynastyName = config.dynastyName.trim() || 'Đại Thịnh';
  const eraName = config.eraName.trim() || 'Thái Bình';
  const emperorName = config.emperorName.trim() || (config.gender === 'Nam' ? 'Triệu Huyền Diệp' : 'Vũ Chiêu Ninh');

  const focusBonus =
    config.focus === 'Văn trị'
      ? { politics: 82, military: 58, intelligence: 84, charisma: 78 }
      : config.focus === 'Võ công'
      ? { politics: 65, military: 86, intelligence: 72, charisma: 76 }
      : { politics: 76, military: 74, intelligence: 78, charisma: 80 };

  const officials = buildInitialOfficials(rng);
  const memorials = buildMonthOneMemorials(eraName);

  const initialDate: GameDate = {
    year: 1,
    month: 1,
    day: 1,
    season: 'Xuân',
    eraName,
    totalMonthsElapsed: 0,
  };

  const difficulty: DifficultyMode = config.difficulty ?? 'Thái Bình';
  const diffMeta = DIFFICULTY_META[difficulty];

  return {
    version: 1,
    generation: 1,
    difficulty,
    seed,
    turnSequenceId: 1,
    lastProcessedMonthKey: '',
    date: initialDate,
    emperor: {
      id: 'emp_player',
      name: emperorName,
      dynastyName,
      title: config.gender === 'Nam' ? 'Hoàng thượng' : 'Nữ hoàng',
      gender: config.gender,
      portrait: config.gender === 'Nam' ? ASSETS.emperorMale : ASSETS.emperorFemale,
      age: 22,
      birthMonth: 3,
      birthDay: 15,
      lifespan: 68 + Math.floor(rng() * 12),
      health: 94,
      maxHealth: 100,
      ...focusBonus,
      prestige: 70,
      actionPoints: 6,
      maxActionPoints: 6,
      focus: config.focus,
      traits: config.focus === 'Văn trị' ? ['Thông minh', 'Nhân từ'] : config.focus === 'Võ công' ? ['Tham vọng', 'Tàn nhẫn'] : ['Thông minh', 'Trung thành'],
      isAlive: true,
    },
    officials,
    candidatePool: buildInitialCandidatePool(),
    harem: buildInitialHarem(config.gender),
    children: buildInitialChildren(dynastyName),
    provinces: buildInitialProvinces(),
    projects: buildInitialProjects(),
    military: buildInitialMilitary(),
    foreignPowers: buildInitialForeignPowers(),
    activeCampaign: null,
    eventChains: buildInitialEventChains(),
    pendingDynamicEvent: null,
    espionage: buildInitialEspionage(),
    grainMarket: buildInitialGrainMarket(initialDate.month),
    activePolicies: [],
    dynastyGoals: buildInitialDynastyGoals(),
    reignStats: buildInitialReignStats(),
    crownPrinceId: undefined,
    pendingSuccession: false,
    nation: {
      dynastyName,
      treasury: diffMeta.treasuryStart,
      taxRate: 15,
      population: 12400000,
      morale: difficulty === 'An Nhàn' ? 78 : difficulty === 'Loạn Thế' ? 66 : 72,
      foodStock: difficulty === 'An Nhàn' ? 480000 : difficulty === 'Loạn Thế' ? 350000 : 420000,
      agriculture: 64,
      commerce: 58,
      stability: difficulty === 'An Nhàn' ? 82 : difficulty === 'Loạn Thế' ? 70 : 78,
      militaryPower: 85000,
      defense: 68,
      nationalPrestige: 70,
    },
    memorials,
    chronicle: [
      {
        id: 'chr_init',
        dateLabel: `${eraName} năm 1 · Tháng 1`,
        category: 'TRIỀU CHÍNH',
        text: `${config.gender === 'Nam' ? 'Hoàng thượng' : 'Nữ hoàng'} ${emperorName} chính thức đăng cơ (Độ khó: ${difficulty}), lập quốc hiệu ${dynastyName}, đặt niên hiệu ${eraName}.`,
      },
    ],
    lastMonthReport: null,
    settings: {
      audioMuted: false,
      aiMemorialEnabled: true,
    },
  };
}
