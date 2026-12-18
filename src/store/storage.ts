import {
  buildInitialCandidatePool,
  buildInitialChildren,
  buildInitialDynastyGoals,
  buildInitialEspionage,
  buildInitialEventChains,
  buildInitialForeignPowers,
  buildInitialGrainMarket,
  buildInitialHarem,
  buildInitialProjects,
  buildInitialProvinces,
  buildInitialReignStats,
  hydrateMilitaryState,
} from '../engine/initialData';
import type { GameState } from '../engine/types';

/**
 * Phiên bản định dạng lưu hiện tại. Tăng khi thêm trường bắt buộc mới và luôn
 * cập nhật `migrateGameState` để đọc được tệp lưu cũ.
 *
 * v1: bản lưu đơn (raw GameState).
 * v2: thêm nợ quốc gia, rngState chống save-scum, hồi chiêu phát chẩn/điều dưỡng.
 */
export const SAVE_VERSION = 2;

/** Khóa lưu cũ (một slot duy nhất) — vẫn đọc để nâng cấp lên hệ 3 slot. */
const LEGACY_KEY = 'de_vuong_chi_lo_save_v1';

export type SaveSlotId = 'auto1' | 'auto2' | 'auto3' | 'slot1' | 'slot2' | 'slot3';
/** Nguồn nạp được: 6 slot hiện hành, cộng bản lưu v1 đơn lẻ (chỉ để đọc). */
export type SaveSourceId = SaveSlotId | 'legacy';
export type AutosaveSlotId = 'auto1' | 'auto2' | 'auto3';
export type ManualSlotId = 'slot1' | 'slot2' | 'slot3';

export const AUTOSAVE_SLOTS: AutosaveSlotId[] = ['auto1', 'auto2', 'auto3'];
export const MANUAL_SLOTS: ManualSlotId[] = ['slot1', 'slot2', 'slot3'];
export const ALL_SLOTS: SaveSlotId[] = [...AUTOSAVE_SLOTS, ...MANUAL_SLOTS];

const SLOT_KEY: Record<SaveSourceId, string> = {
  auto1: 'de_vuong_chi_lo_autosave_1',
  auto2: 'de_vuong_chi_lo_autosave_2',
  auto3: 'de_vuong_chi_lo_autosave_3',
  slot1: 'de_vuong_chi_lo_slot_1',
  slot2: 'de_vuong_chi_lo_slot_2',
  slot3: 'de_vuong_chi_lo_slot_3',
  legacy: LEGACY_KEY,
};

/** Con trỏ xoay vòng autosave, lưu riêng để không mất khi xóa slot. */
const AUTOSAVE_CURSOR_KEY = 'de_vuong_chi_lo_autosave_cursor';

/**
 * Chỉ mục tháng của 3 slot autosave, ví dụ `{ auto1: '12-3' }`.
 *
 * Autosave chạy sau mỗi thay đổi state; muốn biết "slot nào đang giữ tháng này"
 * mà đọc cả 3 bản lưu đầy đủ thì mỗi lần lưu phải parse hàng trăm KB. Chỉ mục
 * này chỉ vài chục byte nên giữ thao tác lưu ở mức gần như miễn phí.
 */
const AUTOSAVE_INDEX_KEY = 'de_vuong_chi_lo_autosave_index';

type AutosaveIndex = Partial<Record<AutosaveSlotId, string>>;

function readAutosaveIndex(): AutosaveIndex {
  const raw = safeGet(AUTOSAVE_INDEX_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as AutosaveIndex) : {};
  } catch {
    return {};
  }
}

function monthKeyOf(state: GameState): string {
  return `${state.date.year}-${state.date.month}`;
}

export interface SaveEnvelope {
  format: 'de-vuong-chi-lo';
  version: number;
  savedAt: number;
  state: GameState;
}

export interface SaveSlotMeta {
  id: SaveSourceId;
  /** Bản lưu một-slot của phiên bản cũ, chỉ đọc được cho tới khi ghi đè. */
  legacy?: boolean;
  label: string;
  savedAt: number;
  dynastyName: string;
  eraName: string;
  year: number;
  month: number;
  generation: number;
  version: number;
}

