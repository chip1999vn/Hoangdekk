import React, { useCallback, useRef, useState } from 'react';
import { Download, HardDriveDownload, Home, Save, Sparkles, Trash2, Upload, Volume2, VolumeX, X } from 'lucide-react';
import type { GameState } from '../engine/types';
import {
  clearSaveSlot,
  exportGameStateToJson,
  listSaveSlots,
  loadGameFromSlot,
  saveGameToSlot,
  MANUAL_SLOTS,
  type ManualSlotId,
  type SaveSlotMeta,
  type SaveSourceId,
} from '../store/storage';
import { ImperialButton } from './ImperialButton';
import { useToast } from './ToastProvider';
import { imperialAudio } from '../utils/audio';
import { ModalShell } from './ModalShell';

interface ChronicleSaveModalProps {
  state: GameState;
  onClose: () => void;
  onToggleAudio: () => void;
  onToggleAi: () => void;
  onImportSave: (file: File) => Promise<string | null>;
  onLoadState?: (state: GameState) => void;
  onExitToTitle: () => void;
}

export function ChronicleSaveModal({
  state,
  onClose,
  onToggleAudio,
  onToggleAi,
  onImportSave,
  onLoadState,
  onExitToTitle,
}: ChronicleSaveModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [slots, setSlots] = useState<SaveSlotMeta[]>(() => listSaveSlots());
  const { pushToast } = useToast();

  const refreshSlots = useCallback(() => setSlots(listSaveSlots()), []);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const err = await onImportSave(f);
    setNotice(err ?? 'Đã nạp tệp lưu triều đại thành công.');
    if (err) pushToast({ text: err, tone: 'negative' });
    else {
      pushToast({ text: 'Đã nạp tệp lưu triều đại.', tone: 'positive' });
      refreshSlots();
    }
    e.target.value = '';
  };

  const handleSaveToSlot = (slot: ManualSlotId) => {
    imperialAudio.playSealStamp();
    const ok = saveGameToSlot(slot, state);
    if (!ok) {
      setNotice('Không ghi được bản lưu — trình duyệt có thể đã chặn bộ nhớ cục bộ.');
      pushToast({ text: 'Ghi bản lưu thất bại.', tone: 'negative' });
      return;
    }
    const label = slot.replace('slot', 'Bản lưu ');
    setNotice(`Đã ghi đè ${label} (${state.date.eraName} năm ${state.date.year} · Tháng ${state.date.month}).`);
    pushToast({ text: `Đã lưu vào ${label}.`, tone: 'positive' });
    refreshSlots();
  };

  const handleLoadSlot = (slot: SaveSourceId) => {
    const loaded = loadGameFromSlot(slot);
    if (!loaded) {
      pushToast({ text: 'Bản lưu này trống hoặc đã hỏng.', tone: 'negative' });
      return;
    }
    imperialAudio.playScrollOpen();
    onLoadState?.(loaded);
    refreshSlots();
    pushToast({ text: 'Đã nạp bản lưu đã chọn.', tone: 'positive' });
  };

  const handleClearSlot = (slot: ManualSlotId) => {
    clearSaveSlot(slot);
    imperialAudio.playClick();
    setNotice('Đã xóa bản lưu đã chọn.');
    pushToast({ text: 'Đã xóa bản lưu.', tone: 'negative' });
    refreshSlots();
  };

  return (
    <ModalShell onClose={onClose} maxWidth="max-w-3xl" maxHeight="max-h-[92vh]" ariaLabel="Sử Sách Biên Niên & Lưu Trữ">
      <header className="flex items-center justify-between px-5 py-3.5 border-b border-[#D4AF37]/30 bg-[#261612]">
        <h2 className="font-display text-lg font-bold text-[#D4AF37]">Sử Sách Biên Niên & Lưu Trữ</h2>
        <button
          type="button"
          onClick={() => {
            imperialAudio.playClick();
            onClose();
          }}
          className="min-h-[44px] min-w-[44px] px-3 rounded border border-[#7A5C38] text-[#F4EAD5] hover:border-[#D4AF37] flex items-center justify-center cursor-pointer"
          aria-label="Đóng"
        >
          <X className="w-4 h-4" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto imperial-scroll p-5 space-y-5">
        {/* Controls & Save Management */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <ImperialButton
            variant="ghost"
            size="md"
            icon={<Sparkles className="w-4 h-4 text-gold" />}
            hint="Nhuận sắc lời tấu bằng AI"
            trailing={
              <span className="text-xs font-mono-num text-gold">
                {state.settings.aiMemorialEnabled ? 'Đang bật' : 'Đã tắt'}
              </span>
            }
            onClick={() => {
              onToggleAi();
              imperialAudio.playClick();
            }}
          >
            Nhuận sắc tấu chương
          </ImperialButton>

          <ImperialButton
            variant="ghost"
            size="md"
            icon={
              state.settings.audioMuted ? (
                <VolumeX className="w-4 h-4 text-gold" />
              ) : (
                <Volume2 className="w-4 h-4 text-gold" />
              )
            }
            hint="Âm thanh cung đình"
            trailing={
              <span className="text-xs font-mono-num text-gold">
                {state.settings.audioMuted ? 'Đã tắt' : 'Đang bật'}
              </span>
            }
            onClick={() => {
              onToggleAudio();
              imperialAudio.playClick();
            }}
          >
            Âm thanh
          </ImperialButton>

          <ImperialButton
            variant="gold"
            size="md"
            align="center"
            icon={<Download className="w-4 h-4 text-gold-bright" />}
            hint="Tải tệp .json về thiết bị"
            onClick={() => {
              imperialAudio.playScrollOpen();
              exportGameStateToJson(state);
              setNotice('Đã xuất tệp lưu (.json) về thiết bị.');
              pushToast({ text: 'Đã xuất tệp lưu (.json).', tone: 'positive' });
            }}
          >
            Xuất Tệp Lưu
          </ImperialButton>

          <ImperialButton
            variant="ghost"
            size="md"
            align="center"
            icon={<Upload className="w-4 h-4 text-gold" />}
            hint="Nạp lại triều đại từ tệp .json"
            onClick={() => {
              imperialAudio.playClick();
              fileRef.current?.click();
            }}
          >
            Nhập Tệp Lưu
          </ImperialButton>

          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFile}
            className="hidden"
          />
        </div>

        {notice && (
          <div className="p-3 rounded border border-[#D4AF37]/40 bg-[#261612] text-xs text-[#FDE68A]">
            {notice}
          </div>
        )}

        {/* Manual Save Slots */}
        <div>
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <h3 className="font-display text-sm font-bold text-[#D4AF37]">Ba Ấn Triện Lưu Trữ</h3>
            <span className="text-xs text-[#C7B391]">
              Hệ thống vẫn tự động lưu 3 mốc tháng gần nhất
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {MANUAL_SLOTS.map((slot) => {
              const meta = slots.find((m) => m.id === slot);
              return (
                <div
                  key={slot}
                  className="p-3 rounded border border-[#5C4328]/70 bg-[#140B09] flex flex-col gap-2"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display text-sm font-bold text-[#F4EAD5]">
                      {slot.replace('slot', 'Bản lưu ')}
                    </span>
                    {meta && (
                      <span className="font-mono-num text-xs text-[#D4AF37] shrink-0">
                        v{meta.version}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#C7B391] min-h-[32px]">
                    {meta ? (
                      <>
                        {meta.dynastyName} · {meta.eraName} năm {meta.year} · Tháng {meta.month}
                        <br />
                        <span className="font-mono-num">
                          {meta.savedAt ? new Date(meta.savedAt).toLocaleString('vi-VN') : '—'}
                        </span>
                      </>
                    ) : (
                      'Ấn triện còn trống.'
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <ImperialButton
                      variant="gold"
                      size="sm"
                      icon={<Save className="w-4 h-4 text-gold-bright" />}
                      hint={meta ? 'Ghi đè bản lưu này' : 'Ghi lại triều đại hiện tại'}
                      onClick={() => handleSaveToSlot(slot)}
                    >
                      Lưu
                    </ImperialButton>
                    <ImperialButton
                      variant="jade"
                      size="sm"
                      icon={<HardDriveDownload className="w-4 h-4 text-jade-light" />}
                      disabled={!meta}
                      disabledReason="Ấn triện này chưa có bản lưu."
                      hint="Nạp lại từ mốc này"
                      onClick={() => handleLoadSlot(slot)}
                    >
                      Nạp
                    </ImperialButton>
                    <ImperialButton
                      variant="ghost"
                      size="sm"
                      icon={<Trash2 className="w-4 h-4 text-negative" />}
                      disabled={!meta}
                      disabledReason="Ấn triện này chưa có bản lưu."
                      hint="Xóa vĩnh viễn mốc này"
                      onClick={() => handleClearSlot(slot)}
                    >
                      Xóa
                    </ImperialButton>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Ba mốc tự động: quay lui một tháng nếu lỡ tay */}
        <div>
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <h3 className="font-display text-sm font-bold text-[#D4AF37]">Ba Mốc Tự Động</h3>
            <span className="text-xs text-[#C7B391]">Ghi sau mỗi thay đổi, xoay theo tháng</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {slots
              .filter((m) => m.id.startsWith('auto'))
              .map((meta) => (
                <div
                  key={meta.id}
                  className="p-3 rounded border border-[#5C4328]/70 bg-[#140B09] flex flex-col gap-2"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display text-sm font-bold text-[#F4EAD5]">
                      {meta.label}
                    </span>
                    <span className="font-mono-num text-xs text-[#D4AF37] shrink-0">
                      v{meta.version}
                    </span>
                  </div>
                  <div className="text-xs text-[#C7B391] min-h-[32px]">
                    {meta.dynastyName} · {meta.eraName} năm {meta.year} · Tháng {meta.month}
                    <br />
                    <span className="font-mono-num">
                      {meta.savedAt ? new Date(meta.savedAt).toLocaleString('vi-VN') : '—'}
                    </span>
                  </div>
                  <ImperialButton
                    variant="jade"
                    size="sm"
                    icon={<HardDriveDownload className="w-4 h-4 text-jade-light" />}
                    hint="Quay lui về mốc này"
                    onClick={() => handleLoadSlot(meta.id)}
                  >
                    Nạp mốc này
                  </ImperialButton>
                </div>
              ))}
            {slots.filter((m) => m.id.startsWith('auto')).length === 0 && (
              <p className="text-xs text-[#C7B391] sm:col-span-3">Chưa có mốc tự động nào.</p>
            )}
          </div>
        </div>

        {/* Chronicle List */}
        <div>
          <h3 className="font-display text-sm font-bold text-[#D4AF37] mb-2">Biên Niên Sử Triều Đại</h3>
          <div className="space-y-2 max-h-64 overflow-y-auto imperial-scroll pr-1">
            {state.chronicle.map((entry) => (
              <div key={entry.id} className="p-3 rounded border border-[#5C4328]/40 bg-[#140B09] text-xs">
                <div className="flex items-center justify-between text-[#D4AF37] font-mono-num mb-0.5">
                  <span>{entry.dateLabel}</span>
                  <span>{entry.category}</span>
                </div>
                <div className="text-[#F4EAD5] leading-relaxed">{entry.text}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="pt-2 border-t border-[#D4AF37]/20 flex justify-end">
          <ImperialButton
            variant="crimson"
            size="md"
            icon={<Home className="w-4 h-4 text-gold-pale" />}
            hint="Tiến trình đã được tự động lưu"
            onClick={() => {
              imperialAudio.playClick();
              onExitToTitle();
            }}
          >
            Về Màn Hình Chính
          </ImperialButton>
        </div>
      </div>
    </ModalShell>
  );
}
