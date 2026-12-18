import { useState } from 'react';
import { CheckCircle2, ScrollText, Sparkles, X } from 'lucide-react';
import { buildInitialEventChains } from '../engine/initialData';
import type { GameState } from '../engine/types';
import { ImperialButton } from './ImperialButton';
import { useToast } from './ToastProvider';
import { imperialAudio } from '../utils/audio';
import { ModalShell } from './ModalShell';

interface DynamicEventModalProps {
  state: GameState;
  onClose: () => void;
  onResolveEvent: (optionId: string) => { message: string; error?: string };
}

export function DynamicEventModal({
  state,
  onClose,
  onResolveEvent,
}: DynamicEventModalProps) {
  const pendingEvent = state.pendingDynamicEvent ?? null;
  const chains = state.eventChains ?? buildInitialEventChains();
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const { pushToast } = useToast();
  const noEnergy = state.emperor.actionPoints < 1;
  const treasury = state.nation.treasury;
  const foodStock = state.nation.foodStock;

  const handleChoose = (optionId: string) => {
    const option = pendingEvent?.options.find((o) => o.id === optionId);
    const res = onResolveEvent(optionId);
    if (res.error) {
      setNotice({ text: res.error, isError: true });
      pushToast({ text: res.error, tone: 'negative' });
    } else {
      imperialAudio.playSealStamp();
      setNotice({ text: `Đã ban chỉ xử lý: ${res.message}`, isError: false });
      const deltas: string[] = [];
      if (option) {
        if (option.apCost > 0) deltas.push(`−${option.apCost} Tinh lực`);
        if (option.treasuryDelta !== 0) {
          const v = option.treasuryDelta;
          deltas.push(`${v > 0 ? '+' : '−'}${Math.abs(v).toLocaleString('vi-VN')} lượng`);
        }
        if (option.foodDelta !== 0) {
          const v = option.foodDelta;
          deltas.push(`${v > 0 ? '+' : '−'}${Math.abs(v).toLocaleString('vi-VN')} thạch`);
        }
      }
      pushToast({
        text: deltas.length ? `Biến cố đã xử lý · ${deltas.join(' · ')}` : 'Biến cố đã được xử lý.',
        tone: 'positive',
      });
    }
  };

  return (
    <ModalShell onClose={onClose} maxWidth="max-w-3xl" maxHeight="max-h-[92vh]" ariaLabel="Biến Cố Triều Đại">
      <header className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#D4AF37]/30 bg-[#261612] gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-base sm:text-lg font-bold text-[#D4AF37] flex items-center gap-2 truncate">
            <Sparkles className="w-5 h-5 shrink-0" />
            <span className="truncate">Biến Cố Triều Đại & Chuỗi Sự Kiện Động</span>
          </h2>
          <p className="text-xs text-[#C7B391] font-mono-num truncate">
            Quốc khố: {state.nation.treasury.toLocaleString('vi-VN')} lượng · Tinh lực:{' '}
            {state.emperor.actionPoints}/{state.emperor.maxActionPoints}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            imperialAudio.playClick();
            onClose();
          }}
          className="min-h-[44px] min-w-[44px] px-3 rounded border border-[#7A5C38] text-[#F4EAD5] hover:border-[#D4AF37] flex items-center justify-center cursor-pointer shrink-0"
          aria-label="Đóng"
        >
          <X className="w-4 h-4" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto imperial-scroll p-4 sm:p-5 space-y-5">
        {notice && (
          <div
            className={`p-3 rounded border text-xs ${
              notice.isError
                ? 'border-[#B91C1C]/70 bg-[#3B1212] text-[#FECACA]'
                : 'border-[#D4AF37]/45 bg-[#261612] text-[#FDE68A]'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Pending Interactive Branching Event */}
        {pendingEvent ? (
          <section className="p-4 sm:p-5 rounded-lg border border-[#D4AF37] bg-[#241410] space-y-4">
            <div className="space-y-1 border-b border-[#5C4328]/60 pb-3">
              <div className="text-xs font-mono-num text-[#F5D061]">
                {pendingEvent.category} · Hồi {pendingEvent.stage}/{pendingEvent.totalStages} · Khởi trình bởi{' '}
                {pendingEvent.narratorName} ({pendingEvent.narratorDepartment})
              </div>
              <h3 className="font-display text-lg sm:text-xl font-bold text-[#FFF3D6]">
                {pendingEvent.title}
              </h3>
            </div>

            <p className="text-sm text-[#F4EAD5] leading-relaxed bg-[#140B09] p-3.5 rounded border border-[#5C4328]/50">
              {pendingEvent.summary}
            </p>

            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-[#D4AF37]">
                Ngự Phê Quyết Sách Phân Nhánh
              </div>
              {pendingEvent.options.map((opt) => {
                const shortSilver = opt.treasuryDelta < 0 && treasury < -opt.treasuryDelta;
                const shortFood = opt.foodDelta < 0 && foodStock < -opt.foodDelta;
                const gains: string[] = [];
                if (opt.treasuryDelta > 0) gains.push(`+${opt.treasuryDelta.toLocaleString('vi-VN')} lượng`);
                if (opt.foodDelta > 0) gains.push(`+${opt.foodDelta.toLocaleString('vi-VN')} thạch`);
                return (
                  <ImperialButton
                    key={opt.id}
                    variant={opt.treasuryDelta > 0 || opt.foodDelta > 0 ? 'jade' : 'ghost'}
                    size="lg"
                    fullWidth
                    cost={{
                      ap: opt.apCost > 0 ? opt.apCost : undefined,
                      silver: opt.treasuryDelta < 0 ? -opt.treasuryDelta : undefined,
                      grain: opt.foodDelta < 0 ? -opt.foodDelta : undefined,
                    }}
                    hint={
                      <>
                        {opt.description}
                        {gains.length > 0 && (
                          <span className="block text-positive">Thu về: {gains.join(' · ')}</span>
                        )}
                      </>
                    }
                    disabled={noEnergy || shortSilver || shortFood}
                    disabledReason={
                      noEnergy
                        ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                        : shortSilver
                        ? 'Quốc khố không đủ lượng cho quyết sách này.'
                        : 'Kho lương không đủ thạch cho quyết sách này.'
                    }
                    onClick={() => handleChoose(opt.id)}
                  >
                    {opt.label}
                  </ImperialButton>
                );
              })}
            </div>
          </section>
        ) : (
          <section className="p-4 rounded-lg border border-[#5C4328]/70 bg-[#140B09] flex items-center gap-3 text-xs text-[#E8D8B8]">
            <ScrollText className="w-5 h-5 text-[#D4AF37] shrink-0" />
            <div>
              Hiện tại triều đình chưa có biến cố phân nhánh nào chờ xử lý trong tháng này. Các hồi tiếp theo sẽ tự động kích hoạt khi sang tháng mới tùy theo cục diện trị quốc.
            </div>
          </section>
        )}

        {/* Multi-Month Event Chains Progress Tracker */}
        <section className="space-y-2.5">
          <h4 className="font-display text-sm font-bold text-[#D4AF37]">
            Tiến Độ Các Chuỗi Sự Kiện Lịch Sử Triều Đại
          </h4>
          <div className="grid grid-cols-1 gap-2.5">
            {chains.map((chain) => {
              const isDone = chain.status === 'Đã kết thúc';
              const pct = Math.round((chain.currentStage / Math.max(1, chain.totalStages)) * 100);
              return (
                <div
                  key={chain.chainId}
                  className="p-3.5 rounded border border-[#5C4328]/60 bg-[#140B09] space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono-num text-[#C7B391]">
                        {chain.category} · Hồi {chain.currentStage}/{chain.totalStages}
                        {chain.chosenBranchKey !== 'INIT' ? ` · Nhánh: ${chain.chosenBranchKey}` : ''}
                      </div>
                      <div className="font-display text-sm font-bold text-[#FFF3D6]">{chain.title}</div>
                    </div>
                    <span
                      className={`text-xs font-semibold flex items-center gap-1 whitespace-nowrap ${
                        isDone ? 'text-[#6EE7B7]' : 'text-[#F5D061]'
                      }`}
                    >
                      {isDone && <CheckCircle2 className="w-3.5 h-3.5" />}
                      <span>{chain.status}</span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded bg-[#2B1A14] overflow-hidden">
                    <div
                      className={`h-full transition-all ${isDone ? 'bg-[#10B981]' : 'bg-[#D4AF37]'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </ModalShell>
  );
}