const SLOT_LABEL: Record<SaveSourceId, string> = {
  auto1: 'Tự động 1',
  auto2: 'Tự động 2',
  auto3: 'Tự động 3',
  slot1: 'Bản lưu 1',
  slot2: 'Bản lưu 2',
  slot3: 'Bản lưu 3',
  legacy: 'Bản lưu cũ (v1)',
};

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Lỗi ghi gần nhất, để UI hiện đúng nguyên nhân thay vì "không lưu được". */
let lastStorageError: string | null = null;

export function getLastStorageError(): string | null {
  return lastStorageError;
}

function describeStorageError(error: unknown): string {
  const name = (error as { name?: string } | null)?.name ?? '';
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') {
    return 'Bộ nhớ trình duyệt đã đầy — hãy xóa bớt bản lưu hoặc xuất tệp .json để giữ tiến trình.';
  }
  if (name === 'SecurityError') {
    return 'Trình duyệt đang chặn lưu trữ cục bộ (chế độ riêng tư hoặc cài đặt chặn cookie).';
  }
  return 'Không ghi được bản lưu vào bộ nhớ trình duyệt.';
}

function safeSet(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    lastStorageError = null;
    return true;
  } catch (error) {
    lastStorageError = describeStorageError(error);
    console.warn(`Không thể ghi ${key} vào localStorage:`, error);
    return false;
  }
}

function safeRemove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

/** Đọc envelope hoặc raw state (định dạng v1) từ một khóa. */
function readRawSlot(key: string): { envelope: SaveEnvelope | null; rawState: unknown } {
  const raw = safeGet(key);
  if (!raw) return { envelope: null, rawState: null };
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && 'state' in (parsed as object)) {
      const env = parsed as SaveEnvelope;
      return { envelope: env, rawState: env.state };
    }
    return { envelope: null, rawState: parsed };
  } catch {
    return { envelope: null, rawState: null };
  }
}

/**
 * Đọc phần mô tả của một slot **không** chạy `migrateGameState`.
 *
 * Autosave gọi hàm này sau mỗi thay đổi state, nên migrate toàn bộ 6 bản lưu
 * (dựng lại quan lại, hậu cung, tỉnh thành…) sẽ làm giật khung hình. Ở đây chỉ
 * cần vài trường hiển thị; bản lưu hỏng cấu trúc sẽ bị `loadGameFromSlot` chặn
 * khi thực sự nạp.
 */
function readSlotMeta(id: SaveSourceId): SaveSlotMeta | null {
  const { envelope, rawState } = readRawSlot(SLOT_KEY[id]);
  if (!rawState || typeof rawState !== 'object') return null;
  const state = rawState as Partial<GameState>;
  const date = state.date;
  if (!date || typeof date.year !== 'number' || typeof date.month !== 'number') return null;
  return {
    id,
    label: SLOT_LABEL[id],
    legacy: id === 'legacy',
    savedAt: envelope?.savedAt ?? 0,
    dynastyName: state.nation?.dynastyName ?? 'Không rõ',
    eraName: date.eraName ?? '',
    year: date.year,
    month: date.month,
    generation: state.generation ?? 1,
    version: typeof state.version === 'number' ? state.version : 1,
  };
}

/**
 * Liệt kê toàn bộ slot hiện có, mới nhất trước.
 *
 * Bản lưu v1 đơn lẻ chỉ được hiện khi chưa có slot nào — đúng tình huống người
 * chơi mở bản mới với dữ liệu cũ, để họ không tưởng là mất tiến trình.
 */
export function listSaveSlots(): SaveSlotMeta[] {
  const slots = ALL_SLOTS.map(readSlotMeta).filter((m): m is SaveSlotMeta => Boolean(m));
  if (slots.length === 0) {
    const legacy = readSlotMeta('legacy');
    if (legacy) return [legacy];
  }
  return slots.sort((a, b) => b.savedAt - a.savedAt);
}

