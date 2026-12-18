import { useMemo, useState } from 'react';
import { Award, BookOpen, Crown, HeartHandshake, Landmark, Shield, Swords, X } from 'lucide-react';
import { calculateChildEduCost, calculateChildTitleCost, type ChildActionType } from '../engine/simulation';
import type { GameState } from '../engine/types';
import { ImperialButton } from './ImperialButton';
import { PortraitFrame } from './PortraitFrame';
import { useToast } from './ToastProvider';
import { imperialAudio } from '../utils/audio';
import { ModalShell } from './ModalShell';

interface ClanSuccessionModalProps {
  state: GameState;
  onClose: () => void;
  onChildAction: (childId: string, action: ChildActionType) => { message: string; error?: string };
}

export function ClanSuccessionModal({ state, onClose, onChildAction }: ClanSuccessionModalProps) {
  const children = useMemo(
    () => [...(state.children ?? [])].filter((c) => c.isAlive),
    [state.children]
  );
  const eduCost = calculateChildEduCost(state);
  const titleCost = calculateChildTitleCost(state);

  const [selectedId, setSelectedId] = useState<string>(children[0]?.id ?? '');
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);
  const { pushToast } = useToast();
  const noEnergy = state.emperor.actionPoints < 1;
  const treasury = state.nation.treasury;
  const selected = children.find((c) => c.id === selectedId) ?? children[0];
  const isCrownedTitle =
    selected?.title === 'Thân vương' || selected?.title === 'Thái tử' || selected?.title === 'Công chúa';

  const handleAction = (action: ChildActionType) => {
    if (!selected) return;
    const res = onChildAction(selected.id, action);
    if (res.error) {
      setFeedback({ text: res.error, isError: true });
      pushToast({ text: res.error, tone: 'negative' });
    } else {
      imperialAudio.playSealStamp();
      setFeedback({ text: res.message, isError: false });
      pushToast({ text: res.message || 'Đã ban chỉ cho hoàng tự.', tone: 'positive' });
    }
  };

  return (
    <ModalShell onClose={onClose} maxWidth="max-w-5xl" maxHeight="max-h-[92vh]" ariaLabel="Hoàng Thất Tông Nhân">
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-[#D4AF37]/30 bg-[#261612]">
        <div>
          <h2 className="font-display text-base sm:text-lg font-bold text-[#D4AF37]">
            Hoàng Thất Tông Nhân · Bồi Dưỡng & Kế Vị
          </h2>
          <p className="text-xs text-[#D7C4A3]/80 font-mono-num">
            Triều {state.nation.dynastyName} (Đời thứ {state.generation ?? 1}) · Hoàng tự: {children.length} · Tinh lực:{' '}
            {state.emperor.actionPoints}/{state.emperor.maxActionPoints}
          </p>
        </div>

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
      </header>

      <div className="flex-1 overflow-y-auto imperial-scroll grid grid-cols-1 md:grid-cols-12">
        {/* Left Children List */}
        <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-[#D4AF37]/20 p-3 space-y-2 max-h-[34vh] md:max-h-none overflow-y-auto imperial-scroll">
          {children.length === 0 ? (
            <p className="text-xs text-[#C7B391] p-3">
              Hoàng thất hiện chưa có hoàng tử hay công chúa. Hãy ghé Hậu cung thị tẩm để nối dõi tông đường.
            </p>
          ) : (
            children.map((child) => (
              <button
                key={child.id}
                type="button"
                onClick={() => {
                  imperialAudio.playClick();
                  setSelectedId(child.id);
                  setFeedback(null);
                }}
                className={`w-full min-h-[64px] p-2.5 rounded border text-left transition-colors flex items-center gap-3 cursor-pointer ${
                  selected?.id === child.id
                    ? 'border-[#D4AF37] bg-[#3A1B16]'
                    : 'border-[#5C4328]/50 bg-[#140B09] hover:border-[#D4AF37]/50'
                }`}
              >
                <PortraitFrame
                  src={child.portrait}
                  alt={child.name}
                  sizeClass="w-12 h-12"
                  isEmperor={child.title === 'Thái tử'}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm text-[#F4EAD5] truncate">
                      {child.name}
                    </span>
                    <span
                      className={`text-xs whitespace-nowrap shrink-0 font-semibold ${
                        child.title === 'Thái tử' ? 'text-[#F5D061]' : 'text-[#C7B391]'
                      }`}
                    >
                      {child.title}
                    </span>
                  </div>
                  <div className="text-xs text-[#C7B391] font-mono-num mt-0.5 truncate">
                    {child.age} tuổi · Tư chất {child.talent} · Ủng hộ {child.successionSupport}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Right Prince/Princess Inspector */}
        <div className="md:col-span-7 p-4 sm:p-6 space-y-4">
          {selected ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-4 border-b border-[#D4AF37]/20">
                <PortraitFrame
                  src={selected.portrait}
                  alt={selected.name}
                  sizeClass="w-20 h-20"
                  isEmperor={selected.title === 'Thái tử'}
                />
                <div className="flex-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h3 className="font-display text-xl font-bold text-[#F4EAD5]">{selected.name}</h3>
                    <span className="text-sm font-semibold text-[#F5D061]">{selected.title}</span>
                  </div>
                  <div className="text-xs text-[#C7B391] mt-1 font-mono-num">
                    {selected.age} tuổi · Giới tính: {selected.gender} · Sinh mẫu: {selected.motherName} ({selected.motherClan})
                  </div>
                  <div className="text-xs text-[#E8D8B8] mt-1 font-mono-num">
                    Tham vọng: {selected.ambition}/100 · Ủng hộ của triều thần: {selected.successionSupport}/100
                  </div>
                  {selected.marriedToPowerName && (
                    <div className="mt-1.5 inline-flex items-center gap-1.5 px-2 py-1 rounded border border-[#BE185D]/60 bg-[#2E1220] text-xs text-[#FBCFE8]">
                      <HeartHandshake className="w-3.5 h-3.5" />
                      Đã gả cho {selected.marriedToPowerName} (liên hôn bang giao)
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                {[
                  { label: 'Tư chất', val: selected.talent },
                  { label: 'Chính trị', val: selected.politics },
                  { label: 'Quân sự', val: selected.military },
                  { label: 'Trí tuệ', val: selected.intelligence },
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
                  variant="gold"
                  size="md"
                  icon={<Landmark className="w-4 h-4 text-gold-bright" />}
                  cost={{ ap: 1, silver: eduCost }}
                  hint="+6 Chính trị cho hoàng tự"
                  disabled={noEnergy || treasury < eduCost}
                  disabledReason={
                    noEnergy
                      ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                      : `Quốc khố cần ${eduCost.toLocaleString('vi-VN')} lượng thỉnh danh sư.`
                  }
                  onClick={() => handleAction('EDUCATE_POLITICS')}
                >
                  Giảng Đế Vương Thuật
                </ImperialButton>

                <ImperialButton
                  variant="crimson"
                  size="md"
                  icon={<Swords className="w-4 h-4 text-gold-pale" />}
                  cost={{ ap: 1, silver: eduCost }}
                  hint="+6 Quân sự cho hoàng tự"
                  disabled={noEnergy || treasury < eduCost}
                  disabledReason={
                    noEnergy
                      ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                      : `Quốc khố cần ${eduCost.toLocaleString('vi-VN')} lượng thỉnh danh sư.`
                  }
                  onClick={() => handleAction('EDUCATE_MILITARY')}
                >
                  Rèn Binh Pháp & Kỵ Xạ
                </ImperialButton>

                <ImperialButton
                  variant="ghost"
                  size="md"
                  icon={<BookOpen className="w-4 h-4 text-[#60A5FA]" />}
                  cost={{ ap: 1, silver: eduCost }}
                  hint="+6 Trí tuệ cho hoàng tự"
                  disabled={noEnergy || treasury < eduCost}
                  disabledReason={
                    noEnergy
                      ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                      : `Quốc khố cần ${eduCost.toLocaleString('vi-VN')} lượng thỉnh danh sư.`
                  }
                  onClick={() => handleAction('EDUCATE_INTEL')}
                >
                  Khai Giảng Kinh Sử
                </ImperialButton>

                <ImperialButton
                  variant="jade"
                  size="md"
                  icon={<Award className="w-4 h-4 text-jade-light" />}
                  cost={{ ap: 1, silver: titleCost }}
                  hint="+12 Ủng hộ triều thần"
                  disabled={noEnergy || isCrownedTitle || treasury < titleCost}
                  disabledReason={
                    noEnergy
                      ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                      : isCrownedTitle
                      ? 'Hoàng tự đã có tước vị, không thể phong thêm.'
                      : `Quốc khố cần ${titleCost.toLocaleString('vi-VN')} lượng tổ chức lễ phong tước.`
                  }
                  onClick={() => handleAction('GRANT_TITLE')}
                >
                  Phong Tước Vương
                </ImperialButton>

                {selected.gender === 'Nam' && (
                  <ImperialButton
                    variant="crimson"
                    size="lg"
                    fullWidth
                    className="sm:col-span-2"
                    icon={<Crown className="w-5 h-5 text-gold-bright" />}
                    cost={{ ap: 1 }}
                    hint={
                      selected.title === 'Thái tử'
                        ? 'Đang là Đông Cung Hoàng Thái Tử'
                        : '+6 Ổn định · Các hoàng tử tham vọng có thể bất mãn'
                    }
                    disabled={noEnergy || selected.title === 'Thái tử'}
                    disabledReason={
                      noEnergy
                        ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                        : 'Hoàng tử đã là Đông Cung Thái Tử.'
                    }
                    onClick={() => handleAction('CROWN_PRINCE')}
                  >
                    {selected.title === 'Thái tử'
                      ? 'Đang là Đông Cung Hoàng Thái Tử'
                      : 'Sắc Lập Hoàng Thái Tử'}
                  </ImperialButton>
                )}
              </div>

              <div className="p-3 rounded border border-[#5C4328]/40 bg-[#140B09] text-xs text-[#C7B391] flex items-start gap-2">
                <Shield className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
                <span>
                  Khi Bệ hạ băng hà, triều đại sẽ tự động chuyển giao sang đời kế tiếp nếu có Thái tử hoặc Hoàng tử nối ngôi.
                </span>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </ModalShell>
  );
}
