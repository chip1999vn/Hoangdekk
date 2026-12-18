import { Award, Crown, RotateCcw } from 'lucide-react';
import { computeDynastyRankReport } from '../engine/simulation';
import type { GameState } from '../engine/types';
import { ImperialButton } from './ImperialButton';
import { imperialAudio } from '../utils/audio';

interface DynastySummaryViewProps {
  state: GameState;
  onRestart: () => void;
}

export function DynastySummaryView({ state, onRestart }: DynastySummaryViewProps) {
  const summary = computeDynastyRankReport(state);
  const stats = state.reignStats;

  return (
    <div className="min-h-screen w-full bg-[#120B09] flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-2xl w-full rounded-lg border border-[#D4AF37] bg-[#1B100D] p-5 sm:p-8 space-y-5 shadow-[0_24px_80px_rgba(0,0,0,0.95)]">
        <div className="text-center space-y-1.5 border-b border-[#D4AF37]/25 pb-4">
          <div className="inline-flex items-center gap-1.5 text-xs tracking-wider text-[#D4AF37]">
            <Crown className="w-4 h-4" />
            <span>Tổng Kết Niên Hiệu · Sử Sách Khép Lại</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F4EAD5]">
            {state.nation.dynastyName} · {state.date.eraName}
          </h1>
          <p className="text-xs sm:text-sm text-[#E8D8B8] leading-relaxed max-w-xl mx-auto">
            {state.gameOverReason}
          </p>
        </div>

        {/* Posthumous Titles & Score Banner */}
        <div className="p-4 sm:p-5 rounded border border-[#D4AF37]/65 bg-gradient-to-b from-[#2A1510] to-[#170D0A] text-center space-y-2">
          <div className="text-xs text-[#C7B391] font-mono-num">
            Miếu hiệu: <span className="text-[#F5D061] font-semibold">{summary.templeName}</span> · Thụy hiệu:{' '}
            <span className="text-[#F5D061] font-semibold">{summary.posthumousTitle}</span>
          </div>
          <div className="flex items-center justify-center gap-2 font-display text-xl sm:text-2xl font-bold text-[#F5D061]">
            <Award className="w-6 h-6 text-[#F5D061]" />
            <span>{summary.rankLabel}</span>
          </div>
          <div className="font-mono-num text-sm font-bold text-[#6EE7B7]">
            Điểm Sử Sách: {summary.score.toLocaleString('vi-VN')} (Hệ số {state.difficulty ?? 'Thái Bình'} x
            {summary.difficultyMultiplier.toFixed(2)})
          </div>
          <p className="text-xs text-[#E8D8B8] max-w-lg mx-auto">{summary.rankDescription}</p>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono-num">
          {[
            { label: 'Thời gian trị vì', val: `${state.date.totalMonthsElapsed} tháng` },
            { label: 'Số đời truyền ngôi', val: `${state.generation ?? 1} đời` },
            { label: 'Quốc khố cuối', val: `${state.nation.treasury.toLocaleString('vi-VN')} lượng` },
            { label: 'Dân tâm / Ổn định', val: `${state.nation.morale} / ${state.nation.stability}` },
            { label: 'Ngoại bang quy phục', val: `${summary.subduedCount} nước` },
            { label: 'Đại công trình', val: `${summary.projectLevels} cấp` },
            { label: 'Án tham & mưu phản', val: `${(stats?.corruptPurged ?? 0) + (stats?.plotsFoiled ?? 0)} vụ` },
            { label: 'Mục tiêu Thiên Mệnh', val: `${summary.goalsCompleted} / ${(state.dynastyGoals ?? []).length || 5}` },
          ].map((item) => (
            <div key={item.label} className="p-3 rounded border border-[#5C4328]/60 bg-[#140B09]">
              <div className="text-xs text-[#C7B391]">{item.label}</div>
              <div className="text-sm font-bold text-[#F4EAD5] mt-1">{item.val}</div>
            </div>
          ))}
        </div>

        <ImperialButton
          variant="crimson"
          size="lg"
          fullWidth
          align="center"
          icon={<RotateCcw className="w-4 h-4 text-gold-pale" />}
          hint="Ghi danh triều đại vào sử sách rồi mở trang mới"
          onClick={() => {
            imperialAudio.playMonthGong();
            onRestart();
          }}
        >
          Khởi Tạo Triều Đại Mới
        </ImperialButton>
      </div>
    </div>
  );
}