export function getAutosaveCursor(): AutosaveSlotId {
  const raw = safeGet(AUTOSAVE_CURSOR_KEY);
  if (raw === 'auto1' || raw === 'auto2' || raw === 'auto3') return raw;
  return 'auto1';
}

function advanceAutosaveCursor(current: AutosaveSlotId): AutosaveSlotId {
  const idx = AUTOSAVE_SLOTS.indexOf(current);
  return AUTOSAVE_SLOTS[(idx + 1) % AUTOSAVE_SLOTS.length];
}

/**
 * Chọn slot autosave để ghi.
 *
 * Autosave chạy mỗi khi state đổi (nhiều lần trong cùng một tháng), nên nếu cứ
 * xoay vòng theo lần ghi thì cả 3 slot sẽ cùng một tháng và mất tác dụng quay
 * lui. Vì vậy: nếu đã có slot chứa đúng tháng hiện tại thì ghi đè slot đó, chỉ
 * khi sang tháng mới mới tiến con trỏ sang slot kế tiếp.
 */
function resolveAutosaveSlot(state: GameState): AutosaveSlotId {
  const key = monthKeyOf(state);
  const index = readAutosaveIndex();
  for (const id of AUTOSAVE_SLOTS) {
    if (index[id] === key) return id;
  }
  // Chỉ mục thiếu (bản lưu từ trước khi có chỉ mục): dựng lại một lần.
  if (AUTOSAVE_SLOTS.every((id) => !index[id])) {
    for (const id of AUTOSAVE_SLOTS) {
      const meta = readSlotMeta(id);
      if (meta && `${meta.year}-${meta.month}` === key) {
        safeSet(AUTOSAVE_INDEX_KEY, JSON.stringify({ ...index, [id]: key }));
        return id;
      }
    }
  }
  return getAutosaveCursor();
}

/**
 * Ghi trạng thái vào một slot. Không truyền `slot` thì ghi vào slot autosave
 * của tháng hiện tại, hoặc slot kế tiếp theo vòng xoay (auto1 → auto2 → auto3)
 * khi đã sang tháng mới — nhờ vậy luôn giữ được 3 mốc tháng gần nhất.
 */
export function saveGameToLocal(state: GameState, slot?: SaveSlotId): boolean {
  const targetSlot: SaveSlotId = slot ?? resolveAutosaveSlot(state);
  const envelope: SaveEnvelope = {
    format: 'de-vuong-chi-lo',
    version: SAVE_VERSION,
    savedAt: Date.now(),
    state,
  };
  // Ghi vào đúng slot đang giữ tháng hiện tại thì không xoay con trỏ, nếu không
  // chỉ vài lần lưu trong cùng tháng đã đẩy con trỏ hết một vòng.
  const rotates = !slot && targetSlot === getAutosaveCursor();

  const ok = safeSet(SLOT_KEY[targetSlot], JSON.stringify(envelope));
  if (ok && !slot) {
    safeSet(AUTOSAVE_INDEX_KEY, JSON.stringify({
      ...readAutosaveIndex(),
      [targetSlot]: monthKeyOf(state),
    }));
  }
  if (ok && rotates) {
    // Con trỏ luôn trỏ tới slot *kế tiếp* sẽ dùng khi sang tháng mới.
    safeSet(AUTOSAVE_CURSOR_KEY, advanceAutosaveCursor(targetSlot as AutosaveSlotId));
  }
  // Không ghi thêm khóa v1 nữa: mỗi bản lưu đầy đủ chiếm gần gấp đôi dung lượng
  // và dễ chạm hạn mức localStorage. Khóa cũ vẫn được *đọc* để nâng cấp.
  return ok;
}

/** Ghi đè một slot thủ công (1–3). */
export function saveGameToSlot(slot: ManualSlotId, state: GameState): boolean {
  return saveGameToLocal(state, slot);
}

