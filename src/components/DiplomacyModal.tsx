import { useMemo, useState } from 'react';
import {
  Coins,
  HandCoins,
  Handshake,
  HeartHandshake,
  ScrollText,
  Send,
  Shield,
  Store,
  Users,
  X,
} from 'lucide-react';
import { buildInitialForeignPowers } from '../engine/initialData';
import {
  calculateDiplomacyCost,
  computeTributeDemandChance,
  type DiplomaticActionType,
} from '../engine/simulation';
import type { GameState } from '../engine/types';
import { ImperialButton } from './ImperialButton';
import { useToast } from './ToastProvider';
import { imperialAudio } from '../utils/audio';
import { ModalShell } from './ModalShell';

interface DiplomacyModalProps {
  state: GameState;
  onClose: () => void;
  onDiplomaticAction: (
    powerId: string,
    action: DiplomaticActionType,
    princessId?: string
  ) => { message: string; error?: string };
}

const STANCE_THEME: Record<string, string> = {
  'Hòa hiếu': 'border-[#2D6A4F] bg-[#163829] text-[#A7F3D0]',
  'Căng thẳng': 'border-[#B45309] bg-[#3A2408] text-[#FDE68A]',
  'Giao chiến': 'border-[#DC2626] bg-[#450A0A] text-[#FECACA]',
  'Hòa ước': 'border-[#2563EB]/60 bg-[#172554] text-[#BFDBFE]',
  'Đã quy phục': 'border-[#D4AF37] bg-[#3B2A10] text-[#F5D061]',
};

