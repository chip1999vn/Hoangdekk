export type GamePhase = 'TITLE_MENU' | 'CHARACTER_CREATION' | 'PLAYING' | 'GAME_OVER';

export type PalaceModal =
  | 'NONE'
  | 'COURT'
  | 'PROFILE'
  | 'OFFICIALS'
  | 'TREASURY'
  | 'HAREM'
  | 'CLAN'
  | 'MAP'
  | 'MILITARY'
  | 'EVENTS'
  | 'ESPIONAGE'
  | 'DIPLOMACY'
  | 'POLICIES'
  | 'SUCCESSION'
  | 'END_OF_MONTH'
  | 'CHRONICLE';

export type Season = 'Xuân' | 'Hạ' | 'Thu' | 'Đông';

export type Gender = 'Nam' | 'Nữ';

export type EmperorFocus = 'Văn trị' | 'Võ công' | 'Cân bằng';

export type Department =
  | 'Thừa tướng'
  | 'Thái úy'
  | 'Lại bộ'
  | 'Hộ bộ'
  | 'Lễ bộ'
  | 'Binh bộ'
  | 'Hình bộ'
  | 'Công bộ';

export type PoliticalFaction = 'Thanh Lưu' | 'Huân Quý' | 'Nội Các' | 'Hàn Lâm';

export type CharacterTrait =
  | 'Trung thành'
  | 'Tham vọng'
  | 'Tham lam'
  | 'Nhân từ'
  | 'Đa nghi'
  | 'Tàn nhẫn'
  | 'Thông minh'
  | 'Bảo thủ';

export type ConsortTrait = 'Hiền thục' | 'Dịu dàng' | 'Mưu lược' | 'Cao ngạo' | 'Đố kỵ' | 'Tài hoa';

export type HaremRankLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export type RoyalTitle = 'Hoàng tử' | 'Công chúa' | 'Quận vương' | 'Thân vương' | 'Thái tử';

export type LifeStage = 'Ấu thơ' | 'Học tập' | 'Trưởng thành' | 'Tại chức' | 'Lão niên';

export interface GameDate {
  year: number;
  month: number; // 1..12
  day: number; // 1..30
  season: Season;
  eraName: string;
  totalMonthsElapsed: number;
}

export interface EmperorProfile {
  id: string;
  name: string;
  dynastyName: string;
  title: string;
  gender: Gender;
  portrait: string;
  age: number;
  birthMonth: number;
  birthDay: number;
  lifespan: number;
  health: number; // 0..100
  maxHealth: number;
  politics: number;
  military: number;
  intelligence: number;
  charisma: number;
  prestige: number;
  actionPoints: number;
  maxActionPoints: number;
  focus: EmperorFocus;
  traits: CharacterTrait[];
  isAlive: boolean;
}

export type MaritalStatus = 'Độc thân' | 'Đã thành thân';

export interface OfficialOffspring {
  id: string;
  name: string;
  gender: Gender;
  age: number;
  birthMonth: number;
  talent: number;
  graduated: boolean;
}

export interface Official {
  id: string;
  name: string;
  age: number;
  birthMonth: number;
  gender: Gender;
  portrait: string;
  department: Department;
  rankLabel: string;
  rankLevel: number; // 1 (Nhất phẩm) .. 9 (Cửu phẩm)
  salary: number; // monthly silver
  politics: number;
  military: number;
  intelligence: number;
  loyalty: number; // 0..100
  corruption: number; // 0..100 (hidden until investigated or rumored)
  corruptionKnown: boolean;
  prestige: number;
  health: number;
  clanName: string;
  faction?: PoliticalFaction;
  traits: CharacterTrait[];
  goal: string;
  lifeStage: LifeStage;
  isAlive: boolean;
  isDismissed: boolean;
  maritalStatus?: MaritalStatus;
  spouseClan?: string;
  offspring?: OfficialOffspring[];
}

export interface Consort {
  id: string;
  name: string;
  age: number;
  birthMonth: number;
  portrait: string;
  rankLabel: string;
  rankLevel: HaremRankLevel; // 1 (Hoàng hậu) .. 8 (Đáp ứng)
  clanName: string;
  familyPower: number; // 0..100
  charm: number; // 0..100
  virtue: number; // 0..100
  favor: number; // 0..100
  traits: ConsortTrait[];
  pregnancyMonths: number; // 0 = not pregnant, 1..9
  childrenCount: number;
  isInColdPalace: boolean;
  isAlive: boolean;
}

