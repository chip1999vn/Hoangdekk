import React, { useState } from 'react';
import { ArrowLeft, Crown } from 'lucide-react';
import { ASSETS, DIFFICULTY_META } from '../engine/initialData';
import type { DifficultyMode, DynastyCreationConfig, EmperorFocus, Gender } from '../engine/types';
import { ImperialButton } from './ImperialButton';
import { PortraitFrame } from './PortraitFrame';
import { imperialAudio } from '../utils/audio';

interface CharacterCreationModalProps {
  onBack: () => void;
  onCreate: (config: DynastyCreationConfig) => void;
}

const PRESET_DYNASTIES = ['Đại Thịnh', 'Đại Minh', 'Thái Chu', 'Vĩnh Hán'];
const PRESET_ERAS = ['Thái Bình', 'Kiến Hưng', 'Vĩnh Lạc', 'Trinh Quán'];
const DIFFICULTIES: DifficultyMode[] = ['An Nhàn', 'Thái Bình', 'Loạn Thế'];

export function CharacterCreationModal({ onBack, onCreate }: CharacterCreationModalProps) {
  const [dynastyName, setDynastyName] = useState('Đại Thịnh');
  const [eraName, setEraName] = useState('Thái Bình');
  const [gender, setGender] = useState<Gender>('Nam');
  const [emperorName, setEmperorName] = useState('Triệu Huyền Diệp');
  const [focus, setFocus] = useState<EmperorFocus>('Cân bằng');
  const [difficulty, setDifficulty] = useState<DifficultyMode>('Thái Bình');

  const handleGenderChange = (nextGender: Gender) => {
    imperialAudio.playClick();
    setGender(nextGender);
    if (emperorName === 'Triệu Huyền Diệp' && nextGender === 'Nữ') {
      setEmperorName('Vũ Chiêu Ninh');
    } else if (emperorName === 'Vũ Chiêu Ninh' && nextGender === 'Nam') {
      setEmperorName('Triệu Huyền Diệp');
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    imperialAudio.playMonthGong();
    onCreate({
      dynastyName: dynastyName.trim() || 'Đại Thịnh',
      eraName: eraName.trim() || 'Thái Bình',
      emperorName: emperorName.trim() || (gender === 'Nam' ? 'Triệu Huyền Diệp' : 'Vũ Chiêu Ninh'),
      gender,
      focus,
      difficulty,
    });
  };

  return (
    <div className="min-h-screen w-full bg-[#120B09] relative flex items-center justify-center p-4 md:p-8">
      <div
        className="absolute inset-0 opacity-25 bg-cover bg-center"
        style={{ backgroundImage: `url(${ASSETS.palaceThroneHall})` }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#120B09]/80 via-[#120B09]/90 to-[#120B09]" />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-3xl rounded-lg border border-[#D4AF37]/50 bg-[#1B100D]/95 shadow-[0_24px_60px_rgba(0,0,0,0.8)] overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#D4AF37]/25 bg-[#241410]">
          <button
            type="button"
            onClick={() => {
              imperialAudio.playClick();
              onBack();
            }}
            className="min-h-[44px] px-3 py-2 text-sm text-[#E8D8B8] hover:text-[#D4AF37] flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại</span>
          </button>
          <h1 className="font-display text-lg md:text-xl font-bold text-[#D4AF37] tracking-wide">
            Chiếu Lập Quốc · Đăng Cơ Đại Điển
          </h1>
          <div className="w-20" />
        </div>

        <div className="p-5 md:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Left Portrait Preview */}
          <div className="md:col-span-4 flex flex-col items-center text-center gap-3 p-4 rounded border border-[#7A5C38]/40 bg-[#140B09]">
            <PortraitFrame
              src={gender === 'Nam' ? ASSETS.emperorMale : ASSETS.emperorFemale}
              alt="Chân dung quân chủ"
              sizeClass="w-36 h-36 md:w-44 md:h-44"
              isEmperor
            />
            <div>
              <div className="font-display text-base font-bold text-[#F4EAD5]">
                {gender === 'Nam' ? 'Hoàng thượng' : 'Nữ hoàng'} {emperorName || '...'}
              </div>
              <div className="text-xs text-[#D4AF37] mt-0.5">
                {dynastyName || 'Đại Thịnh'} · Niên hiệu {eraName || 'Thái Bình'}
              </div>
            </div>
            <div className="w-full pt-2 border-t border-[#7A5C38]/30 text-xs text-[#C7B391] space-y-1 text-left">
              <div className="flex justify-between">
                <span>Tuổi đăng cơ</span>
                <span className="font-mono-num text-[#F4EAD5]">22 tuổi</span>
              </div>
              <div className="flex justify-between">
                <span>Ngân khố đầu triều</span>
                <span className="font-mono-num text-[#D4AF37]">
                  {DIFFICULTY_META[difficulty].treasuryStart.toLocaleString('vi-VN')} lượng
                </span>
              </div>
              <div className="flex justify-between">
                <span>Độ khó thiên hạ</span>
                <span className="font-mono-num text-[#F4EAD5]">{difficulty}</span>
              </div>
              <div className="flex justify-between">
                <span>Tinh lực mỗi tháng</span>
                <span className="font-mono-num text-[#F4EAD5]">6 điểm</span>
              </div>
            </div>
          </div>

          {/* Right Form Controls */}
          <div className="md:col-span-8 space-y-5">
            {/* Gender selection */}
            <div>
              <label className="block text-xs font-medium text-[#D4AF37] mb-2">Thân phận Quân chủ</label>
              <div role="group" aria-label="Thân phận Quân chủ" className="grid grid-cols-2 gap-3">
                {(['Nam', 'Nữ'] as Gender[]).map((g) => (
                  <ImperialButton
                    key={g}
                    variant={gender === g ? 'crimson' : 'ghost'}
                    size="md"
                    align="center"
                    aria-pressed={gender === g}
                    icon={<Crown className="w-4 h-4 text-gold-bright" />}
                    onClick={() => handleGenderChange(g)}
                  >
                    {g === 'Nam' ? 'Hoàng Đế (Nam)' : 'Nữ Hoàng (Nữ)'}
                  </ImperialButton>
                ))}
              </div>
            </div>

            {/* Emperor Name */}
            <div>
              <label htmlFor="emperor-name" className="block text-xs font-medium text-[#D4AF37] mb-1.5">
                Tôn danh Hoàng đế
              </label>
              <input
                id="emperor-name"
                type="text"
                maxLength={24}
                required
                value={emperorName}
                onChange={(e) => setEmperorName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded border border-[#5C4328] bg-[#140B09] text-[#F4EAD5] focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            {/* Dynasty & Era */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="dynasty-name" className="block text-xs font-medium text-[#D4AF37] mb-1.5">
                  Quốc hiệu
                </label>
                <input
                  id="dynasty-name"
                  type="text"
                  maxLength={18}
                  required
                  value={dynastyName}
                  onChange={(e) => setDynastyName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded border border-[#5C4328] bg-[#140B09] text-[#F4EAD5] focus:outline-none focus:border-[#D4AF37]"
                />
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {PRESET_DYNASTIES.map((p) => (
                    <ImperialButton
                      key={p}
                      variant={dynastyName === p ? 'gold' : 'ghost'}
                      size="sm"
                      aria-pressed={dynastyName === p}
                      onClick={() => setDynastyName(p)}
                    >
                      {p}
                    </ImperialButton>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="era-name" className="block text-xs font-medium text-[#D4AF37] mb-1.5">
                  Niên hiệu
                </label>
                <input
                  id="era-name"
                  type="text"
                  maxLength={18}
                  required
                  value={eraName}
                  onChange={(e) => setEraName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded border border-[#5C4328] bg-[#140B09] text-[#F4EAD5] focus:outline-none focus:border-[#D4AF37]"
                />
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {PRESET_ERAS.map((p) => (
                    <ImperialButton
                      key={p}
                      variant={eraName === p ? 'gold' : 'ghost'}
                      size="sm"
                      aria-pressed={eraName === p}
                      onClick={() => setEraName(p)}
                    >
                      {p}
                    </ImperialButton>
                  ))}
                </div>
              </div>
            </div>

            {/* Ruling Focus */}
            <div>
              <label className="block text-xs font-medium text-[#D4AF37] mb-2">Định hướng Trị quốc</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    { id: 'Văn trị', desc: 'Chính trị 82 · Trí tuệ 84' },
                    { id: 'Võ công', desc: 'Quân sự 86 · Uy vọng cao' },
                    { id: 'Cân bằng', desc: 'Văn võ song toàn' },
                  ] as const
                ).map((item) => (
                  <ImperialButton
                    key={item.id}
                    variant={focus === item.id ? 'crimson' : 'ghost'}
                    aria-pressed={focus === item.id}
                    size="md"
                    hint={item.desc}
                    onClick={() => {
                      imperialAudio.playClick();
                      setFocus(item.id);
                    }}
                  >
                    {item.id}
                  </ImperialButton>
                ))}
              </div>
            </div>

            {/* Difficulty Selection */}
            <div>
              <label className="block text-xs font-medium text-[#D4AF37] mb-2">Thử Thách Thời Cuộc (Độ Khó)</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {DIFFICULTIES.map((diff) => (
                  <ImperialButton
                    key={diff}
                    variant={difficulty === diff ? 'crimson' : 'ghost'}
                    aria-pressed={difficulty === diff}
                    size="md"
                    hint={DIFFICULTY_META[diff].desc}
                    trailing={
                      <span className="font-mono-num text-xs text-[#F5D061]">
                        x{DIFFICULTY_META[diff].scoreMultiplier.toFixed(2)}
                      </span>
                    }
                    onClick={() => {
                      imperialAudio.playClick();
                      setDifficulty(diff);
                    }}
                  >
                    {diff}
                  </ImperialButton>
                ))}
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <ImperialButton
                variant="crimson"
                size="lg"
                align="center"
                fullWidth
                className="sm:w-auto whitespace-nowrap"
                icon={<Crown className="w-4 h-4 text-gold-bright" />}
                hint={`${difficulty} · Ngân khố ${DIFFICULTY_META[difficulty].treasuryStart.toLocaleString('vi-VN')} lượng`}
                onClick={() => handleSubmit()}
              >
                Đăng Cơ Xưng Đế
              </ImperialButton>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
