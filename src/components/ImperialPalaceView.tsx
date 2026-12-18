import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookMarked,
  ChevronRight,
  ChevronUp,
  Coins,
  Compass,
  Crown,
  Eye,
  Flame,
  Handshake,
  Heart,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  TrendingDown,
  TrendingUp,
  Users,
  Volume2,
  VolumeX,
  Wheat,
  X,
} from 'lucide-react';
import { formatImperialDate } from '../engine/initialData';
import { calculateBudgetForecast } from '../engine/simulation';
import type { Department, GameState, PalaceModal } from '../engine/types';
import {
  DeskArtifactJadeSealSvg,
  DeskArtifactRosterSvg,
  DeskArtifactScrollSvg,
  DeskArtifactTreasuryKeySvg,
  DragonMedallionCrestSvg,
} from './ImperialArt';
import { PortraitFrame } from './PortraitFrame';
import { ImperialButton } from './ImperialButton';
import { imperialAudio } from '../utils/audio';
import { ModalShell } from './ModalShell';

interface ImperialPalaceViewProps {
  state: GameState;
  isAdvancingMonth: boolean;
  onOpenModal: (modal: PalaceModal, department?: Department) => void;
  onAdvanceMonth: () => void;
  onToggleAudio: () => void;
}

const PALACE_UI_IMAGE = '/assets/aistudio/file_00000000d36882068306ec1303f85981_66931f48.png';
const FALLBACK_HALL_IMAGE = '/assets/imperial/bg_throne_closeup.webp';

const DOCK_ICONS = {
  scrollEdict: '/assets/imperial/scroll_edict_1.png',
  officials: '/assets/imperial/minister_v1.webp',
  goldIngot: '/assets/imperial/gold_ingot_1.png',
  jadeSeal: '/assets/imperial/jade_seal.png',
  goldenBook: '/assets/imperial/golden_book.png',
} as const;

interface CoreDockItem {
  id: PalaceModal;
  label: string;
  badge?: number;
  iconSrc?: string;
  fallbackIcon: React.ReactNode;
}

interface SceneHotspot {
  id: string;
  label: string;
  modal: PalaceModal;
  department?: Department;
  className: string;
}

