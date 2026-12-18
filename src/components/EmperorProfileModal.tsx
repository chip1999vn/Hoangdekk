import React, { useState } from 'react';
import { BookOpen, Compass, HeartPulse, Music, Swords, X } from 'lucide-react';
import type { CultivationActivity, GameState } from '../engine/types';
import {
  calculateImperialExamCost,
  calculatePeaceGiftCost,
  getImperialAdminMultiplier,
  getImperialAgriMultiplier,
  getImperialWarMultiplier,
  getPrestigeCommerceMultiplier,
  REST_COOLDOWN_MONTHS,
} from '../engine/simulation';
import { ImperialButton } from './ImperialButton';
import { PortraitFrame } from './PortraitFrame';
import { useToast } from './ToastProvider';
import { imperialAudio } from '../utils/audio';
import { ModalShell } from './ModalShell';

interface EmperorProfileModalProps {
  state: GameState;
  onClose: () => void;
  onRest: () => string | null;
  onCultivate: (activity: CultivationActivity) => { message: string; error?: string };
}

const CULTIVATION_ACTIVITIES: Array<{
  id: CultivationActivity;
  title: string;
  silverCost: number;
  effectLabel: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'READ_BOOKS',
    title: 'Đọc Sách Kinh Sử',
    silverCost: 0,
    effectLabel: 'Trí tuệ +3 · Chính trị +2',
    icon: <BookOpen className="w-4 h-4 text-[#93C5FD]" />,
  },
  {
    id: 'MARTIAL_DRILL',
    title: 'Luyện Võ Diễn Binh',
    silverCost: 0,
    effectLabel: 'Quân sự +3 · Sức khỏe +3',
    icon: <Swords className="w-4 h-4 text-[#FCA5A5]" />,
  },
  {
    id: 'ROYAL_HUNT',
    title: 'Đi Săn Hoàng Gia',
    silverCost: 8000,
    effectLabel: 'Uy vọng +4 · Quân sự +2 · Sức khỏe +4',
    icon: <Compass className="w-4 h-4 text-[#FBBF24]" />,
  },
  {
    id: 'LISTEN_MUSIC',
    title: 'Nghe Nhã Nhạc',
    silverCost: 0,
    effectLabel: 'Sức khỏe +6 · Mị lực +3 · Ổn định +1',
    icon: <Music className="w-4 h-4 text-[#F472B6]" />,
  },
];

