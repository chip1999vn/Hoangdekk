import { useState } from 'react';
import {
  Building2,
  Coins,
  Compass,
  HandHeart,
  Landmark,
  Scale,
  Sprout,
  Store,
  TrendingDown,
  TrendingUp,
  Wheat,
  X,
} from 'lucide-react';
import {
  buildInitialGrainMarket,
  buildInitialProjects,
  getSeasonalGrainFactor,
  NATIONAL_PROJECTS_META,
} from '../engine/initialData';
import {
  calculateBudgetForecast,
  calculateGrainPrice,
  calculateGrainTradePrice,
  calculateGranaryCapacity,
  GRAIN_TRADE_LIMIT_PER_MONTH,
  GRAIN_TRADE_MAX_AMOUNT,
  type GrainTradeDirection,
  type NationalPolicyType,
} from '../engine/simulation';
import type { GameState, NationalProjectId } from '../engine/types';
import { ImperialButton } from './ImperialButton';
import { useToast } from './ToastProvider';
import { imperialAudio } from '../utils/audio';
import { ModalShell } from './ModalShell';

interface TreasuryModalProps {
  state: GameState;
  onClose: () => void;
  onChangeTaxRate: (newRate: number) => string | null;
  onRelief: () => string | null;
  onNationalPolicy: (policy: NationalPolicyType) => { message: string; error?: string };
  onConstructProject: (projectId: NationalProjectId) => { message: string; error?: string };
  onOpenMap: () => void;
  onTradeGrain: (direction: GrainTradeDirection, amount: number) => { message: string; error?: string };
}

type TreasuryTab = 'FINANCE' | 'GRAIN' | 'POLICY' | 'PROJECTS';

const GRAIN_LOT_PRESETS = [10000, 20000, 40000, 60000];

const TAX_TIERS = [
  { rate: 10, name: 'Thuế nhẹ (10%)', desc: 'Dân tâm tăng nhanh, thu ngân khố thấp.' },
  { rate: 15, name: 'Trung dung (15%)', desc: 'Cân bằng tài chính và lòng dân.' },
  { rate: 22, name: 'Tăng thu (22%)', desc: 'Ngân khố dồi dào hơn, dân tâm hơi giảm.' },
  { rate: 30, name: 'Hà khắc (30%)', desc: 'Thu thuế tối đa nhưng dân tâm giảm mạnh hàng tháng.' },
];

