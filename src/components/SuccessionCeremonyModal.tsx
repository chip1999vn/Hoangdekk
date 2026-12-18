import { useMemo, useState } from 'react';
import { Crown } from 'lucide-react';
import type { GameState } from '../engine/types';
import { ImperialButton } from './ImperialButton';
import { PortraitFrame } from './PortraitFrame';
import { useToast } from './ToastProvider';
import { imperialAudio } from '../utils/audio';
import { ModalShell } from './ModalShell';

interface SuccessionCeremonyModalProps {
  state: GameState;
  onConfirmSuccession: (heirId: string, newEraName: string) => void;
}

export function SuccessionCeremonyModal({ state, onConfirmSuccession }: SuccessionCeremonyModalProps) {
  const candidates = useMemo(
    () =>
      (state.children ?? [])
        .filter((c) => c.isAlive && c.gender === 'Nam')
        .sort((a, b) => {
          if (a.title === 'Thái tử') return -1;
          if (b.title === 'Thái tử') return 1;
          return b.successionSupport - a.successionSupport;
        }),
    [state.children]
  );

  const [selectedId, setSelectedId] = useState<string>(
    state.crownPrinceId && candidates.some((c) => c.id === state.crownPrinceId)
      ? state.crownPrinceId
      : candidates[0]?.id ?? ''
  );
  const [newEraName, setNewEraName] = useState<string>('Thịnh Đức');

  const { pushToast } = useToast();
  const chosen = candidates.find((c) => c.id === selectedId) ?? candidates[0];
  const eraSanitized = newEraName.trim();

  return (
    <ModalShell maxWidth="max-w-2xl" maxHeight="max-h-[92vh]" elevated ariaLabel="Đại Lễ Đăng Cơ">
      <header className="px-5 py-4 border-b border-[#D4AF37]/30 bg-[#2C1410] flex items-center justify-between">
        <div>
          <div className="text-xs text-[#D4AF37] font-mono-num">
            Di Chiếu Kế Vị · Triều {state.nation.dynastyName} (Đời thứ {(state.generation ?? 1) + 1})
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#FFF3D6] mt-0.5">
            Đại Lễ Đăng Cơ Tân Vương
          </h2>
        </div>
        <Crown className="w-6 h-6 text-[#F5D061]" />
      </header>

      <div className="flex-1 overflow-y-auto imperial-scroll p-5 space-y-4">
        <p className="text-xs sm:text-sm text-[#E8D8B8] leading-relaxed">
          Tiên đế {state.emperor.name} đã băng hà. Chọn người kế vị ngai vàng và cải đặt niên hiệu mới để tiếp nối cơ đồ {state.nation.dynastyName}.
        </p>

        <div className="space-y-2.5">
          {candidates.map((heir) => (
            <button
              key={heir.id}
              type="button"
              onClick={() => {
                imperialAudio.playClick();
                setSelectedId(heir.id);
              }}
              className={`w-full p-3 rounded border text-left flex items-center gap-3 cursor-pointer ${
                chosen?.id === heir.id
                  ? 'border-[#D4AF37] bg-[#3A1B16]'
                  : 'border-[#5C4328]/50 bg-[#140B09] hover:border-[#D4AF37]/50'
              }`}
            >
              <PortraitFrame
                src={heir.portrait}
                alt={heir.name}
                sizeClass="w-14 h-14"
                isEmperor={heir.title === 'Thái tử'}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-sm text-[#FFF3D6] truncate">
                    {heir.name}
                  </span>
                  <span className="text-xs font-semibold text-[#F5D061] whitespace-nowrap">
                    {heir.title}
                  </span>
                </div>
                <div className="text-xs text-[#C7B391] font-mono-num mt-0.5">
                  {heir.age} tuổi · Chính trị {heir.politics} · Quân sự {heir.military} · Trí tuệ {heir.intelligence} · Ủng hộ {heir.successionSupport}
                </div>
              </div>
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="newEraInput" className="block text-xs font-semibold text-[#D4AF37]">
            Đặt Niên Hiệu Mới
          </label>
          <input
            id="newEraInput"
            type="text"
            maxLength={24}
            value={newEraName}
            onChange={(e) => setNewEraName(e.target.value)}
            placeholder="Ví dụ: Thịnh Đức, Vĩnh Lịch, Khang Thái..."
            className="w-full min-h-[44px] px-3.5 rounded border border-[#7A5C38] bg-[#140B09] text-sm text-[#FFF3D6] focus:border-[#D4AF37] focus:outline-none"
          />
        </div>
      </div>

      <footer className="px-5 py-3.5 border-t border-[#D4AF37]/25 bg-[#261612] flex justify-end">
        <ImperialButton
          variant="crimson"
          size="lg"
          align="center"
          fullWidth
          className="sm:w-auto"
          icon={<Crown className="w-4 h-4 text-gold-bright" />}
          hint={
            chosen
              ? `${chosen.name} · Niên hiệu ${eraSanitized || '…'}`
              : 'Chưa có hoàng tử nào đủ điều kiện kế vị'
          }
          disabled={!chosen || eraSanitized.length === 0}
          disabledReason={
            !chosen
              ? 'Không có hoàng tử nào đủ điều kiện kế vị.'
              : 'Hãy đặt niên hiệu mới trước khi tuyên chiếu.'
          }
          onClick={() => {
            if (!chosen) return;
            imperialAudio.playMonthGong();
            pushToast({
              text: `Tân vương ${chosen.name} đăng cơ · Niên hiệu ${eraSanitized}`,
              tone: 'positive',
            });
            onConfirmSuccession(chosen.id, eraSanitized);
          }}
        >
          Tuyên Chiếu Đăng Cơ
        </ImperialButton>
      </footer>
    </ModalShell>
  );
}