export function EmperorProfileModal({ state, onClose, onRest, onCultivate }: EmperorProfileModalProps) {
  const { emperor, date, nation } = state;
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);
  const { pushToast } = useToast();

  const noEnergy = emperor.actionPoints < 1;
  const restLast = state.lastRestAtMonth;
  const restCooldownLeft =
    typeof restLast === 'number'
      ? Math.max(0, REST_COOLDOWN_MONTHS - (state.date.totalMonthsElapsed - restLast))
      : 0;
  const restDisabledReason = noEnergy
    ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
    : restCooldownLeft > 0
    ? `Thái y viện khuyên chờ — còn ${restCooldownLeft} tháng nữa mới nên tĩnh dưỡng lại.`
    : undefined;

  const handleRest = () => {
    const err = onRest();
    if (err) {
      imperialAudio.playClick();
      setNotice({ text: err, isError: true });
      pushToast({ text: err, tone: 'negative' });
    } else {
      imperialAudio.playScrollOpen();
      setNotice({
        text: 'Bệ hạ đã tĩnh dưỡng điều hòa khí huyết, long thể hồi phục +8 điểm.',
        isError: false,
      });
      pushToast({ text: '−1 Tinh lực · +8 Sức khỏe long thể', tone: 'positive' });
    }
  };

  const handleCultivate = (activity: CultivationActivity) => {
    const res = onCultivate(activity);
    if (res.error) {
      imperialAudio.playClick();
      setNotice({ text: res.error, isError: true });
      pushToast({ text: res.error, tone: 'negative' });
    } else {
      imperialAudio.playSealStamp();
      setNotice({ text: res.message, isError: false });
      const act = CULTIVATION_ACTIVITIES.find((a) => a.id === activity);
      pushToast({
        text: act ? `${act.title} · ${act.effectLabel}` : res.message || 'Đã tu dưỡng.',
        tone: 'positive',
      });
    }
  };

  return (
    <ModalShell onClose={onClose} maxWidth="max-w-3xl" maxHeight="max-h-[92vh]" ariaLabel="Ngọc Điệp · Hồ Sơ & Tu Dưỡng">
      <header className="flex items-center justify-between px-5 py-3.5 border-b border-[#D4AF37]/30 bg-[#261612]">
        <h2 className="font-display text-lg font-bold text-[#D4AF37]">Ngọc Điệp · Hồ Sơ & Tu Dưỡng</h2>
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
        {/* Header Identity */}
        <div className="flex flex-col sm:flex-row gap-5 items-center sm:items-start p-4 rounded border border-[#7A5C38]/50 bg-[#140B09]">
          <PortraitFrame src={emperor.portrait} alt={emperor.name} sizeClass="w-28 h-28" isEmperor />
          <div className="flex-1 text-center sm:text-left">
            <div className="text-xs text-[#D4AF37] font-medium">
              {nation.dynastyName} · Niên hiệu {date.eraName} năm thứ {date.year} · Độ khó {state.difficulty ?? 'Thái Bình'}
            </div>
            <h3 className="font-display text-2xl font-bold text-[#F4EAD5] mt-0.5">
              {emperor.title} {emperor.name}
            </h3>
            <div className="text-xs text-[#C7B391] mt-1 font-mono-num">
              {emperor.age} tuổi · Sinh ngày {emperor.birthDay} tháng {emperor.birthMonth} · Định hướng: {emperor.focus}
            </div>
            <div className="text-xs text-[#E8D8B8] mt-1.5">
              Tính cách: {emperor.traits.join(' · ')}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-center sm:justify-start gap-3">
              <ImperialButton
                variant="jade"
                size="md"
                icon={<HeartPulse className="w-4 h-4 text-jade-light" />}
                cost={{ ap: 1 }}
                hint={
                  restCooldownLeft > 0
                    ? `Hồi chiêu: còn ${restCooldownLeft} tháng`
                    : '+8 Sức khỏe long thể'
                }
                disabled={noEnergy || restCooldownLeft > 0}
                disabledReason={restDisabledReason}
                onClick={handleRest}
              >
                Tĩnh dưỡng long thể
              </ImperialButton>
            </div>
          </div>
        </div>

        {notice && (
          <div
            className={`p-3 rounded border text-xs ${
              notice.isError
                ? 'border-[#DC2626] bg-[#3B1010] text-[#FECACA]'
                : 'border-[#D4AF37]/40 bg-[#261612] text-[#FDE68A]'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Core Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {[
            { label: 'Sức khỏe long thể', value: `${emperor.health}/${emperor.maxHealth}` },
            { label: 'Tinh lực tháng này', value: `${emperor.actionPoints}/${emperor.maxActionPoints}` },
            { label: 'Uy vọng thiên hạ', value: `${emperor.prestige}/100` },
            { label: 'Chính trị', value: emperor.politics },
            { label: 'Quân sự', value: emperor.military },
            { label: 'Trí tuệ / Mị lực', value: `${emperor.intelligence} / ${emperor.charisma}` },
          ].map((item) => (
            <div key={item.label} className="p-3 rounded border border-[#5C4328]/50 bg-[#140B09]">
              <div className="text-xs text-[#C7B391]">{item.label}</div>
              <div className="font-mono-num text-lg font-bold text-[#F4EAD5] mt-1">{item.value}</div>
            </div>
          ))}
        </div>

        {/* Stat Effects Explained */}
        <div className="p-3.5 rounded border border-[#7A5C38]/50 bg-[#140B09] text-xs space-y-1.5">
          <div className="font-display text-sm font-bold text-[#D4AF37] flex items-center justify-between gap-2">
            <span>Ảnh Hưởng Của Long Uy</span>
            <span className="font-mono-num text-xs text-[#F5D061]">
              Uy vọng quốc gia {nation.nationalPrestige}/100
            </span>
          </div>
          <div className="text-[#C7B391]">
            <span className="text-[#F4EAD5] font-semibold">Chính trị {emperor.politics}:</span> sản lượng
            lương thực {getImperialAgriMultiplier(state) >= 1 ? '+' : ''}
            {Math.round((getImperialAgriMultiplier(state) - 1) * 100)}% · thuế điền thổ{' '}
            {getImperialAdminMultiplier(state) >= 1 ? '+' : ''}
            {Math.round((getImperialAdminMultiplier(state) - 1) * 100)}%.
          </div>
          <div className="text-[#C7B391]">
            <span className="text-[#F4EAD5] font-semibold">Quân sự {emperor.military}:</span> chiến lực
            chiến dịch và chất lượng tướng chiêu mộ {getImperialWarMultiplier(state) >= 1 ? '+' : ''}
            {Math.round((getImperialWarMultiplier(state) - 1) * 100)}%.
          </div>
          <div className="text-[#C7B391]">
            <span className="text-[#F4EAD5] font-semibold">Trí tuệ {emperor.intelligence}:</span> chi phí
            Khoa cử {calculateImperialExamCost(state).toLocaleString('vi-VN')} lượng · mật vụ giảm tới 30%.
          </div>
          <div className="text-[#C7B391]">
            <span className="text-[#F4EAD5] font-semibold">Mị lực {emperor.charisma}:</span> lễ vật hòa
            đàm còn {calculatePeaceGiftCost(state, 'Giao chiến').toLocaleString('vi-VN')} lượng (thời chiến)
            · ban thưởng quân đoàn thêm sĩ khí.
          </div>
          <div className="text-[#C7B391]">
            <span className="text-[#F4EAD5] font-semibold">Uy vọng quốc gia:</span> thuế thương nghiệp{' '}
            +{Math.round((getPrestigeCommerceMultiplier(state) - 1) * 1000) / 10}% và giảm thêm chi phí
            ngoại giao.
          </div>
        </div>

        {/* Emperor Self-Cultivation Activities */}
        <div>
          <div className="flex items-baseline justify-between gap-2 mb-2.5">
            <h4 className="font-display text-sm font-bold text-[#D4AF37]">
              Tu Dưỡng Đế Vương · Hoạt Động Cá Nhân
            </h4>
            <span className="text-xs font-mono-num text-[#C7B391]">
              Đã tu dưỡng {state.reignStats?.cultivationCount ?? 0} lần
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {CULTIVATION_ACTIVITIES.map((act) => {
              const shortSilver = act.silverCost > 0 && nation.treasury < act.silverCost;
              return (
                <ImperialButton
                  key={act.id}
                  variant={act.silverCost > 0 ? 'gold' : 'ghost'}
                  size="md"
                  icon={act.icon}
                  cost={{ ap: 1, silver: act.silverCost || undefined }}
                  hint={act.effectLabel}
                  disabled={noEnergy || shortSilver}
                  disabledReason={
                    noEnergy
                      ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                      : shortSilver
                      ? `Quốc khố cần ${act.silverCost.toLocaleString('vi-VN')} lượng cho chuyến đi săn.`
                      : undefined
                  }
                  onClick={() => handleCultivate(act.id)}
                >
                  {act.title}
                </ImperialButton>
              );
            })}
          </div>
        </div>

        {/* Personal Chronicle Preview */}
        <div>
          <h4 className="font-display text-sm font-bold text-[#D4AF37] mb-2">Sự Kiện Triều Đại Gần Đây</h4>
          <div className="space-y-2">
            {state.chronicle.slice(0, 6).map((c) => (
              <div key={c.id} className="p-3 rounded border border-[#5C4328]/40 bg-[#140B09] text-xs">
                <span className="font-mono-num text-[#D4AF37]">{c.dateLabel}</span>
                <span className="mx-1.5 text-[#7A5C38]">·</span>
                <span className="text-[#F4EAD5]">{c.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ModalShell>
  );
}

