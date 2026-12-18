import { useMemo, useState } from 'react';
import {
  Baby,
  Crown,
  Gift,
  Heart,
  Lock,
  Sparkles,
  TrendingDown,
  TrendingUp,
  UserPlus,
  X,
} from 'lucide-react';
import { HAREM_RANKS } from '../engine/initialData';
import type { HaremActionType } from '../engine/simulation';
import type { GameState, HaremRankLevel } from '../engine/types';
import { ImperialButton } from './ImperialButton';
import { PortraitFrame } from './PortraitFrame';
import { useToast } from './ToastProvider';
import { imperialAudio } from '../utils/audio';
import { ModalShell } from './ModalShell';

interface HaremModalProps {
  state: GameState;
  onClose: () => void;
  onSelectConsort: () => { message: string; error?: string };
  onHaremAction: (consortId: string, action: HaremActionType) => { message: string; error?: string };
}

export function HaremModal({ state, onClose, onSelectConsort, onHaremAction }: HaremModalProps) {
  const consorts = useMemo(
    () =>
      [...(state.harem ?? [])]
        .filter((c) => c.isAlive)
        .sort((a, b) => a.rankLevel - b.rankLevel),
    [state.harem]
  );

  const [selectedId, setSelectedId] = useState<string>(consorts[0]?.id ?? '');
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);
  const { pushToast } = useToast();

  const noEnergy = state.emperor.actionPoints < 1;

  const selected = consorts.find((c) => c.id === selectedId) ?? consorts[0];

  const handleSelectNew = () => {
    const res = onSelectConsort();
    if (res.error) {
      setFeedback({ text: res.error, isError: true });
      pushToast({ text: res.error, tone: 'negative' });
    } else {
      imperialAudio.playSealStamp();
      setFeedback({ text: res.message, isError: false });
      pushToast({ text: res.message || 'Đã tuyển tú phi tần mới.', tone: 'positive' });
    }
  };

  const handleAction = (action: HaremActionType) => {
    if (!selected) return;
    const res = onHaremAction(selected.id, action);
    if (res.error) {
      setFeedback({ text: res.error, isError: true });
      pushToast({ text: res.error, tone: 'negative' });
    } else {
      imperialAudio.playSealStamp();
      setFeedback({ text: res.message, isError: false });
      const deltas: Record<HaremActionType, string> = {
        VISIT: '−1 Tinh lực · +14 Sủng ái',
        REWARD: '−12.000 lượng · +12 Sủng ái',
        PROMOTE: '−1 Tinh lực · Thăng bậc',
        DEMOTE: '−1 Tinh lực · Giáng bậc',
        COLD_PALACE: selected.isInColdPalace ? 'Ân xá rời Lãnh cung' : '−1 Tinh lực · Nhập Lãnh cung',
      };
      pushToast({ text: deltas[action], tone: action === 'COLD_PALACE' && !selected.isInColdPalace ? 'negative' : 'positive' });
    }
  };

  const prevRankLabel = selected && selected.rankLevel > 1
    ? HAREM_RANKS[(selected.rankLevel - 1) as HaremRankLevel].label
    : null;
  const nextRankLabel = selected && selected.rankLevel < 8
    ? HAREM_RANKS[(selected.rankLevel + 1) as HaremRankLevel].label
    : null;

  return (
    <ModalShell onClose={onClose} maxWidth="max-w-5xl" maxHeight="max-h-[92vh]" ariaLabel="Hậu Cung">
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-[#D4AF37]/30 bg-[#281316]">
        <div>
          <h2 className="font-display text-base sm:text-lg font-bold text-[#D4AF37]">
            Lục Cung Hậu Viện · Bát Bậc Sắc Phong
          </h2>
          <p className="text-xs text-[#D7C4A3]/80 font-mono-num">
            Phi tần: {consorts.length}/12 · Tinh lực: {state.emperor.actionPoints}/{state.emperor.maxActionPoints} · Quốc khố:{' '}
            {state.nation.treasury.toLocaleString('vi-VN')} lượng
          </p>
        </div>

        <div className="flex items-center gap-2">
          <ImperialButton
            variant="crimson"
            size="sm"
            icon={<UserPlus className="w-4 h-4 text-gold-bright" />}
            cost={{ silver: 20000 }}
            disabled={noEnergy || state.nation.treasury < 20000}
            disabledReason={
              noEnergy
                ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                : 'Quốc khố cần ít nhất 20.000 lượng để mở lễ Tuyển tú.'
            }
            className="whitespace-nowrap"
            onClick={handleSelectNew}
          >
            Tuyển Tú
          </ImperialButton>

          <button
            type="button"
            onClick={() => {
              imperialAudio.playClick();
              onClose();
            }}
            className="min-h-[44px] min-w-[44px] px-2.5 rounded border border-[#7A5C38] text-[#F4EAD5] hover:border-[#D4AF37] flex items-center justify-center cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto imperial-scroll grid grid-cols-1 md:grid-cols-12">
        {/* Left Consort Roster */}
        <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-[#D4AF37]/20 p-3 space-y-2 max-h-[34vh] md:max-h-none overflow-y-auto imperial-scroll">
          {consorts.map((consort) => (
            <button
              key={consort.id}
              type="button"
              onClick={() => {
                imperialAudio.playClick();
                setSelectedId(consort.id);
                setFeedback(null);
              }}
              className={`w-full min-h-[64px] p-2.5 rounded border text-left transition-colors flex items-center gap-3 cursor-pointer ${
                selected?.id === consort.id
                  ? 'border-[#D4AF37] bg-[#3A181F]'
                  : 'border-[#5C4328]/50 bg-[#140B09] hover:border-[#D4AF37]/50'
              }`}
            >
              <PortraitFrame src={consort.portrait} alt={consort.name} sizeClass="w-12 h-12" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-sm text-[#F4EAD5] truncate">
                    {consort.name}
                  </span>
                  <span className="text-xs text-[#F5D061] whitespace-nowrap shrink-0">
                    {consort.rankLabel}
                  </span>
                </div>
                <div className="text-xs text-[#C7B391] font-mono-num mt-0.5 truncate">
                  Sủng {consort.favor} · Ngoại thích {consort.familyPower}
                  {consort.pregnancyMonths > 0 ? ` · Thai ${consort.pregnancyMonths}/9 tháng` : ''}
                  {consort.isInColdPalace ? ' · Lãnh cung' : ''}
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* Right Consort Detail & Imperial Actions */}
        <div className="md:col-span-7 p-4 sm:p-6 space-y-4">
          {selected ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-4 border-b border-[#D4AF37]/20">
                <PortraitFrame src={selected.portrait} alt={selected.name} sizeClass="w-20 h-20" />
                <div className="flex-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h3 className="font-display text-xl font-bold text-[#F4EAD5]">{selected.name}</h3>
                    <span className="text-sm font-semibold text-[#F5D061]">
                      Bậc {selected.rankLevel}/8 · {selected.rankLabel}
                    </span>
                  </div>
                  <div className="text-xs text-[#C7B391] mt-1 font-mono-num">
                    {selected.age} tuổi · Xuất thân: {selected.clanName} · Hoàng tự: {selected.childrenCount}
                  </div>
                  <div className="text-xs text-[#E8D8B8] mt-1">
                    Tính cách: {selected.traits.join(' · ')}
                    {selected.isInColdPalace ? ' · Đang bị giam tại Lãnh cung' : ''}
                  </div>
                </div>
              </div>

              {selected.pregnancyMonths > 0 && (
                <div className="p-3 rounded border border-[#D4AF37]/70 bg-[#2C1822] text-xs text-[#FDE68A] flex items-center gap-2.5">
                  <Baby className="w-4 h-4 text-[#F472B6] shrink-0" />
                  <span>
                    Đang mang long thai tháng thứ <strong className="font-mono-num">{selected.pregnancyMonths}/9</strong>. Đến tháng thứ 9 sẽ hạ sinh hoàng tự.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                {[
                  { label: 'Sủng ái', val: selected.favor },
                  { label: 'Dung mạo', val: selected.charm },
                  { label: 'Đức hạnh', val: selected.virtue },
                  { label: 'Thế lực gia tộc', val: selected.familyPower },
                ].map((stat) => (
                  <div key={stat.label} className="p-2.5 rounded border border-[#5C4328]/50 bg-[#140B09]">
                    <div className="text-xs text-[#C7B391]">{stat.label}</div>
                    <div className="font-mono-num text-lg font-bold text-[#F4EAD5] mt-0.5">{stat.val}</div>
                  </div>
                ))}
              </div>

              {feedback && (
                <div
                  className={`p-3 rounded text-xs border ${
                    feedback.isError
                      ? 'bg-[#450A0A] border-[#DC2626] text-[#FECACA]'
                      : 'bg-[#132A1F] border-[#2D6A4F] text-[#D1FAE5]'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <ImperialButton
                  variant="crimson"
                  size="md"
                  icon={<Heart className="w-4 h-4 text-[#F472B6]" />}
                  cost={{ ap: 1 }}
                  hint="+14 Sủng ái · Cơ hội long thai"
                  disabled={noEnergy || selected.isInColdPalace}
                  disabledReason={
                    noEnergy
                      ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                      : 'Phi tần đang ở Lãnh cung, không thể thị tẩm.'
                  }
                  onClick={() => handleAction('VISIT')}
                >
                  Thị tẩm hậu cung
                </ImperialButton>

                <ImperialButton
                  variant="gold"
                  size="md"
                  icon={<Gift className="w-4 h-4 text-gold-bright" />}
                  cost={{ ap: 1, silver: 12000 }}
                  hint="+12 Sủng ái · An lòng ngoại thích"
                  disabled={noEnergy || state.nation.treasury < 12000}
                  disabledReason={
                    noEnergy
                      ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                      : 'Quốc khố cần ít nhất 12.000 lượng để ban thưởng.'
                  }
                  onClick={() => handleAction('REWARD')}
                >
                  Ban thưởng
                </ImperialButton>

                <ImperialButton
                  variant="ghost"
                  size="md"
                  icon={
                    selected.rankLevel === 2 ? (
                      <Crown className="w-4 h-4 text-gold-bright" />
                    ) : (
                      <TrendingUp className="w-4 h-4 text-positive" />
                    )
                  }
                  cost={{ ap: 1 }}
                  hint={
                    prevRankLabel
                      ? `Sắc phong ${prevRankLabel} · +10 Sủng · +8 Ngoại thích`
                      : 'Đã ở ngôi Hoàng hậu'
                  }
                  disabled={noEnergy || !prevRankLabel}
                  disabledReason={
                    noEnergy
                      ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                      : 'Đã ở ngôi Hoàng hậu, không thể thăng thêm.'
                  }
                  onClick={() => handleAction('PROMOTE')}
                >
                  {prevRankLabel ? `Sắc phong ${prevRankLabel}` : 'Đã ở ngôi Hoàng hậu'}
                </ImperialButton>

                <ImperialButton
                  variant="ghost"
                  size="md"
                  icon={<TrendingDown className="w-4 h-4 text-warning" />}
                  cost={{ ap: 1 }}
                  hint={
                    nextRankLabel
                      ? `Giáng xuống ${nextRankLabel} · Giảm thế lực ngoại thích`
                      : 'Bậc thấp nhất'
                  }
                  disabled={noEnergy || !nextRankLabel}
                  disabledReason={
                    noEnergy
                      ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                      : 'Đã ở bậc thấp nhất, không thể giáng thêm.'
                  }
                  onClick={() => handleAction('DEMOTE')}
                >
                  {nextRankLabel ? `Giáng xuống ${nextRankLabel}` : 'Bậc thấp nhất'}
                </ImperialButton>

                <ImperialButton
                  variant="crimson"
                  size="md"
                  fullWidth
                  className="sm:col-span-2"
                  icon={
                    selected.isInColdPalace ? (
                      <Sparkles className="w-4 h-4 text-jade-light" />
                    ) : (
                      <Lock className="w-4 h-4 text-negative" />
                    )
                  }
                  cost={{ ap: 1 }}
                  hint={
                    selected.isInColdPalace
                      ? 'Ân xá rời Lãnh cung, khôi phục danh phận'
                      : 'Răn đe hậu cung, giảm mạnh uy thế gia tộc ngoại thích'
                  }
                  disabled={noEnergy}
                  disabledReason="Hết Tinh lực — kết thúc tháng để hồi phục."
                  onClick={() => handleAction('COLD_PALACE')}
                >
                  {selected.isInColdPalace ? 'Ân xá rời Lãnh cung' : 'Đưa vào Lãnh cung'}
                </ImperialButton>
              </div>
            </>
          ) : (
            <p className="text-sm text-[#C7B391]">Hậu cung hiện chưa có phi tần. Hãy mở lễ Tuyển tú.</p>
          )}
        </div>
      </div>
    </ModalShell>
  );
}