/** Đọc bản lưu mới nhất trong các slot (ưu tiên autosave gần nhất). */
export function loadGameFromLocal(): GameState | null {
  const slots = ALL_SLOTS.map((id) => {
    const { envelope, rawState } = readRawSlot(SLOT_KEY[id]);
    const state = rawState ? validateGameState(rawState) : null;
    return state ? { state, savedAt: envelope?.savedAt ?? 0 } : null;
  }).filter((entry): entry is { state: GameState; savedAt: number } => Boolean(entry));

  if (slots.length > 0) {
    slots.sort((a, b) => b.savedAt - a.savedAt);
    return slots[0].state;
  }

  // Fallback: bản lưu v1 đơn lẻ.
  const { rawState } = readRawSlot(LEGACY_KEY);
  return rawState ? validateGameState(rawState) : null;
}

export function loadGameFromSlot(slot: SaveSourceId): GameState | null {
  const { rawState } = readRawSlot(SLOT_KEY[slot]);
  return rawState ? validateGameState(rawState) : null;
}

/** Xóa toàn bộ bản lưu (mọi slot + khóa cũ). */
export function clearLocalSave(): void {
  ALL_SLOTS.forEach((id) => safeRemove(SLOT_KEY[id]));
  safeRemove(LEGACY_KEY);
  safeRemove(AUTOSAVE_CURSOR_KEY);
  safeRemove(AUTOSAVE_INDEX_KEY);
}

export function clearSaveSlot(slot: SaveSlotId): void {
  safeRemove(SLOT_KEY[slot]);
  if (slot.startsWith('auto')) {
    const index = readAutosaveIndex();
    delete index[slot as AutosaveSlotId];
    safeSet(AUTOSAVE_INDEX_KEY, JSON.stringify(index));
  }
}

/**
 * Nâng cấp bản lưu cũ lên phiên bản hiện tại. Trả về object mới; không sửa
 * tham chiếu đầu vào. Nếu không nhận diện được phiên bản, vẫn cố chuẩn hoá
 * các trường thiếu để người chơi không mất tiến trình.
 */
export function migrateGameState(input: unknown): Record<string, unknown> | null {
  if (!input || typeof input !== 'object') return null;
  let source = input as Record<string, unknown>;
  // Hỗ trợ cả envelope { format, version, state } lẫn raw GameState (v1).
  if (source.state && typeof source.state === 'object') {
    source = source.state as Record<string, unknown>;
  }
  const candidate = { ...source };
  const version = typeof candidate.version === 'number' ? candidate.version : 1;

  if (version < 2) {
    const nation = { ...((candidate.nation as Record<string, unknown>) ?? {}) };
    if (typeof nation.debt !== 'number') nation.debt = 0;
    candidate.nation = nation;

    if (typeof candidate.rngState !== 'number') {
      // Sinh trạng thái RNG từ seed để không phải chờ thêm một tháng.
      const seed = typeof candidate.seed === 'number' ? candidate.seed : 12345;
      candidate.rngState = (Math.imul(seed ^ 0x9e3779b1, 2654435761) >>> 0) || 1;
    }
    if (typeof candidate.deficitMonths !== 'number') candidate.deficitMonths = 0;
    if (typeof candidate.lastReliefAtMonth !== 'number') candidate.lastReliefAtMonth = -999;
    if (typeof candidate.lastRestAtMonth !== 'number') candidate.lastRestAtMonth = -999;
    if (typeof candidate.lastTaxChangeMonthKey !== 'string') candidate.lastTaxChangeMonthKey = '';
    candidate.version = 2;
  }

  // Chuẩn hoá bổ sung cho mọi phiên bản (trường optional thêm sau này).
  if (typeof candidate.rngState !== 'number') {
    const seed = typeof candidate.seed === 'number' ? candidate.seed : 12345;
    candidate.rngState = (Math.imul(seed ^ 0x9e3779b1, 2654435761) >>> 0) || 1;
  }
  if (typeof candidate.deficitMonths !== 'number') candidate.deficitMonths = 0;
  const nation = { ...((candidate.nation as Record<string, unknown>) ?? {}) };
  if (typeof nation.debt !== 'number') nation.debt = 0;
  candidate.nation = nation;

  return candidate;
}