export function DiplomacyModal({ state, onClose, onDiplomaticAction }: DiplomacyModalProps) {
  const powers = state.foreignPowers ?? buildInitialForeignPowers();
  const princesses = useMemo(
    () =>
      (state.children ?? []).filter(
        (c) => c.isAlive && c.gender === 'Nữ' && !c.marriedToPowerId
      ),
    [state.children]
  );

  const [princessId, setPrincessId] = useState<string>(princesses[0]?.id ?? '');
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const { pushToast } = useToast();

  const subdued = powers.filter((p) => p.stance === 'Đã quy phục');
  const monthlyTribute = subdued.reduce(
    (sum, p) =>
      sum +
      ((p.tributePerMonth ?? 0) > 0
        ? p.tributePerMonth ?? 0
        : Math.max(3000, Math.round((p.lootSilver * 0.08) / 1000) * 1000)),
    0
  );

  const run = (powerId: string, action: DiplomaticActionType) => {
    const res = onDiplomaticAction(
      powerId,
      action,
      action === 'ROYAL_MARRIAGE' ? princessId || undefined : undefined
    );
    if (res.error) {
      setNotice({ text: res.error, isError: true });
      pushToast({ text: res.error, tone: 'negative' });
    } else {
      imperialAudio.playSealStamp();
      setNotice({ text: res.message });
      pushToast({ text: res.message || 'Lễ bộ đã hoàn tất việc bang giao.', tone: 'positive' });
    }
  };

  const noEnergy = state.emperor.actionPoints < 1;

  const tributeOf = (fp: (typeof powers)[number]) =>
    (fp.tributePerMonth ?? 0) > 0
      ? fp.tributePerMonth ?? 0
      : Math.max(3000, Math.round((fp.lootSilver * 0.08) / 1000) * 1000);

  return (
    <ModalShell onClose={onClose} maxWidth="max-w-5xl" maxHeight="max-h-[94vh]" ariaLabel="Ngoại Giao">
      <header className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#D4AF37]/30 bg-[#261612] gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-base sm:text-lg font-bold text-[#D4AF37] flex items-center gap-2 truncate">
            <ScrollText className="w-5 h-5 shrink-0" />
            <span className="truncate">Lễ Bộ · Bang Giao Tứ Phương</span>
          </h2>
          <p className="text-xs text-[#C7B391] font-mono-num truncate">
            Chư hầu: {subdued.length}/{powers.length} · Triều cống{' '}
            {monthlyTribute.toLocaleString('vi-VN')} lượng/tháng · Uy vọng{' '}
            {state.nation.nationalPrestige}/100 · Tinh lực {state.emperor.actionPoints}/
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
        {noEnergy && (
          <div className="p-2.5 rounded border border-[#92400E]/70 bg-[#3A2408] text-xs text-[#FDE68A]">
            Bệ hạ đã dùng hết Tinh lực tháng này — không thể điều động Lễ bộ. Hãy kết thúc tháng để
            hồi Tinh lực.
          </div>
        )}

        {/* Chọn Công chúa để liên hôn */}
        <div className="p-3.5 rounded border border-[#BE185D]/45 bg-[#241016] space-y-2">
          <div className="flex items-center gap-2 text-xs font-display font-bold text-[#F9A8D4]">
            <HeartHandshake className="w-4 h-4 shrink-0" />
            <span>Chọn Công chúa để kết thân (Liên hôn tốn 1 Tinh lực & lễ vật)</span>
          </div>
          {princesses.length > 0 ? (
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={princessId}
                onChange={(e) => setPrincessId(e.target.value)}
                aria-label="Chọn Công chúa để liên hôn"
                className="flex-1 min-h-[44px] px-2.5 rounded border border-[#7A5C38] bg-[#140B09] text-xs text-[#F4EAD5] focus:outline-none focus:border-[#D4AF37]"
              >
                {princesses.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.age} tuổi · Tư chất {p.talent} · Ủng hộ {p.successionSupport}
                  </option>
                ))}
              </select>
              <div className="text-xs text-[#C7B391] sm:max-w-[280px] flex items-center">
                Liên hôn đưa quan hệ +45, mở hòa ước 18 tháng nhưng giảm nhẹ dân tâm.
              </div>
            </div>
          ) : (
            <div className="text-xs text-[#C7B391]">
              Hoàng thất hiện không còn Công chúa chưa xuất giá. Hãy chờ hậu cung sinh thêm hoặc dùng
              sứ bộ/đòi cống nạp để gây ảnh hưởng.
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {powers.map((fp) => {
            const chance = computeTributeDemandChance(state, fp);
            const isSubdued = fp.stance === 'Đã quy phục';
            const relationPct = Math.max(0, Math.min(100, Math.round((fp.relation + 100) / 2)));
            return (
              <div
                key={fp.id}
                className="p-4 rounded border border-[#5C4328]/70 bg-[#140B09] flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs text-[#C7B391] truncate">
                      {fp.regionLabel} · Thủ lĩnh: {fp.leaderName}
                    </div>
                    <h3 className="font-display text-base font-bold text-[#FFF3D6] truncate">
                      {fp.name}
                    </h3>
                  </div>
                  <span
                    className={`text-xs font-semibold whitespace-nowrap px-2 py-0.5 rounded border ${
                      STANCE_THEME[fp.stance] ?? 'border-[#7A5C38] bg-[#261612] text-[#FDE68A]'
                    }`}
                  >
                    {fp.stance}
                    {fp.truceMonthsLeft > 0 ? ` (${fp.truceMonthsLeft}th)` : ''}
                  </span>
                </div>

                {/* Thanh quan hệ */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-mono-num">
                    <span className="text-[#C7B391] flex items-center gap-1">
                      <Users className="w-3 h-3" /> Quan hệ
                    </span>
                    <span className={fp.relation >= 0 ? 'text-[#6EE7B7]' : 'text-[#FCA5A5]'}>
                      {fp.relation > 0 ? '+' : ''}
                      {fp.relation}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-sm bg-[#332119] overflow-hidden">
                    <div
                      className={`h-full ${
                        fp.relation >= 20
                          ? 'bg-[#34D399]'
                          : fp.relation >= -20
                          ? 'bg-[#F5D061]'
                          : 'bg-[#EF4444]'
                      }`}
                      style={{ width: `${relationPct}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs font-mono-num">
                  <div className="p-2 rounded border border-[#5C4328]/45 bg-[#1B100D]">
                    <div className="text-xs text-[#C7B391] flex items-center gap-1">
                      <Shield className="w-3 h-3" /> Binh lực / Thành
                    </div>
                    <div className="font-bold text-[#F4EAD5]">
                      {isSubdued ? 'Chư hầu' : `${(fp.troops / 1000).toFixed(0)}k · ${fp.wallDefense}%`}
                    </div>
                  </div>
                  <div className="p-2 rounded border border-[#5C4328]/45 bg-[#1B100D]">
                    <div className="text-xs text-[#C7B391] flex items-center gap-1">
                      <HandCoins className="w-3 h-3" /> Triều cống
                    </div>
                    <div className={`font-bold ${isSubdued ? 'text-[#F5D061]' : 'text-[#8B7B63]'}`}>
                      {isSubdued
                        ? `${tributeOf(fp).toLocaleString('vi-VN')} /tháng`
                        : '—'}
                    </div>
                  </div>
                </div>

                {isSubdued && (fp.tributeMonthsLeft ?? 0) > 0 && (
                  <div className="text-xs text-[#F5D061] font-mono-num">
                    Còn {(fp.tributeMonthsLeft ?? 0)} tháng tiến cống định kỳ.
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[#5C4328]/40">
                  <ImperialButton
                    variant="ghost"
                    size="sm"
                    icon={<Send className="w-3.5 h-3.5 text-[#93C5FD]" />}
                    cost={{ ap: 1, silver: calculateDiplomacyCost(state, 'ENVOY') }}
                    disabled={noEnergy}
                    disabledReason={noEnergy ? 'Hết Tinh lực tháng này — kết thúc tháng để hồi phục.' : undefined}
                    className="whitespace-nowrap"
                    onClick={() => run(fp.id, 'ENVOY')}
                  >
                    Sứ bộ
                  </ImperialButton>

                  <ImperialButton
                    variant="gold"
                    size="sm"
                    icon={<Store className="w-3.5 h-3.5 text-gold-bright" />}
                    cost={{ ap: 1, silver: calculateDiplomacyCost(state, 'TRADE_PACT') }}
                    disabled={noEnergy || isSubdued || fp.relation < -20}
                    disabledReason={
                      noEnergy
                        ? 'Hết Tinh lực tháng này — kết thúc tháng để hồi phục.'
                        : isSubdued
                        ? 'Đã là chư hầu, không cần ký thông thương nữa.'
                        : fp.relation < -20
                        ? 'Quan hệ quá xấu (dưới −20) để ký thông thương.'
                        : undefined
                    }
                    className="whitespace-nowrap"
                    onClick={() => run(fp.id, 'TRADE_PACT')}
                  >
                    Thông thương
                  </ImperialButton>

                  <ImperialButton
                    variant="crimson"
                    size="sm"
                    icon={<Coins className="w-3.5 h-3.5 text-gold-pale" />}
                    cost={{ ap: 1, silver: calculateDiplomacyCost(state, 'DEMAND_TRIBUTE') }}
                    disabled={noEnergy || isSubdued}
                    disabledReason={
                      noEnergy
                        ? 'Hết Tinh lực tháng này — kết thúc tháng để hồi phục.'
                        : isSubdued
                        ? 'Nước này đã quy phục và đang tự động tiến cống.'
                        : undefined
                    }
                    hint={
                      isSubdued ? undefined : (
                        <span className="font-mono-num">Thành công {Math.round(chance * 100)}%</span>
                      )
                    }
                    className="whitespace-nowrap"
                    onClick={() => run(fp.id, 'DEMAND_TRIBUTE')}
                  >
                    Đòi cống nạp
                  </ImperialButton>

                  <ImperialButton
                    variant="crimson"
                    size="sm"
                    icon={<HeartHandshake className="w-3.5 h-3.5 text-[#FBCFE8]" />}
                    cost={{ ap: 1, silver: calculateDiplomacyCost(state, 'ROYAL_MARRIAGE') }}
                    disabled={noEnergy || isSubdued || princesses.length === 0}
                    disabledReason={
                      noEnergy
                        ? 'Hết Tinh lực tháng này — kết thúc tháng để hồi phục.'
                        : isSubdued
                        ? 'Đã quy phục, không cần liên hôn.'
                        : princesses.length === 0
                        ? 'Không còn Công chúa chưa xuất giá để liên hôn.'
                        : undefined
                    }
                    hint={
                      princesses.length === 0 && !isSubdued ? undefined : (
                        <span className="font-mono-num">Quan hệ +45 · Hòa ước 18 tháng</span>
                      )
                    }
                    className="whitespace-nowrap"
                    onClick={() => run(fp.id, 'ROYAL_MARRIAGE')}
                  >
                    Liên hôn
                  </ImperialButton>
                </div>
              </div>
            );
          })}
        </div>

        <div className="p-3 rounded border border-[#5C4328]/50 bg-[#140B09] text-xs text-[#C7B391] flex items-start gap-2">
          <Handshake className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
          <span>
            Chư hầu quy phục sẽ tự động tiến cống mỗi tháng. Đòi cống nạp dựa trên tương quan chiến
            lực và uy vọng quốc gia — thất bại sẽ khiến quan hệ lao dốc và biên ải thêm căng thẳng.
          </span>
        </div>
      </div>
    </ModalShell>
  );
}