export function ImperialPalaceView({
  state,
  isAdvancingMonth,
  onOpenModal,
  onAdvanceMonth,
  onToggleAudio,
}: ImperialPalaceViewProps) {
  const [bgSource, setBgSource] = useState<'uploaded' | 'fallback' | 'gradient'>('uploaded');
  const [failedIcons, setFailedIcons] = useState<Record<string, boolean>>({});
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  /** Điểm nóng nào đã được chạm/khám phá (để hiện nhãn thường trực trên mobile). */
  const [discoveredHotspots, setDiscoveredHotspots] = useState<Record<string, boolean>>({});
  /** Hộp thoại xác nhận kết thúc tháng khi còn tấu chương Khẩn. */
  const [confirmEndMonth, setConfirmEndMonth] = useState<boolean>(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const forecast = calculateBudgetForecast(state);
  // Cảnh báo lương thực: thâm hụt tháng này hoặc kho dưới 2 tháng tiêu thụ.
  const monthlyFoodNeed = Math.max(1, forecast.monthlyFoodConsumed);
  const foodMonthsLeft = state.nation.foodStock / monthlyFoodNeed;
  const foodCritical = forecast.netFoodDelta < 0 || foodMonthsLeft < 2;
  const pendingMemorialCount = state.memorials.filter((m) => m.status === 'PENDING').length;
  const urgentMemorialCount = state.memorials.filter(
    (m) => m.status === 'PENDING' && m.urgency === 'Khẩn'
  ).length;
  const endMonthNeedsAttention = state.emperor.actionPoints <= 0 || pendingMemorialCount > 0;
  const activeConsorts = (state.harem ?? []).filter((c) => c.isAlive);
  const expectingCount = activeConsorts.filter((c) => c.pregnancyMonths > 0).length;
  const livingChildren = (state.children ?? []).filter((c) => c.isAlive);
  const crownPrince = livingChildren.find((c) => c.id === state.crownPrinceId || c.title === 'Thái tử');
  const provinces = state.provinces ?? [];
  const disasterCount = provinces.filter((p) => p.disaster !== 'Bình an').length;
  const activeCampaign = state.activeCampaign ?? null;
  const mutinyCount = (state.military?.corps ?? []).filter((c) => c.isMutinous).length;
  const pendingDynamicEvent = state.pendingDynamicEvent ?? null;

  const espionage = state.espionage;
  const discoveredPlotsCount = (espionage?.activeConspiracies ?? []).filter((p) => p.discovered).length;
  const activePoliciesCount = (state.activePolicies ?? []).length;
  const claimableGoalsCount = (state.dynastyGoals ?? []).filter((g) => g.completed && !g.claimed).length;
  const expandAttentionCount = discoveredPlotsCount + claimableGoalsCount + disasterCount;

  const foreignPowers = state.foreignPowers ?? [];
  const subduedCount = foreignPowers.filter((p) => p.stance === 'Đã quy phục').length;
  const monthlyTribute = forecast.monthlyTributeIncome;
  const tenseCount = foreignPowers.filter((p) => p.stance === 'Căng thẳng' || p.stance === 'Giao chiến').length;

  // 4 Primary Core Dock Buttons (daily governance essentials)
  const coreDockButtons: CoreDockItem[] = [
    {
      id: 'COURT',
      label: 'Thiết Triều',
      badge: pendingMemorialCount,
      iconSrc: DOCK_ICONS.scrollEdict,
      fallbackIcon: <DeskArtifactScrollSvg className="w-7 h-7 sm:w-8 sm:h-8" />,
    },
    {
      id: 'OFFICIALS',
      label: 'Quan Viên',
      iconSrc: DOCK_ICONS.officials,
      fallbackIcon: <DeskArtifactRosterSvg className="w-7 h-7 sm:w-8 sm:h-8" />,
    },
    {
      id: 'TREASURY',
      label: 'Nội Khố',
      iconSrc: DOCK_ICONS.goldIngot,
      fallbackIcon: <DeskArtifactTreasuryKeySvg className="w-7 h-7 sm:w-8 sm:h-8" />,
    },
    {
      id: 'MILITARY',
      label: 'Quân Sự',
      badge: (activeCampaign ? 1 : 0) + mutinyCount || undefined,
      fallbackIcon: (
        <Swords
          className={`w-6 h-6 sm:w-7 sm:h-7 ${
            activeCampaign || mutinyCount > 0 ? 'text-[#FCA5A5]' : 'text-[#F5D061]'
          }`}
        />
      ),
    },
  ];

  // Expandable Ngự Tiền Các Drawer Items (7 deep governance chambers)
  const drawerItems: Array<{
    id: PalaceModal;
    title: string;
    subtitle: string;
    highlight?: boolean;
    icon: React.ReactNode;
  }> = [
    {
      id: 'DIPLOMACY',
      title: 'Lễ Bộ · Bang Giao',
      subtitle:
        subduedCount > 0
          ? `${subduedCount} chư hầu · Cống ${monthlyTribute.toLocaleString('vi-VN')}/th`
          : tenseCount > 0
          ? `${tenseCount} thế lực căng thẳng`
          : `${foreignPowers.length} thế lực · Hòa hiếu`,
      highlight: tenseCount > 0,
      icon: <Handshake className="w-5 h-5 text-[#FDE68A]" />,
    },
    {
      id: 'ESPIONAGE',
      title: 'Đông Xưởng',
      subtitle:
        discoveredPlotsCount > 0
          ? `${discoveredPlotsCount} án lộ · Cảnh giác ${espionage?.alertLevel ?? 72}`
          : `Mật vụ · Cảnh giác ${espionage?.alertLevel ?? 72}`,
      highlight: discoveredPlotsCount > 0,
      icon: <Eye className="w-5 h-5 text-[#FCA5A5]" />,
    },
    {
      id: 'POLICIES',
      title: 'Quốc Sách',
      subtitle:
        claimableGoalsCount > 0
          ? `${claimableGoalsCount} thưởng Thiên Mệnh`
          : `${activePoliciesCount}/3 cải cách · ${(state.dynastyGoals ?? []).length || 5} mục tiêu`,
      highlight: claimableGoalsCount > 0,
      icon: <ScrollText className="w-5 h-5 text-[#F5D061]" />,
    },
    {
      id: 'PROFILE',
      title: 'Hồ Sơ · Tu Dưỡng',
      subtitle: `Sức khỏe ${state.emperor.health} · Đời ${state.generation ?? 1}`,
      icon: <DeskArtifactJadeSealSvg className="w-5 h-5" />,
    },
    {
      id: 'HAREM',
      title: 'Hậu Cung',
      subtitle: `${activeConsorts.length} phi${expectingCount > 0 ? ` · ${expectingCount} hỷ` : ''}`,
      icon: <Sparkles className="w-5 h-5 text-[#F472B6]" />,
    },
    {
      id: 'MAP',
      title: 'Bản Đồ',
      subtitle: disasterCount > 0 ? `${disasterCount} châu có biến` : `${provinces.length} châu phủ`,
      highlight: disasterCount > 0,
      icon: <Compass className="w-5 h-5 text-[#6EE7B7]" />,
    },
    {
      id: 'CLAN',
      title: 'Hoàng Tộc',
      subtitle: crownPrince ? 'Đã lập Thái tử' : `${livingChildren.length} hoàng tự`,
      icon: <Crown className="w-5 h-5 text-[#FBBF24]" />,
    },
    {
      id: 'CHRONICLE',
      title: 'Sử Sách · Lưu',
      subtitle: 'Biên niên & Lưu trữ',
      icon: <BookMarked className="w-5 h-5 text-[#93C5FD]" />,
    },
  ];

  // Hotspots aligned directly over the 9:16 palace hall artwork elements
  const sceneHotspots: SceneHotspot[] = [
    {
      id: 'hs_courtyard_court',
      label: 'Thiết Triều',
      modal: 'COURT',
      className: 'top-[40%] left-[36%] w-[28%] h-[22%]',
    },
    {
      id: 'hs_civil_wing',
      label: 'Quan Văn · Thừa Tướng',
      modal: 'COURT',
      department: 'Thừa tướng',
      className: 'top-[46%] left-[2%] w-[26%] h-[23%]',
    },
    {
      id: 'hs_martial_wing',
      label: 'Quan Võ · Quân Sự',
      modal: 'MILITARY',
      className: 'top-[46%] right-[2%] w-[26%] h-[23%]',
    },
    {
      id: 'hs_desk_incense',
      label: 'Lư Hương · Tu Dưỡng',
      modal: 'PROFILE',
      className: 'bottom-[2%] left-[1%] w-[18%] h-[16%]',
    },
    {
      id: 'hs_desk_scrolls',
      label: 'Tấu Chương · Thiết Triều',
      modal: 'COURT',
      className: 'bottom-[2%] left-[19%] w-[18%] h-[13%]',
    },
    {
      id: 'hs_desk_sealbox',
      label: 'Bảo Hộp · Quốc Sách',
      modal: 'POLICIES',
      className: 'bottom-[2%] right-[16%] w-[16%] h-[13%]',
    },
    {
      id: 'hs_desk_brushes',
      label: 'Bút Nghiên · Sử Sách',
      modal: 'CHRONICLE',
      className: 'bottom-[1%] right-[1%] w-[15%] h-[17%]',
    },
  ];

  const openFromDrawer = (modal: PalaceModal) => {
    imperialAudio.playScrollOpen();
    setDrawerOpen(false);
    onOpenModal(modal);
  };

  return (
    <div className="relative w-full h-dvh min-h-[580px] overflow-hidden bg-[#0E0706] flex flex-col justify-between select-none">
      {/* LAYER 1: AMBIENT PALACE SURROUND + CENTERED 9:16 THRONE HALL CANVAS */}
      <div className="absolute inset-0 z-0 overflow-hidden bg-[#0E0706]">
        {bgSource !== 'gradient' && (
          <img
            src={bgSource === 'uploaded' ? PALACE_UI_IMAGE : FALLBACK_HALL_IMAGE}
            alt=""
            aria-hidden="true"
            className="hidden md:block absolute inset-0 w-full h-full object-cover object-center scale-110 blur-xl opacity-35 pointer-events-none"
          />
        )}

        <div className="relative mx-auto h-full w-full md:max-w-[540px] lg:max-w-[600px] pb-[74px] sm:pb-[88px]">
          <div className="relative w-full h-full overflow-hidden md:border-x md:border-[#D4AF37]/30 md:shadow-[0_0_80px_rgba(0,0,0,0.95)]">
            {bgSource !== 'gradient' ? (
              <img
                src={bgSource === 'uploaded' ? PALACE_UI_IMAGE : FALLBACK_HALL_IMAGE}
                alt="Chính điện Hoàng cung Đế Vương Chi Lộ"
                referrerPolicy="no-referrer"
                onError={() => setBgSource((prev) => (prev === 'uploaded' ? 'fallback' : 'gradient'))}
                className="w-full h-full object-cover object-bottom"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-b from-[#3A1612] via-[#1E0F0C] to-[#120B09]" />
            )}

            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'linear-gradient(180deg, rgba(12,6,5,0.78) 0%, rgba(12,6,5,0.12) 26%, rgba(12,6,5,0) 58%, rgba(12,6,5,0.45) 100%)',
              }}
            />

            {/* LAYER 2: TRANSPARENT INTERACTIVE HOTSPOTS OVER THE PALACE SCENE */}
            <div className="absolute inset-0 z-10">
              {sceneHotspots.map((spot) => {
                const discovered = Boolean(discoveredHotspots[spot.id]);
                return (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={() => {
                      imperialAudio.playScrollOpen();
                      setDrawerOpen(false);
                      setDiscoveredHotspots((prev) => ({ ...prev, [spot.id]: true }));
                      onOpenModal(spot.modal, spot.department);
                    }}
                    title={spot.label}
                    aria-label={`Mở ${spot.label}`}
                    aria-haspopup="dialog"
                    className={`group absolute ${spot.className} rounded-lg transition-all duration-150 hover:bg-gold/12 hover:ring-1 hover:ring-gold-bright/55 focus-visible:ring-2 focus-visible:ring-gold-bright cursor-pointer flex items-end justify-center pb-1`}
                  >
                    {/* Chấm vàng nhấp nháy: gợi ý điểm chạm được trên ảnh nền */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-gold-bright animate-hotspot-pulse group-hover:opacity-0 group-focus-visible:opacity-0"
                    />
                    <span
                      className={`px-2 py-0.5 rounded bg-lacquer/92 border border-gold/75 text-[12px] font-display font-semibold text-gold-pale whitespace-nowrap shadow-md transition-opacity duration-150 ${
                        discovered
                          ? 'opacity-90'
                          : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                      }`}
                    >
                      {spot.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* LAYER 3: CLEAN TOP HUD + COMPACT URGENT COURT RIBBONS */}
      <header className="relative z-30 px-2.5 sm:px-5 pt-2 sm:pt-3.5 space-y-1.5 sm:space-y-2 pointer-events-none">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-start justify-between gap-2">
          {/* Top-Left: Emperor Profile Card */}
          <button
            type="button"
            onClick={() => {
              imperialAudio.playScrollOpen();
              setDrawerOpen(false);
              onOpenModal('PROFILE');
            }}
            aria-haspopup="dialog"
            aria-label={`Ngọc điệp hoàng đế ${state.emperor.name} — mở hồ sơ và tu dưỡng`}
            className="pointer-events-auto flex items-center gap-2.5 sm:gap-3 text-left rounded-lg border border-[#D4AF37]/75 bg-gradient-to-r from-[#24130E]/95 via-[#1C0F0B]/92 to-[#160B08]/90 hover:border-[#F5D061] px-2.5 py-1.5 sm:py-2 shadow-[0_10px_28px_rgba(0,0,0,0.7)] transition-colors cursor-pointer max-w-full sm:max-w-[460px]"
          >
            <div className="relative shrink-0">
              <div className="p-0.5 rounded-full bg-gradient-to-br from-[#FFF1B8] via-[#D4AF37] to-[#7D5714]">
                <PortraitFrame
                  src={state.emperor.portrait}
                  alt={state.emperor.name}
                  sizeClass="w-11 h-11 sm:w-14 sm:h-14 border-0"
                  shape="circle"
                  isEmperor
                />
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display font-bold text-[13px] sm:text-[15px] text-[#FFF3D6] truncate">
                  {state.emperor.title} {state.emperor.name}
                </span>
                <span className="font-mono-num text-xs sm:text-xs font-semibold text-[#F5D061] whitespace-nowrap shrink-0">
                  {state.emperor.age} tuổi · Đời {state.generation ?? 1}
                </span>
              </div>

              <div className="font-mono-num text-xs sm:text-xs text-[#E8D8B8] truncate mt-0.5">
                {formatImperialDate(state.date)} · {state.difficulty ?? 'Thái Bình'}
              </div>

              <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-0.5 text-xs font-mono-num text-[#E4D3B2] mt-0.5 sm:mt-1">
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <Heart className="w-3 h-3 text-[#EF4444]" />
                  Sức khỏe {state.emperor.health}
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <Users className="w-3 h-3 text-[#F59E0B]" />
                  Dân tâm {state.nation.morale}
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <Shield className="w-3 h-3 text-[#D4AF37]" />
                  Ổn định {state.nation.stability}
                </span>
              </div>
            </div>
          </button>

          {/* Top-Right: Stacked Resource Cluster + Audio */}
          <div className="pointer-events-auto flex items-stretch sm:items-end gap-1.5 sm:flex-col">
            <div className="flex-1 sm:flex-none grid grid-cols-2 sm:flex sm:flex-col gap-1 sm:gap-1.5 sm:items-end">
              <div className="flex items-center gap-1.5">
                <div className="flex-1 sm:flex-none min-h-[44px] px-2.5 py-1 rounded border border-[#D4AF37]/60 bg-[#1B100D]/92 flex items-center justify-between gap-2 text-xs sm:text-xs font-mono-num shadow-md">
                  <span className="inline-flex items-center gap-1 text-[#E8D8B8]">
                    <Flame className="w-3.5 h-3.5 text-[#60A5FA]" />
                    <span>Tinh lực</span>
                  </span>
                  <span className="font-bold text-[#FFF3D6]">
                    {state.emperor.actionPoints}/{state.emperor.maxActionPoints}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onToggleAudio();
                    imperialAudio.playClick();
                  }}
                  className="min-h-[44px] min-w-[44px] px-2 rounded border border-[#D4AF37]/50 bg-[#1B100D]/92 hover:border-[#F5D061] text-[#D4AF37] flex items-center justify-center cursor-pointer"
                  aria-label={state.settings.audioMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
                >
                  {state.settings.audioMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  imperialAudio.playScrollOpen();
                  setDrawerOpen(false);
                  onOpenModal('TREASURY');
                }}
                aria-haspopup="dialog"
                aria-label={`Quốc khố: ${state.nation.treasury.toLocaleString('vi-VN')} lượng — mở sổ quốc khố`}
                className="min-h-[44px] px-2.5 py-1 rounded border border-[#D4AF37]/60 bg-[#1B100D]/92 hover:border-[#F5D061] flex items-center justify-between gap-2 text-xs sm:text-xs font-mono-num shadow-md cursor-pointer"
              >
                <span className="inline-flex items-center gap-1 text-[#E8D8B8]">
                  <Coins className="w-3.5 h-3.5 text-[#FBBF24]" />
                  <span>Quốc khố</span>
                </span>
                <span className="font-bold text-[#F5D061] truncate">
                  {state.nation.treasury.toLocaleString('vi-VN')} lượng
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  imperialAudio.playScrollOpen();
                  setDrawerOpen(false);
                  onOpenModal('TREASURY');
                }}
                className="min-h-[44px] px-2.5 py-1 rounded border border-[#D4AF37]/60 bg-[#1B100D]/92 hover:border-[#F5D061] flex items-center justify-between gap-1.5 text-xs sm:text-xs font-mono-num shadow-md cursor-pointer"
                aria-haspopup="dialog"
                aria-label={`Kho lương: ${state.nation.foodStock.toLocaleString('vi-VN')} thạch, cân đối ${forecast.netFoodDelta >= 0 ? 'tăng' : 'giảm'} ${Math.abs(forecast.netFoodDelta).toLocaleString('vi-VN')} thạch mỗi tháng — mở sổ quốc khố`}
                title={`Kho lương ${state.nation.foodStock.toLocaleString('vi-VN')} thạch · Cân đối ${forecast.netFoodDelta >= 0 ? '+' : ''}${forecast.netFoodDelta.toLocaleString('vi-VN')} thạch/tháng`}
              >
                <span className="inline-flex items-center gap-1 text-[#E8D8B8] shrink-0">
                  <Wheat className={`w-3.5 h-3.5 ${foodCritical ? 'text-[#F87171]' : 'text-[#A3E635]'}`} />
                  <span className="hidden sm:inline">Lương thực</span>
                </span>
                <span className="inline-flex items-baseline gap-1.5 min-w-0">
                  <span className={`font-bold truncate ${foodCritical ? 'text-[#FCA5A5]' : 'text-[#E5F5C8]'}`}>
                    {state.nation.foodStock.toLocaleString('vi-VN')}
                  </span>
                  <span
                    className={`text-xs font-semibold whitespace-nowrap ${
                      forecast.netFoodDelta >= 0 ? 'text-[#6EE7B7]' : 'text-[#FCA5A5]'
                    }`}
                  >
                    {forecast.netFoodDelta >= 0 ? '+' : ''}
                    {forecast.netFoodDelta.toLocaleString('vi-VN')}
                  </span>
                </span>
              </button>

              <div className="min-h-[44px] px-2.5 py-1 rounded border border-[#D4AF37]/45 bg-[#1B100D]/90 flex items-center justify-between sm:justify-end gap-1.5 text-xs font-mono-num shadow-md">
                <span className="inline-flex items-center gap-1 text-[#C7B391] shrink-0">
                  {forecast.netAnnualDelta >= 0 ? (
                    <TrendingUp className="w-3.5 h-3.5 text-[#34D399]" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5 text-[#F87171]" />
                  )}
                  <span className="hidden sm:inline">Dự toán:</span>
                </span>
                <span className={`truncate ${forecast.netAnnualDelta >= 0 ? 'text-[#6EE7B7] font-semibold' : 'text-[#FCA5A5] font-semibold'}`}>
                  {forecast.netAnnualDelta >= 0 ? '+' : ''}
                  {forecast.netAnnualDelta.toLocaleString('vi-VN')}
                  <span className="hidden sm:inline"> lượng/năm</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Compact Urgent Action Ribbons (Memorials / Dynamic Event / Discovered Plots) */}
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 pt-0.5">
          {pendingMemorialCount > 0 && (
            <button
              type="button"
              onClick={() => {
                imperialAudio.playScrollOpen();
                setDrawerOpen(false);
                onOpenModal('COURT');
              }}
              className="pointer-events-auto min-h-[44px] px-3.5 py-1 rounded border border-[#D4AF37]/85 bg-[#6E1717]/95 hover:bg-[#851C1C] text-[#FFF3D6] text-xs sm:text-xs font-medium flex items-center gap-1.5 shadow-lg cursor-pointer whitespace-nowrap"
            >
              <AlertCircle className="w-3.5 h-3.5 text-[#F5D061] shrink-0" />
              <span>{pendingMemorialCount} tấu chương chờ phê</span>
              <ChevronRight className="w-3.5 h-3.5 text-[#F5D061] shrink-0" />
            </button>
          )}

          {foodCritical && (
            <button
              type="button"
              onClick={() => {
                imperialAudio.playScrollOpen();
                setDrawerOpen(false);
                onOpenModal('TREASURY');
              }}
              className="pointer-events-auto min-h-[44px] px-3.5 py-1 rounded border border-[#F59E0B]/85 bg-[#4A2B0A]/95 hover:bg-[#5E370D] text-[#FEF3C7] text-xs sm:text-xs font-medium flex items-center gap-1.5 shadow-lg cursor-pointer whitespace-nowrap"
            >
              <Wheat className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" />
              <span>
                Kho lương báo động: {state.nation.foodStock.toLocaleString('vi-VN')} thạch
                {forecast.netFoodDelta < 0 ? ` · thiếu ${Math.abs(forecast.netFoodDelta).toLocaleString('vi-VN')}/tháng` : ''}
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" />
            </button>
          )}

          {pendingDynamicEvent && (
            <button
              type="button"
              onClick={() => {
                imperialAudio.playScrollOpen();
                setDrawerOpen(false);
                onOpenModal('EVENTS');
              }}
              className="pointer-events-auto min-h-[44px] px-3.5 py-1 rounded border border-[#F5D061] bg-[#4A2511]/95 hover:bg-[#613218] text-[#FEF3C7] text-xs sm:text-xs font-medium flex items-center gap-1.5 shadow-lg cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#F5D061] shrink-0" />
              <span className="truncate max-w-[200px] sm:max-w-[290px]">
                Biến cố {pendingDynamicEvent.stage}/{pendingDynamicEvent.totalStages}: {pendingDynamicEvent.title}
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#F5D061] shrink-0" />
            </button>
          )}

          {discoveredPlotsCount > 0 && (
            <button
              type="button"
              onClick={() => {
                imperialAudio.playScrollOpen();
                setDrawerOpen(false);
                onOpenModal('ESPIONAGE');
              }}
              className="pointer-events-auto min-h-[44px] px-3.5 py-1 rounded border border-[#DC2626]/85 bg-[#381012]/95 hover:bg-[#4F1518] text-[#FEE2E2] text-xs sm:text-xs font-medium flex items-center gap-1.5 shadow-lg cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5 text-[#FCA5A5] shrink-0" />
              <span>Đông Xưởng: {discoveredPlotsCount} mật án</span>
              <ChevronRight className="w-3.5 h-3.5 text-[#FCA5A5] shrink-0" />
            </button>
          )}
        </div>
      </header>

      {/* EXPANDABLE "NGỰ TIỀN CÁC" DRAWER OVERLAY */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/45"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className="relative z-30">
        {drawerOpen && (
          <section
            id="ngu-tien-cac-drawer"
            aria-label="Ngự Tiền Các mở rộng"
            className="mx-auto max-w-5xl px-2.5 sm:px-5 pb-2"
          >
            <div className="rounded-t-lg border border-b-0 border-[#D4AF37]/75 bg-[#1B100D]/98 shadow-[0_-16px_45px_rgba(0,0,0,0.92)] p-3 sm:p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 border-b border-[#D4AF37]/25 pb-2">
                <div>
                  <h3 className="font-display text-xs sm:text-sm font-bold text-[#D4AF37]">
                    Ngự Tiền Các · Triều Chính Mở Rộng
                  </h3>
                  <p className="text-xs text-[#C7B391]">
                    Truy cập mật vụ, quốc sách, tu dưỡng hoàng đế, hậu cung và địa đồ thiên hạ
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    imperialAudio.playClick();
                    setDrawerOpen(false);
                  }}
                  className="min-h-[44px] min-w-[44px] px-2 rounded border border-[#7A5C38]/70 text-[#E8D8B8] hover:border-[#D4AF37] flex items-center justify-center cursor-pointer"
                  aria-label="Thu gọn"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {drawerItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openFromDrawer(item.id)}
                    aria-haspopup="dialog"
                    aria-label={`${item.title} — ${item.subtitle}`}
                    className={`min-h-[54px] px-3 py-2 rounded border text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                      item.highlight
                        ? 'border-[#F5D061] bg-[#361612] hover:bg-[#491E18]'
                        : 'border-[#5C4328]/70 bg-[#140B09] hover:border-[#D4AF37] hover:bg-[#231510]'
                    }`}
                  >
                    <div className="w-8 h-8 rounded border border-[#D4AF37]/40 bg-[#241511] flex items-center justify-center shrink-0">
                      {item.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-display text-xs font-bold text-[#FFF3D6] truncate">
                        {item.title}
                      </div>
                      <div className="font-mono-num text-xs sm:text-xs text-[#C7B391] truncate">
                        {item.subtitle}
                      </div>
                    </div>
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => openFromDrawer('EVENTS')}
                  aria-haspopup="dialog"
                  aria-label="Chuỗi Sự Kiện — biến cố triều đại đang chờ"
                  className={`min-h-[54px] px-3 py-2 rounded border text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                    pendingDynamicEvent
                      ? 'border-[#F5D061] bg-[#3B1E0E] hover:bg-[#4D2814]'
                      : 'border-[#5C4328]/70 bg-[#140B09] hover:border-[#D4AF37] hover:bg-[#231510]'
                  }`}
                >
                  <div className="w-8 h-8 rounded border border-[#D4AF37]/40 bg-[#241511] flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5 text-[#FDE68A]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-xs font-bold text-[#FFF3D6] truncate">
                      Chuỗi Sự Kiện
                    </div>
                    <div className="font-mono-num text-xs sm:text-xs text-[#C7B391] truncate">
                      {pendingDynamicEvent ? '1 biến cố đang chờ' : 'Theo dõi 3 hồi biến'}
                    </div>
                  </div>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* LAYER 4: REDESIGNED BOTTOM DOCK (4 CORE BUTTONS + MỞ RỘNG + KẾT THÚC THÁNG) */}
        <footer className="border-t-2 border-[#D4AF37]/75 bg-gradient-to-b from-[#2B150E] via-[#1C0D09] to-[#120705] px-2 sm:px-5 py-2 sm:py-2.5 shadow-[0_-10px_28px_rgba(0,0,0,0.92)]">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-1.5 sm:gap-3">
            <nav
              aria-label="Thanh chức năng cốt lõi"
              className="flex-1 grid grid-cols-5 gap-1 sm:gap-2.5"
            >
              {coreDockButtons.map((btn) => {
                const iconFailed = btn.iconSrc ? failedIcons[btn.id] : true;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => {
                      imperialAudio.playScrollOpen();
                      setDrawerOpen(false);
                      onOpenModal(btn.id);
                    }}
                    aria-haspopup="dialog"
                    aria-label={btn.badge ? `${btn.label} (${btn.badge} mục chờ)` : btn.label}
                    className="relative min-h-[58px] sm:min-h-[68px] px-1 sm:px-2.5 py-1.5 rounded border border-[#D4AF37]/50 bg-gradient-to-b from-[#341A12] to-[#1D0F0B] hover:from-[#4A2418] hover:to-[#29140E] hover:border-[#F5D061] transition-all duration-150 flex flex-col items-center justify-center gap-1 cursor-pointer group"
                  >
                    <div className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:-translate-y-0.5">
                      {btn.iconSrc && !iconFailed ? (
                        <img
                          src={btn.iconSrc}
                          alt=""
                          aria-hidden="true"
                          onError={() => setFailedIcons((prev) => ({ ...prev, [btn.id]: true }))}
                          className="max-w-full max-h-full object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.8)]"
                        />
                      ) : (
                        btn.fallbackIcon
                      )}
                    </div>
                    <span className="font-display font-semibold text-xs sm:text-xs text-[#FFF3D6] leading-tight text-center whitespace-nowrap truncate max-w-full">
                      {btn.label}
                    </span>

                    {typeof btn.badge === 'number' && btn.badge > 0 && (
                      <span className="absolute top-1 right-1 sm:top-1.5 sm:right-2 font-mono-num text-xs sm:text-xs font-bold text-[#FBBF24]">
                        {btn.badge}
                      </span>
                    )}
                  </button>
                );
              })}

              {/* 5th slot: Mở Rộng (Expand Drawer Trigger) */}
              <button
                type="button"
                aria-expanded={drawerOpen}
                aria-controls="ngu-tien-cac-drawer"
                aria-label={`Ngự Tiền Các mở rộng${expandAttentionCount > 0 ? ` (${expandAttentionCount} mục cần chú ý)` : ''}`}
                onClick={() => {
                  imperialAudio.playClick();
                  setDrawerOpen((prev) => !prev);
                }}
                className={`relative min-h-[58px] sm:min-h-[68px] px-1 sm:px-2.5 py-1.5 rounded border transition-all duration-150 flex flex-col items-center justify-center gap-1 cursor-pointer group ${
                  drawerOpen
                    ? 'border-[#F5D061] bg-[#5C2318] text-[#FFF3D6]'
                    : 'border-[#D4AF37]/50 bg-gradient-to-b from-[#341A12] to-[#1D0F0B] hover:from-[#4A2418] hover:to-[#29140E] hover:border-[#F5D061]'
                }`}
              >
                <div className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center shrink-0">
                  <ChevronUp
                    className={`w-6 h-6 text-[#F5D061] transition-transform duration-150 ${
                      drawerOpen ? 'rotate-180' : 'group-hover:-translate-y-0.5'
                    }`}
                  />
                </div>
                <span className="font-display font-semibold text-xs sm:text-xs text-[#FFF3D6] leading-tight text-center whitespace-nowrap truncate max-w-full">
                  Mở Rộng
                </span>
                {expandAttentionCount > 0 && (
                  <span className="absolute top-1 right-1 sm:top-1.5 sm:right-2 font-mono-num text-xs sm:text-xs font-bold text-[#FCA5A5]">
                    {expandAttentionCount}
                  </span>
                )}
              </button>
            </nav>

            <button
              type="button"
              disabled={isAdvancingMonth}
              onClick={() => {
                setDrawerOpen(false);
                if (urgentMemorialCount > 0) {
                  setConfirmEndMonth(true);
                  return;
                }
                onAdvanceMonth();
              }}
              aria-label={
                urgentMemorialCount > 0
                  ? `Kết thúc tháng (còn ${urgentMemorialCount} tấu chương Khẩn chưa duyệt)`
                  : 'Kết thúc tháng'
              }
              className={`relative -mt-3 sm:-mt-5 w-[66px] h-[66px] sm:w-[86px] sm:h-[86px] rounded-full border-2 border-gold-bright bg-gradient-to-br from-crimson-bright via-crimson to-[#450A0A] hover:from-[#BF2828] hover:to-[#5C1010] disabled:opacity-60 text-gold-pale shadow-[0_8px_26px_rgba(185,28,28,0.55)] flex flex-col items-center justify-center text-center transition-transform duration-150 active:scale-[0.97] cursor-pointer shrink-0 ${
                endMonthNeedsAttention && !isAdvancingMonth ? 'animate-imperial-breathe' : ''
              }`}
            >
              <DragonMedallionCrestSvg className="absolute inset-0 w-full h-full pointer-events-none" />
              <span className="relative z-10 font-display font-bold text-xs sm:text-sm leading-tight px-1 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
                {isAdvancingMonth ? (
                  'Đang xử lý'
                ) : (
                  <>
                    Kết Thúc
                    <br />
                    Tháng
                  </>
                )}
              </span>
              {!isAdvancingMonth && urgentMemorialCount > 0 && (
                <span className="absolute -top-1 -right-1 z-10 min-w-[20px] h-5 px-1 rounded-full bg-negative text-xs font-mono-num font-bold text-[#450A0A] flex items-center justify-center border border-gold-pale">
                  {urgentMemorialCount}
                </span>
              )}
            </button>
          </div>
        </footer>
      </div>

      {/* Xác nhận kết thúc tháng khi còn tấu chương Khẩn chưa phê */}
      {confirmEndMonth && (
        <ModalShell
          onClose={() => setConfirmEndMonth(false)}
          maxWidth="max-w-sm"
          maxHeight="max-h-[88vh]"
          elevated
          labelledBy="confirm-end-month-title"
          className="p-5 space-y-3"
        >
          <h2 id="confirm-end-month-title" className="font-display text-base font-bold text-gold">
            Còn {urgentMemorialCount} tấu chương Khẩn chưa duyệt
          </h2>
          <p className="text-sm text-parchment leading-relaxed">
            Nếu kết thúc tháng ngay, triều đình sẽ bị trừ Dân tâm và Ổn định vì chính sự trì trệ.
            Nên phê duyệt trước khi sang tháng mới.
          </p>
          <div className="flex flex-col gap-2 pt-1">
            <ImperialButton
              variant="gold"
              size="md"
              fullWidth
              align="center"
              onClick={() => {
                imperialAudio.playScrollOpen();
                setConfirmEndMonth(false);
                setDrawerOpen(false);
                onOpenModal('COURT');
              }}
            >
              Đi phê tấu chương
            </ImperialButton>
            <ImperialButton
              variant="ghost"
              size="md"
              fullWidth
              align="center"
              onClick={() => {
                imperialAudio.playClick();
                setConfirmEndMonth(false);
              }}
            >
              Ở lại triều chính
            </ImperialButton>
            <ImperialButton
              variant="crimson"
              size="md"
              fullWidth
              align="center"
              onClick={() => {
                imperialAudio.playMonthGong();
                setConfirmEndMonth(false);
                onAdvanceMonth();
              }}
            >
              Vẫn kết thúc tháng
            </ImperialButton>
          </div>
        </ModalShell>
      )}
    </div>
  );
}
