import { useState } from 'react';
import { Award, CheckCircle2, ScrollText, ShieldCheck, X } from 'lucide-react';
import { NATIONAL_POLICIES_META, buildInitialDynastyGoals } from '../engine/initialData';
import type { GameState, PolicyId } from '../engine/types';
import { ImperialButton } from './ImperialButton';
import { useToast } from './ToastProvider';
import { imperialAudio } from '../utils/audio';
import { ModalShell } from './ModalShell';

interface NationalPoliciesModalProps {
  state: GameState;
  onClose: () => void;
  onTogglePolicy: (policyId: PolicyId) => { message: string; error?: string };
  onClaimGoal: (goalId: string) => { message: string; error?: string };
}

export function NationalPoliciesModal({
  state,
  onClose,
  onTogglePolicy,
  onClaimGoal,
}: NationalPoliciesModalProps) {
  const [tab, setTab] = useState<'POLICIES' | 'GOALS'>('POLICIES');
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);
  const { pushToast } = useToast();
  const noEnergy = state.emperor.actionPoints < 1;

  const activePolicies = state.activePolicies ?? [];
  const goals = state.dynastyGoals ?? buildInitialDynastyGoals();
  const readyToClaimCount = goals.filter((g) => g.completed && !g.claimed).length;

  const totalPolicyUpkeep = activePolicies.reduce((sum, id) => {
    const meta = NATIONAL_POLICIES_META.find((m) => m.id === id);
    return sum + (meta?.upkeepMonthly ?? 0);
  }, 0);

  const handleToggle = (policyId: PolicyId) => {
    const res = onTogglePolicy(policyId);
    if (res.error) {
      imperialAudio.playClick();
      setFeedback({ text: res.error, isError: true });
      pushToast({ text: res.error, tone: 'negative' });
    } else {
      imperialAudio.playSealStamp();
      setFeedback({ text: res.message, isError: false });
      pushToast({ text: res.message || 'Đã cập nhật quốc sách.', tone: 'positive' });
    }
  };

  const handleClaim = (goalId: string) => {
    const res = onClaimGoal(goalId);
    if (res.error) {
      imperialAudio.playClick();
      setFeedback({ text: res.error, isError: true });
      pushToast({ text: res.error, tone: 'negative' });
    } else {
      imperialAudio.playMonthGong();
      setFeedback({ text: res.message, isError: false });
      pushToast({ text: res.message || 'Thiên Mệnh đã ban thưởng.', tone: 'positive' });
    }
  };

  return (
    <ModalShell onClose={onClose} maxWidth="max-w-4xl" maxHeight="max-h-[92vh]" ariaLabel="Quốc Sách & Thiên Mệnh">
      <header className="flex items-center justify-between px-5 py-3.5 border-b border-[#D4AF37]/30 bg-[#261612]">
        <div>
          <h2 className="font-display text-lg font-bold text-[#D4AF37]">
            Quốc Sách Cải Cách & Thiên Mệnh Triều Đại
          </h2>
          <p className="text-xs text-[#C7B391] font-mono-num">
            Đang thi hành: {activePolicies.length}/3 quốc sách · Chi phí {totalPolicyUpkeep.toLocaleString('vi-VN')} lượng/tháng
          </p>
        </div>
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

      {/* Segmented Tab Control */}
      <div className="px-5 pt-3.5 pb-2 border-b border-[#D4AF37]/20 bg-[#20120E] flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            imperialAudio.playClick();
            setTab('POLICIES');
          }}
          className={`min-h-[44px] px-4 py-2 rounded text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'POLICIES'
              ? 'bg-[#7C1D1D] border border-[#D4AF37] text-[#FFF3D6]'
              : 'bg-[#140B09] border border-[#5C4328]/60 text-[#C7B391] hover:text-[#F4EAD5]'
          }`}
        >
          <ScrollText className="w-4 h-4 text-[#D4AF37]" />
          <span>Quốc Sách Cải Cách ({activePolicies.length}/3)</span>
        </button>

        <button
          type="button"
          onClick={() => {
            imperialAudio.playClick();
            setTab('GOALS');
          }}
          className={`min-h-[44px] px-4 py-2 rounded text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'GOALS'
              ? 'bg-[#7C1D1D] border border-[#D4AF37] text-[#FFF3D6]'
              : 'bg-[#140B09] border border-[#5C4328]/60 text-[#C7B391] hover:text-[#F4EAD5]'
          }`}
        >
          <Award className="w-4 h-4 text-[#D4AF37]" />
          <span>
            Mục Tiêu Triều Đại{readyToClaimCount > 0 ? ` · ${readyToClaimCount} sẵn sàng` : ''}
          </span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto imperial-scroll p-4 sm:p-5 space-y-4">
        {feedback && (
          <div
            className={`p-3 rounded border text-xs ${
              feedback.isError
                ? 'border-[#DC2626] bg-[#3B1010] text-[#FECACA]'
                : 'border-[#D4AF37]/60 bg-[#261612] text-[#FDE68A]'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {tab === 'POLICIES' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {NATIONAL_POLICIES_META.map((pol) => {
              const isActive = activePolicies.includes(pol.id);
              return (
                <div
                  key={pol.id}
                  className={`p-4 rounded border flex flex-col justify-between gap-3 ${
                    isActive
                      ? 'border-[#D4AF37] bg-[#291710]'
                      : 'border-[#5C4328]/60 bg-[#140B09]'
                  }`}
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-sm font-bold text-[#F4EAD5]">
                        {pol.name}
                      </h3>
                      <span className="text-xs font-mono-num text-[#D4AF37] shrink-0">
                        {pol.category}
                      </span>
                    </div>
                    <p className="text-xs text-[#E8D8B8] mt-1.5 leading-relaxed">
                      {pol.effectSummary}
                    </p>
                    <div className="text-xs font-mono-num text-[#C7B391] mt-2">
                      Duy trì: {pol.upkeepMonthly.toLocaleString('vi-VN')} lượng/tháng
                      {isActive ? ' · Đang hiệu lực' : ' · Ban hành: 1 Tinh lực & 15.000 lượng'}
                    </div>
                  </div>

                  <ImperialButton
                    variant={isActive ? 'ghost' : 'crimson'}
                    size="md"
                    fullWidth
                    align="center"
                    icon={<ShieldCheck className="w-4 h-4" />}
                    cost={isActive ? undefined : { ap: 1, silver: 15000 }}
                    hint={
                      isActive
                        ? `Tiết kiệm ${pol.upkeepMonthly.toLocaleString('vi-VN')} lượng/tháng`
                        : 'Ban hành tốn 1 Tinh lực & 15.000 lượng'
                    }
                    disabled={
                      isActive
                        ? false
                        : noEnergy || state.nation.treasury < 15000 || activePolicies.length >= 3
                    }
                    disabledReason={
                      isActive
                        ? undefined
                        : noEnergy
                        ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                        : activePolicies.length >= 3
                        ? 'Đã thi hành tối đa 3 quốc sách, hãy bãi bỏ bớt.'
                        : 'Quốc khố cần ít nhất 15.000 lượng.'
                    }
                    onClick={() => handleToggle(pol.id)}
                  >
                    {isActive ? 'Bãi Bỏ Quốc Sách' : 'Ban Hành Quốc Sách'}
                  </ImperialButton>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3">
            {goals.map((goal) => (
              <div
                key={goal.id}
                className={`p-4 rounded border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  goal.claimed
                    ? 'border-[#166534]/60 bg-[#0F2318]/80'
                    : goal.completed
                    ? 'border-[#D4AF37] bg-[#2D1A0E]'
                    : 'border-[#5C4328]/60 bg-[#140B09]'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                    <h3 className="font-display text-sm font-bold text-[#F4EAD5]">
                      {goal.title}
                    </h3>
                    <span className="text-xs font-mono-num text-[#D4AF37]">
                      {goal.targetLabel}
                    </span>
                  </div>
                  <p className="text-xs text-[#E8D8B8]">{goal.description}</p>
                  <div className="text-xs font-mono-num text-[#6EE7B7]">
                    Thiên Mệnh ban thưởng: {goal.rewardLabel}
                  </div>
                </div>

                <div className="shrink-0">
                  {goal.claimed ? (
                    <div className="min-h-[44px] px-4 py-2 rounded border border-[#166534]/70 bg-[#143322] text-[#86EFAC] text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Đã Lĩnh Thưởng</span>
                    </div>
                  ) : goal.completed ? (
                    <ImperialButton
                      variant="crimson"
                      size="md"
                      align="center"
                      icon={<Award className="w-4 h-4 text-gold-bright" />}
                      hint="Lĩnh thưởng Thiên Mệnh"
                      className="w-full sm:w-auto whitespace-nowrap"
                      onClick={() => handleClaim(goal.id)}
                    >
                      Nhận Thưởng
                    </ImperialButton>
                  ) : (
                    <div className="min-h-[44px] px-4 py-2 rounded border border-[#5C4328]/50 bg-[#1B100D] text-[#C7B391] text-xs flex items-center justify-center whitespace-nowrap">
                      Đang tiến hành
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ModalShell>
  );
}