export interface RoyalChild {
  id: string;
  name: string;
  gender: Gender;
  age: number;
  birthMonth: number;
  portrait: string;
  title: RoyalTitle;
  motherId: string;
  motherName: string;
  motherClan: string;
  talent: number; // 0..100
  politics: number;
  military: number;
  intelligence: number;
  ambition: number; // 0..100
  successionSupport: number; // 0..100
  isAlive: boolean;
  marriedToPowerId?: string;
  marriedToPowerName?: string;
}

export type ProvinceDisaster = 'Bình an' | 'Hạn hán' | 'Lũ lụt' | 'Đạo tặc' | 'Mất mùa';

export type NationalProjectId = 'IRRIGATION' | 'GRANARY' | 'TRADE_ROADS' | 'ACADEMY';

export interface Province {
  id: string;
  name: string;
  region: string;
  specialty: string;
  mapX: number;
  mapY: number;
  population: number;
  agriculture: number; // 0..100
  commerce: number; // 0..100
  defense: number; // 0..100
  stability: number; // 0..100
  garrison: number;
  governorId?: string;
  governorName?: string;
  disaster: ProvinceDisaster;
}

export interface NationState {
  dynastyName: string;
  treasury: number;
  taxRate: number; // percentage e.g. 10, 15, 22, 30
  population: number;
  morale: number; // 0..100 (Dân tâm)
  foodStock: number; // Tấn/Thạch lương thực
  agriculture: number; // 0..100
  commerce: number; // 0..100
  stability: number; // 0..100 (Ổn định chính trị)
  militaryPower: number; // Soldiers count
  defense: number; // 0..100
  nationalPrestige: number; // 0..100
  /** Nợ quốc gia (lượng bạc vay khi thâm hụt). Trả dần khi ngân khố dư. */
  debt?: number;
}

export interface MemorialEffect {
  apCost: number;
  treasuryDelta: number;
  moraleDelta: number;
  stabilityDelta: number;
  agricultureDelta: number;
  commerceDelta: number;
  militaryDelta: number;
  foodDelta: number;
  prestigeDelta: number;
  officialLoyaltyDelta: number;
  officialCorruptionDelta: number;
  chronicleNote: string;
}

export interface MemorialOption {
  id: string;
  label: string;
  stance: 'APPROVE' | 'MODIFY' | 'REJECT';
  description: string;
  effect: MemorialEffect;
}

export interface Memorial {
  id: string;
  department: Department;
  authorId: string;
  title: string;
  summary: string;
  urgency: 'Thường' | 'Khẩn';
  monthCreated: number;
  status: 'PENDING' | 'RESOLVED';
  chosenOptionId?: string;
  chosenLabel?: string;
  aiCourtSpeech?: string;
  aiFormalText?: string;
  options: MemorialOption[];
}

export interface BudgetForecast {
  monthlyTaxIncome: number;
  monthlyCommerceIncome: number;
  monthlyCorruptionLoss: number;
  monthlyOfficialSalaries: number;
  monthlyMilitaryUpkeep: number;
  monthlyTributeIncome: number;
  netMonthlyDelta: number;
  netAnnualDelta: number;
  monthlyFoodProduced: number;
  monthlyFoodConsumed: number;
  netFoodDelta: number;
}

export type ForeignStance = 'Hòa hiếu' | 'Căng thẳng' | 'Giao chiến' | 'Hòa ước' | 'Đã quy phục';

export type CampaignTactic = 'ASSAULT' | 'SIEGE' | 'AMBUSH' | 'RETREAT';

export type MilitaryCorpsRole = 'CAPITAL_GUARD' | 'JINYIWEI' | 'FIELD_ARMY';

export type RecruitMode = 'VOLUNTARY' | 'CONSCRIPT';

export type CorpsUpgradeType = 'TRAIN' | 'WEAPON' | 'ARMOR' | 'HORSE';

export interface MilitaryGeneral {
  id: string;
  name: string;
  age: number;
  martial: number; // 40..100
  command: number; // 40..100
  loyalty: number; // 0..100
  title: string;
  assignedCorpsId?: string;
}

