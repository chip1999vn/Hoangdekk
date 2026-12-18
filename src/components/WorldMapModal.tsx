import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Crown,
  HandHeart,
  Shield,
  Sprout,
  Store,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { buildInitialProvinces } from '../engine/initialData';
import type { ProvinceActionType } from '../engine/simulation';
import type { GameState } from '../engine/types';
import { ImperialButton } from './ImperialButton';
import { useToast } from './ToastProvider';
import { imperialAudio } from '../utils/audio';
import { ModalShell } from './ModalShell';

interface WorldMapModalProps {
  state: GameState;
  onClose: () => void;
  onProvinceAction: (provinceId: string, action: ProvinceActionType) => { message: string; error?: string };
  onAppointGovernor: (provinceId: string, candidateId: string) => { message: string; error?: string };
}

export function WorldMapModal({
  state,
  onClose,
  onProvinceAction,
  onAppointGovernor,
}: WorldMapModalProps) {
  const provinces = state.provinces && state.provinces.length > 0 ? state.provinces : buildInitialProvinces();
  const candidates = state.candidatePool ?? [];

  const [selectedId, setSelectedId] = useState<string>(provinces[0]?.id ?? 'prov_changan');
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>(candidates[0]?.id ?? '');
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const { pushToast } = useToast();
  const noEnergy = state.emperor.actionPoints < 1;
  const treasury = state.nation.treasury;

  useEffect(() => {
    if (candidates.length > 0 && !candidates.some((c) => c.id === selectedCandidateId)) {
      setSelectedCandidateId(candidates[0].id);
    } else if (candidates.length === 0) {
      setSelectedCandidateId('');
    }
  }, [candidates, selectedCandidateId]);

  const selectedProvince = provinces.find((p) => p.id === selectedId) ?? provinces[0];
  const disasterCount = provinces.filter((p) => p.disaster !== 'Bình an').length;

  const handleAction = (action: ProvinceActionType) => {
    if (!selectedProvince) return;
    const res = onProvinceAction(selectedProvince.id, action);
    if (res.error) {
      setNotice({ text: res.error, isError: true });
      pushToast({ text: res.error, tone: 'negative' });
    } else {
      imperialAudio.playSealStamp();
      setNotice({ text: res.message });
      pushToast({ text: res.message || 'Đã ban chỉ địa phương.', tone: 'positive' });
    }
  };

  const handleAppoint = () => {
    if (!selectedProvince || !selectedCandidateId) return;
    const res = onAppointGovernor(selectedProvince.id, selectedCandidateId);
    if (res.error) {
      setNotice({ text: res.error, isError: true });
      pushToast({ text: res.error, tone: 'negative' });
    } else {
      imperialAudio.playSealStamp();
      setNotice({ text: res.message });
      pushToast({ text: res.message || 'Đã điều động Thứ sử.', tone: 'positive' });
    }
  };

  return (
    <ModalShell onClose={onClose} maxWidth="max-w-6xl" maxHeight="max-h-[94vh]" ariaLabel="Cửu Châu Đại Đồ">
      {/* Header */}
      <header className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#D4AF37]/30 bg-[#261612] gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-base sm:text-lg font-bold text-[#D4AF37] flex items-center gap-2 truncate">
            <Compass className="w-5 h-5 shrink-0" />
            <span className="truncate">Dư Địa Đồ Châu Quận · {state.nation.dynastyName}</span>
          </h2>
          <p className="text-xs text-[#C7B391] font-mono-num truncate">
            {provinces.length} trọng trấn ·{' '}
            {disasterCount > 0 ? `${disasterCount} châu có biến cố` : 'Thiên hạ thái bình'} · Quốc khố:{' '}
            {state.nation.treasury.toLocaleString('vi-VN')} lượng · Tinh lực:{' '}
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

      <div className="flex-1 overflow-y-auto imperial-scroll p-3.5 sm:p-5 space-y-4">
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

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT: Interactive Ancient Imperial Map Canvas */}
          <div className="lg:col-span-7 space-y-2.5">
            <div className="relative w-full aspect-[16/10.5] rounded-lg border border-[#D4AF37]/55 bg-[#120B08] overflow-hidden shadow-inner">
              {/* Antique Cartographic SVG */}
              <svg
                viewBox="0 0 800 520"
                className="w-full h-full block"
                role="img"
                aria-label="Bản đồ lãnh thổ các châu quận"
              >
                <defs>
                  <radialGradient id="mapParchment" cx="50%" cy="48%" r="65%">
                    <stop offset="0%" stopColor="#3B291C" />
                    <stop offset="65%" stopColor="#241710" />
                    <stop offset="100%" stopColor="#140C08" />
                  </radialGradient>
                  <pattern id="mapGrid" width="80" height="80" patternUnits="userSpaceOnUse">
                    <path
                      d="M 80 0 L 0 0 0 80"
                      fill="none"
                      stroke="#D4AF37"
                      strokeOpacity="0.08"
                      strokeWidth="1"
                    />
                  </pattern>
                </defs>

                <rect width="800" height="520" fill="url(#mapParchment)" />
                <rect width="800" height="520" fill="url(#mapGrid)" />

                {/* Imperial Mainland landmass silhouette */}
                <path
                  d="M 75,150 Q 150,95 290,105 Q 440,70 610,95 Q 685,130 705,195 Q 670,255 695,315 Q 665,405 565,455 Q 430,468 330,435 Q 230,415 160,360 Q 95,295 75,150 Z"
                  fill="#342316"
                  fillOpacity="0.78"
                  stroke="#A68246"
                  strokeOpacity="0.45"
                  strokeWidth="2"
                />

                {/* Northern Great Wall Frontier Ridge */}
                <path
                  d="M 110,142 L 195,126 L 285,138 L 385,112 L 495,122 L 605,114 L 668,136"
                  fill="none"
                  stroke="#D4AF37"
                  strokeOpacity="0.42"
                  strokeWidth="2.5"
                  strokeDasharray="7 5"
                />

                {/* Yellow River (Hoàng Hà) */}
                <path
                  d="M 145,215 Q 250,245 315,175 Q 375,150 420,215 Q 505,235 645,195"
                  fill="none"
                  stroke="#3B82F6"
                  strokeOpacity="0.42"
                  strokeWidth="4"
                  strokeLinecap="round"
                />

                {/* Yangtze River (Trường Giang) */}
                <path
                  d="M 190,340 Q 290,320 390,335 Q 515,342 662,302"
                  fill="none"
                  stroke="#3B82F6"
                  strokeOpacity="0.45"
                  strokeWidth="5"
                  strokeLinecap="round"
                />

                {/* Imperial Road Connections between key hubs */}
                <g stroke="#D4AF37" strokeOpacity="0.22" strokeWidth="1.5" strokeDasharray="4 4">
                  <line x1="160" y1="166" x2="368" y2="218" />
                  <line x1="368" y1="218" x2="480" y2="228" />
                  <line x1="480" y1="228" x2="576" y2="124" />
                  <line x1="480" y1="228" x2="616" y2="301" />
                  <line x1="368" y1="218" x2="272" y2="322" />
                  <line x1="272" y1="322" x2="512" y2="421" />
                  <line x1="616" y1="301" x2="512" y2="421" />
                </g>

                {/* Topographic mountain hints */}
                <g fill="none" stroke="#8A6A42" strokeOpacity="0.35" strokeWidth="1.5">
                  <path d="M 195,275 L 210,255 L 225,275 M 215,275 L 228,260 L 240,275" />
                  <path d="M 410,372 L 425,352 L 440,372 M 430,372 L 444,356 L 456,372" />
                </g>

                {/* Map Title Cartouche */}
                <g transform="translate(24, 24)">
                  <rect
                    width="136"
                    height="38"
                    rx="3"
                    fill="#1B100D"
                    fillOpacity="0.88"
                    stroke="#D4AF37"
                    strokeOpacity="0.55"
                  />
                  <text
                    x="68"
                    y="24"
                    textAnchor="middle"
                    fill="#F5D061"
                    fontSize="13"
                    fontWeight="bold"
                    fontFamily="serif"
                  >
                    CỬU CHÂU ĐẠI ĐỒ
                  </text>
                </g>

                {/* Compass Crest */}
                <g transform="translate(744, 464)" opacity="0.72">
                  <circle r="26" fill="#1B100D" stroke="#D4AF37" strokeWidth="1.2" />
                  <path d="M 0,-20 L 5,-4 L 20,0 L 5,4 L 0,20 L -5,4 L -20,0 L -5,-4 Z" fill="#D4AF37" fillOpacity="0.65" />
                  <text x="0" y="-29" textAnchor="middle" fill="#D4AF37" fontSize="10" fontWeight="bold">
                    Bắc
                  </text>
                </g>
              </svg>

              {/* Interactive Province Nodes Overlay */}
              {provinces.map((prov) => {
                const isSelected = prov.id === selectedProvince?.id;
                const hasDisaster = prov.disaster !== 'Bình an';
                const isCapital = prov.id === 'prov_changan';

                return (
                  <button
                    key={prov.id}
                    type="button"
                    onClick={() => {
                      imperialAudio.playClick();
                      setSelectedId(prov.id);
                    }}
                    style={{ left: `${prov.mapX}%`, top: `${prov.mapY}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 group focus:outline-none cursor-pointer z-10"
                    aria-label={`Chọn ${prov.name}`}
                  >
                    <div className="flex flex-col items-center">
                      <div
                        className={`relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-transform duration-150 ${
                          isSelected ? 'scale-115' : 'group-hover:scale-110'
                        } ${
                          hasDisaster
                            ? 'bg-[#7C1D1D] border-2 border-[#FCA5A5] shadow-[0_0_16px_rgba(239,68,68,0.65)]'
                            : isSelected
                            ? 'bg-[#9A6F1E] border-2 border-[#FFF3D6] shadow-[0_0_18px_rgba(245,208,97,0.75)]'
                            : 'bg-[#261612]/95 border border-[#D4AF37]/80 shadow-md'
                        }`}
                      >
                        {hasDisaster ? (
                          <AlertTriangle className="w-4 h-4 text-[#FEF08A]" />
                        ) : isCapital ? (
                          <Crown className="w-4 h-4 text-[#FFF3D6]" />
                        ) : (
                          <Shield className="w-3.5 h-3.5 text-[#F5D061]" />
                        )}

                        {prov.governorName && (
                          <span
                            title={`Thứ sử: ${prov.governorName}`}
                            className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#166534] border border-[#BBF7D0] flex items-center justify-center"
                          >
                            <UserCheck className="w-2 h-2 text-white" />
                          </span>
                        )}
                      </div>

                      <span
                        className={`mt-1 px-1.5 py-0.5 rounded text-xs sm:text-xs font-display font-semibold whitespace-nowrap border shadow ${
                          isSelected
                            ? 'bg-[#7C1D1D] border-[#F5D061] text-[#FFF3D6]'
                            : hasDisaster
                            ? 'bg-[#450A0A]/95 border-[#EF4444]/75 text-[#FECACA]'
                            : 'bg-[#1B100D]/92 border-[#5C4328]/80 text-[#F4EAD5]'
                        }`}
                      >
                        {prov.name.split('·')[1]?.trim() ?? prov.name}
                        {hasDisaster ? ` · ${prov.disaster}` : ''}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Compact Quick Province Strip for Accessibility on Small Touchscreens */}
            <div className="flex flex-wrap gap-1.5">
              {provinces.map((prov) => {
                const isSelected = prov.id === selectedProvince?.id;
                const hasDisaster = prov.disaster !== 'Bình an';
                return (
                  <ImperialButton
                    key={prov.id}
                    variant={isSelected ? 'gold' : hasDisaster ? 'crimson' : 'ghost'}
                    size="sm"
                    className={isSelected ? 'border-gold bg-crimson/80 text-gold-pale' : ''}
                    hint={hasDisaster ? prov.disaster : undefined}
                    onClick={() => {
                      imperialAudio.playClick();
                      setSelectedId(prov.id);
                    }}
                  >
                    {prov.name.split('·')[0].trim()}
                  </ImperialButton>
                );
              })}
            </div>
          </div>

          {/* RIGHT: Selected Province Inspector & Controls */}
          {selectedProvince && (
            <div className="lg:col-span-5 p-4 rounded-lg border border-[#D4AF37]/45 bg-[#140B09] space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-[#5C4328]/50 pb-3">
                <div>
                  <div className="text-xs text-[#C7B391]">
                    Vùng {selectedProvince.region} · {selectedProvince.specialty}
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#FFF3D6] mt-0.5">
                    {selectedProvince.name}
                  </h3>
                </div>

                <div
                  className={`px-2.5 py-1 rounded border text-xs font-semibold whitespace-nowrap ${
                    selectedProvince.disaster === 'Bình an'
                      ? 'border-[#2D6A4F] bg-[#163829] text-[#A7F3D0]'
                      : 'border-[#B91C1C] bg-[#450A0A] text-[#FECACA]'
                  }`}
                >
                  {selectedProvince.disaster}
                </div>
              </div>

              {/* Regional Stats Grid */}
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded border border-[#5C4328]/50 bg-[#1B100D]">
                  <div className="text-[#C7B391] flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-[#F5D061]" />
                    <span>Dân số vùng</span>
                  </div>
                  <div className="font-mono-num text-sm font-bold text-[#F4EAD5] mt-0.5">
                    {selectedProvince.population.toLocaleString('vi-VN')}
                  </div>
                </div>
                <div className="p-2.5 rounded border border-[#5C4328]/50 bg-[#1B100D]">
                  <div className="text-[#C7B391] flex items-center gap-1">
                    <Shield className="w-3.5 h-3.5 text-[#93C5FD]" />
                    <span>Quân đồn trú</span>
                  </div>
                  <div className="font-mono-num text-sm font-bold text-[#F4EAD5] mt-0.5">
                    {selectedProvince.garrison.toLocaleString('vi-VN')} binh
                  </div>
                </div>
                <div className="p-2.5 rounded border border-[#5C4328]/50 bg-[#1B100D]">
                  <div className="text-[#C7B391]">Nông / Thương</div>
                  <div className="font-mono-num text-sm font-bold text-[#6EE7B7] mt-0.5">
                    {selectedProvince.agriculture} / {selectedProvince.commerce}
                  </div>
                </div>
                <div className="p-2.5 rounded border border-[#5C4328]/50 bg-[#1B100D]">
                  <div className="text-[#C7B391]">Phòng thủ / Ổn định</div>
                  <div className="font-mono-num text-sm font-bold text-[#F5D061] mt-0.5">
                    {selectedProvince.defense} / {selectedProvince.stability}
                  </div>
                </div>
              </div>

              {/* Governor Section */}
              <div className="p-3 rounded border border-[#5C4328]/60 bg-[#1B100D] space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#C7B391] font-semibold">Thứ Sử Trấn Nhậm</span>
                  <span className="font-display font-bold text-[#F5D061]">
                    {selectedProvince.governorName ?? 'Chưa bổ nhiệm'}
                  </span>
                </div>

                {candidates.length > 0 ? (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={selectedCandidateId}
                      onChange={(e) => setSelectedCandidateId(e.target.value)}
                      aria-label="Chọn nhân tài bổ nhiệm Thứ sử"
                      className="flex-1 min-h-[44px] px-2.5 rounded border border-[#7A5C38] bg-[#140B09] text-xs text-[#F4EAD5] focus:outline-none focus:border-[#D4AF37]"
                    >
                      {candidates.map((cand) => (
                        <option key={cand.id} value={cand.id}>
                          {cand.name} · Chính {cand.politics} / Trí {cand.intelligence}
                        </option>
                      ))}
                    </select>
                    <ImperialButton
                      variant="gold"
                      size="sm"
                      icon={<UserCheck className="w-4 h-4 text-gold-bright" />}
                      cost={{ ap: 1 }}
                      disabled={noEnergy || !selectedCandidateId}
                      disabledReason={
                        noEnergy
                          ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                          : 'Chưa chọn nhân tài để bổ nhiệm.'
                      }
                      className="whitespace-nowrap"
                      onClick={handleAppoint}
                    >
                      Điều động
                    </ImperialButton>
                  </div>
                ) : (
                  <div className="text-xs text-[#B8A280]">
                    Hiện không còn sĩ tử dự bị. Hãy mở Khoa cử trong mục Quan Viên để tuyển hiền tài làm Thứ sử.
                  </div>
                )}
              </div>

              {/* Regional Actions */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#D4AF37]">
                  Chính Lệnh Địa Phương (1 Tinh lực / Lệnh)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <ImperialButton
                    variant="jade"
                    size="sm"
                    icon={<Sprout className="w-4 h-4 text-jade-light" />}
                    cost={{ ap: 1, silver: 20000 }}
                    hint="Nông nghiệp vùng +8"
                    disabled={noEnergy || treasury < 20000}
                    disabledReason={
                      noEnergy
                        ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                        : 'Quốc khố cần ít nhất 20.000 lượng.'
                    }
                    onClick={() => handleAction('AGRI')}
                  >
                    Thủy lợi & Khuyến nông
                  </ImperialButton>

                  <ImperialButton
                    variant="gold"
                    size="sm"
                    icon={<Store className="w-4 h-4 text-gold-bright" />}
                    cost={{ ap: 1, silver: 25000 }}
                    hint="Thương nghiệp vùng +8"
                    disabled={noEnergy || treasury < 25000}
                    disabledReason={
                      noEnergy
                        ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                        : 'Quốc khố cần ít nhất 25.000 lượng.'
                    }
                    onClick={() => handleAction('TRADE')}
                  >
                    Mở rộng Thương xá
                  </ImperialButton>

                  <ImperialButton
                    variant="ghost"
                    size="sm"
                    icon={<Shield className="w-4 h-4 text-[#93C5FD]" />}
                    cost={{ ap: 1, silver: 30000 }}
                    hint="Phòng thủ +8 · Tuyển thêm 2.000 đồn binh"
                    disabled={noEnergy || treasury < 30000}
                    disabledReason={
                      noEnergy
                        ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                        : 'Quốc khố cần ít nhất 30.000 lượng.'
                    }
                    onClick={() => handleAction('FORTIFY')}
                  >
                    Gia cố & Tuyển đồn binh
                  </ImperialButton>

                  <ImperialButton
                    variant="crimson"
                    size="sm"
                    icon={<HandHeart className="w-4 h-4 text-gold-pale" />}
                    cost={{ ap: 1, silver: 25000 }}
                    hint={
                      selectedProvince.disaster === 'Bình an'
                        ? 'Vùng đang bình an'
                        : `Ổn định +12 · Dẹp ${selectedProvince.disaster.toLowerCase()}`
                    }
                    disabled={
                      noEnergy || treasury < 25000 || selectedProvince.disaster === 'Bình an'
                    }
                    disabledReason={
                      noEnergy
                        ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                        : selectedProvince.disaster === 'Bình an'
                        ? 'Vùng này đang bình an, không có thiên tai hay đạo tặc.'
                        : 'Quốc khố cần ít nhất 25.000 lượng.'
                    }
                    onClick={() => handleAction('RELIEF')}
                  >
                    {selectedProvince.disaster === 'Bình an'
                      ? 'Vùng đang bình an'
                      : `Cứu trợ / Dẹp ${selectedProvince.disaster.toLowerCase()}`}
                  </ImperialButton>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </ModalShell>
  );
}
