import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, HardDriveDownload, Play, PlusCircle, Upload, Volume2, VolumeX } from 'lucide-react';
import { ASSETS } from '../engine/initialData';
import type { GameState } from '../engine/types';
import type { SaveSlotMeta, SaveSourceId } from '../store/storage';
import { ImperialTitleLockup } from './ImperialArt';
import { ImperialButton } from './ImperialButton';
import { imperialAudio } from '../utils/audio';

interface TitleScreenProps {
  savedGame: GameState | null;
  /** Toàn bộ slot hiện có (autosave + thủ công), mới nhất trước. */
  saveSlots: SaveSlotMeta[];
  audioMuted: boolean;
  onToggleAudio: () => void;
  onContinue: () => void;
  /** Nạp một slot cụ thể do người chơi chọn. */
  onLoadSlot: (slot: SaveSourceId) => void;
  onStartNew: () => void;
  onImportSave: (file: File) => Promise<string | null>;
}

const SLOT_KIND_LABEL: Record<string, string> = {
  auto1: 'Tự động',
  auto2: 'Tự động',
  auto3: 'Tự động',
  slot1: 'Thủ công',
  slot2: 'Thủ công',
  slot3: 'Thủ công',
  legacy: 'Phiên bản cũ',
};

function formatSavedAt(ts: number): string {
  if (!ts) return 'Không rõ thời điểm';
  return new Date(ts).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Dấu triện đỏ đóng lên nút khi bắt đầu / tiếp tục triều đại. */
function SealStampOverlay() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
    >
      <span className="animate-seal-stamp flex items-center justify-center w-20 h-20 rounded-full border-[3px] border-crimson-bright/90 text-crimson-bright/90 font-display font-bold text-[13px] tracking-widest shadow-[0_0_18px_rgba(166,33,33,0.55)]">
        ẤN TRIỆN
      </span>
    </span>
  );
}