export interface MilitaryCorps {
  id: string;
  name: string;
  role: MilitaryCorpsRole;
  garrisonLabel: string;
  troops: number; // Unified soldiers ("Binh linh")
  morale: number; // 0..100
  trainingLevel: number; // 1..10
  weaponLevel: number; // 1..5
  armorLevel: number; // 1..5
  horseLevel: number; // 1..5
  commanderId?: string;
  commanderName: string;
  commanderMartial: number;
  commanderLoyalty: number; // 0..100 (JINYIWEI locked at 100)
  monthlySilverPer1k: number;
  monthlyGrainPer1k: number;
  isMutinous: boolean;
}

export interface MilitaryState {
  morale: number; // 0..100
  training: number; // 0..100
  commanderId?: string;
  commanderName?: string;
  corps?: MilitaryCorps[];
  generalsPool?: MilitaryGeneral[];
}

export interface ForeignPower {
  id: string;
  name: string;
  leaderName: string;
  regionLabel: string;
  linkedProvinceId: string;
  relation: number; // -100..100
  stance: ForeignStance;
  troops: number;
  wallDefense: number; // 0..100
  truceMonthsLeft: number;
  lootSilver: number;
  tributeMonthsLeft?: number;
  tributePerMonth?: number;
}

export interface GrainMarketState {
  pricePerThach: number; // lượng bạc cho 1 thạch
  lastMonthPrice: number;
  tradesThisMonth: number;
  totalBought: number;
  totalSold: number;
  priceHistory: number[]; // 12 tháng gần nhất
  pricePressure: number; // -0.35..0.35 do giao dịch gần đây
}

export interface MilitaryCampaign {
  id: string;
  corpsId?: string;
  corpsName?: string;
  targetPowerId: string;
  targetName: string;
  commanderId: string;
  commanderName: string;
  deployedTroops: number;
  playerCombatPower?: number;
  enemyTroops: number;
  enemyWall: number; // 0..100
  playerMorale: number; // 0..100
  monthsActive: number;
  roundLog: string[];
  status: 'Đang tiến hành' | 'Chiến thắng' | 'Bất lợi';
}

export type DynamicEventCategory = 'BIÊN CƯƠNG' | 'TRIỀU ĐÌNH' | 'DÂN SINH';

export interface DynamicEventChain {
  chainId: string;
  title: string;
  category: DynamicEventCategory;
  currentStage: number;
  totalStages: number;
  status: 'Đang diễn tiến' | 'Đã kết thúc';
  chosenBranchKey: string;
  lastTriggeredMonth: number;
}

export interface DynamicEventOption {
  id: string;
  label: string;
  stance: 'APPROVE' | 'MODIFY' | 'REJECT';
  description: string;
  apCost: number;
  treasuryDelta: number;
  moraleDelta: number;
  stabilityDelta: number;
  militaryDelta: number;
  foodDelta: number;
  prestigeDelta: number;
  factionImpact?: {
    faction: PoliticalFaction;
    loyaltyDelta: number;
  };
  nextBranchKey: string;
  chronicleNote: string;
}

export interface ActiveDynamicEvent {
  id: string;
  chainId: string;
  stage: number;
  totalStages: number;
  title: string;
  category: DynamicEventCategory;
  narratorName: string;
  narratorDepartment: Department;
  summary: string;
  options: DynamicEventOption[];
}

export interface EndOfMonthReport {
  fromLabel: string;
  toLabel: string;
  taxIncome: number;
  commerceIncome: number;
  corruptionLoss: number;
  officialSalaries: number;
  militaryUpkeep: number;
  netTreasuryDelta: number;
  moraleDelta: number;
  stabilityDelta: number;
  populationDelta: number;
  foodDelta: number;
  foodStockAfter?: number;
  tributeIncome?: number;
  grainPrice?: number;
  grainTraded?: number;
  /** Dư nợ quốc gia cuối tháng (khi thâm hụt phải vay). */
  debt?: number;
  /** Số tháng thâm hụt liên tiếp. */
  deficitMonths?: number;
  /** Lãi vay phải trả / cộng vào nợ trong tháng. */
  debtInterest?: number;
  events: string[];
  officialUpdates: string[];
  haremUpdates?: string[];
  militaryUpdates?: string[];
  factionUpdates?: string[];
  espionageUpdates?: string[];
  policyUpdates?: string[];
  diplomacyUpdates?: string[];
  marketUpdates?: string[];
}

