import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Flame,
  Hammer,
  Handshake,
  Lock,
  Shield,
  ShieldAlert,
  Swords,
  Target,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  buildInitialForeignPowers,
  hydrateMilitaryState,
} from '../engine/initialData';
import { calculatePeaceGiftCost, calculateSustainableTroops, computeImperialCombatPower } from '../engine/simulation';
import type {
  CampaignTactic,
  CorpsUpgradeType,
  GameState,
  MilitaryCorps,
  RecruitMode,
} from '../engine/types';
import { ImperialButton } from './ImperialButton';
import { useToast } from './ToastProvider';
import { imperialAudio } from '../utils/audio';
import { ModalShell } from './ModalShell';

interface MilitaryModalProps {
  state: GameState;
  onClose: () => void;
  onRecruitCorps: (corpsId: string, mode: RecruitMode) => { message: string; error?: string };
  onUpgradeCorps: (corpsId: string, upgradeType: CorpsUpgradeType) => { message: string; error?: string };
  onRewardCorps: (corpsId: string) => { message: string; error?: string };
  onSuppressMutiny: (mutinousCorpsId: string) => { message: string; error?: string };
  onHoldTournament: () => { message: string; error?: string };
  onAssignGeneral: (corpsId: string, generalId: string) => { message: string; error?: string };
  onLaunchCampaign: (targetPowerId: string, corpsId: string) => { message: string; error?: string };
  onCampaignTactic: (tactic: CampaignTactic) => { message: string; error?: string };
  onNegotiatePeace: (targetPowerId: string) => { message: string; error?: string };
}

function getRoleBadgeText(corps: MilitaryCorps): string {
  if (corps.role === 'JINYIWEI') return 'Ngự Tiền Đặc Vụ';
  if (corps.role === 'CAPITAL_GUARD') return 'Hộ Vệ Đế Đô';
  return 'Đại Quân Biên Trấn';
}

function getCommanderTitleLabel(corps: MilitaryCorps): string {
  if (corps.role === 'JINYIWEI') return 'Cẩm Y Chỉ Huy';
  if (corps.role === 'CAPITAL_GUARD') return 'Hộ Vệ Kinh Sư';
  return 'Đại Tướng Quân';
}

