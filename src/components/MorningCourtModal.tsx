import { useMemo, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { DEPARTMENT_DESC, DEPARTMENT_ORDER } from '../engine/initialData';
import type { Department, GameState, Memorial, Official } from '../engine/types';
import { ImperialButton } from './ImperialButton';
import { PortraitFrame } from './PortraitFrame';
import { useToast } from './ToastProvider';
import { imperialAudio } from '../utils/audio';
import { ModalShell } from './ModalShell';

interface MorningCourtModalProps {
  state: GameState;
  initialDepartment?: Department;
  onClose: () => void;
  onResolveMemorial: (memorialId: string, optionId: string) => string | null;
  onUpdateMemorialAi: (memorialId: string, courtSpeech: string, formalText: string) => void;
}

export function MorningCourtModal({
  state,
  initialDepartment,
  onClose,
  onResolveMemorial,
  onUpdateMemorialAi,
}: MorningCourtModalProps) {
  const firstPending = state.memorials.find((m) => m.status === 'PENDING');
  const [selectedDept, setSelectedDept] = useState<Department>(
    initialDepartment ?? firstPending?.department ?? 'Hộ bộ'
  );
  const [selectedMemorialId, setSelectedMemorialId] = useState<string | null>(
    firstPending?.id ?? state.memorials[0]?.id ?? null
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [justStampedId, setJustStampedId] = useState<string | null>(null);
  const { pushToast } = useToast();

  const activeOfficials = useMemo(
    () => state.officials.filter((o) => o.isAlive && !o.isDismissed),
    [state.officials]
  );

  const deptOfficial: Official | undefined = useMemo(
    () => activeOfficials.find((o) => o.department === selectedDept) ?? activeOfficials[0],
    [activeOfficials, selectedDept]
  );

  const deptMemorials = useMemo(
    () => state.memorials.filter((m) => m.department === selectedDept),
    [state.memorials, selectedDept]
  );

  const currentMemorial: Memorial | undefined = useMemo(() => {
    const exact = state.memorials.find((m) => m.id === selectedMemorialId && m.department === selectedDept);
    if (exact) return exact;
    return deptMemorials.find((m) => m.status === 'PENDING') ?? deptMemorials[0];
  }, [state.memorials, selectedMemorialId, selectedDept, deptMemorials]);

  const handleSelectDept = (dept: Department) => {
    imperialAudio.playClick();
    setSelectedDept(dept);
    setActionError(null);
    setAiNotice(null);
    const match = state.memorials.find((m) => m.department === dept && m.status === 'PENDING')
      ?? state.memorials.find((m) => m.department === dept);
    setSelectedMemorialId(match?.id ?? null);
  };

  const handleChooseOption = (memorialId: string, optionId: string) => {
    const memorial = state.memorials.find((m) => m.id === memorialId);
    const option = memorial?.options.find((o) => o.id === optionId);
    const err = onResolveMemorial(memorialId, optionId);
    if (err) {
      setActionError(err);
      pushToast({ text: err, tone: 'negative' });
      return;
    }
    setActionError(null);
    setJustStampedId(memorialId);
    imperialAudio.playSealStamp();
    setTimeout(() => setJustStampedId(null), 900);

    const parts: string[] = [];
    if (option) {
      if (option.effect.apCost > 0) parts.push(`−${option.effect.apCost} Tinh lực`);
      if (option.effect.treasuryDelta !== 0) {
        const v = option.effect.treasuryDelta;
        parts.push(`${v > 0 ? '+' : '−'}${Math.abs(v).toLocaleString('vi-VN')} lượng`);
      }
    }
    pushToast({
      text: `Đã chuẩn y: ${option?.label ?? 'chỉ dụ'}${parts.length ? ` · ${parts.join(' · ')}` : ''}`,
      tone: 'positive',
    });
  };

  const handleEnhanceWithAi = async (memorial: Memorial) => {
    if (!deptOfficial) return;
    setAiLoading(true);
    setAiNotice(null);
    try {
      const res = await fetch('/api/imperial/memorial', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dynastyName: state.nation.dynastyName,
          eraName: state.date.eraName,
          year: state.date.year,
          month: state.date.month,
          emperorTitle: state.emperor.title,
          emperorName: state.emperor.name,
          officialName: deptOfficial.name,
          department: deptOfficial.department,
          officialTraits: deptOfficial.traits,
          memorialTitle: memorial.title,
          baseSummary: memorial.summary,
          treasury: state.nation.treasury,
          morale: state.nation.morale,
          stability: state.nation.stability,
          taxRate: state.nation.taxRate,
        }),
      });
      const data = (await res.json()) as { courtSpeech?: string; formalMemorial?: string; error?: string };
      if (!res.ok || !data.courtSpeech || !data.formalMemorial) {
        setAiNotice(data.error ?? 'Không thể kết nối AI nhuận sắc, giữ nguyên bản tấu chuẩn.');
        return;
      }
      onUpdateMemorialAi(memorial.id, data.courtSpeech, data.formalMemorial);
      imperialAudio.playScrollOpen();
    } catch {
      setAiNotice('Máy chủ AI không phản hồi, giữ nguyên bản tấu chuẩn của triều đình.');
    } finally {
      setAiLoading(false);
    }
  };

  const leftDepts = DEPARTMENT_ORDER.slice(0, 4);
  const rightDepts = DEPARTMENT_ORDER.slice(4, 8);

  return (
    <ModalShell onClose={onClose} maxWidth="max-w-5xl" maxHeight="max-h-[94vh]" ariaLabel="Thiết Triều · Lục Bộ Nghị Sự">
      {/* Top Modal Bar */}
      <header className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-[#D4AF37]/30 bg-[#261612]">
        <div>
          <h2 className="font-display text-base sm:text-lg font-bold text-[#D4AF37]">
            Thiết Triều · Lục Bộ Nghị Sự
          </h2>
          <p className="text-xs text-[#D7C4A3]/80 font-mono-num">
            Tinh lực còn: {state.emperor.actionPoints}/{state.emperor.maxActionPoints} · Quốc khố:{' '}
            {state.nation.treasury.toLocaleString('vi-VN')} lượng
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            imperialAudio.playClick();
            onClose();
          }}
          className="min-h-[44px] min-w-[44px] px-3 rounded border border-[#7A5C38] text-[#F4EAD5] hover:border-[#D4AF37] hover:text-[#D4AF37] flex items-center gap-1.5 text-sm cursor-pointer"
        >
          <X className="w-4 h-4" />
          <span className="hidden sm:inline">Bãi triều</span>
        </button>
      </header>

      {/* Body: Left/Right Ministry Plaques (desktop) + Horizontal Strip (mobile) */}
      <div className="flex-1 overflow-y-auto imperial-scroll p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Mobile horizontal ministry selector */}
        <div
          role="group"
          aria-label="Chọn bộ nghị sự"
          className="lg:hidden flex overflow-x-auto gap-2 pb-1"
        >
          {DEPARTMENT_ORDER.map((dept) => {
            const pendingCount = state.memorials.filter((m) => m.department === dept && m.status === 'PENDING').length;
            return (
              <button
                key={dept}
                type="button"
                onClick={() => handleSelectDept(dept)}
                aria-current={selectedDept === dept ? 'true' : undefined}
                aria-label={`${dept}${pendingCount > 0 ? ` — ${pendingCount} tấu chương chờ` : ''}`}
                className={`min-h-[44px] px-3.5 py-2 rounded border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedDept === dept
                    ? 'border-[#D4AF37] bg-[#7C1D1D] text-[#FFF3D6]'
                    : 'border-[#5C4328] bg-[#241511] text-[#D7C4A3]'
                }`}
              >
                {dept} {pendingCount > 0 ? `(${pendingCount})` : ''}
              </button>
            );
          })}
        </div>

        {/* Desktop Left Column Plaques */}
        <div role="group" aria-label="Lục bộ — cột trái" className="hidden lg:flex lg:col-span-2 flex-col gap-2">
          {leftDepts.map((dept) => {
            const pendingCount = state.memorials.filter((m) => m.department === dept && m.status === 'PENDING').length;
            return (
              <button
                key={dept}
                type="button"
                onClick={() => handleSelectDept(dept)}
                aria-current={selectedDept === dept ? 'true' : undefined}
                aria-label={`${dept}${pendingCount > 0 ? ` — ${pendingCount} tấu chương chờ` : ''}`}
                className={`min-h-[54px] px-3 py-2.5 rounded border text-left transition-colors cursor-pointer flex items-center justify-between ${
                  selectedDept === dept
                    ? 'border-[#D4AF37] bg-[#7C1D1D] text-[#FFF3D6]'
                    : 'border-[#5C4328]/80 bg-[#231410] text-[#E8D8B8] hover:border-[#D4AF37]/60'
                }`}
              >
                <span className="font-display text-sm font-semibold">{dept}</span>
                {pendingCount > 0 && (
                  <span className="font-mono-num text-xs font-bold text-[#FBBF24]">{pendingCount}</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Center Chamber: Minister & Memorial Content */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          {deptOfficial && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded border border-[#7A5C38]/50 bg-[#140B09]">
              <div className="flex items-center gap-3.5">
                <PortraitFrame src={deptOfficial.portrait} alt={deptOfficial.name} sizeClass="w-16 h-16" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display font-bold text-base text-[#F4EAD5]">{deptOfficial.name}</span>
                    <span className="text-xs text-[#D4AF37]">
                      {deptOfficial.department} · {deptOfficial.rankLabel}
                    </span>
                  </div>
                  <div className="text-xs text-[#C7B391] mt-1 font-mono-num">
                    Chính trị {deptOfficial.politics} · Quân sự {deptOfficial.military} · Trung thành {deptOfficial.loyalty} · Tính cách:{' '}
                    {deptOfficial.traits.join(', ')}
                  </div>
                  <p className="text-xs text-[#A89474] mt-1">{DEPARTMENT_DESC[selectedDept]}</p>
                </div>
              </div>
            </div>
          )}

          {/* Memorial selector if ministry has multiple */}
          {deptMemorials.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {deptMemorials.map((m, i) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    imperialAudio.playClick();
                    setSelectedMemorialId(m.id);
                  }}
                  aria-current={currentMemorial?.id === m.id ? 'true' : undefined}
                  className={`min-h-[44px] px-3 py-1.5 rounded border text-xs cursor-pointer ${
                    currentMemorial?.id === m.id
                      ? 'border-[#D4AF37] bg-[#3A1E16] text-[#F4EAD5]'
                      : 'border-[#5C4328] bg-[#1F120E] text-[#C7B391]'
                  }`}
                >
                  Tấu chương #{i + 1} · {m.status === 'PENDING' ? 'Chờ duyệt' : 'Đã phê'}
                </button>
              ))}
            </div>
          )}

          {currentMemorial ? (
            <div className="relative rounded-md border border-[#8E6A3A] bg-[#F4EAD5] text-[#24160E] p-4 sm:p-6 shadow-inner">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#8E6A3A]/35 pb-3">
                <div>
                  <div className="text-xs font-medium text-[#7C1D1D]">
                    {currentMemorial.department} · Mức độ: {currentMemorial.urgency}
                  </div>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-[#1D110E] mt-0.5">
                    {currentMemorial.title}
                  </h3>
                </div>

                {state.settings.aiMemorialEnabled && (
                  <ImperialButton
                    variant="parchment"
                    size="sm"
                    icon={<Sparkles className="w-3.5 h-3.5 text-crimson" />}
                    hint={aiLoading ? 'Đang soạn văn...' : 'Trau chuốt lời tấu bằng AI'}
                    disabled={aiLoading}
                    disabledReason="AI đang soạn văn, vui lòng chờ."
                    className="whitespace-nowrap"
                    onClick={() => void handleEnhanceWithAi(currentMemorial)}
                  >
                    Nhuận sắc lời tấu
                  </ImperialButton>
                )}
              </div>

              {aiNotice && (
                <div className="mt-3 text-xs text-[#7C1D1D] bg-[#FDE8E8] border border-[#DC2626]/30 rounded px-3 py-2">
                  {aiNotice}
                </div>
              )}

              {currentMemorial.aiCourtSpeech && (
                <div className="mt-3 p-3 rounded bg-[#EAD9B9] border border-[#8E6A3A]/30 text-sm italic text-[#3A2215]">
                  “{currentMemorial.aiCourtSpeech}”
                </div>
              )}

              <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-[#2C1B12]">
                {currentMemorial.aiFormalText ?? currentMemorial.summary}
              </p>

              {actionError && (
                <div className="mt-3 text-xs font-medium text-[#991B1B] bg-[#FEE2E2] border border-[#DC2626]/40 rounded px-3 py-2">
                  {actionError}
                </div>
              )}

              {/* Decision Options or Stamped Result */}
              {currentMemorial.status === 'PENDING' ? (
                <div className="mt-5 space-y-2.5">
                  <div className="text-xs font-semibold text-[#5C3B24] uppercase tracking-wider">
                    Ngự Phê Quyết Sách
                  </div>
                  {currentMemorial.options.map((opt) => {
                    const eff = opt.effect;
                    const shortAp = state.emperor.actionPoints < eff.apCost;
                    const shortSilver = eff.treasuryDelta < 0 && state.nation.treasury < -eff.treasuryDelta;
                    return (
                      <ImperialButton
                        key={opt.id}
                        variant="parchment"
                        size="lg"
                        fullWidth
                        cost={{
                          ap: eff.apCost > 0 ? eff.apCost : undefined,
                          silver: eff.treasuryDelta < 0 ? -eff.treasuryDelta : undefined,
                        }}
                        hint={
                          <>
                            {opt.description}
                            {eff.treasuryDelta > 0 && (
                              <span className="block text-[#166534]">
                                Thu về +{eff.treasuryDelta.toLocaleString('vi-VN')} lượng
                              </span>
                            )}
                          </>
                        }
                        disabled={shortAp || shortSilver}
                        disabledReason={
                          shortAp
                            ? `Không đủ Tinh lực (cần ${eff.apCost} điểm).`
                            : `Quốc khố không đủ ${Math.abs(eff.treasuryDelta).toLocaleString('vi-VN')} lượng.`
                        }
                        onClick={() => handleChooseOption(currentMemorial.id, opt.id)}
                      >
                        {opt.label}
                      </ImperialButton>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-5 p-4 rounded border border-[#7C1D1D]/40 bg-[#EAD7B3]/60 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-[#7C1D1D]">Chỉ Dụ Đã Ban Hành</div>
                    <div className="font-display font-bold text-base text-[#1D110E] mt-0.5">
                      {currentMemorial.chosenLabel}
                    </div>
                  </div>
                  <div
                    className={`px-3 py-1.5 border-2 border-[#B91C1C] text-[#B91C1C] font-display font-bold text-sm tracking-widest rounded-sm select-none ${
                      justStampedId === currentMemorial.id ? 'animate-seal-stamp' : '-rotate-4'
                    }`}
                  >
                    ĐÃ CHUẨN Y
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded border border-[#5C4328]/50 bg-[#140B09] p-8 text-center">
              <p className="font-display text-base text-[#D4AF37]">
                {selectedDept} tháng này không có tấu chương mới.
              </p>
              <p className="text-xs text-[#C7B391] mt-1.5">
                Bệ hạ có thể chọn các bộ môn có dấu số lượng để xét duyệt, hoặc vào Sổ Quan Viên để kiểm tra nhân sự của {selectedDept}.
              </p>
            </div>
          )}
        </div>

        {/* Desktop Right Column Plaques */}
        <div role="group" aria-label="Lục bộ — cột phải" className="hidden lg:flex lg:col-span-2 flex-col gap-2">
          {rightDepts.map((dept) => {
            const pendingCount = state.memorials.filter((m) => m.department === dept && m.status === 'PENDING').length;
            return (
              <button
                key={dept}
                type="button"
                onClick={() => handleSelectDept(dept)}
                aria-current={selectedDept === dept ? 'true' : undefined}
                aria-label={`${dept}${pendingCount > 0 ? ` — ${pendingCount} tấu chương chờ` : ''}`}
                className={`min-h-[54px] px-3 py-2.5 rounded border text-left transition-colors cursor-pointer flex items-center justify-between ${
                  selectedDept === dept
                    ? 'border-[#D4AF37] bg-[#7C1D1D] text-[#FFF3D6]'
                    : 'border-[#5C4328]/80 bg-[#231410] text-[#E8D8B8] hover:border-[#D4AF37]/60'
                }`}
              >
                <span className="font-display text-sm font-semibold">{dept}</span>
                {pendingCount > 0 && (
                  <span className="font-mono-num text-xs font-bold text-[#FBBF24]">{pendingCount}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </ModalShell>
  );
}
