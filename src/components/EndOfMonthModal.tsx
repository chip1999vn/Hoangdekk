import { CalendarCheck2 } from 'lucide-react';
import type { EndOfMonthReport } from '../engine/types';
import { ImperialButton } from './ImperialButton';
import { imperialAudio } from '../utils/audio';
import { ModalShell } from './ModalShell';

interface EndOfMonthModalProps {
  report: EndOfMonthReport;
  onConfirm: () => void;
}

export function EndOfMonthModal({ report, onConfirm }: EndOfMonthModalProps) {
  return (
    <ModalShell maxWidth="max-w-2xl" maxHeight="max-h-[90vh]" elevated ariaLabel="Tấu Báo Tổng Kết Cuối Tháng">
      <header className="px-5 py-4 border-b border-[#D4AF37]/30 bg-[#2A1511] flex items-center justify-between">
        <div>
          <div className="text-xs text-[#D4AF37] font-mono-num">
            {report.fromLabel} → {report.toLabel}
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#F4EAD5] mt-0.5">
            Tấu Báo Tổng Kết Cuối Tháng
          </h2>
        </div>
        <CalendarCheck2 className="w-6 h-6 text-[#D4AF37]" />
      </header>

      <div className="flex-1 overflow-y-auto imperial-scroll p-5 space-y-4">
        {/* Financial Ledger */}
        <div className="p-4 rounded border border-[#5C4328]/60 bg-[#140B09] space-y-2 text-xs">
          <div className="font-display text-sm font-bold text-[#D4AF37] mb-1">Quyết Toán Quốc Khố</div>
          <div className="flex justify-between">
            <span className="text-[#C7B391]">Thu thuế điền thổ & hộ tịch</span>
            <span className="font-mono-num text-[#6EE7B7]">+{report.taxIncome.toLocaleString('vi-VN')} lượng</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#C7B391]">Thuế thương nghiệp</span>
            <span className="font-mono-num text-[#6EE7B7]">+{report.commerceIncome.toLocaleString('vi-VN')} lượng</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#C7B391]">Hao hụt tham nhũng</span>
            <span className="font-mono-num text-[#FCA5A5]">-{report.corruptionLoss.toLocaleString('vi-VN')} lượng</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#C7B391]">Bổng lộc quan viên</span>
            <span className="font-mono-num text-[#FCA5A5]">-{report.officialSalaries.toLocaleString('vi-VN')} lượng</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#C7B391]">Quân lương & vũ bị</span>
            <span className="font-mono-num text-[#FCA5A5]">-{report.militaryUpkeep.toLocaleString('vi-VN')} lượng</span>
          </div>
          {(report.tributeIncome ?? 0) > 0 && (
            <div className="flex justify-between">
              <span className="text-[#C7B391]">Triều cống chư hầu</span>
              <span className="font-mono-num text-[#F5D061]">
                +{(report.tributeIncome ?? 0).toLocaleString('vi-VN')} lượng
              </span>
            </div>
          )}
          {(report.debt ?? 0) > 0 && (
            <div className="flex justify-between">
              <span className="text-[#C7B391]">Lãi vay quốc trái</span>
              <span className="font-mono-num text-[#FCA5A5]">
                -{(report.debtInterest ?? 0).toLocaleString('vi-VN')} lượng
              </span>
            </div>
          )}
          <div className="pt-2 border-t border-[#5C4328]/50 flex justify-between font-bold text-sm">
            <span>Biến động ngân khố ròng</span>
            <span className={`font-mono-num ${report.netTreasuryDelta >= 0 ? 'text-[#6EE7B7]' : 'text-[#FCA5A5]'}`}>
              {report.netTreasuryDelta >= 0 ? '+' : ''}
              {report.netTreasuryDelta.toLocaleString('vi-VN')} lượng
            </span>
          </div>
        </div>

        {(report.debt ?? 0) > 0 && (
          <div className="p-3 rounded border border-[#B45309]/70 bg-[#3A2408] text-xs space-y-1">
            <div className="flex justify-between gap-2">
              <span className="text-[#FDE68A]">Dư nợ quốc gia</span>
              <span className="font-mono-num font-semibold text-[#FCA5A5] whitespace-nowrap">
                {(report.debt ?? 0).toLocaleString('vi-VN')} lượng
              </span>
            </div>
            <div className="text-[#FDE68A]/80">
              Thâm hụt {report.deficitMonths ?? 1} tháng liên tiếp — lãi phạt tăng dần, hãy cắt chi
              hoặc tăng thu để trả bớt nợ.
            </div>
          </div>
        )}

        {/* National Shifts */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center text-xs">
          {[
            { label: 'Dân tâm', val: report.moraleDelta },
            { label: 'Ổn định', val: report.stabilityDelta },
            { label: 'Dân số', val: report.populationDelta },
            { label: 'Lương thực', val: report.foodDelta },
          ].map((item) => (
            <div key={item.label} className="p-2.5 rounded border border-[#5C4328]/50 bg-[#140B09]">
              <div className="text-[#C7B391]">{item.label}</div>
              <div
                className={`font-mono-num text-sm font-bold mt-0.5 ${
                  item.val > 0 ? 'text-[#6EE7B7]' : item.val < 0 ? 'text-[#FCA5A5]' : 'text-[#F4EAD5]'
                }`}
              >
                {item.val > 0 ? '+' : ''}
                {item.val.toLocaleString('vi-VN')}
              </div>
            </div>
          ))}
        </div>

        {typeof report.grainPrice === 'number' && (
          <div className="p-3 rounded border border-[#5C4328]/50 bg-[#140B09] text-xs flex items-center justify-between gap-2">
            <span className="text-[#C7B391]">Giá lương Chợ Lương thời điểm này</span>
            <span className="font-mono-num font-semibold text-[#F5D061] whitespace-nowrap">
              {report.grainPrice} lượng/thạch
            </span>
          </div>
        )}

        {typeof report.foodStockAfter === 'number' && (
          <div
            className={`p-3 rounded border text-xs flex items-center justify-between gap-2 ${
              report.foodDelta < 0
                ? 'border-[#B45309]/70 bg-[#3A2408] text-[#FDE68A]'
                : 'border-[#2D6A4F]/60 bg-[#163829] text-[#D1FAE5]'
            }`}
          >
            <span>
              {report.foodDelta < 0
                ? 'Kho lương thâm hụt trong tháng, cần khuyến nông hoặc mua thêm lương thảo.'
                : 'Kho lương sung túc, dân sinh ổn định.'}
            </span>
            <span className="font-mono-num font-semibold whitespace-nowrap">
              Còn {report.foodStockAfter.toLocaleString('vi-VN')} thạch
            </span>
          </div>
        )}

        {/* Events & Official Updates */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#D4AF37]">Biến Động Triều Đình & Hậu Cung</div>
          {report.events.map((ev, idx) => (
            <div key={idx} className="p-3 rounded border border-[#5C4328]/40 bg-[#140B09] text-xs text-[#F4EAD5]">
              {ev}
            </div>
          ))}
          {(report.haremUpdates ?? []).map((hu, idx) => (
            <div key={`h_${idx}`} className="p-3 rounded border border-[#BE185D]/55 bg-[#2E1220] text-xs text-[#FBCFE8]">
              {hu}
            </div>
          ))}
          {report.officialUpdates.map((up, idx) => (
            <div key={idx} className="p-3 rounded border border-[#7C1D1D]/50 bg-[#281210] text-xs text-[#FDE68A]">
              {up}
            </div>
          ))}
          {(report.militaryUpdates ?? []).map((mu, idx) => (
            <div key={`m_${idx}`} className="p-3 rounded border border-[#991B1B]/65 bg-[#321210] text-xs text-[#FECACA]">
              {mu}
            </div>
          ))}
          {(report.factionUpdates ?? []).map((fu, idx) => (
            <div key={`f_${idx}`} className="p-3 rounded border border-[#B45309]/60 bg-[#2A190C] text-xs text-[#FDE68A]">
              {fu}
            </div>
          ))}
          {(report.espionageUpdates ?? []).map((eu, idx) => (
            <div key={`e_${idx}`} className="p-3 rounded border border-[#991B1B]/75 bg-[#361012] text-xs text-[#FECACA]">
              {eu}
            </div>
          ))}
          {(report.policyUpdates ?? []).map((pu, idx) => (
            <div key={`p_${idx}`} className="p-3 rounded border border-[#166534]/65 bg-[#12291C] text-xs text-[#BBF7D0]">
              {pu}
            </div>
          ))}
          {(report.diplomacyUpdates ?? []).map((du, idx) => (
            <div key={`d_${idx}`} className="p-3 rounded border border-[#D4AF37]/55 bg-[#2A1B0C] text-xs text-[#FDE68A]">
              {du}
            </div>
          ))}
          {(report.marketUpdates ?? []).map((mu, idx) => (
            <div key={`mk_${idx}`} className="p-3 rounded border border-[#A16207]/60 bg-[#2B1D08] text-xs text-[#FDE68A]">
              {mu}
            </div>
          ))}
        </div>
      </div>

      <footer className="px-5 py-3.5 border-t border-[#D4AF37]/25 bg-[#261612] flex justify-end">
        <ImperialButton
          variant="crimson"
          size="lg"
          align="center"
          fullWidth
          className="sm:w-auto"
          hint="Tấu chương tháng sau sẽ được dâng lên"
          onClick={() => {
            imperialAudio.playScrollOpen();
            onConfirm();
          }}
        >
          Bước Sang Tháng Mới
        </ImperialButton>
      </footer>
    </ModalShell>
  );
}
