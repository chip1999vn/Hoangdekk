import { useState } from 'react';
import { Eye, Gavel, Search, ShieldAlert, X } from 'lucide-react';
import { buildInitialEspionage } from '../engine/initialData';
import type { EspionageActionType } from '../engine/simulation';
import { calculateEspionageCost } from '../engine/simulation';
import type { GameState } from '../engine/types';
import { ImperialButton } from './ImperialButton';
import { useToast } from './ToastProvider';
import { imperialAudio } from '../utils/audio';
import { ModalShell } from './ModalShell';

interface EspionageModalProps {
  state: GameState;
  onClose: () => void;
  onEspionageAction: (
    action: EspionageActionType,
    targetId?: string
  ) => { message: string; error?: string };
}

export function EspionageModal({ state, onClose, onEspionageAction }: EspionageModalProps) {
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);
  const { pushToast } = useToast();
  const noEnergy = state.emperor.actionPoints < 1;
  const espionage = state.espionage ?? buildInitialEspionage();
  const activeOfficials = state.officials.filter((o) => o.isAlive && !o.isDismissed);
  const discoveredPlots = espionage.activeConspiracies.filter((p) => p.discovered);
  const hiddenPlotCount = espionage.activeConspiracies.length - discoveredPlots.length;
  const patrolCost = calculateEspionageCost(state, 'PATROL');
  const investigateCost = calculateEspionageCost(state, 'INVESTIGATE_OFFICIAL');
  const purgeCost = calculateEspionageCost(state, 'PURGE_CONSPIRACY');

  const trigger = (action: EspionageActionType, targetId?: string) => {
    const res = onEspionageAction(action, targetId);
    if (res.error) {
      imperialAudio.playClick();
      setFeedback({ text: res.error, isError: true });
      pushToast({ text: res.error, tone: 'negative' });
    } else {
      imperialAudio.playSealStamp();
      setFeedback({ text: res.message, isError: false });
      pushToast({ text: res.message || 'Đông Xưởng đã hoàn tất mật vụ.', tone: 'positive' });
    }
  };

  return (
    <ModalShell onClose={onClose} maxWidth="max-w-4xl" maxHeight="max-h-[92vh]" ariaLabel="Đông Xưởng Mật Vụ">
      <header className="flex items-center justify-between px-5 py-3.5 border-b border-[#D4AF37]/30 bg-[#261612]">
        <div>
          <h2 className="font-display text-lg font-bold text-[#D4AF37]">
            Đông Xưởng · Cơ Quan Mật Vụ
          </h2>
          <p className="text-xs text-[#C7B391]">
            Cẩm Y Vệ mật tra tham quan, phanh phui bè đảng và dẹp trừ mưu phản từ trong trứng nước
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

      <div className="flex-1 overflow-y-auto imperial-scroll p-4 sm:p-5 space-y-5">
        {/* Top Metrics + Patrol CTA */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-stretch">
          <div className="p-3 rounded border border-[#5C4328]/60 bg-[#140B09]">
            <div className="text-xs text-[#C7B391]">Độ Cảnh Giác Mật Vụ</div>
            <div className="font-mono-num text-lg font-bold text-[#F5D061] mt-0.5">
              {espionage.alertLevel}/100
            </div>
          </div>
          <div className="p-3 rounded border border-[#5C4328]/60 bg-[#140B09]">
            <div className="text-xs text-[#C7B391]">Án Đã Phát Giác / Ngầm</div>
            <div className="font-mono-num text-lg font-bold text-[#FCA5A5] mt-0.5">
              {discoveredPlots.length} lộ · {hiddenPlotCount} ẩn
            </div>
          </div>
          <div className="p-3 rounded border border-[#5C4328]/60 bg-[#140B09]">
            <div className="text-xs text-[#C7B391]">Thành Tích Thanh Trừng</div>
            <div className="font-mono-num text-lg font-bold text-[#6EE7B7] mt-0.5">
              {espionage.purgedCorruptCount} tham · {espionage.foiledPlotsCount} án
            </div>
          </div>
          <ImperialButton
            variant="crimson"
            size="md"
            fullWidth
            align="center"
            icon={<Eye className="w-4 h-4 text-gold-bright" />}
            cost={{ ap: 1, silver: patrolCost }}
            hint="Phanh phui một âm mưu đang ẩn"
            disabled={noEnergy || state.nation.treasury < patrolCost}
            disabledReason={
              noEnergy
                ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                : `Quốc khố cần ${patrolCost.toLocaleString('vi-VN')} lượng.`
            }
            onClick={() => trigger('PATROL')}
          >
            Mật Tuần Kinh Thành
          </ImperialButton>
        </div>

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

        {/* Discovered Plots */}
        <section className="space-y-2.5">
          <h3 className="font-display text-sm font-bold text-[#D4AF37] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#FCA5A5]" />
            <span>Hồ Sơ Âm Mưu Đã Phát Giác ({discoveredPlots.length})</span>
          </h3>

          {discoveredPlots.length === 0 ? (
            <div className="p-4 rounded border border-[#5C4328]/45 bg-[#140B09] text-xs text-[#C7B391]">
              Hiện chưa có vụ án nào bị phanh phui rõ ràng. Bệ hạ có thể sai mật tuần hoặc điều tra trực tiếp các trọng thần.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {discoveredPlots.map((plot) => (
                <div
                  key={plot.id}
                  className="p-3.5 rounded border border-[#991B1B]/70 bg-[#27110F] flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-[#FECACA]">
                        {plot.plotType}
                      </span>
                      <span className="font-mono-num text-xs text-[#F5D061]">
                        Còn {plot.monthsRemaining} tháng bùng phát
                      </span>
                    </div>
                    <div className="text-xs text-[#E8D8B8] mt-1 font-mono-num">
                      Chủ mưu: {plot.officialName} · {plot.department} · Phe {plot.faction}
                    </div>
                    <div className="text-xs text-[#FCA5A5] mt-0.5 font-mono-num">
                      Mức độ nguy hiểm: {plot.severity}/100
                    </div>
                  </div>

                  <ImperialButton
                    variant="crimson"
                    size="md"
                    fullWidth
                    align="center"
                    icon={<Gavel className="w-4 h-4 text-gold-bright" />}
                    cost={{ ap: 1, silver: purgeCost }}
                    hint="Bắt giữ chủ mưu, tịch thu gia sản"
                    disabled={noEnergy || state.nation.treasury < purgeCost}
                    disabledReason={
                      noEnergy
                        ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                        : `Quốc khố cần ${purgeCost.toLocaleString('vi-VN')} lượng.`
                    }
                    onClick={() => trigger('PURGE_CONSPIRACY', plot.id)}
                  >
                    Xuất Cẩm Y Vệ Triệt Phá
                  </ImperialButton>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Officials Surveillance Roster */}
        <section className="space-y-2.5">
          <h3 className="font-display text-sm font-bold text-[#D4AF37]">
            Danh Sách Giám Sát Bách Quan ({activeOfficials.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeOfficials.map((off) => {
              const canSeize = off.corruptionKnown && off.corruption >= 35;
              const isAudited = off.corruptionKnown || espionage.investigatedOfficialIds.includes(off.id);

              return (
                <div
                  key={off.id}
                  className="p-3.5 rounded border border-[#5C4328]/65 bg-[#140B09] flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-sm font-bold text-[#F4EAD5]">
                        {off.name}
                      </span>
                      <span className="text-xs text-[#D4AF37] font-mono-num">
                        {off.department} · {off.faction ?? 'Nội Các'}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-mono-num text-[#C7B391]">
                      <span>Trung thành {off.loyalty}/100</span>
                      <span>·</span>
                      <span
                        className={
                          !isAudited
                            ? 'text-[#C7B391]'
                            : off.corruption >= 35
                            ? 'text-[#FCA5A5] font-semibold'
                            : 'text-[#6EE7B7]'
                        }
                      >
                        {isAudited ? `Tham nhũng ${off.corruption}/100` : 'Chưa mật tra'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <ImperialButton
                      variant="ghost"
                      size="sm"
                      icon={<Search className="w-3.5 h-3.5 text-gold" />}
                      cost={{ ap: 1, silver: investigateCost }}
                      hint="Lộ rõ mức tham nhũng"
                      disabled={noEnergy || state.nation.treasury < investigateCost}
                      disabledReason={
                        noEnergy
                          ? 'Hết Tinh lực — kết thúc tháng để hồi phục.'
                          : `Quốc khố cần ${investigateCost.toLocaleString('vi-VN')} lượng.`
                      }
                      onClick={() => trigger('INVESTIGATE_OFFICIAL', off.id)}
                    >
                      Mật Tra
                    </ImperialButton>

                    {canSeize && (
                      <ImperialButton
                        variant="crimson"
                        size="sm"
                        icon={<Gavel className="w-3.5 h-3.5 text-gold-bright" />}
                        cost={{ ap: 1 }}
                        hint="Sung công, tịch thu gia sản"
                        disabled={noEnergy}
                        disabledReason="Hết Tinh lực — kết thúc tháng để hồi phục."
                        onClick={() => trigger('SEIZE_CORRUPT', off.id)}
                      >
                        Bắt Giam Tịch Thu
                      </ImperialButton>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </ModalShell>
  );
}