export function TreasuryModal({
  state,
  onClose,
  onChangeTaxRate,
  onRelief,
  onNationalPolicy,
  onConstructProject,
  onOpenMap,
  onTradeGrain,
}: TreasuryModalProps) {
  const forecast = calculateBudgetForecast(state);
  const [activeTab, setActiveTab] = useState<TreasuryTab>('FINANCE');
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [grainAmount, setGrainAmount] = useState<number>(20000);
  const [grainNotice, setGrainNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const { pushToast } = useToast();

  // Lý do khoá các nút (hết Tinh lực, thiếu ngân khố, đang hồi chiêu...)
  const noEnergy = state.emperor.actionPoints < 1;
  const reliefLast = state.lastReliefAtMonth;
  const reliefCooldownLeft =
    typeof reliefLast === 'number'
      ? Math.max(0, 3 - (state.date.totalMonthsElapsed - reliefLast))
      : 0;
  const reliefDisabledReason = noEnergy
    ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
    : state.nation.treasury < 50000
    ? 'Quốc khố cần ít nhất 50.000 lượng.'
    : reliefCooldownLeft > 0
    ? `Kho lương chưa kịp bổ sung — còn ${reliefCooldownLeft} tháng nữa.`
    : undefined;
  const taxChangedThisMonth =
    (state.lastTaxChangeMonthKey ?? '') ===
    `${state.date.eraName}_${state.date.year}_${state.date.month}`;
  const taxDisabledReason = noEnergy
    ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
    : taxChangedThisMonth
    ? 'Tháng này đã ban hành sắc thuế — mỗi tháng chỉ đổi một lần.'
    : undefined;

  // Chợ Lương theo mùa vụ
  const grainMarket = state.grainMarket ?? buildInitialGrainMarket(state.date.month);
  const grainBuyPrice = calculateGrainTradePrice(state, 'BUY');
  const grainSellPrice = calculateGrainTradePrice(state, 'SELL');
  const grainSpotPrice = calculateGrainPrice(state);
  const granaryCapacity = calculateGranaryCapacity(state);
  const grainFillPct = Math.min(
    100,
    Math.round((state.nation.foodStock / Math.max(1, granaryCapacity)) * 100)
  );
  const grainOver = state.nation.foodStock > granaryCapacity;
  const grainTradesLeft = Math.max(0, GRAIN_TRADE_LIMIT_PER_MONTH - grainMarket.tradesThisMonth);
  const grainSeasonFactor = getSeasonalGrainFactor(state.date.month);
  const grainPriceDelta = grainSpotPrice - grainMarket.lastMonthPrice;
  const grainBuyTotal = grainBuyPrice * grainAmount;
  const grainSellTotal = grainSellPrice * grainAmount;
  const grainHistory = grainMarket.priceHistory.slice(-12);
  const grainHistoryMin = Math.min(...grainHistory, grainSpotPrice);
  const grainHistoryMax = Math.max(...grainHistory, grainSpotPrice);
  const grainPriceTrendKey = grainSeasonFactor <= 0.9 ? 'RẺ' : grainSeasonFactor >= 1.08 ? 'ĐẮT' : 'ỔN ĐỊNH';

  const handleGrainTrade = (direction: GrainTradeDirection) => {
    const res = onTradeGrain(direction, grainAmount);
    if (res.error) {
      setGrainNotice({ text: res.error, isError: true });
      pushToast({ text: res.error, tone: 'negative' });
    } else {
      imperialAudio.playSealStamp();
      setGrainNotice({ text: res.message });
      pushToast({
        text: `${direction === 'BUY' ? 'Mua' : 'Bán'} ${grainAmount.toLocaleString('vi-VN')} thạch lương`,
        tone: direction === 'BUY' ? 'negative' : 'positive',
      });
    }
  };

  const projects = state.projects ?? buildInitialProjects();
  const provinces = state.provinces ?? [];
  const disasterCount = provinces.filter((p) => p.disaster !== 'Bình an').length;

  const activeOfficials = state.officials.filter((o) => o.isAlive && !o.isDismissed);
  const avgCorruption = Math.round(
    activeOfficials.reduce((sum, o) => sum + o.corruption, 0) / Math.max(1, activeOfficials.length)
  );

  const handleTax = (rate: number) => {
    const err = onChangeTaxRate(rate);
    if (err) {
      setNotice({ text: err, isError: true });
      pushToast({ text: err, tone: 'negative' });
    } else {
      imperialAudio.playSealStamp();
      const delta = -(rate - state.nation.taxRate) * 0.8;
      setNotice({ text: `Đã ban bố sắc thuế mới: ${rate}%.` });
      pushToast({
        text: `Thuế ${rate}% · Dân tâm ${delta >= 0 ? '+' : '−'}${Math.abs(delta).toFixed(1)}`,
        tone: delta >= 0 ? 'positive' : 'negative',
      });
    }
  };

  const handleRelief = () => {
    const err = onRelief();
    if (err) {
      setNotice({ text: err, isError: true });
      pushToast({ text: err, tone: 'negative' });
    } else {
      imperialAudio.playSealStamp();
      setNotice({ text: 'Đã xuất 50.000 lượng phát chẩn, dân tâm tăng +10 và ổn định tăng +5.' });
      pushToast({ text: '−50.000 lượng · +10 Dân tâm · +5 Ổn định', tone: 'positive' });
    }
  };

  const handlePolicy = (policy: NationalPolicyType) => {
    const res = onNationalPolicy(policy);
    if (res.error) {
      setNotice({ text: res.error, isError: true });
      pushToast({ text: res.error, tone: 'negative' });
    } else {
      imperialAudio.playSealStamp();
      setNotice({ text: res.message });
      pushToast({ text: res.message || 'Đã ban chiếu chỉ mới.', tone: 'positive' });
    }
  };

  const handleProject = (projectId: NationalProjectId) => {
    const res = onConstructProject(projectId);
    if (res.error) {
      setNotice({ text: res.error, isError: true });
      pushToast({ text: res.error, tone: 'negative' });
    } else {
      imperialAudio.playSealStamp();
      setNotice({ text: res.message });
      pushToast({ text: res.message || 'Đã khởi công đại công trình.', tone: 'positive' });
    }
  };

  return (
    <ModalShell onClose={onClose} maxWidth="max-w-4xl" maxHeight="max-h-[92vh]" ariaLabel="Quốc Khố">
      <header className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#D4AF37]/30 bg-[#261612] gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-base sm:text-lg font-bold text-[#D4AF37] truncate">
            Quốc Gia, Nội Khố & Đại Công Trình
          </h2>
          <p className="text-xs text-[#C7B391] font-mono-num truncate">
            Ngân khố: {state.nation.treasury.toLocaleString('vi-VN')} lượng · Lương thực:{' '}
            {state.nation.foodStock.toLocaleString('vi-VN')} thạch · Tinh lực:{' '}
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

      {/* Segmented Navigation Tabs */}
      <div className="grid grid-cols-4 border-b border-[#D4AF37]/25 bg-[#160C09]">
        <button
          type="button"
          onClick={() => {
            imperialAudio.playClick();
            setActiveTab('FINANCE');
          }}
          className={`min-h-[44px] px-2 py-2.5 text-xs sm:text-sm font-display font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'FINANCE'
              ? 'border-[#D4AF37] bg-[#261612] text-[#FFF3D6]'
              : 'border-transparent text-[#B8A280] hover:text-[#F4EAD5]'
          }`}
        >
          <Coins className="w-4 h-4 shrink-0" />
          <span className="truncate">Tài Chính</span>
        </button>

        <button
          type="button"
          onClick={() => {
            imperialAudio.playClick();
            setGrainNotice(null);
            setActiveTab('GRAIN');
          }}
          className={`min-h-[44px] px-2 py-2.5 text-xs sm:text-sm font-display font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'GRAIN'
              ? 'border-[#D4AF37] bg-[#261612] text-[#FFF3D6]'
              : 'border-transparent text-[#B8A280] hover:text-[#F4EAD5]'
          }`}
        >
          <Wheat className="w-4 h-4 shrink-0" />
          <span className="truncate">Chợ Lương</span>
        </button>

        <button
          type="button"
          onClick={() => {
            imperialAudio.playClick();
            setActiveTab('POLICY');
          }}
          className={`min-h-[44px] px-2 py-2.5 text-xs sm:text-sm font-display font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'POLICY'
              ? 'border-[#D4AF37] bg-[#261612] text-[#FFF3D6]'
              : 'border-transparent text-[#B8A280] hover:text-[#F4EAD5]'
          }`}
        >
          <Scale className="w-4 h-4 shrink-0" />
          <span className="truncate">Nông Thương</span>
        </button>

        <button
          type="button"
          onClick={() => {
            imperialAudio.playClick();
            setActiveTab('PROJECTS');
          }}
          className={`min-h-[44px] px-2 py-2.5 text-xs sm:text-sm font-display font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'PROJECTS'
              ? 'border-[#D4AF37] bg-[#261612] text-[#FFF3D6]'
              : 'border-transparent text-[#B8A280] hover:text-[#F4EAD5]'
          }`}
        >
          <Building2 className="w-4 h-4 shrink-0" />
          <span className="truncate">Công Trình</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto imperial-scroll p-4 sm:p-5 space-y-4 sm:space-y-5">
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

        {activeTab === 'FINANCE' && (
          <>
            {/* Monthly Budget Ledger & Nation Stats */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded border border-[#5C4328]/60 bg-[#140B09] space-y-2 text-xs">
                <div className="font-display text-sm font-bold text-[#D4AF37] mb-2 flex items-center gap-2">
                  <Coins className="w-4 h-4" />
                  <span>Dự Toán Thu Chi Hàng Tháng</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#C7B391]">Thuế điền thổ & dân đinh</span>
                  <span className="font-mono-num text-[#6EE7B7]">
                    +{forecast.monthlyTaxIncome.toLocaleString('vi-VN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#C7B391]">Thuế thương nghiệp</span>
                  <span className="font-mono-num text-[#6EE7B7]">
                    +{forecast.monthlyCommerceIncome.toLocaleString('vi-VN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#C7B391]">Thất thoát do tham nhũng</span>
                  <span className="font-mono-num text-[#FCA5A5]">
                    -{forecast.monthlyCorruptionLoss.toLocaleString('vi-VN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#C7B391]">Bổng lộc bách quan</span>
                  <span className="font-mono-num text-[#FCA5A5]">
                    -{forecast.monthlyOfficialSalaries.toLocaleString('vi-VN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#C7B391]">Quân phí duy trì</span>
                  <span className="font-mono-num text-[#FCA5A5]">
                    -{forecast.monthlyMilitaryUpkeep.toLocaleString('vi-VN')}
                  </span>
                </div>
                {forecast.monthlyTributeIncome > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[#C7B391]">Triều cống chư hầu</span>
                    <span className="font-mono-num text-[#F5D061]">
                      +{forecast.monthlyTributeIncome.toLocaleString('vi-VN')}
                    </span>
                  </div>
                )}
                <div className="pt-2 border-t border-[#5C4328]/50 flex justify-between font-semibold text-sm">
                  <span>Cân đối mỗi tháng</span>
                  <span
                    className={`font-mono-num ${
                      forecast.netMonthlyDelta + forecast.monthlyTributeIncome >= 0
                        ? 'text-[#6EE7B7]'
                        : 'text-[#FCA5A5]'
                    }`}
                  >
                    {forecast.netMonthlyDelta + forecast.monthlyTributeIncome >= 0 ? '+' : ''}
                    {(forecast.netMonthlyDelta + forecast.monthlyTributeIncome).toLocaleString('vi-VN')}{' '}
                    lượng
                  </span>
                </div>

                <div className="pt-2 border-t border-[#5C4328]/50 space-y-1.5">
                  <div className="font-semibold text-[#D4AF37] text-xs">Cân Đối Lương Thực</div>
                  <div className="flex justify-between">
                    <span className="text-[#C7B391]">Sản lượng nông nghiệp</span>
                    <span className="font-mono-num text-[#6EE7B7]">
                      +{forecast.monthlyFoodProduced.toLocaleString('vi-VN')} thạch
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#C7B391]">Dân sinh & quân lương</span>
                    <span className="font-mono-num text-[#FCA5A5]">
                      -{forecast.monthlyFoodConsumed.toLocaleString('vi-VN')} thạch
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold">
                    <span>Cân đối lương thực</span>
                    <span
                      className={`font-mono-num ${
                        forecast.netFoodDelta >= 0 ? 'text-[#6EE7B7]' : 'text-[#FCA5A5]'
                      }`}
                    >
                      {forecast.netFoodDelta >= 0 ? '+' : ''}
                      {forecast.netFoodDelta.toLocaleString('vi-VN')} thạch
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded border border-[#5C4328]/60 bg-[#140B09] space-y-2.5 text-xs">
                <div className="font-display text-sm font-bold text-[#D4AF37]">Chỉ Số Quốc Gia</div>
                <div className="flex justify-between">
                  <span className="text-[#C7B391]">Dân số toàn quốc</span>
                  <span className="font-mono-num text-[#F4EAD5]">
                    {state.nation.population.toLocaleString('vi-VN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#C7B391]">Dân tâm</span>
                  <span className="font-mono-num text-[#F4EAD5]">{state.nation.morale}/100</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#C7B391]">Ổn định triều chính</span>
                  <span className="font-mono-num text-[#F4EAD5]">{state.nation.stability}/100</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#C7B391]">Lương thực dự trữ</span>
                  <span className="font-mono-num text-[#F4EAD5]">
                    {state.nation.foodStock.toLocaleString('vi-VN')} thạch
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#C7B391]">Nông nghiệp / Thương nghiệp</span>
                  <span className="font-mono-num text-[#F4EAD5]">
                    {state.nation.agriculture} / {state.nation.commerce}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#C7B391]">Quân lực hiện hữu</span>
                  <span className="font-mono-num text-[#F4EAD5]">
                    {state.nation.militaryPower.toLocaleString('vi-VN')} binh
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#C7B391]">Uy vọng quốc gia</span>
                  <span className="font-mono-num text-[#F5D061]">
                    {state.nation.nationalPrestige}/100
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#C7B391]">Lương thực khả dụng</span>
                  <span className="font-mono-num text-[#F4EAD5]">
                    ~{Math.max(0, Math.floor(state.nation.foodStock / Math.max(1, forecast.monthlyFoodConsumed)))} tháng
                  </span>
                </div>
              </div>
            </div>

            {/* Tax Rate Controls */}
            <div>
              <div className="text-xs font-semibold text-[#D4AF37] mb-2">
                Điều Chỉnh Thuế Suất Toàn Quốc (1 Tinh lực)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {TAX_TIERS.map((tier) => {
                  const isCurrent = state.nation.taxRate === tier.rate;
                  const delta = -(tier.rate - state.nation.taxRate) * 0.8;
                  return (
                    <ImperialButton
                      key={tier.rate}
                      variant="gold"
                      size="md"
                      disabled={isCurrent || Boolean(taxDisabledReason)}
                      disabledReason={isCurrent ? 'Đang áp dụng mức thuế này.' : taxDisabledReason}
                      cost={isCurrent ? undefined : { ap: 1 }}
                      hint={tier.desc}
                      className={isCurrent ? 'border-gold bg-crimson/80 text-gold-pale' : ''}
                      trailing={
                        isCurrent ? (
                          <span className="text-xs font-semibold text-gold-bright whitespace-nowrap">
                            Đang áp dụng
                          </span>
                        ) : (
                          <span
                            className={`text-xs font-mono-num font-semibold whitespace-nowrap ${
                              delta >= 0 ? 'text-positive' : 'text-negative'
                            }`}
                          >
                            {delta >= 0 ? '+' : '−'}
                            {Math.abs(delta).toFixed(1)} Dân tâm
                          </span>
                        )
                      }
                      onClick={() => handleTax(tier.rate)}
                    >
                      {tier.name}
                    </ImperialButton>
                  );
                })}
              </div>
              {taxDisabledReason && (
                <div className="text-xs text-warning mt-1.5">{taxDisabledReason}</div>
              )}
            </div>

            {/* Quick Imperial Actions: Relief + Territory Map */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <ImperialButton
                variant="jade"
                size="md"
                fullWidth
                icon={<HandHeart className="w-5 h-5 text-jade-light shrink-0" />}
                cost={{ ap: 1, silver: 50000 }}
                disabled={Boolean(reliefDisabledReason)}
                disabledReason={reliefDisabledReason}
                hint={
                  reliefDisabledReason
                    ? reliefDisabledReason
                    : reliefCooldownLeft > 0
                    ? `🎙 Hồi chiêu: còn ${reliefCooldownLeft} tháng.`
                    : '+10 Dân tâm · +5 Ổn định · Hồi chiêu 3 tháng'
                }
                trailing={<span className="text-xs font-semibold whitespace-nowrap">Ban chẩn</span>}
                onClick={handleRelief}
              >
                Phát Chẩn Cứu Dân
              </ImperialButton>

              <ImperialButton
                variant="gold"
                size="md"
                fullWidth
                icon={<Compass className="w-5 h-5 text-gold-bright shrink-0" />}
                hint={
                  <>
                    {provinces.length} trọng trấn ·{' '}
                    {disasterCount > 0 ? `${disasterCount} nơi có biến cố` : 'Giang sơn thái bình'}
                  </>
                }
                trailing={
                  <span className="text-xs font-semibold text-gold-bright whitespace-nowrap">
                    Xem bản đồ
                  </span>
                }
                onClick={() => {
                  imperialAudio.playScrollOpen();
                  onOpenMap();
                }}
              >
                Mở Bản Đồ Châu Quận
              </ImperialButton>
            </div>
          </>
        )}

        {activeTab === 'GRAIN' && (
          <div className="space-y-4">
            {grainNotice && (
              <div
                className={`p-3 rounded border text-xs leading-relaxed ${
                  grainNotice.isError
                    ? 'border-[#B91C1C]/70 bg-[#3B1212] text-[#FECACA]'
                    : 'border-[#D4AF37]/45 bg-[#261612] text-[#FDE68A]'
                }`}
              >
                {grainNotice.text}
              </div>
            )}

            {/* Báo giá thị trường */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="p-3 rounded border border-[#D4AF37]/50 bg-[#140B09]">
                <div className="text-xs text-[#C7B391]">Giá thị trường hiện tại</div>
                <div className="font-mono-num text-xl font-bold text-[#F5D061] mt-0.5 flex items-baseline gap-1.5">
                  {grainSpotPrice}
                  <span className="text-xs font-normal text-[#C7B391]">lượng / thạch</span>
                </div>
                <div className="text-xs font-mono-num mt-1 flex items-center gap-1">
                  {grainPriceDelta >= 0 ? (
                    <TrendingUp className="w-3.5 h-3.5 text-[#FCA5A5]" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5 text-[#6EE7B7]" />
                  )}
                  <span className={grainPriceDelta >= 0 ? 'text-[#FCA5A5]' : 'text-[#6EE7B7]'}>
                    {grainPriceDelta >= 0 ? '+' : ''}
                    {grainPriceDelta} so với tháng trước
                  </span>
                </div>
              </div>

              <div className="p-3 rounded border border-[#5C4328]/60 bg-[#140B09]">
                <div className="text-xs text-[#C7B391]">Thời vụ tháng {state.date.month}</div>
                <div
                  className={`font-display text-base font-bold mt-0.5 ${
                    grainPriceTrendKey === 'RẺ'
                      ? 'text-[#6EE7B7]'
                      : grainPriceTrendKey === 'ĐẮT'
                      ? 'text-[#FCA5A5]'
                      : 'text-[#F4EAD5]'
                  }`}
                >
                  {grainPriceTrendKey === 'RẺ'
                    ? 'Mùa thu hoạch · Giá rẻ'
                    : grainPriceTrendKey === 'ĐẮT'
                    ? 'Giáp hạt · Giá đắt'
                    : 'Thị trường ổn định'}
                </div>
                <div className="text-xs text-[#C7B391] mt-1">
                  Hệ số mùa vụ ×{grainSeasonFactor.toFixed(2)} · Áp lực giá{' '}
                  {grainMarket.pricePressure > 0 ? '+' : ''}
                  {Math.round(grainMarket.pricePressure * 100)}%
                </div>
              </div>

              <div className="p-3 rounded border border-[#5C4328]/60 bg-[#140B09]">
                <div className="text-xs text-[#C7B391]">Hạn mức phiên chợ</div>
                <div className="font-mono-num text-base font-bold text-[#F4EAD5] mt-0.5">
                  {grainTradesLeft}/{GRAIN_TRADE_LIMIT_PER_MONTH} lệnh còn lại
                </div>
                <div className="text-xs text-[#C7B391] mt-1">
                  Tối đa {GRAIN_TRADE_MAX_AMOUNT.toLocaleString('vi-VN')} thạch/lệnh · Không tốn Tinh lực
                </div>
              </div>
            </div>

            {/* Biểu đồ giá 12 tháng */}
            <div className="p-3.5 rounded border border-[#5C4328]/60 bg-[#140B09]">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-display font-bold text-[#D4AF37]">
                  Biến Động Giá Lương 12 Tháng
                </span>
                <span className="font-mono-num text-xs text-[#C7B391]">
                  Thấp {grainHistoryMin} · Cao {grainHistoryMax}
                </span>
              </div>
              {grainHistory.length > 1 ? (
                <svg
                  viewBox="0 0 240 56"
                  className="w-full h-14"
                  role="img"
                  aria-label="Biểu đồ giá lương 12 tháng"
                  preserveAspectRatio="none"
                >
                  <polyline
                    fill="none"
                    stroke="#D4AF37"
                    strokeWidth="2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={grainHistory
                      .map((price, idx) => {
                        const x = (idx / Math.max(1, grainHistory.length - 1)) * 236 + 2;
                        const span = Math.max(1, grainHistoryMax - grainHistoryMin);
                        const y = 50 - ((price - grainHistoryMin) / span) * 42;
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(' ')}
                  />
                  {grainHistory.map((price, idx) => {
                    const x = (idx / Math.max(1, grainHistory.length - 1)) * 236 + 2;
                    const span = Math.max(1, grainHistoryMax - grainHistoryMin);
                    const y = 50 - ((price - grainHistoryMin) / span) * 42;
                    return (
                      <circle
                        key={idx}
                        cx={x.toFixed(1)}
                        cy={y.toFixed(1)}
                        r={idx === grainHistory.length - 1 ? 3 : 1.6}
                        fill={idx === grainHistory.length - 1 ? '#F5D061' : '#B8A280'}
                      />
                    );
                  })}
                </svg>
              ) : (
                <div className="text-xs text-[#C7B391] py-3 text-center">
                  Chưa đủ dữ liệu lịch sử — kết thúc thêm vài tháng để xem xu hướng giá.
                </div>
              )}
            </div>

            {/* Kho lương */}
            <div className="p-3.5 rounded border border-[#5C4328]/60 bg-[#140B09] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-display font-bold text-[#D4AF37] flex items-center gap-1.5">
                  <Wheat className="w-4 h-4" /> Thường Bình Thương · Kho Lương Quốc Gia
                </span>
                <span className="font-mono-num text-[#F4EAD5]">
                  {state.nation.foodStock.toLocaleString('vi-VN')} /{' '}
                  {granaryCapacity.toLocaleString('vi-VN')} thạch
                </span>
              </div>
              <div className="h-2.5 rounded-sm bg-[#332119] overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    grainOver ? 'bg-[#EF4444]' : grainFillPct >= 85 ? 'bg-[#F59E0B]' : 'bg-[#34D399]'
                  }`}
                  style={{ width: `${grainFillPct}%` }}
                />
              </div>
              <div className="text-xs text-[#C7B391] leading-relaxed">
                {grainOver
                  ? `Kho đã vượt sức chứa ${(state.nation.foodStock - granaryCapacity).toLocaleString(
                      'vi-VN'
                    )} thạch — cuối tháng phần dôi dư sẽ hao hụt 8% do ẩm mốc.`
                  : grainFillPct >= 80
                  ? 'Kho gần đầy: nên bán bớt khi giá cao để tránh hao hụt và thu ngân khố.'
                  : 'Nâng cấp Thường Bình Thương (Công Trình) để tăng sức chứa thêm 150.000 thạch mỗi cấp.'}
              </div>
            </div>

            {/* Phiên giao dịch */}
            <div className="p-3.5 rounded border border-[#D4AF37]/45 bg-[#1A0F0B] space-y-3">
              <div className="text-xs font-display font-bold text-[#D4AF37]">
                Phiên Giao Dịch · Chọn Số Lượng Thạch
              </div>
              <div className="grid grid-cols-4 gap-2">
                {GRAIN_LOT_PRESETS.map((lot) => (
                  <button
                    key={lot}
                    type="button"
                    onClick={() => {
                      imperialAudio.playClick();
                      setGrainAmount(lot);
                    }}
                    className={`min-h-[44px] px-2 py-2 rounded border text-xs font-mono-num transition-colors cursor-pointer ${
                      grainAmount === lot
                        ? 'border-[#D4AF37] bg-[#7C1D1D] text-[#FFF3D6] font-bold'
                        : 'border-[#5C4328]/70 bg-[#140B09] text-[#E8D8B8] hover:border-[#D4AF37]/60'
                    }`}
                  >
                    {lot.toLocaleString('vi-VN')}
                  </button>
                ))}
              </div>
              <input
                type="range"
                min={5000}
                max={GRAIN_TRADE_MAX_AMOUNT}
                step={1000}
                value={grainAmount}
                onChange={(e) => setGrainAmount(Number(e.target.value))}
                aria-label="Số lượng lương thực giao dịch"
                className="w-full accent-[#D4AF37]"
              />
              <div className="flex items-center justify-between text-xs font-mono-num text-[#C7B391]">
                <span>5.000</span>
                <span className="text-[#F5D061] font-bold">
                  {grainAmount.toLocaleString('vi-VN')} thạch
                </span>
                <span>{GRAIN_TRADE_MAX_AMOUNT.toLocaleString('vi-VN')}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <ImperialButton
                  variant="jade"
                  size="md"
                  fullWidth
                  disabled={grainTradesLeft <= 0 || state.nation.treasury < grainBuyTotal}
                  disabledReason={
                    grainTradesLeft <= 0
                      ? `Chợ Lương đã nhận đủ ${GRAIN_TRADE_LIMIT_PER_MONTH} lệnh trong tháng.`
                      : state.nation.treasury < grainBuyTotal
                      ? `Thiếu ${(grainBuyTotal - state.nation.treasury).toLocaleString('vi-VN')} lượng để mua lô này.`
                      : undefined
                  }
                  icon={<TrendingUp className="w-4 h-4 text-jade-light" />}
                  hint={
                    <span className="font-mono-num">
                      {grainBuyPrice} lượng/thạch · tổng {grainBuyTotal.toLocaleString('vi-VN')} lượng
                      <br />
                      Ngân khố hiện có {state.nation.treasury.toLocaleString('vi-VN')} lượng
                    </span>
                  }
                  cost={{ silver: grainBuyTotal }}
                  onClick={() => handleGrainTrade('BUY')}
                >
                  Mua Nhập Kho
                </ImperialButton>

                <ImperialButton
                  variant="gold"
                  size="md"
                  fullWidth
                  disabled={grainTradesLeft <= 0 || state.nation.foodStock < grainAmount}
                  disabledReason={
                    grainTradesLeft <= 0
                      ? `Chợ Lương đã nhận đủ ${GRAIN_TRADE_LIMIT_PER_MONTH} lệnh trong tháng.`
                      : state.nation.foodStock < grainAmount
                      ? `Kho chỉ còn ${state.nation.foodStock.toLocaleString('vi-VN')} thạch, không đủ lô ${grainAmount.toLocaleString('vi-VN')}.`
                      : undefined
                  }
                  icon={<TrendingDown className="w-4 h-4 text-gold-bright" />}
                  hint={
                    <span className="font-mono-num">
                      {grainSellPrice} lượng/thạch · thu về {grainSellTotal.toLocaleString('vi-VN')} lượng
                      <br />
                      Kho hiện có {state.nation.foodStock.toLocaleString('vi-VN')} thạch
                    </span>
                  }
                  trailing={
                    <span className="text-xs font-mono-num font-semibold text-gold-bright whitespace-nowrap">
                      +{grainSellTotal.toLocaleString('vi-VN')} lượng
                    </span>
                  }
                  onClick={() => handleGrainTrade('SELL')}
                >
                  Bán Xuất Kho
                </ImperialButton>
              </div>

              {grainTradesLeft <= 0 && (
                <div className="text-xs text-[#FCA5A5] text-center">
                  Chợ Lương đã nhận đủ {GRAIN_TRADE_LIMIT_PER_MONTH} lệnh trong tháng — kết thúc tháng để mở
                  phiên mới.
                </div>
              )}

              <div className="text-xs text-[#C7B391] leading-relaxed border-t border-[#5C4328]/40 pt-2">
                Mẹo: mua vào tháng 9–10 khi vụ mùa chính về chợ (giá rẻ), tích trữ rồi bán ra tháng 2–4
                giáp hạt (giá đắt). Mỗi lệnh lớn đẩy giá theo hướng giao dịch; giao dịch từ 20.000 thạch trở
                lên còn giúp tăng Thương nghiệp quốc gia.
              </div>
            </div>
          </div>
        )}

        {activeTab === 'POLICY' && (
          <div className="space-y-4">
            {/* Policy Summary Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="p-3 rounded border border-[#5C4328]/60 bg-[#140B09]">
                <div className="text-[#C7B391]">Nông nghiệp</div>
                <div className="font-mono-num text-base font-bold text-[#6EE7B7]">
                  {state.nation.agriculture}/100
                </div>
              </div>
              <div className="p-3 rounded border border-[#5C4328]/60 bg-[#140B09]">
                <div className="text-[#C7B391]">Thương nghiệp</div>
                <div className="font-mono-num text-base font-bold text-[#F5D061]">
                  {state.nation.commerce}/100
                </div>
              </div>
              <div className="p-3 rounded border border-[#5C4328]/60 bg-[#140B09]">
                <div className="text-[#C7B391]">Lương thực kho</div>
                <div className="font-mono-num text-base font-bold text-[#F4EAD5]">
                  {state.nation.foodStock.toLocaleString('vi-VN')}
                </div>
              </div>
              <div className="p-3 rounded border border-[#5C4328]/60 bg-[#140B09]">
                <div className="text-[#C7B391]">Tham nhũng TB</div>
                <div
                  className={`font-mono-num text-base font-bold ${
                    avgCorruption >= 35 ? 'text-[#FCA5A5]' : 'text-[#6EE7B7]'
                  }`}
                >
                  {avgCorruption}/100
                </div>
              </div>
            </div>

            {/* 3 National Policies */}
            <div className="space-y-3">
              <div className="p-4 rounded border border-[#5C4328]/70 bg-[#140B09] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Sprout className="w-5 h-5 text-[#6EE7B7] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-display text-sm font-bold text-[#FFF3D6]">
                      Khuyến Nông & Thủy Điền Toàn Quốc
                    </div>
                    <p className="text-xs text-[#C7B391] mt-0.5">
                      Cấp nông cụ và miễn giảm thủy lợi phí. Nông nghiệp +4, Lương thực +15.000 thạch, Dân tâm +2.
                    </p>
                    <div className="text-xs font-mono-num text-[#F5D061] mt-1">
                      Chi phí: 30.000 lượng · 1 Tinh lực
                    </div>
                  </div>
                </div>
                <ImperialButton
                  variant="jade"
                  size="sm"
                  icon={<Sprout className="w-4 h-4 text-jade-light" />}
                  cost={{ ap: 1, silver: 30000 }}
                  disabled={noEnergy || state.nation.treasury < 30000}
                  disabledReason={
                    noEnergy
                      ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                      : 'Quốc khố cần ít nhất 30.000 lượng.'
                  }
                  className="shrink-0 whitespace-nowrap"
                  onClick={() => handlePolicy('BOOST_AGRI')}
                >
                  Ban chiếu Khuyến nông
                </ImperialButton>
              </div>

              <div className="p-4 rounded border border-[#5C4328]/70 bg-[#140B09] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Store className="w-5 h-5 text-[#F5D061] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-display text-sm font-bold text-[#FFF3D6]">
                      Chấn Hưng Thương Hội & Thị Trấn
                    </div>
                    <p className="text-xs text-[#C7B391] mt-0.5">
                      Mở rộng giao thương nội địa, giảm tạp thuế bến cảng. Thương nghiệp +5, Ổn định +2.
                    </p>
                    <div className="text-xs font-mono-num text-[#F5D061] mt-1">
                      Chi phí: 35.000 lượng · 1 Tinh lực
                    </div>
                  </div>
                </div>
                <ImperialButton
                  variant="gold"
                  size="sm"
                  icon={<Store className="w-4 h-4 text-gold-bright" />}
                  cost={{ ap: 1, silver: 35000 }}
                  disabled={noEnergy || state.nation.treasury < 35000}
                  disabledReason={
                    noEnergy
                      ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                      : 'Quốc khố cần ít nhất 35.000 lượng.'
                  }
                  className="shrink-0 whitespace-nowrap"
                  onClick={() => handlePolicy('BOOST_COMMERCE')}
                >
                  Mở rộng Thương hội
                </ImperialButton>
              </div>

              <div className="p-4 rounded border border-[#5C4328]/70 bg-[#140B09] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Landmark className="w-5 h-5 text-[#F87171] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-display text-sm font-bold text-[#FFF3D6]">
                      Đại Kiểm Tra Liêm Chính Toàn Triều
                    </div>
                    <p className="text-xs text-[#C7B391] mt-0.5">
                      Phái khâm sai thanh tra toàn bộ Lục bộ, tịch thu tang vật quan tham, giảm tham nhũng -10, Dân tâm +4, Ổn định +3.
                    </p>
                    <div className="text-xs font-mono-num text-[#F5D061] mt-1">
                      Chi phí: 25.000 lượng · 1 Tinh lực
                    </div>
                  </div>
                </div>
                <ImperialButton
                  variant="crimson"
                  size="sm"
                  icon={<Landmark className="w-4 h-4 text-gold-pale" />}
                  cost={{ ap: 1, silver: 25000 }}
                  disabled={noEnergy || state.nation.treasury < 25000}
                  disabledReason={
                    noEnergy
                      ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                      : 'Quốc khố cần ít nhất 25.000 lượng.'
                  }
                  className="shrink-0 whitespace-nowrap"
                  onClick={() => handlePolicy('ANTI_CORRUPTION')}
                >
                  Thanh tra Liêm chính
                </ImperialButton>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'PROJECTS' && (
          <div className="space-y-3">
            <div className="text-xs text-[#C7B391]">
              Khởi công và nâng cấp đại công trình mang lại lợi ích lâu dài cho quốc khố, mùa màng và triều cương.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {NATIONAL_PROJECTS_META.map((meta) => {
                const level = projects[meta.id] ?? 0;
                const isMax = level >= meta.maxLevel;
                const cost = meta.baseCost + level * 25000;

                return (
                  <div
                    key={meta.id}
                    className="p-4 rounded border border-[#5C4328]/70 bg-[#140B09] flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-sm font-bold text-[#FFF3D6]">
                          {meta.name}
                        </h3>
                        <span className="font-mono-num text-xs font-semibold text-[#F5D061] whitespace-nowrap">
                          Cấp {level}/{meta.maxLevel}
                        </span>
                      </div>

                      {/* Progress Bar */}
                      <div className="grid grid-cols-3 gap-1">
                        {Array.from({ length: meta.maxLevel }).map((_, idx) => (
                          <div
                            key={idx}
                            className={`h-1.5 rounded-sm ${
                              idx < level ? 'bg-[#D4AF37]' : 'bg-[#332119]'
                            }`}
                          />
                        ))}
                      </div>

                      <p className="text-xs text-[#C7B391] leading-relaxed">
                        {meta.effectSummary}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-[#5C4328]/40 flex items-center justify-between gap-2">
                      <span className="font-mono-num text-xs text-[#E8D8B8]">
                        {isMax ? 'Đã hoàn thiện' : `${cost.toLocaleString('vi-VN')} lượng · 1 TL`}
                      </span>
                      <ImperialButton
                        variant="crimson"
                        size="sm"
                        disabled={isMax || noEnergy || state.nation.treasury < cost}
                        disabledReason={
                          isMax
                            ? 'Công trình đã đạt cấp tối đa.'
                            : noEnergy
                            ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                            : `Quốc khố cần ${cost.toLocaleString('vi-VN')} lượng.`
                        }
                        cost={isMax ? undefined : { ap: 1 }}
                        className="whitespace-nowrap"
                        onClick={() => handleProject(meta.id)}
                      >
                        {isMax ? 'Tối đa' : level === 0 ? 'Khởi công' : 'Nâng cấp'}
                      </ImperialButton>
                    </div>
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