export function validateGameState(input: unknown): GameState | null {
  const migrated = migrateGameState(input);
  if (!migrated) return null;
  const candidate = migrated as unknown as Partial<GameState>;
  if (
    typeof candidate.version !== 'number' ||
    !candidate.date ||
    typeof candidate.date.year !== 'number' ||
    typeof candidate.date.month !== 'number' ||
    !candidate.emperor ||
    typeof candidate.emperor.name !== 'string' ||
    !candidate.nation ||
    typeof candidate.nation.treasury !== 'number' ||
    !Array.isArray(candidate.officials) ||
    !Array.isArray(candidate.memorials)
  ) {
    return null;
  }

  const officials = candidate.officials.map((o) => ({
    ...o,
    faction:
      o.faction ??
      (o.department === 'Thái úy' || o.department === 'Binh bộ'
        ? 'Huân Quý'
        : o.department === 'Lễ bộ' || o.department === 'Hình bộ'
        ? 'Thanh Lưu'
        : o.department === 'Lại bộ'
        ? 'Hàn Lâm'
        : 'Nội Các'),
    maritalStatus: o.maritalStatus ?? (o.age >= 40 ? 'Đã thành thân' : 'Độc thân'),
    offspring: Array.isArray(o.offspring) ? o.offspring : [],
  }));

  return {
    ...(candidate as GameState),
    version: SAVE_VERSION,
    generation: candidate.generation ?? 1,
    difficulty: candidate.difficulty ?? 'Thái Bình',
    rngState: candidate.rngState,
    deficitMonths: candidate.deficitMonths ?? 0,
    lastTaxChangeMonthKey: candidate.lastTaxChangeMonthKey ?? '',
    lastReliefAtMonth: candidate.lastReliefAtMonth ?? -999,
    lastRestAtMonth: candidate.lastRestAtMonth ?? -999,
    nation: {
      ...candidate.nation,
      debt: candidate.nation.debt ?? 0,
    },
    officials,
    candidatePool: Array.isArray(candidate.candidatePool)
      ? candidate.candidatePool
      : buildInitialCandidatePool(),
    harem: Array.isArray(candidate.harem)
      ? candidate.harem
      : buildInitialHarem(candidate.emperor.gender),
    children: Array.isArray(candidate.children)
      ? candidate.children
      : buildInitialChildren(candidate.nation.dynastyName),
    provinces: Array.isArray(candidate.provinces)
      ? candidate.provinces
      : buildInitialProvinces(),
    projects: candidate.projects ?? buildInitialProjects(),
    military: hydrateMilitaryState(candidate.military, candidate.nation.militaryPower),
    foreignPowers: Array.isArray(candidate.foreignPowers)
      ? candidate.foreignPowers.map((p) => ({
          ...p,
          tributeMonthsLeft: p.tributeMonthsLeft ?? 0,
          tributePerMonth: p.tributePerMonth ?? 0,
        }))
      : buildInitialForeignPowers(),
    activeCampaign: candidate.activeCampaign ?? null,
    eventChains: Array.isArray(candidate.eventChains)
      ? candidate.eventChains
      : buildInitialEventChains(),
    pendingDynamicEvent: candidate.pendingDynamicEvent ?? null,
    espionage: candidate.espionage ?? buildInitialEspionage(),
    grainMarket: candidate.grainMarket ?? buildInitialGrainMarket(candidate.date.month),
    activePolicies: Array.isArray(candidate.activePolicies) ? candidate.activePolicies : [],
    dynastyGoals: Array.isArray(candidate.dynastyGoals)
      ? candidate.dynastyGoals
      : buildInitialDynastyGoals(),
    reignStats: {
      ...buildInitialReignStats(),
      ...(candidate.reignStats ?? {}),
    },
    pendingSuccession: Boolean(candidate.pendingSuccession),
  };
}

export function exportGameStateToJson(state: GameState): void {
  const filename = `de_vuong_${state.nation.dynastyName}_nam${state.date.year}_thang${state.date.month}.json`
    .replace(/\s+/g, '_')
    .toLowerCase();
  const envelope: SaveEnvelope = {
    format: 'de-vuong-chi-lo',
    version: SAVE_VERSION,
    savedAt: Date.now(),
    state,
  };
  const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