export function TitleScreen({
  savedGame,
  saveSlots,
  audioMuted,
  onToggleAudio,
  onContinue,
  onLoadSlot,
  onStartNew,
  onImportSave,
}: TitleScreenProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [bgFailed, setBgFailed] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  /** Hiệu ứng đóng dấu triện khi bắt đầu / tiếp tục triều đại. */
  const [stamped, setStamped] = useState<'continue' | 'new' | null>(null);
  /** Bảng chọn bản lưu (autosave + thủ công). */
  const [slotsOpen, setSlotsOpen] = useState(false);

  const triggerStamp = (which: 'continue' | 'new', after: () => void) => {
    setStamped(which);
    window.setTimeout(() => {
      setStamped(null);
      after();
    }, 220);
  };

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      // Không cướp phím khi người chơi đang ở trong bảng chọn bản lưu / ô nhập.
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName)) return;
      e.preventDefault();
      if (savedGame) onContinue();
      else onStartNew();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [savedGame, onContinue, onStartNew]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = await onImportSave(file);
    if (err) {
      setImportError(err);
    } else {
      setImportError(null);
    }
    e.target.value = '';
  };

  return (
    <div className="relative w-full min-h-screen overflow-hidden bg-[#120B09] flex flex-col justify-between">
      {/* Background Key Art (Reference Image 5 inspired) */}
      {!bgFailed ? (
        <img
          src={ASSETS.titleBackdrop}
          alt="Hoàng thành lúc bình minh"
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center scale-[1.01]"
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-[#2B1510] via-[#1B0E0A] to-[#0E0705]" />
      )}

      {/* Atmospheric contrast scrim */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(16,9,7,0.88) 0%, rgba(16,9,7,0.62) 45%, rgba(16,9,7,0.22) 100%)',
        }}
      />

      {/* Top right minimal audio toggle */}
      <div className="relative z-10 flex items-center justify-end p-5 md:p-8">
        <ImperialButton
          variant="ghost"
          size="sm"
          icon={
            audioMuted ? (
              <VolumeX className="w-4 h-4 text-gold" />
            ) : (
              <Volume2 className="w-4 h-4 text-gold" />
            )
          }
          hint={audioMuted ? 'Đang tắt' : 'Đang bật'}
          className="whitespace-nowrap shrink-0"
          onClick={() => {
            onToggleAudio();
            imperialAudio.playClick();
          }}
        >
          Âm thanh cung đình
        </ImperialButton>
      </div>

      {/* Left-aligned Title Lockup & Silk Menu Buttons (Reference Image 5 layout) */}
      <main className="relative z-10 flex-1 flex flex-col justify-center px-6 md:px-14 lg:px-20 py-6 max-w-2xl">
        <ImperialTitleLockup />

        <div className="mt-8 flex flex-col gap-3 max-w-sm">
          {savedGame && (
            <div className="relative">
              <ImperialButton
                variant="crimson"
                size="lg"
                fullWidth
                stampOnClick
                icon={<Play className="w-5 h-5 text-gold-bright" />}
                trailing={<span className="text-xs text-gold-bright whitespace-nowrap">Vào cung →</span>}
                onClick={() => {
                  imperialAudio.playSealStamp();
                  triggerStamp('continue', onContinue);
                }}
                hint={
                  <span className="font-mono-num">
                    {savedGame.nation.dynastyName} · {savedGame.date.eraName} năm {savedGame.date.year} · Tháng{' '}
                    {savedGame.date.month}
                  </span>
                }
              >
                Tiếp Tục Triều Đại
              </ImperialButton>
              {stamped === 'continue' && <SealStampOverlay />}
            </div>
          )}

          <div className="relative">
            <ImperialButton
              variant={savedGame ? 'gold' : 'crimson'}
              size="lg"
              fullWidth
              stampOnClick
              icon={<PlusCircle className="w-5 h-5 text-gold-bright" />}
              trailing={<span className="text-xs text-gold/80 whitespace-nowrap">Đăng cơ</span>}
              onClick={() => {
                imperialAudio.playScrollOpen();
                triggerStamp('new', onStartNew);
              }}
              hint={savedGame ? 'Bắt đầu một triều đại mới, bản lưu cũ vẫn được giữ' : undefined}
            >
              Khởi Tạo Triều Đại Mới
            </ImperialButton>
            {stamped === 'new' && <SealStampOverlay />}
          </div>

          {saveSlots.length > 0 && (
            <div className="rounded border border-gold/25 bg-lacquer/85 overflow-hidden">
              <button
                type="button"
                aria-expanded={slotsOpen}
                onClick={() => {
                  imperialAudio.playClick();
                  setSlotsOpen((prev) => !prev);
                }}
                className="flex w-full min-h-[44px] items-center justify-between gap-2 px-3 py-2 text-xs text-gold-pale hover:bg-gold/10"
              >
                <span className="flex items-center gap-2">
                  <HardDriveDownload className="w-4 h-4 text-gold" />
                  <span className="font-display font-semibold">Ấn triện lưu trữ</span>
                  <span className="font-mono-num text-gold/80">{saveSlots.length} bản</span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-gold transition-transform duration-150 ${
                    slotsOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {slotsOpen && (
                <ul className="max-h-56 overflow-y-auto imperial-scroll border-t border-gold/20 divide-y divide-gold/10">
                  {saveSlots.map((slot) => (
                    <li key={slot.id}>
                      <button
                        type="button"
                        onClick={() => {
                          imperialAudio.playScrollOpen();
                          onLoadSlot(slot.id);
                        }}
                        aria-label={`Nạp ${slot.label} — ${slot.dynastyName}, ${slot.eraName} năm ${slot.year}, tháng ${slot.month}`}
                        className="flex w-full min-h-[44px] items-center justify-between gap-3 px-3 py-2 text-left hover:bg-gold/10 focus-visible:ring-2 focus-visible:ring-gold-bright focus-visible:ring-inset"
                      >
                        <span className="min-w-0">
                          <span className="flex items-baseline gap-2">
                            <span className="font-display text-xs font-semibold text-gold-pale truncate">
                              {slot.label}
                            </span>
                            <span className="font-mono-num text-xs text-muted shrink-0">
                              {SLOT_KIND_LABEL[slot.id] ?? 'Bản lưu'}
                            </span>
                          </span>
                          <span className="mt-0.5 block font-mono-num text-xs text-muted truncate">
                            {slot.dynastyName} · {slot.eraName} năm {slot.year} · Tháng {slot.month}
                          </span>
                          <span className="block font-mono-num text-xs text-gold/70">
                            {formatSavedAt(slot.savedAt)}
                          </span>
                          {slot.legacy && (
                            <span className="mt-1 block text-xs text-warning">
                              Bản lưu từ phiên bản cũ — nạp rồi lưu lại để chuyển sang hệ 3 ấn triện.
                            </span>
                          )}
                        </span>
                        <Play className="w-4 h-4 shrink-0 text-gold-bright" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <ImperialButton
            variant="ghost"
            size="md"
            fullWidth
            icon={<Upload className="w-4 h-4 text-gold" />}
            trailing={<Download className="w-4 h-4 text-gold/60 rotate-180" />}
            onClick={() => {
              imperialAudio.playClick();
              fileInputRef.current?.click();
            }}
          >
            Nhập Tệp Lưu (.json)
          </ImperialButton>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />

          {importError && (
            <p className="text-xs text-[#FCA5A5] bg-[#450A0A]/85 border border-[#B91C1C] px-3 py-2 rounded">
              {importError}
            </p>
          )}
        </div>
      </main>

      {/* Single flat control hint line */}
      <footer className="relative z-10 px-6 md:px-14 lg:px-20 pb-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#D7C4A3]/80">
        <span>Chạm để chọn chế độ · Nhấn Enter hoặc Space để vào triều · Tự động lưu theo tháng</span>
        <span>Giai đoạn 1 · Hoàng cung & Triều chính</span>
      </footer>
    </div>
  );
}