export interface ChronicleEntry {
  id: string;
  dateLabel: string;
  category: 'TRIỀU CHÍNH' | 'TÀI CHÍNH' | 'NHÂN SỰ' | 'HẬU CUNG' | 'HOÀNG THẤT' | 'QUÂN SỰ' | 'BIẾN CỐ' | 'MẬT VỤ' | 'QUỐC SÁCH';
  text: string;
}

export type DifficultyMode = 'An Nhàn' | 'Thái Bình' | 'Loạn Thế';

export type PolicyId =
  | 'LIGHT_TAX_FARM'
  | 'ANTI_CORRUPTION_AUDIT'
  | 'ELITE_DRILL'
  | 'MARITIME_TRADE'
  | 'MERIT_EXAM'
  | 'IMPERIAL_CLINIC';

export type CultivationActivity = 'READ_BOOKS' | 'MARTIAL_DRILL' | 'ROYAL_HUNT' | 'LISTEN_MUSIC';

export interface ConspiracyCase {
  id: string;
  officialId: string;
  officialName: string;
  department: Department;
  faction: PoliticalFaction;
  plotType: 'Biển thủ công quỹ' | 'Kết bè mưu phản' | 'Thông đồng ngoại bang';
  severity: number;
  discovered: boolean;
  monthsRemaining: number;
}

export interface EspionageState {
  alertLevel: number;
  investigatedOfficialIds: string[];
  activeConspiracies: ConspiracyCase[];
  purgedCorruptCount: number;
  foiledPlotsCount: number;
}

export interface DynastyGoal {
  id: string;
  title: string;
  description: string;
  targetLabel: string;
  rewardLabel: string;
  rewardTreasury: number;
  rewardPrestige: number;
  rewardStability: number;
  rewardActionPoints?: number;
  completed: boolean;
  claimed: boolean;
}

export interface ReignStats {
  cultivationCount: number;
  campaignsWon: number;
  corruptPurged: number;
  plotsFoiled: number;
  goalsClaimed: number;
  memorialsResolved: number;
  tributeReceived?: number;
  grainTrades?: number;
}

export interface GameSettings {
  audioMuted: boolean;
  aiMemorialEnabled: boolean;
}

export interface GameState {
  version: number;
  generation?: number;
  difficulty?: DifficultyMode;
  seed: number;
  /** Trạng thái RNG lưu lại sau mỗi lượt để tránh save-scum. */
  rngState?: number;
  turnSequenceId: number;
  lastProcessedMonthKey: string;
  /** Tháng gần nhất đã đổi thuế (YYYY-MM) — giới hạn 1 lần/tháng. */
  lastTaxChangeMonthKey?: string;
  /** Tháng (totalMonthsElapsed) gần nhất dùng Phát chẩn / Điều dưỡng — hồi chiêu. */
  lastReliefAtMonth?: number;
  lastRestAtMonth?: number;
  /** Số tháng liên tiếp ngân khố âm — càng lâu phạt càng nặng. */
  deficitMonths?: number;
  date: GameDate;
  emperor: EmperorProfile;
  officials: Official[];
  candidatePool?: Official[];
  harem?: Consort[];
  children?: RoyalChild[];
  provinces?: Province[];
  projects?: Record<NationalProjectId, number>;
  military?: MilitaryState;
  foreignPowers?: ForeignPower[];
  activeCampaign?: MilitaryCampaign | null;
  eventChains?: DynamicEventChain[];
  pendingDynamicEvent?: ActiveDynamicEvent | null;
  espionage?: EspionageState;
  grainMarket?: GrainMarketState;
  activePolicies?: PolicyId[];
  dynastyGoals?: DynastyGoal[];
  reignStats?: ReignStats;
  crownPrinceId?: string;
  pendingSuccession?: boolean;
  nation: NationState;
  memorials: Memorial[];
  chronicle: ChronicleEntry[];
  lastMonthReport: EndOfMonthReport | null;
  settings: GameSettings;
  gameOverReason?: string;
}

export interface DynastyCreationConfig {
  dynastyName: string;
  eraName: string;
  emperorName: string;
  gender: Gender;
  focus: EmperorFocus;
  difficulty?: DifficultyMode;
}
