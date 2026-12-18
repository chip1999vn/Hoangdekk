import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  GraduationCap,
  HeartHandshake,
  Home,
  Search,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { DEPARTMENT_ORDER, FACTION_DESC } from '../engine/initialData';
import { computeFactionStandings, calculateImperialExamCost, type OfficialActionType } from '../engine/simulation';
import type { Department, GameState } from '../engine/types';
import { ImperialButton } from './ImperialButton';
import { PortraitFrame } from './PortraitFrame';
import { useToast } from './ToastProvider';
import { imperialAudio } from '../utils/audio';
import { ModalShell } from './ModalShell';

interface OfficialsModalProps {
  state: GameState;
  onClose: () => void;
  onAction: (officialId: string, action: OfficialActionType) => { message: string; error?: string };
  onHoldExam: () => { message: string; error?: string };
  onAppointCandidate: (candidateId: string, department: Department) => { message: string; error?: string };
  onArrangeMarriage: (officialId: string) => { message: string; error?: string };
  onRetireHonorably: (officialId: string) => { message: string; error?: string };
}

export function OfficialsModal({
  state,
  onClose,
  onAction,
  onHoldExam,
  onAppointCandidate,
  onArrangeMarriage,
  onRetireHonorably,
}: OfficialsModalProps) {
  const factionStandings = useMemo(() => computeFactionStandings(state), [state]);
  const activeOfficials = useMemo(
    () => state.officials.filter((o) => o.isAlive && !o.isDismissed),
    [state.officials]
  );
  const candidatePool = useMemo(() => state.candidatePool ?? [], [state.candidatePool]);
  const examCost = useMemo(() => calculateImperialExamCost(state), [state]);

  const [filterType, setFilterType] = useState<'ALL' | 'CIVIL' | 'MILITARY' | 'POOL'>('ALL');
  const [selectedId, setSelectedId] = useState<string>(activeOfficials[0]?.id ?? '');
  const [appointDept, setAppointDept] = useState<Department>('Hộ bộ');
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);
  const { pushToast } = useToast();
  const noEnergy = state.emperor.actionPoints < 1;
  const treasury = state.nation.treasury;

  const filtered = useMemo(() => {
    if (filterType === 'POOL') return candidatePool;
    return activeOfficials.filter((o) => {
      if (filterType === 'MILITARY') return o.department === 'Thái úy' || o.department === 'Binh bộ';
      if (filterType === 'CIVIL') return o.department !== 'Thái úy' && o.department !== 'Binh bộ';
      return true;
    });
  }, [activeOfficials, candidatePool, filterType]);

  const selected =
    filterType === 'POOL'
      ? candidatePool.find((c) => c.id === selectedId) ?? candidatePool[0]
      : activeOfficials.find((o) => o.id === selectedId) ?? filtered[0];

  const handleAction = (action: OfficialActionType) => {
    if (!selected) return;
    const res = onAction(selected.id, action);
    if (res.error) {
      setFeedback({ text: res.error, isError: true });
      pushToast({ text: res.error, tone: 'negative' });
    } else {
      imperialAudio.playSealStamp();
      setFeedback({ text: res.message, isError: false });
      pushToast({ text: res.message || 'Đã ban hành chỉ dụ.', tone: 'positive' });
    }
  };

  const handleExam = () => {
    const res = onHoldExam();
    if (res.error) {
      setFeedback({ text: res.error, isError: true });
      pushToast({ text: res.error, tone: 'negative' });
    } else {
      imperialAudio.playSealStamp();
      setFilterType('POOL');
      setFeedback({ text: res.message, isError: false });
      pushToast({ text: res.message || 'Khoa cử đã chọn được hiền tài.', tone: 'positive' });
    }
  };

  const handleAppoint = () => {
    if (!selected) return;
    const res = onAppointCandidate(selected.id, appointDept);
    if (res.error) {
      setFeedback({ text: res.error, isError: true });
      pushToast({ text: res.error, tone: 'negative' });
    } else {
      imperialAudio.playSealStamp();
      setFilterType('ALL');
      setSelectedId(selected.id);
      setFeedback({ text: res.message, isError: false });
      pushToast({ text: res.message || `Đã bổ nhiệm vào ${appointDept}.`, tone: 'positive' });
    }
  };

  return (
    <ModalShell onClose={onClose} maxWidth="max-w-5xl" maxHeight="max-h-[92vh]" ariaLabel="Sổ Quan Viên">
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-[#D4AF37]/30 bg-[#261612]">
        <div>
          <h2 className="font-display text-base sm:text-lg font-bold text-[#D4AF37]">
            Bách Quan Danh Lục & Khoa Cử
          </h2>
          <p className="text-xs text-[#D7C4A3]/80 font-mono-num">
            Tại chức: {activeOfficials.length} · Hiền tài dự bị: {candidatePool.length} · Tinh lực:{' '}
            {state.emperor.actionPoints}/{state.emperor.maxActionPoints}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ImperialButton
            variant="crimson"
            size="sm"
            icon={<GraduationCap className="w-4 h-4 text-gold-bright" />}
            cost={{ ap: 1, silver: examCost }}
            hint="Chiêu hiền · Mở khoa thi"
            disabled={noEnergy || treasury < examCost}
            disabledReason={
              noEnergy
                ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                : `Quốc khố cần ${examCost.toLocaleString('vi-VN')} lượng để mở khoa thi.`
            }
            className="whitespace-nowrap"
            onClick={handleExam}
          >
            Khoa Cử
          </ImperialButton>

          <div className="flex items-center gap-1 p-1 bg-[#140B09] rounded border border-[#5C4328]/60 overflow-x-auto">
            {(
              [
                { id: 'ALL', label: 'Tất cả' },
                { id: 'CIVIL', label: 'Quan văn' },
                { id: 'MILITARY', label: 'Quan võ' },
                { id: 'POOL', label: `Dự bị (${candidatePool.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  imperialAudio.playClick();
                  setFilterType(tab.id);
                  setFeedback(null);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap cursor-pointer ${
                  filterType === tab.id
                    ? 'bg-[#7C1D1D] text-[#FFF3D6]'
                    : 'text-[#C7B391] hover:text-[#F4EAD5]'
                }`}
              >
                {tab.label}
              </button>
            ))}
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
        </div>
      </header>

      {/* 4-Faction Competition Strip */}
      <div className="px-4 sm:px-6 py-2.5 border-b border-[#D4AF37]/20 bg-[#140B09] grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        {factionStandings.map((fs) => {
          const isDominant = fs.count >= 4;
          return (
            <div
              key={fs.faction}
              className={`px-2.5 py-1.5 rounded border ${
                isDominant ? 'border-[#F59E0B]/70 bg-[#2C1A10]' : 'border-[#5C4328]/50 bg-[#1B100D]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-display font-bold text-[#F4EAD5]">{fs.faction}</span>
                <span className="font-mono-num text-[#F5D061]">
                  {fs.count} ghế ({fs.powerShare}%)
                </span>
              </div>
              <div className="text-xs font-mono-num text-[#C7B391] mt-0.5">
                Trung TB {fs.avgLoyalty} · {isDominant ? 'Thế lực áp đảo' : 'Cân bằng'}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto imperial-scroll grid grid-cols-1 md:grid-cols-12">
        {/* Left Roster List */}
        <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-[#D4AF37]/20 p-3 space-y-2 max-h-[34vh] md:max-h-none overflow-y-auto imperial-scroll">
          {filtered.length === 0 ? (
            <p className="text-xs text-[#C7B391] p-3">
              {filterType === 'POOL'
                ? `Chưa có sĩ tử dự bị. Hãy nhấn Khoa Cử (${examCost.toLocaleString('vi-VN')} lượng) để chiêu hiền.`
                : 'Không có quan viên phù hợp bộ lọc.'}
            </p>
          ) : (
            filtered.map((official) => (
              <button
                key={official.id}
                type="button"
                onClick={() => {
                  imperialAudio.playClick();
                  setSelectedId(official.id);
                  if (filterType === 'POOL') {
                    setAppointDept(official.department);
                  }
                  setFeedback(null);
                }}
                className={`w-full min-h-[64px] p-2.5 rounded border text-left transition-colors flex items-center gap-3 cursor-pointer ${
                  selected?.id === official.id
                    ? 'border-[#D4AF37] bg-[#3A1B16]'
                    : 'border-[#5C4328]/50 bg-[#140B09] hover:border-[#D4AF37]/50'
                }`}
              >
                <PortraitFrame src={official.portrait} alt={official.name} sizeClass="w-12 h-12" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm text-[#F4EAD5] truncate">
                      {official.name}
                    </span>
                    <span className="text-xs text-[#D4AF37] whitespace-nowrap shrink-0">
                      {filterType === 'POOL' ? `Chuyên ${official.department}` : official.department}
                    </span>
                  </div>
                  <div className="text-xs text-[#C7B391] font-mono-num mt-0.5 truncate">
                    {official.faction ?? 'Nội Các'} · Trung {official.loyalty} ·{' '}
                    {official.salary.toLocaleString('vi-VN')} lượng
                  </div>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Right Official Inspector & Actions */}
        <div className="md:col-span-7 p-4 sm:p-6 space-y-4">
          {selected ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-4 border-b border-[#D4AF37]/20">
                <PortraitFrame src={selected.portrait} alt={selected.name} sizeClass="w-20 h-20" />
                <div className="flex-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h3 className="font-display text-xl font-bold text-[#F4EAD5]">{selected.name}</h3>
                    <span className="text-sm text-[#D4AF37]">
                      {filterType === 'POOL' ? 'Hiền tài dự bị' : `${selected.department} · ${selected.rankLabel}`}
                    </span>
                  </div>
                  <div className="text-xs text-[#C7B391] mt-1">
                    {selected.age} tuổi · Gia tộc: {selected.clanName} · Phe phái: {selected.faction ?? 'Nội Các'}
                  </div>
                  {selected.faction && (
                    <div className="text-xs text-[#A89474] mt-0.5">
                      {FACTION_DESC[selected.faction]}
                    </div>
                  )}
                  <div className="text-xs text-[#E8D8B8] mt-1">
                    Tính cách: {selected.traits.join(' · ')}
                  </div>
                </div>
              </div>

              {/* Attribute Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                {[
                  { label: 'Chính trị', val: selected.politics },
                  { label: 'Quân sự', val: selected.military },
                  { label: 'Trí tuệ', val: selected.intelligence },
                  { label: 'Trung thành', val: selected.loyalty },
                ].map((stat) => (
                  <div key={stat.label} className="p-2.5 rounded border border-[#5C4328]/50 bg-[#140B09]">
                    <div className="text-xs text-[#C7B391]">{stat.label}</div>
                    <div className="font-mono-num text-lg font-bold text-[#F4EAD5] mt-0.5">{stat.val}</div>
                  </div>
                ))}
              </div>

              {/* Corruption & Personal Goal */}
              <div className="p-3.5 rounded border border-[#5C4328]/50 bg-[#140B09] space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#C7B391]">Mức độ tham nhũng</span>
                  {selected.corruptionKnown ? (
                    <span
                      className={`font-mono-num font-bold flex items-center gap-1 ${
                        selected.corruption >= 40 ? 'text-[#FCA5A5]' : 'text-[#6EE7B7]'
                      }`}
                    >
                      {selected.corruption >= 40 && <AlertTriangle className="w-3.5 h-3.5" />}
                      {selected.corruption}/100 ({selected.corruption >= 40 ? 'Tham quan' : 'Thanh liêm'})
                    </span>
                  ) : (
                    <span className="text-[#A89474]">Chưa điều tra (cần Hình bộ mật tra)</span>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#C7B391]">Bổng lộc hàng tháng</span>
                  <span className="font-mono-num text-[#D4AF37]">
                    {selected.salary.toLocaleString('vi-VN')} lượng
                  </span>
                </div>
                <div className="pt-1 border-t border-[#5C4328]/30 text-[#E8D8B8]">
                  <span className="text-[#D4AF37] font-medium">Chí hướng: </span>
                  {selected.goal}
                </div>
              </div>

              {/* Family Lifecycle & Offspring Card (Active Officials) */}
              {filterType !== 'POOL' && (
                <div className="p-3.5 rounded border border-[#5C4328]/50 bg-[#140B09] space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[#D4AF37] font-semibold">Gia Cảnh & Hậu Duệ Kế Nghiệp</span>
                    <span className="text-[#E8D8B8]">
                      {selected.maritalStatus ?? 'Độc thân'}
                      {selected.spouseClan ? ` · Kết duyên cùng ${selected.spouseClan}` : ''}
                    </span>
                  </div>
                  {(selected.offspring ?? []).length > 0 ? (
                    <div className="space-y-1">
                      {(selected.offspring ?? []).map((kid) => (
                        <div key={kid.id} className="flex items-center justify-between text-xs text-[#C7B391]">
                          <span>
                            {kid.name} ({kid.gender} · {kid.age} tuổi)
                          </span>
                          <span className="font-mono-num text-[#F5D061]">
                            Tư chất {kid.talent} · {kid.graduated ? 'Đã vào ngạch Dự bị' : 'Đang học tập'}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-[#A89474]">
                      Chưa có hậu duệ trưởng thành. Quan viên đã thành thân có thể sinh con nối dõi theo từng năm.
                    </div>
                  )}
                </div>
              )}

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

              {filterType === 'POOL' ? (
                <div className="p-4 rounded border border-[#D4AF37]/50 bg-[#261612] space-y-3">
                  <div className="text-xs font-semibold text-[#D4AF37]">
                    Bổ Nhiệm Hiền Tài Vào Triều Đình (1 Tinh lực)
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <select
                      value={appointDept}
                      onChange={(e) => setAppointDept(e.target.value as Department)}
                      className="flex-1 min-h-[44px] px-3 rounded border border-[#7A5C38] bg-[#140B09] text-xs text-[#F4EAD5]"
                    >
                      {DEPARTMENT_ORDER.map((d) => (
                        <option key={d} value={d}>
                          Bổ nhiệm làm {d}
                        </option>
                      ))}
                    </select>
                    <ImperialButton
                      variant="crimson"
                      size="md"
                      icon={<UserPlus className="w-4 h-4 text-gold-bright" />}
                      cost={{ ap: 1 }}
                      disabled={noEnergy}
                      disabledReason="Hết Tinh lực — kết thúc tháng để hồi phục."
                      className="whitespace-nowrap"
                      onClick={handleAppoint}
                    >
                      Ban Chiếu Bổ Nhiệm
                    </ImperialButton>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <ImperialButton
                    variant="gold"
                    size="md"
                    icon={<Award className="w-4 h-4 text-gold-bright" />}
                    cost={{ ap: 1, silver: 15000 }}
                    hint="+12 Trung thành · +2 Phe phái"
                    disabled={noEnergy || treasury < 15000}
                    disabledReason={
                      noEnergy
                        ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                        : 'Quốc khố không đủ 15.000 lượng.'
                    }
                    onClick={() => handleAction('REWARD')}
                  >
                    Ban thưởng
                  </ImperialButton>

                  <ImperialButton
                    variant="gold"
                    size="md"
                    icon={<Search className="w-4 h-4 text-gold-bright" />}
                    cost={{ ap: 1 }}
                    hint="Lộ rõ liêm khiết hay tham nhũng"
                    disabled={noEnergy}
                    disabledReason="Hết Tinh lực — kết thúc tháng để hồi phục."
                    onClick={() => handleAction('INVESTIGATE')}
                  >
                    Điều tra tham nhũng
                  </ImperialButton>

                  <ImperialButton
                    variant="ghost"
                    size="md"
                    icon={<ShieldAlert className="w-4 h-4 text-warning" />}
                    cost={{ ap: 1 }}
                    hint="Giảm tham nhũng, răn đe bách quan"
                    disabled={noEnergy}
                    disabledReason="Hết Tinh lực — kết thúc tháng để hồi phục."
                    onClick={() => handleAction('REPRIMAND')}
                  >
                    Khiển trách & Truy thu
                  </ImperialButton>

                  <ImperialButton
                    variant="ghost"
                    size="md"
                    icon={<TrendingUp className="w-4 h-4 text-positive" />}
                    cost={{ ap: 1, silver: 10000 }}
                    hint="+14 Trung thành"
                    disabled={noEnergy || selected.rankLevel <= 1 || treasury < 10000}
                    disabledReason={
                      noEnergy
                        ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                        : selected.rankLevel <= 1
                        ? 'Đã đạt Chính Nhất Phẩm, không thể thăng.'
                        : 'Quốc khố không đủ 10.000 lượng lễ phong.'
                    }
                    onClick={() => handleAction('PROMOTE')}
                  >
                    Thăng phẩm
                  </ImperialButton>

                  <ImperialButton
                    variant="ghost"
                    size="md"
                    icon={<TrendingDown className="w-4 h-4 text-warning" />}
                    cost={{ ap: 1 }}
                    hint="Giảm 500 lượng bổng lộc"
                    disabled={noEnergy || selected.rankLevel >= 9}
                    disabledReason={
                      noEnergy
                        ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                        : 'Đã ở phẩm cấp thấp nhất.'
                    }
                    onClick={() => handleAction('DEMOTE')}
                  >
                    Giáng chức hạ bổng
                  </ImperialButton>

                  <ImperialButton
                    variant="crimson"
                    size="md"
                    icon={<UserX className="w-4 h-4 text-negative" />}
                    cost={{ ap: 1 }}
                    hint="Tịch biên gia sản · Bổ nhiệm người thay"
                    disabled={noEnergy}
                    disabledReason="Hết Tinh lực — kết thúc tháng để hồi phục."
                    onClick={() => handleAction('DISMISS')}
                  >
                    Bãi chức & Tịch biên
                  </ImperialButton>

                  <ImperialButton
                    variant="ghost"
                    size="md"
                    icon={<HeartHandshake className="w-4 h-4 text-[#F472B6]" />}
                    cost={{ ap: 1, silver: 10000 }}
                    hint="+10 Trung thành · Kết duyên gia tộc"
                    disabled={
                      noEnergy || selected.maritalStatus === 'Đã thành thân' || treasury < 10000
                    }
                    disabledReason={
                      noEnergy
                        ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                        : selected.maritalStatus === 'Đã thành thân'
                        ? 'Đại thần đã thành gia lập thất.'
                        : 'Quốc khố không đủ 10.000 lượng.'
                    }
                    onClick={() => {
                      const res = onArrangeMarriage(selected.id);
                      if (res.error) {
                        setFeedback({ text: res.error, isError: true });
                        pushToast({ text: res.error, tone: 'negative' });
                      } else {
                        imperialAudio.playSealStamp();
                        setFeedback({ text: res.message, isError: false });
                        pushToast({ text: res.message || 'Đã ban chỉ tứ hôn.', tone: 'positive' });
                      }
                    }}
                  >
                    Ban chỉ Tứ hôn
                  </ImperialButton>

                  <ImperialButton
                    variant="jade"
                    size="md"
                    icon={<Home className="w-4 h-4 text-jade-light" />}
                    cost={{ ap: 1, silver: 12000 }}
                    hint="Hậu duệ/hiền tài kế nhiệm"
                    disabled={noEnergy || selected.age < 55 || treasury < 12000}
                    disabledReason={
                      noEnergy
                        ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                        : selected.age < 55
                        ? 'Cần từ 55 tuổi trở lên mới được cáo lão.'
                        : 'Quốc khố không đủ 12.000 lượng.'
                    }
                    onClick={() => {
                      const res = onRetireHonorably(selected.id);
                      if (res.error) {
                        setFeedback({ text: res.error, isError: true });
                        pushToast({ text: res.error, tone: 'negative' });
                      } else {
                        imperialAudio.playSealStamp();
                        setFeedback({ text: res.message, isError: false });
                        pushToast({ text: res.message || 'Đã chuẩn y cáo lão.', tone: 'positive' });
                      }
                    }}
                  >
                    Chuẩn y Cáo lão
                  </ImperialButton>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-[#C7B391]">Chọn một đại thần để xem hồ sơ chi tiết.</p>
          )}
        </div>
      </div>
    </ModalShell>
  );
}