export function MilitaryModal({
  state,
  onClose,
  onRecruitCorps,
  onUpgradeCorps,
  onRewardCorps,
  onSuppressMutiny,
  onHoldTournament,
  onAssignGeneral,
  onLaunchCampaign,
  onCampaignTactic,
  onNegotiatePeace,
}: MilitaryModalProps) {
  const military = useMemo(
    () => hydrateMilitaryState(state.military, state.nation.militaryPower),
    [state.military, state.nation.militaryPower]
  );
  const corpsList = military.corps ?? [];
  const generalsPool = military.generalsPool ?? [];
  const powers = state.foreignPowers ?? buildInitialForeignPowers();
  const activeCampaign = state.activeCampaign ?? null;
  const sustainableTroops = calculateSustainableTroops(state);

  const mutinousCorps = useMemo(() => corpsList.filter((c) => c.isMutinous), [corpsList]);
  const deployableCorps = useMemo(
    () => corpsList.filter((c) => c.role !== 'JINYIWEI' && !c.isMutinous && c.troops >= 8000),
    [corpsList]
  );
  const assignableCorps = useMemo(
    () => corpsList.filter((c) => c.role !== 'JINYIWEI' && !c.isMutinous),
    [corpsList]
  );

  const totalCombatPower = useMemo(
    () => corpsList.reduce((sum, c) => sum + computeImperialCombatPower(state, c), 0),
    [corpsList, state]
  );
  const totalMonthlySilver = useMemo(
    () => corpsList.reduce((sum, c) => sum + Math.round((c.troops / 1000) * c.monthlySilverPer1k), 0),
    [corpsList]
  );
  const totalMonthlyGrain = useMemo(
    () => corpsList.reduce((sum, c) => sum + Math.round((c.troops / 1000) * c.monthlyGrainPer1k), 0),
    [corpsList]
  );

  const [tab, setTab] = useState<'CORPS' | 'FORGE' | 'CAMPAIGN'>(
    activeCampaign ? 'CAMPAIGN' : 'CORPS'
  );
  const [selectedForgeCorpsId, setSelectedForgeCorpsId] = useState<string>(
    corpsList[2]?.id ?? corpsList[0]?.id ?? 'corps_north'
  );
  const [assignTargetCorpsId, setAssignTargetCorpsId] = useState<string>(
    assignableCorps[0]?.id ?? 'corps_capital'
  );
  const [selectedGeneralId, setSelectedGeneralId] = useState<string>(
    generalsPool.find((g) => !g.assignedCorpsId)?.id ?? generalsPool[0]?.id ?? ''
  );
  const [selectedCampaignCorpsId, setSelectedCampaignCorpsId] = useState<string>(
    deployableCorps.find((c) => c.role === 'FIELD_ARMY')?.id ?? deployableCorps[0]?.id ?? 'corps_north'
  );
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const { pushToast } = useToast();
  const noEnergy = state.emperor.actionPoints < 1;
  const treasury = state.nation.treasury;
  const foodStock = state.nation.foodStock;

  const activeForgeCorps =
    corpsList.find((c) => c.id === selectedForgeCorpsId) ?? corpsList[0];
  const chosenCampaignCorps =
    deployableCorps.find((c) => c.id === selectedCampaignCorpsId) ?? deployableCorps[0] ?? null;

  const runAction = (fn: () => { message: string; error?: string }) => {
    const res = fn();
    if (res.error) {
      setNotice({ text: res.error, isError: true });
      pushToast({ text: res.error, tone: 'negative' });
    } else {
      imperialAudio.playSealStamp();
      setNotice({ text: res.message, isError: false });
      pushToast({ text: res.message || 'Đã ban hành mệnh lệnh quân sự.', tone: 'positive' });
    }
  };

  return (
    <ModalShell onClose={onClose} maxWidth="max-w-5xl" maxHeight="max-h-[94vh]" ariaLabel="Quân Vụ">
      {/* Header */}
      <header className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#D4AF37]/30 bg-[#261612] gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-base sm:text-lg font-bold text-[#D4AF37] flex items-center gap-2 truncate">
            <Swords className="w-5 h-5 shrink-0" />
            <span className="truncate">Quân Cơ Xứ · Ngự Lâm, Cẩm Y Vệ & Biên Trấn</span>
          </h2>
          <p className="text-xs text-[#C7B391] font-mono-num truncate">
            Tổng binh lính: {state.nation.militaryPower.toLocaleString('vi-VN')} · Tổng Chiến Lực:{' '}
            {totalCombatPower.toLocaleString('vi-VN')} · Tinh lực {state.emperor.actionPoints}/
            {state.emperor.maxActionPoints}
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

      {/* 3 Segmented Tabs */}
      <div className="grid grid-cols-3 border-b border-[#D4AF37]/25 bg-[#160C09]">
        <button
          type="button"
          onClick={() => {
            imperialAudio.playClick();
            setTab('CORPS');
          }}
          className={`min-h-[44px] px-2 sm:px-3 py-2 text-xs sm:text-sm font-display font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
            tab === 'CORPS'
              ? 'border-[#D4AF37] bg-[#261612] text-[#FFF3D6]'
              : 'border-transparent text-[#B8A280] hover:text-[#F4EAD5]'
          }`}
        >
          <Shield className="w-4 h-4 shrink-0" />
          <span className="truncate">
            Quân Đoàn ({corpsList.length})
            {mutinousCorps.length > 0 ? ` · ${mutinousCorps.length} Loạn` : ''}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            imperialAudio.playClick();
            setTab('FORGE');
          }}
          className={`min-h-[44px] px-2 sm:px-3 py-2 text-xs sm:text-sm font-display font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
            tab === 'FORGE'
              ? 'border-[#D4AF37] bg-[#261612] text-[#FFF3D6]'
              : 'border-transparent text-[#B8A280] hover:text-[#F4EAD5]'
          }`}
        >
          <Hammer className="w-4 h-4 shrink-0" />
          <span className="truncate">Rèn Đúc & Diễn Võ</span>
        </button>

        <button
          type="button"
          onClick={() => {
            imperialAudio.playClick();
            setTab('CAMPAIGN');
          }}
          className={`min-h-[44px] px-2 sm:px-3 py-2 text-xs sm:text-sm font-display font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
            tab === 'CAMPAIGN'
              ? 'border-[#D4AF37] bg-[#261612] text-[#FFF3D6]'
              : 'border-transparent text-[#B8A280] hover:text-[#F4EAD5]'
          }`}
        >
          <Target className="w-4 h-4 shrink-0" />
          <span className="truncate">
            Chiến Dịch{activeCampaign ? ' (Đang Đánh)' : ''}
          </span>
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto imperial-scroll p-3.5 sm:p-5 space-y-4">
        {notice && (
          <div
            className={`p-3 rounded border text-xs leading-relaxed ${
              notice.isError
                ? 'border-[#B91C1C]/70 bg-[#3B1212] text-[#FECACA]'
                : 'border-[#D4AF37]/45 bg-[#261612] text-[#FDE68A]'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* ================= TAB 1: CORPS & LOYALTY OVERVIEW ================= */}
        {tab === 'CORPS' && (
          <div className="space-y-4">
            {/* Top Military Summary Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              <div className="p-3 rounded border border-[#5C4328]/70 bg-[#140B09]">
                <div className="text-[#C7B391]">Tổng quân số (Binh lính)</div>
                <div className="font-mono-num text-base font-bold text-[#FFF3D6] mt-0.5">
                  {state.nation.militaryPower.toLocaleString('vi-VN')}
                </div>
                <div
                  className={`text-xs font-mono-num mt-0.5 ${
                    state.nation.militaryPower > sustainableTroops ? 'text-[#FCA5A5]' : 'text-[#6EE7B7]'
                  }`}
                >
                  Ngưỡng bền vững ~{sustainableTroops.toLocaleString('vi-VN')}
                </div>
              </div>
              <div className="p-3 rounded border border-[#5C4328]/70 bg-[#140B09]">
                <div className="text-[#C7B391]">Tổng Chiến Lực Thực Tế</div>
                <div className="font-mono-num text-base font-bold text-[#F5D061] mt-0.5">
                  {totalCombatPower.toLocaleString('vi-VN')}
                </div>
              </div>
              <div className="p-3 rounded border border-[#5C4328]/70 bg-[#140B09]">
                <div className="text-[#C7B391]">Quân lương mỗi tháng</div>
                <div className="font-mono-num text-sm font-bold text-[#FDE68A] mt-0.5">
                  {totalMonthlySilver.toLocaleString('vi-VN')} bạc ·{' '}
                  {totalMonthlyGrain.toLocaleString('vi-VN')} thạch
                </div>
              </div>
              <div className="p-3 rounded border border-[#5C4328]/70 bg-[#140B09]">
                <div className="text-[#C7B391]">Trạng thái kỷ luật</div>
                <div
                  className={`font-display text-sm font-bold mt-0.5 ${
                    mutinousCorps.length > 0 ? 'text-[#FCA5A5]' : 'text-[#6EE7B7]'
                  }`}
                >
                  {mutinousCorps.length > 0
                    ? `${mutinousCorps.length} quân đoàn binh biến`
                    : 'Tam quân quy thuận'}
                </div>
              </div>
            </div>

            {/* Cảnh báo vượt ngưỡng quân số bền vững */}
            {state.nation.militaryPower > sustainableTroops && (
              <div className="p-3 rounded border border-[#B45309]/70 bg-[#3A2408] text-xs text-[#FDE68A] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" />
                <span>
                  Quân số vượt sức nuôi dưỡng của quốc gia (~
                  {sustainableTroops.toLocaleString('vi-VN')} binh). Binh sĩ sẽ đói kém đào ngũ mỗi tháng
                  cho tới khi về ngưỡng an toàn. Hãy nâng Nông nghiệp, mở đồn điền hoặc mua lương tại Chợ
                  Lương.
                </span>
              </div>
            )}

            {/* Urgent Mutiny Banner */}
            {mutinousCorps.length > 0 && (
              <div className="p-3.5 rounded border border-[#DC2626] bg-[#3B1010] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-xs text-[#FECACA]">
                  <ShieldAlert className="w-5 h-5 text-[#F87171] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-display font-bold text-sm text-[#FFF3D6]">
                      Cảnh Báo Binh Biến Biên Trấn!
                    </div>
                    <p className="mt-0.5 leading-snug">
                      Thiếu quân lương khiến tướng lĩnh bất mãn dấy loạn, mỗi tháng làm giảm Ổn định quốc gia (-3) và không thể xuất chinh. Hãy điều <strong>Quân Cẩm Y Vệ</strong> trấn áp ngay!
                    </p>
                  </div>
                </div>
                <ImperialButton
                  variant="crimson"
                  size="md"
                  cost={{ ap: 1 }}
                  hint="Phái Cẩm Y Vệ trấn áp & chém phản tướng"
                  disabled={noEnergy}
                  disabledReason="Hết Tinh lực — kết thúc tháng để hồi phục."
                  className="shrink-0 whitespace-nowrap"
                  onClick={() => runAction(() => onSuppressMutiny(mutinousCorps[0].id))}
                >
                  Trấn Áp Binh Biến
                </ImperialButton>
              </div>
            )}

            {/* Corps Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {corpsList.map((corps) => {
                const isJinyiwei = corps.role === 'JINYIWEI';
                const isCapital = corps.role === 'CAPITAL_GUARD';
                const power = computeImperialCombatPower(state, corps);
                const silverUpkeep = Math.round((corps.troops / 1000) * corps.monthlySilverPer1k);
                const grainUpkeep = Math.round((corps.troops / 1000) * corps.monthlyGrainPer1k);

                const borderTheme = corps.isMutinous
                  ? 'border-[#DC2626] bg-[#280F0F]'
                  : isJinyiwei
                  ? 'border-[#D4AF37]/80 bg-[#231211]'
                  : isCapital
                  ? 'border-[#D4AF37]/50 bg-[#18120E]'
                  : 'border-[#5C4328]/75 bg-[#140B09]';

                const loyaltyStateText = isJinyiwei
                  ? 'Tuyệt Đối Trung Thành'
                  : corps.isMutinous
                  ? 'Đang Binh Biến'
                  : corps.commanderLoyalty >= 65
                  ? 'Trung Thành'
                  : corps.commanderLoyalty > 30
                  ? 'Dao Động'
                  : 'Nguy Cơ Loạn';

                return (
                  <div key={corps.id} className={`p-4 rounded border flex flex-col justify-between gap-3 ${borderTheme}`}>
                    <div className="space-y-2.5">
                      {/* Title Row */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs text-[#C7B391] truncate">
                            {corps.garrisonLabel} · {getRoleBadgeText(corps)}
                          </div>
                          <h3 className="font-display text-base font-bold text-[#FFF3D6] truncate">
                            {corps.name}
                          </h3>
                        </div>
                        <span
                          className={`text-xs font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${
                            corps.isMutinous
                              ? 'border-[#DC2626] bg-[#450A0A] text-[#FECACA]'
                              : isJinyiwei
                              ? 'border-[#D4AF37] bg-[#451A03] text-[#FDE68A]'
                              : corps.commanderLoyalty >= 65
                              ? 'border-[#2D6A4F] bg-[#163829] text-[#A7F3D0]'
                              : 'border-[#B45309] bg-[#3B1F0E] text-[#FDE68A]'
                          }`}
                        >
                          {loyaltyStateText}
                        </span>
                      </div>

                      {/* Stats Grid */}
                      <div className="grid grid-cols-3 gap-2 text-xs font-mono-num">
                        <div className="p-2 rounded border border-[#5C4328]/45 bg-[#120907]">
                          <div className="text-xs text-[#C7B391]">Binh lính</div>
                          <div className="font-bold text-[#FFF3D6]">
                            {corps.troops.toLocaleString('vi-VN')}
                          </div>
                        </div>
                        <div className="p-2 rounded border border-[#5C4328]/45 bg-[#120907]">
                          <div className="text-xs text-[#C7B391]">Chiến Lực</div>
                          <div className="font-bold text-[#F5D061]">
                            {power.toLocaleString('vi-VN')}
                          </div>
                        </div>
                        <div className="p-2 rounded border border-[#5C4328]/45 bg-[#120907]">
                          <div className="text-xs text-[#C7B391]">Sĩ khí</div>
                          <div className="font-bold text-[#6EE7B7]">{corps.morale}/100</div>
                        </div>
                      </div>

                      {/* Commander & Upgrades Row */}
                      <div className="p-2.5 rounded border border-[#5C4328]/40 bg-[#120907] space-y-1.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[#E8D8B8]">
                            {getCommanderTitleLabel(corps)}:{' '}
                            <strong className="text-[#FFF3D6]">{corps.commanderName}</strong>{' '}
                            <span className="font-mono-num text-[#F5D061]">(Võ {corps.commanderMartial})</span>
                          </span>
                          <span className="font-mono-num text-xs text-[#C7B391]">
                            Trung thành:{' '}
                            <strong
                              className={
                                isJinyiwei
                                  ? 'text-[#F5D061]'
                                  : corps.commanderLoyalty <= 35
                                  ? 'text-[#FCA5A5]'
                                  : 'text-[#6EE7B7]'
                              }
                            >
                              {corps.commanderLoyalty}/100
                            </strong>
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num text-[#C7B391]">
                          <span>
                            Luyện Lv{corps.trainingLevel} · Vũ Khí Lv{corps.weaponLevel} · Giáp Lv{corps.armorLevel} · Mã Lv{corps.horseLevel}
                          </span>
                          <span>
                            Nuôi: {silverUpkeep.toLocaleString('vi-VN')} bạc / {grainUpkeep.toLocaleString('vi-VN')} lương
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Corps Actions Footer */}
                    {corps.isMutinous ? (
                      <ImperialButton
                        variant="crimson"
                        size="md"
                        fullWidth
                        icon={<ShieldAlert className="w-4 h-4 text-negative" />}
                        cost={{ ap: 1 }}
                        hint="Phái Quân Cẩm Y Vệ Trấn Áp & Chém Phản Tướng"
                        disabled={noEnergy}
                        disabledReason="Hết Tinh lực — kết thúc tháng để hồi phục."
                        onClick={() => runAction(() => onSuppressMutiny(corps.id))}
                      >
                        Trấn Áp Binh Biến
                      </ImperialButton>
                    ) : isJinyiwei ? (
                      <div className="space-y-2">
                        <div className="text-xs text-[#FDE68A]/90 flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                          <span>
                            Chỉ nghe lệnh Hoàng Đế · Miễn nhiễm binh biến · Chuyên trách hộ giá & trấn áp phản loạn.
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <ImperialButton
                            variant="gold"
                            size="sm"
                            icon={<Shield className="w-4 h-4 text-gold-bright" />}
                            cost={{ ap: 1, silver: 28000 }}
                            hint="+1.500 tinh anh · Miễn nhiễm binh biến"
                            disabled={noEnergy || treasury < 28000}
                            disabledReason={
                              noEnergy
                                ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                                : 'Quốc khố cần ít nhất 28.000 lượng.'
                            }
                            onClick={() => runAction(() => onRecruitCorps(corps.id, 'VOLUNTARY'))}
                          >
                            Tuyển Tinh Anh
                          </ImperialButton>
                          <ImperialButton
                            variant="ghost"
                            size="sm"
                            icon={<Hammer className="w-4 h-4 text-gold" />}
                            hint="Thao luyện & rèn đúc trang bị"
                            onClick={() => {
                              imperialAudio.playClick();
                              setSelectedForgeCorpsId(corps.id);
                              setTab('FORGE');
                            }}
                          >
                            Rèn Đúc & Thao Luyện
                          </ImperialButton>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <ImperialButton
                          variant="jade"
                          size="sm"
                          align="center"
                          cost={{ ap: 1, silver: 28000 }}
                          hint="+4.000 quân · Dân tâm +1"
                          disabled={noEnergy || treasury < 28000}
                          disabledReason={
                            noEnergy
                              ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                              : 'Quốc khố cần ít nhất 28.000 lượng.'
                          }
                          onClick={() => runAction(() => onRecruitCorps(corps.id, 'VOLUNTARY'))}
                        >
                          Mộ Tình Nguyện
                        </ImperialButton>

                        <ImperialButton
                          variant="gold"
                          size="sm"
                          align="center"
                          cost={{ ap: 1, silver: 9000 }}
                          hint="+6.500 quân · Dân tâm −4 · Ổn định −2"
                          disabled={noEnergy || treasury < 9000}
                          disabledReason={
                            noEnergy
                              ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                              : 'Quốc khố cần ít nhất 9.000 lượng.'
                          }
                          onClick={() => runAction(() => onRecruitCorps(corps.id, 'CONSCRIPT'))}
                        >
                          Bắt Lính Ép Buộc
                        </ImperialButton>

                        <ImperialButton
                          variant="crimson"
                          size="sm"
                          align="center"
                          cost={{ ap: 1, silver: 20000, grain: 5000 }}
                          hint="+15 Trung thành quân đoàn"
                          disabled={noEnergy || treasury < 20000 || foodStock < 5000}
                          disabledReason={
                            noEnergy
                              ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                              : treasury < 20000
                              ? 'Quốc khố cần ít nhất 20.000 lượng.'
                              : 'Kho lương cần ít nhất 5.000 thạch.'
                          }
                          onClick={() => runAction(() => onRewardCorps(corps.id))}
                        >
                          Khao Thưởng
                        </ImperialButton>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= TAB 2: FORGE, TRAINING & DIEN VO TRUONG ================= */}
        {tab === 'FORGE' && activeForgeCorps && (
          <div className="space-y-4">
            {/* Corps Picker */}
            <div className="p-3.5 rounded border border-[#5C4328]/70 bg-[#140B09] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-display font-bold text-[#D4AF37]">
                  Chọn Quân Đoàn Để Thao Luyện & Rèn Đúc Trang Bị (Hệ Binh Lính Thống Nhất)
                </span>
                <span className="text-xs font-mono-num text-[#F5D061]">
                  Chiến Lực hiện tại: {computeImperialCombatPower(state, activeForgeCorps).toLocaleString('vi-VN')}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {corpsList.map((c) => {
                  const selected = c.id === activeForgeCorps.id;
                  return (
                    <ImperialButton
                      key={c.id}
                      variant={selected ? 'gold' : 'ghost'}
                      size="sm"
                      className={selected ? 'border-gold bg-crimson/80 text-gold-pale' : ''}
                      hint={`${(c.troops / 1000).toFixed(1)}k binh`}
                      onClick={() => {
                        imperialAudio.playClick();
                        setSelectedForgeCorpsId(c.id);
                      }}
                    >
                      {c.name}
                    </ImperialButton>
                  );
                })}
              </div>
            </div>

            {/* 4 Upgrade Stations */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* 1. Training */}
              <div className="p-4 rounded border border-[#5C4328]/70 bg-[#140B09] flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-[#FFF3D6] flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#6EE7B7]" />
                      <span>Thao Luyện Binh Pháp</span>
                    </span>
                    <span className="font-mono-num text-xs font-bold text-[#F5D061]">
                      Cấp {activeForgeCorps.trainingLevel}/10
                    </span>
                  </div>
                  <p className="text-xs text-[#C7B391] mt-1">
                    Rèn kỷ luật đội hình cho toàn thể binh lính. Mỗi cấp tăng +8% Chiến Lực và +4 Sĩ khí quân đoàn.
                  </p>
                </div>
                <ImperialButton
                  variant="jade"
                  size="md"
                  fullWidth
                  icon={<Users className="w-4 h-4 text-jade-light" />}
                  cost={{
                    ap: 1,
                    silver: 14000 + activeForgeCorps.trainingLevel * 3500,
                    grain: 4000 + activeForgeCorps.trainingLevel * 1000,
                  }}
                  hint={
                    activeForgeCorps.trainingLevel >= 10
                      ? 'Đã đạt đỉnh cấp 10'
                      : 'Mỗi cấp +8% Chiến Lực · +4 Sĩ khí'
                  }
                  disabled={
                    noEnergy ||
                    activeForgeCorps.trainingLevel >= 10 ||
                    activeForgeCorps.isMutinous ||
                    treasury < 14000 + activeForgeCorps.trainingLevel * 3500 ||
                    foodStock < 4000 + activeForgeCorps.trainingLevel * 1000
                  }
                  disabledReason={
                    noEnergy
                      ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                      : activeForgeCorps.trainingLevel >= 10
                      ? 'Thao luyện đã đạt đỉnh cấp 10.'
                      : activeForgeCorps.isMutinous
                      ? 'Quân đoàn đang binh biến, phải trấn áp trước.'
                      : treasury < 14000 + activeForgeCorps.trainingLevel * 3500
                      ? 'Quốc khố không đủ bạc.'
                      : 'Kho lương không đủ lương thảo.'
                  }
                  onClick={() => runAction(() => onUpgradeCorps(activeForgeCorps.id, 'TRAIN'))}
                >
                  {activeForgeCorps.trainingLevel >= 10 ? 'Đã Đạt Đỉnh Cấp 10' : 'Thao Luyện Binh Pháp'}
                </ImperialButton>
              </div>

              {/* 2. Weapons */}
              <div className="p-4 rounded border border-[#5C4328]/70 bg-[#140B09] flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-[#FFF3D6] flex items-center gap-1.5">
                      <Swords className="w-4 h-4 text-[#FCA5A5]" />
                      <span>Rèn Đúc Vũ Khí</span>
                    </span>
                    <span className="font-mono-num text-xs font-bold text-[#F5D061]">
                      Cấp {activeForgeCorps.weaponLevel}/5
                    </span>
                  </div>
                  <p className="text-xs text-[#C7B391] mt-1">
                    Trang bị đao thương, cung nỏ thép tốt cho binh lính. Mỗi cấp tăng +14% Chiến Lực công phá.
                  </p>
                </div>
                <ImperialButton
                  variant="crimson"
                  size="md"
                  fullWidth
                  icon={<Swords className="w-4 h-4 text-negative" />}
                  cost={{ ap: 1, silver: 18000 + activeForgeCorps.weaponLevel * 6000 }}
                  hint={
                    activeForgeCorps.weaponLevel >= 5
                      ? 'Vũ khí đã đạt cấp tối đa 5/5'
                      : 'Mỗi cấp +14% Chiến Lực công phá'
                  }
                  disabled={
                    noEnergy ||
                    activeForgeCorps.weaponLevel >= 5 ||
                    activeForgeCorps.isMutinous ||
                    treasury < 18000 + activeForgeCorps.weaponLevel * 6000
                  }
                  disabledReason={
                    noEnergy
                      ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                      : activeForgeCorps.weaponLevel >= 5
                      ? 'Vũ khí đã đạt cấp tối đa 5/5.'
                      : activeForgeCorps.isMutinous
                      ? 'Quân đoàn đang binh biến, phải trấn áp trước.'
                      : 'Quốc khố không đủ bạc.'
                  }
                  onClick={() => runAction(() => onUpgradeCorps(activeForgeCorps.id, 'WEAPON'))}
                >
                  {activeForgeCorps.weaponLevel >= 5 ? 'Vũ Khí Cấp Tối Đa (5/5)' : 'Rèn Đúc Vũ Khí'}
                </ImperialButton>
              </div>

              {/* 3. Armor */}
              <div className="p-4 rounded border border-[#5C4328]/70 bg-[#140B09] flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-[#FFF3D6] flex items-center gap-1.5">
                      <Shield className="w-4 h-4 text-[#93C5FD]" />
                      <span>Đúc Giáp Trụ</span>
                    </span>
                    <span className="font-mono-num text-xs font-bold text-[#F5D061]">
                      Cấp {activeForgeCorps.armorLevel}/5
                    </span>
                  </div>
                  <p className="text-xs text-[#C7B391] mt-1">
                    Gia cố thiết giáp và thuẫn bài. Mỗi cấp tăng +12% Chiến Lực và giảm 8% thương vong khi công thành.
                  </p>
                </div>
                <ImperialButton
                  variant="ghost"
                  size="md"
                  fullWidth
                  icon={<Shield className="w-4 h-4 text-[#93C5FD]" />}
                  cost={{ ap: 1, silver: 16000 + activeForgeCorps.armorLevel * 5500 }}
                  hint={
                    activeForgeCorps.armorLevel >= 5
                      ? 'Giáp trụ đã đạt cấp tối đa 5/5'
                      : 'Mỗi cấp +12% Chiến Lực · −8% thương vong công thành'
                  }
                  disabled={
                    noEnergy ||
                    activeForgeCorps.armorLevel >= 5 ||
                    activeForgeCorps.isMutinous ||
                    treasury < 16000 + activeForgeCorps.armorLevel * 5500
                  }
                  disabledReason={
                    noEnergy
                      ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                      : activeForgeCorps.armorLevel >= 5
                      ? 'Giáp trụ đã đạt cấp tối đa 5/5.'
                      : activeForgeCorps.isMutinous
                      ? 'Quân đoàn đang binh biến, phải trấn áp trước.'
                      : 'Quốc khố không đủ bạc.'
                  }
                  onClick={() => runAction(() => onUpgradeCorps(activeForgeCorps.id, 'ARMOR'))}
                >
                  {activeForgeCorps.armorLevel >= 5 ? 'Giáp Trụ Cấp Tối Đa (5/5)' : 'Đúc Giáp Trụ'}
                </ImperialButton>
              </div>

              {/* 4. Warhorses */}
              <div className="p-4 rounded border border-[#5C4328]/70 bg-[#140B09] flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-[#FFF3D6] flex items-center gap-1.5">
                      <Flame className="w-4 h-4 text-[#FBBF24]" />
                      <span>Tuyển Phối Chiến Mã</span>
                    </span>
                    <span className="font-mono-num text-xs font-bold text-[#F5D061]">
                      Cấp {activeForgeCorps.horseLevel}/5
                    </span>
                  </div>
                  <p className="text-xs text-[#C7B391] mt-1">
                    Bổ sung tuấn mã giúp hành quân nhanh và đột kích mạnh. Mỗi cấp tăng +10% Chiến Lực & hỏa lực tập kích.
                  </p>
                </div>
                <ImperialButton
                  variant="gold"
                  size="md"
                  fullWidth
                  icon={<Flame className="w-4 h-4 text-[#FBBF24]" />}
                  cost={{
                    ap: 1,
                    silver: 20000 + activeForgeCorps.horseLevel * 6500,
                    grain: 4000,
                  }}
                  hint={
                    activeForgeCorps.horseLevel >= 5
                      ? 'Chiến mã đã đạt cấp tối đa 5/5'
                      : 'Mỗi cấp +10% Chiến Lực · +hỏa lực tập kích'
                  }
                  disabled={
                    noEnergy ||
                    activeForgeCorps.horseLevel >= 5 ||
                    activeForgeCorps.isMutinous ||
                    treasury < 20000 + activeForgeCorps.horseLevel * 6500 ||
                    foodStock < 4000
                  }
                  disabledReason={
                    noEnergy
                      ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                      : activeForgeCorps.horseLevel >= 5
                      ? 'Chiến mã đã đạt cấp tối đa 5/5.'
                      : activeForgeCorps.isMutinous
                      ? 'Quân đoàn đang binh biến, phải trấn áp trước.'
                      : treasury < 20000 + activeForgeCorps.horseLevel * 6500
                      ? 'Quốc khố không đủ bạc.'
                      : 'Kho lương không đủ 4.000 thạch.'
                  }
                  onClick={() => runAction(() => onUpgradeCorps(activeForgeCorps.id, 'HORSE'))}
                >
                  {activeForgeCorps.horseLevel >= 5 ? 'Chiến Mã Cấp Tối Đa (5/5)' : 'Tuyển Phối Chiến Mã'}
                </ImperialButton>
              </div>
            </div>

            {/* Dien Vo Truong & Commander Assignment */}
            <div className="p-4 rounded border border-[#D4AF37]/50 bg-[#140B09] space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#5C4328]/50 pb-3">
                <div>
                  <h3 className="font-display text-sm sm:text-base font-bold text-[#D4AF37] flex items-center gap-2">
                    <Award className="w-4 h-4 shrink-0" />
                    <span>Diễn Võ Trường · Tuyển Chọn Đại Tướng Quân & Hộ Vệ Kinh Sư</span>
                  </h3>
                  <p className="text-xs text-[#C7B391] mt-0.5">
                    Mở tỷ thí võ nghệ kén anh tài vào hàng ngũ tướng lĩnh, sau đó bổ nhiệm chỉ huy Ngự Lâm Quân hoặc Quân Đoàn Biên Trấn.
                  </p>
                </div>
                <ImperialButton
                  variant="crimson"
                  size="md"
                  icon={<Award className="w-4 h-4 text-gold-pale" />}
                  cost={{ ap: 1, silver: 25000 }}
                  hint="Kén anh tài vào hàng ngũ tướng lĩnh"
                  disabled={noEnergy || treasury < 25000}
                  disabledReason={
                    noEnergy
                      ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                      : 'Quốc khố cần ít nhất 25.000 lượng.'
                  }
                  className="shrink-0 whitespace-nowrap"
                  onClick={() => runAction(() => onHoldTournament())}
                >
                  Mở Diễn Võ Trường
                </ImperialButton>
              </div>

              {/* Assign General Form */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-4 space-y-1">
                  <label className="block text-xs text-[#C7B391]">Quân đoàn bổ nhiệm (trừ Cẩm Y Vệ)</label>
                  <select
                    value={assignTargetCorpsId}
                    onChange={(e) => setAssignTargetCorpsId(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded border border-[#7A5C38] bg-[#1B100D] text-xs text-[#F4EAD5]"
                  >
                    {assignableCorps.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({getCommanderTitleLabel(c)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-5 space-y-1">
                  <label className="block text-xs text-[#C7B391]">Chọn Tướng Lĩnh Diễn Võ Trường</label>
                  <select
                    value={selectedGeneralId}
                    onChange={(e) => setSelectedGeneralId(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded border border-[#7A5C38] bg-[#1B100D] text-xs text-[#F4EAD5]"
                  >
                    {generalsPool.map((g) => {
                      const curCorps = corpsList.find((c) => c.id === g.assignedCorpsId);
                      return (
                        <option key={g.id} value={g.id}>
                          {g.name} · Võ {g.martial} · Thống {g.command} · Trung {g.loyalty}{' '}
                          {curCorps ? `[Đang giữ ${curCorps.name}]` : '[Chưa bổ nhiệm]'}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <ImperialButton
                    variant="gold"
                    size="md"
                    fullWidth
                    align="center"
                    icon={<UserCheck className="w-4 h-4 text-gold-bright" />}
                    cost={{ ap: 1 }}
                    disabled={noEnergy || !selectedGeneralId || assignableCorps.length === 0}
                    disabledReason={
                      noEnergy
                        ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                        : !selectedGeneralId
                        ? 'Chưa có tướng lĩnh nào trong Diễn Võ Trường.'
                        : 'Không còn quân đoàn có thể bổ nhiệm.'
                    }
                    onClick={() => runAction(() => onAssignGeneral(assignTargetCorpsId, selectedGeneralId))}
                  >
                    Trao Binh Phù
                  </ImperialButton>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 3: CAMPAIGN & FOREIGN POWERS ================= */}
        {tab === 'CAMPAIGN' && (
          <div className="space-y-4">
            {/* Active Siege Panel */}
            {activeCampaign && activeCampaign.status === 'Đang tiến hành' && (
              <section className="p-4 rounded-lg border border-[#DC2626]/75 bg-[#26100E] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#D4AF37]/25 pb-3">
                  <div>
                    <div className="text-xs text-[#FCA5A5] font-semibold">
                      Chiến Dịch Đang Giao Tranh · Tháng thứ {activeCampaign.monthsActive}
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#FFF3D6]">
                      {activeCampaign.corpsName ?? 'Đại Quân'} Tiến Đánh {activeCampaign.targetName}
                    </h3>
                    <div className="text-xs text-[#E8D8B8]">
                      Chủ tướng: {activeCampaign.commanderName} · Sĩ khí tiền tuyến{' '}
                      <span className="font-mono-num">{activeCampaign.playerMorale}/100</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs font-mono-num">
                    <div className="px-2.5 py-2 rounded border border-[#5C4328] bg-[#140B09]">
                      <div className="text-[#C7B391] text-xs">Quân / Chiến lực ta</div>
                      <div className="font-bold text-[#6EE7B7]">
                        {activeCampaign.deployedTroops.toLocaleString('vi-VN')}
                      </div>
                      {activeCampaign.playerCombatPower && (
                        <div className="text-xs text-[#F5D061]">
                          CL {activeCampaign.playerCombatPower.toLocaleString('vi-VN')}
                        </div>
                      )}
                    </div>
                    <div className="px-2.5 py-2 rounded border border-[#5C4328] bg-[#140B09]">
                      <div className="text-[#C7B391] text-xs">Quân địch</div>
                      <div className="font-bold text-[#FCA5A5]">
                        {activeCampaign.enemyTroops.toLocaleString('vi-VN')}
                      </div>
                    </div>
                    <div className="px-2.5 py-2 rounded border border-[#5C4328] bg-[#140B09]">
                      <div className="text-[#C7B391] text-xs">Thành lũy địch</div>
                      <div className="font-bold text-[#F5D061]">{activeCampaign.enemyWall}%</div>
                    </div>
                  </div>
                </div>

                {/* Tactical Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <ImperialButton
                    variant="crimson"
                    size="md"
                    align="center"
                    icon={<Swords className="w-4 h-4 text-gold-pale" />}
                    cost={{ ap: 1, silver: 15000 }}
                    hint="Phá thành mạnh · Sĩ khí +2"
                    disabled={noEnergy || treasury < 15000}
                    disabledReason={
                      noEnergy
                        ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                        : 'Quốc khố cần ít nhất 15.000 lượng.'
                    }
                    onClick={() => runAction(() => onCampaignTactic('ASSAULT'))}
                  >
                    Tổng Công Thành
                  </ImperialButton>

                  <ImperialButton
                    variant="gold"
                    size="md"
                    align="center"
                    icon={<Shield className="w-4 h-4 text-gold-bright" />}
                    cost={{ ap: 1, grain: 12000 }}
                    hint="Ít tổn thất · Sĩ khí −1"
                    disabled={noEnergy || foodStock < 12000}
                    disabledReason={
                      noEnergy
                        ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                        : 'Kho lương cần ít nhất 12.000 thạch.'
                    }
                    onClick={() => runAction(() => onCampaignTactic('SIEGE'))}
                  >
                    Vây Hãm Cắt Lương
                  </ImperialButton>

                  <ImperialButton
                    variant="jade"
                    size="md"
                    align="center"
                    icon={<Flame className="w-4 h-4 text-jade-light" />}
                    cost={{ ap: 1, silver: 10000 }}
                    hint="Sĩ khí +6 · Đột kích ban đêm"
                    disabled={noEnergy || treasury < 10000}
                    disabledReason={
                      noEnergy
                        ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                        : 'Quốc khố cần ít nhất 10.000 lượng.'
                    }
                    onClick={() => runAction(() => onCampaignTactic('AMBUSH'))}
                  >
                    Tập Kích Tốc Chiến
                  </ImperialButton>

                  <ImperialButton
                    variant="ghost"
                    size="md"
                    align="center"
                    icon={<ShieldAlert className="w-4 h-4 text-muted" />}
                    hint="Bảo toàn quân đoàn · Ổn định −2"
                    onClick={() => runAction(() => onCampaignTactic('RETREAT'))}
                  >
                    Thu Quân Hồi Triều
                  </ImperialButton>
                </div>

                {/* Round Log */}
                <div className="p-3 rounded border border-[#5C4328]/60 bg-[#140B09] space-y-1 max-h-32 overflow-y-auto imperial-scroll">
                  <div className="text-xs font-semibold text-[#D4AF37]">Chiến Báo Tiền Tuyến</div>
                  {activeCampaign.roundLog.map((log, idx) => (
                    <div key={idx} className="text-xs text-[#E8D8B8] leading-snug">
                      {log}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Corps Deployment Selector */}
            {!activeCampaign && (
              <div className="p-3.5 rounded border border-[#D4AF37]/45 bg-[#140B09] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-display font-bold text-[#D4AF37]">
                      Chọn Quân Đoàn Xuất Chinh (30.000 lượng · 20.000 thạch · 1 Tinh lực)
                    </div>
                    <div className="text-xs text-[#C7B391] mt-0.5">
                      Đông quân hơn và trang bị, thao luyện cao hơn sẽ áp đảo kẻ địch. Cẩm Y Vệ ở lại bảo vệ Hoàng Đế, không viễn chinh.
                    </div>
                  </div>
                  {chosenCampaignCorps && (
                    <div className="text-right font-mono-num text-xs">
                      <div className="text-[#F5D061] font-bold">
                        Chiến Lực: {computeImperialCombatPower(state, chosenCampaignCorps).toLocaleString('vi-VN')}
                      </div>
                      <div className="text-xs text-[#C7B391]">
                        {chosenCampaignCorps.troops.toLocaleString('vi-VN')} binh · {chosenCampaignCorps.commanderName}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {corpsList.map((c) => {
                    const blocked = c.role === 'JINYIWEI' || c.isMutinous || c.troops < 8000;
                    const selected = chosenCampaignCorps?.id === c.id;
                    const cPower = computeImperialCombatPower(state, c);
                    return (
                      <ImperialButton
                        key={c.id}
                        variant={selected ? 'gold' : 'ghost'}
                        size="sm"
                        className={selected ? 'border-gold bg-crimson/80 text-gold-pale' : ''}
                        icon={
                          c.role === 'JINYIWEI' ? (
                            <Lock className="w-3.5 h-3.5 text-gold" />
                          ) : c.isMutinous ? (
                            <AlertTriangle className="w-3.5 h-3.5 text-negative" />
                          ) : undefined
                        }
                        hint={
                          c.role === 'JINYIWEI'
                            ? 'Hộ giá · Không viễn chinh'
                            : c.isMutinous
                            ? 'Đang binh biến — trấn áp trước'
                            : `${(c.troops / 1000).toFixed(1)}k binh · CL ${(cPower / 1000).toFixed(1)}k`
                        }
                        disabled={blocked}
                        disabledReason={
                          c.role === 'JINYIWEI'
                            ? 'Cẩm Y Vệ ở lại bảo vệ Hoàng Đế, không viễn chinh.'
                            : c.isMutinous
                            ? 'Quân đoàn đang binh biến, không thể xuất chinh.'
                            : 'Quân đoàn cần tối thiểu 8.000 binh.'
                        }
                        onClick={() => {
                          imperialAudio.playClick();
                          setSelectedCampaignCorpsId(c.id);
                        }}
                      >
                        {c.name}
                      </ImperialButton>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Foreign Powers Roster */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {powers.map((fp) => {
                const isSubdued = fp.stance === 'Đã quy phục';
                const isAtWar = fp.stance === 'Giao chiến';
                const hasTruce = fp.truceMonthsLeft > 0;
                const estimatedEnemyPower = Math.round(fp.troops * (1 + fp.wallDefense / 150));
                const playerPower = chosenCampaignCorps ? computeImperialCombatPower(state, chosenCampaignCorps) : 0;
                const advantageRatio = estimatedEnemyPower > 0 ? playerPower / estimatedEnemyPower : 1;

                return (
                  <div
                    key={fp.id}
                    className="p-4 rounded border border-[#5C4328]/70 bg-[#140B09] flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs text-[#C7B391]">
                            {fp.regionLabel} · Thủ lĩnh: {fp.leaderName}
                          </div>
                          <h3 className="font-display text-base font-bold text-[#FFF3D6]">
                            {fp.name}
                          </h3>
                        </div>
                        <span
                          className={`text-xs font-semibold whitespace-nowrap px-2 py-0.5 rounded border ${
                            isSubdued
                              ? 'border-[#2D6A4F] bg-[#163829] text-[#A7F3D0]'
                              : isAtWar
                              ? 'border-[#DC2626] bg-[#450A0A] text-[#FECACA]'
                              : hasTruce
                              ? 'border-[#2563EB]/60 bg-[#172554] text-[#BFDBFE]'
                              : 'border-[#7A5C38] bg-[#261612] text-[#FDE68A]'
                          }`}
                        >
                          {fp.stance}
                          {hasTruce ? ` (${fp.truceMonthsLeft}th)` : ''}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs font-mono-num pt-1">
                        <div className="p-2 rounded border border-[#5C4328]/45 bg-[#1B100D]">
                          <div className="text-xs text-[#C7B391]">Quân / Thành</div>
                          <div className="font-bold text-[#F4EAD5]">
                            {isSubdued
                              ? 'Đã hàng'
                              : `${(fp.troops / 1000).toFixed(0)}k · ${fp.wallDefense}%`}
                          </div>
                        </div>
                        <div className="p-2 rounded border border-[#5C4328]/45 bg-[#1B100D]">
                          <div className="text-xs text-[#C7B391]">Chiến lực địch</div>
                          <div
                            className={`font-bold ${
                              isSubdued
                                ? 'text-[#A7F3D0]'
                                : advantageRatio >= 1.05
                                ? 'text-[#6EE7B7]'
                                : 'text-[#FCA5A5]'
                            }`}
                          >
                            {isSubdued ? '0' : estimatedEnemyPower.toLocaleString('vi-VN')}
                          </div>
                        </div>
                        <div className="p-2 rounded border border-[#5C4328]/45 bg-[#1B100D]">
                          <div className="text-xs text-[#C7B391]">Chiến lợi</div>
                          <div className="font-bold text-[#6EE7B7]">
                            {(fp.lootSilver / 1000).toFixed(0)}k bạc
                          </div>
                        </div>
                      </div>
                    </div>

                    {!isSubdued && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#5C4328]/40">
                        <ImperialButton
                          variant="crimson"
                          size="sm"
                          fullWidth
                          align="center"
                          icon={<Swords className="w-3.5 h-3.5 text-gold-pale" />}
                          cost={{ ap: 1, silver: 30000, grain: 20000 }}
                          hint={
                            isAtWar
                              ? 'Đang giao chiến'
                              : hasTruce
                              ? 'Đang hòa ước'
                              : 'Phát động chiến dịch chinh phạt'
                          }
                          disabled={
                            noEnergy ||
                            Boolean(activeCampaign) ||
                            hasTruce ||
                            !chosenCampaignCorps ||
                            treasury < 30000 ||
                            foodStock < 20000
                          }
                          disabledReason={
                            noEnergy
                              ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                              : activeCampaign
                              ? `Đang có chiến dịch tại ${activeCampaign.targetName}.`
                              : hasTruce
                              ? 'Đang trong kỳ hòa ước, chưa thể xuất chinh.'
                              : !chosenCampaignCorps
                              ? 'Chưa chọn được quân đoàn xuất chinh.'
                              : treasury < 30000
                              ? 'Quốc khố cần ít nhất 30.000 lượng quân phí.'
                              : 'Kho lương cần ít nhất 20.000 thạch.'
                          }
                          onClick={() =>
                            chosenCampaignCorps &&
                            runAction(() => onLaunchCampaign(fp.id, chosenCampaignCorps.id))
                          }
                        >
                          {isAtWar ? 'Đang Giao Chiến' : hasTruce ? 'Đang Hòa Ước' : 'Xuất Chinh'}
                        </ImperialButton>

                        <ImperialButton
                          variant="ghost"
                          size="sm"
                          fullWidth
                          align="center"
                          icon={<Handshake className="w-3.5 h-3.5 text-positive" />}
                          cost={{ ap: 1, silver: calculatePeaceGiftCost(state, fp.stance) }}
                          hint="Ký hòa ước 12 tháng"
                          disabled={noEnergy || treasury < calculatePeaceGiftCost(state, fp.stance)}
                          disabledReason={
                            noEnergy
                              ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                              : 'Quốc khố không đủ lễ vật hòa đàm.'
                          }
                          onClick={() => runAction(() => onNegotiatePeace(fp.id))}
                        >
                          Hòa Đàm
                        </ImperialButton>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </ModalShell>
  );
}
