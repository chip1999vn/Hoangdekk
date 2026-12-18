import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { CharacterCreationModal } from './components/CharacterCreationModal';
import { ChronicleSaveModal } from './components/ChronicleSaveModal';
import { ClanSuccessionModal } from './components/ClanSuccessionModal';
import { DiplomacyModal } from './components/DiplomacyModal';
import { DynamicEventModal } from './components/DynamicEventModal';
import { DynastySummaryView } from './components/DynastySummaryView';
import { EmperorProfileModal } from './components/EmperorProfileModal';
import { EndOfMonthModal } from './components/EndOfMonthModal';
import { EspionageModal } from './components/EspionageModal';
import { HaremModal } from './components/HaremModal';
import { ImperialPalaceView } from './components/ImperialPalaceView';
import { ModalFallback } from './components/ModalShell';
import { MorningCourtModal } from './components/MorningCourtModal';
import { NationalPoliciesModal } from './components/NationalPoliciesModal';
import { SuccessionCeremonyModal } from './components/SuccessionCeremonyModal';
import { TitleScreen } from './components/TitleScreen';
import { useToast } from './components/ToastProvider';
// Các sổ sách nặng chỉ tải khi người chơi thực sự mở (giảm bundle khởi động).
const MilitaryModal = lazy(() =>
  import('./components/MilitaryModal').then((m) => ({ default: m.MilitaryModal }))
);
const OfficialsModal = lazy(() =>
  import('./components/OfficialsModal').then((m) => ({ default: m.OfficialsModal }))
);
const TreasuryModal = lazy(() =>
  import('./components/TreasuryModal').then((m) => ({ default: m.TreasuryModal }))
);
const WorldMapModal = lazy(() =>
  import('./components/WorldMapModal').then((m) => ({ default: m.WorldMapModal }))
);
import { createNewDynasty } from './engine/initialData';
import {
  advanceMonth,
  appointCandidateToDepartment,
  appointProvinceGovernor,
  arrangeOfficialMarriage,
  assignGeneralToCorps,
  claimDynastyGoal,
  confirmSuccession,
  constructNationalProject,
  enactEmergencyRelief,
  enactTaxRate,
  executeCampaignTactic,
  holdImperialExam,
  holdMartialTournament,
  imperialRest,
  launchMilitaryCampaign,
  negotiateForeignPeace,
  performChildAction,
  performDiplomaticAction,
  performEmperorCultivation,
  performEspionageAction,
  performHaremAction,
  performNationalPolicy,
  performOfficialAction,
  performProvinceAction,
  recruitCorpsTroops,
  resolveDynamicEventOption,
  resolveMemorialOption,
  retireOfficialHonorably,
  rewardMilitaryCorps,
  selectNewConsort,
  suppressMutiny,
  toggleNationalPolicy,
  tradeGrain,
  upgradeMilitaryCorps,
  type ChildActionType,
  type DiplomaticActionType,
  type EspionageActionType,
  type GrainTradeDirection,
  type HaremActionType,
  type NationalPolicyType,
  type OfficialActionType,
  type ProvinceActionType,
} from './engine/simulation';
import type {
  CampaignTactic,
  CorpsUpgradeType,
  CultivationActivity,
  Department,
  DynastyCreationConfig,
  GamePhase,
  GameState,
  NationalProjectId,
  PalaceModal,
  PolicyId,
  RecruitMode,
} from './engine/types';
import {
  clearLocalSave,
  getLastStorageError,
  listSaveSlots,
  loadGameFromLocal,
  loadGameFromSlot,
  saveGameToLocal,
  validateGameState,
  type SaveSourceId,
} from './store/storage';
import { imperialAudio } from './utils/audio';

export default function App() {
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [savedGame, setSavedGame] = useState<GameState | null>(() => loadGameFromLocal());
  const [saveSlots, setSaveSlots] = useState(() => listSaveSlots());
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [activeModal, setActiveModal] = useState<PalaceModal>('NONE');
  const [courtDepartment, setCourtDepartment] = useState<Department | undefined>(undefined);
  const [audioMuted, setAudioMuted] = useState<boolean>(false);
  const [isAdvancingMonth, setIsAdvancingMonth] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const { pushToast, pushDeltas } = useToast();

  // Strict ref lock preventing duplicate month advancement on rapid double-clicks
  const monthLockRef = useRef<boolean>(false);

  // Persist gameState automatically (debounced) whenever it updates.
  useEffect(() => {
    if (!gameState) return;
    imperialAudio.setMuted(gameState.settings.audioMuted);
    setAudioMuted(gameState.settings.audioMuted);
    const timer = window.setTimeout(() => {
      const ok = saveGameToLocal(gameState);
      if (ok) {
        setSaveError(null);
        setSavedGame(gameState);
        // Không đọc lại 6 bản lưu ở đây: autosave chạy sau mỗi thay đổi state,
        // mà danh sách slot chỉ cần đúng lúc mở màn tiêu đề hoặc sổ Biên Niên.
      } else {
        setSaveError(
          getLastStorageError() ??
            'Không thể tự động lưu tiến trình. Hãy xuất tệp lưu trong mục Biên Niên để tránh mất dữ liệu.'
        );
      }
    }, 700);
    return () => window.clearTimeout(timer);
  }, [gameState]);

  const handleToggleAudio = useCallback(() => {
    setAudioMuted((prev) => {
      const next = !prev;
      imperialAudio.setMuted(next);
      setGameState((curr) =>
        curr ? { ...curr, settings: { ...curr.settings, audioMuted: next } } : curr
      );
      return next;
    });
  }, []);

  const handleContinueSaved = useCallback(() => {
    const loaded = loadGameFromLocal();
    if (!loaded) return;
    setGameState(loaded);
    setActiveModal('NONE');
    setPhase(loaded.gameOverReason ? 'GAME_OVER' : 'PLAYING');
  }, []);

  /** Nạp đúng slot người chơi chọn ở màn tiêu đề. */
  const handleLoadSlot = useCallback((slot: SaveSourceId) => {
    const loaded = loadGameFromSlot(slot);
    if (!loaded) {
      pushToast({ text: 'Bản lưu này trống hoặc đã hỏng.', tone: 'negative' });
      return;
    }
    setGameState(loaded);
    setActiveModal('NONE');
    setPhase(loaded.gameOverReason ? 'GAME_OVER' : 'PLAYING');
  }, [pushToast]);

  const handleCreateDynasty = useCallback((config: DynastyCreationConfig) => {
    const fresh = createNewDynasty(config);
    fresh.settings.audioMuted = audioMuted;
    setGameState(fresh);
    setActiveModal('NONE');
    setPhase('PLAYING');
  }, [audioMuted]);

  const handleImportSave = useCallback(async (file: File): Promise<string | null> => {
    try {
      const text = await file.text();
      const parsed = validateGameState(JSON.parse(text));
      if (!parsed) {
        return 'Tệp lưu không đúng định dạng Đế Vương Chi Lộ.';
      }
      saveGameToLocal(parsed);
      setSavedGame(parsed);
      setSaveSlots(listSaveSlots());
      setGameState(parsed);
      setActiveModal('NONE');
      setPhase(parsed.gameOverReason ? 'GAME_OVER' : 'PLAYING');
      return null;
    } catch {
      return 'Không thể đọc tệp JSON. Vui lòng kiểm tra lại tệp lưu.';
    }
  }, []);

  const handleOpenModal = useCallback((modal: PalaceModal, department?: Department) => {
    setCourtDepartment(department);
    setActiveModal(modal);
  }, []);

  /**
   * Gom mọi handler gọi engine vào một chỗ: kiểm tra gameState, chạy hàm
   * thuần, cập nhật state nếu không có lỗi và trả { message, error } cho UI.
   */
  const runAction = useCallback(
    <T extends unknown[]>(
      fn: (state: GameState, ...args: T) => { nextState: GameState; message?: string; error?: string },
      ...args: T
    ): { message: string; error?: string } => {
      if (!gameState) return { message: '', error: 'Chưa có dữ liệu triều đại.' };
      const res = fn(gameState, ...args);
      if (res.error) return { message: res.message ?? '', error: res.error };
      if (res.nextState !== gameState) setGameState(res.nextState);
      return { message: res.message ?? '' };
    },
    [gameState]
  );

  const handleUpdateMemorialAi = useCallback(
    (memorialId: string, courtSpeech: string, formalText: string) => {
      setGameState((curr) => {
        if (!curr) return curr;
        return {
          ...curr,
          memorials: curr.memorials.map((m) =>
            m.id === memorialId ? { ...m, aiCourtSpeech: courtSpeech, aiFormalText: formalText } : m
          ),
        };
      });
    },
    []
  );

  const handleResolveMemorial = useCallback(
    (memorialId: string, optionId: string): string | null => {
      const res = runAction(resolveMemorialOption, memorialId, optionId);
      return res.error ?? null;
    },
    [runAction]
  );

  const handleOfficialAction = useCallback(
    (officialId: string, action: OfficialActionType) => runAction(performOfficialAction, officialId, action),
    [runAction]
  );
  const handleHoldExam = useCallback(() => runAction(holdImperialExam), [runAction]);
  const handleAppointCandidate = useCallback(
    (candidateId: string, department: Department) =>
      runAction(appointCandidateToDepartment, candidateId, department),
    [runAction]
  );
  const handleSelectConsort = useCallback(() => runAction(selectNewConsort), [runAction]);
  const handleHaremAction = useCallback(
    (consortId: string, action: HaremActionType) => runAction(performHaremAction, consortId, action),
    [runAction]
  );
  const handleChildAction = useCallback(
    (childId: string, action: ChildActionType) => runAction(performChildAction, childId, action),
    [runAction]
  );
  const handleNationalPolicy = useCallback(
    (policy: NationalPolicyType) => runAction(performNationalPolicy, policy),
    [runAction]
  );
  const handleConstructProject = useCallback(
    (projectId: NationalProjectId) => runAction(constructNationalProject, projectId),
    [runAction]
  );
  const handleProvinceAction = useCallback(
    (provinceId: string, action: ProvinceActionType) => runAction(performProvinceAction, provinceId, action),
    [runAction]
  );
  const handleAppointGovernor = useCallback(
    (provinceId: string, candidateId: string) => runAction(appointProvinceGovernor, provinceId, candidateId),
    [runAction]
  );
  const handleRecruitCorps = useCallback(
    (corpsId: string, mode: RecruitMode) => runAction(recruitCorpsTroops, corpsId, mode),
    [runAction]
  );
  const handleUpgradeCorps = useCallback(
    (corpsId: string, upgradeType: CorpsUpgradeType) => runAction(upgradeMilitaryCorps, corpsId, upgradeType),
    [runAction]
  );
  const handleRewardCorps = useCallback(
    (corpsId: string) => runAction(rewardMilitaryCorps, corpsId),
    [runAction]
  );
  const handleSuppressMutiny = useCallback(
    (mutinousCorpsId: string) => runAction(suppressMutiny, mutinousCorpsId),
    [runAction]
  );
  const handleHoldTournament = useCallback(() => runAction(holdMartialTournament), [runAction]);
  const handleAssignGeneral = useCallback(
    (corpsId: string, generalId: string) => runAction(assignGeneralToCorps, corpsId, generalId),
    [runAction]
  );
  const handleLaunchCampaign = useCallback(
    (targetPowerId: string, corpsId: string) => runAction(launchMilitaryCampaign, targetPowerId, corpsId),
    [runAction]
  );
  const handleCampaignTactic = useCallback(
    (tactic: CampaignTactic) => runAction(executeCampaignTactic, tactic),
    [runAction]
  );
  const handleNegotiatePeace = useCallback(
    (targetPowerId: string) => runAction(negotiateForeignPeace, targetPowerId),
    [runAction]
  );
  const handleTradeGrain = useCallback(
    (direction: GrainTradeDirection, amount: number) => runAction(tradeGrain, direction, amount),
    [runAction]
  );
  const handleDiplomaticAction = useCallback(
    (powerId: string, action: DiplomaticActionType, princessId?: string) =>
      runAction(performDiplomaticAction, powerId, action, princessId),
    [runAction]
  );
  const handleArrangeMarriage = useCallback(
    (officialId: string) => runAction(arrangeOfficialMarriage, officialId),
    [runAction]
  );
  const handleRetireHonorably = useCallback(
    (officialId: string) => runAction(retireOfficialHonorably, officialId),
    [runAction]
  );
  const handleResolveDynamicEvent = useCallback(
    (optionId: string) => runAction(resolveDynamicEventOption, optionId),
    [runAction]
  );
  const handleEspionageAction = useCallback(
    (action: EspionageActionType, targetId?: string) => runAction(performEspionageAction, action, targetId),
    [runAction]
  );
  const handleCultivate = useCallback(
    (activity: CultivationActivity) => runAction(performEmperorCultivation, activity),
    [runAction]
  );
  const handleTogglePolicy = useCallback(
    (policyId: PolicyId) => runAction(toggleNationalPolicy, policyId),
    [runAction]
  );
  const handleClaimGoal = useCallback(
    (goalId: string) => runAction(claimDynastyGoal, goalId),
    [runAction]
  );

  const handleConfirmSuccession = useCallback(
    (heirId: string, newEraName: string) => {
      if (!gameState) return;
      const res = confirmSuccession(gameState, heirId, newEraName);
      if (!res.error) {
        setGameState(res.nextState);
        setActiveModal('NONE');
      }
    },
    [gameState]
  );

  const handleChangeTaxRate = useCallback(
    (newRate: number): string | null => {
      const res = runAction(enactTaxRate, newRate);
      return res.error ?? null;
    },
    [runAction]
  );

  const handleRelief = useCallback((): string | null => {
    const res = runAction(enactEmergencyRelief);
    return res.error ?? null;
  }, [runAction]);

  const handleRest = useCallback((): string | null => {
    const res = runAction(imperialRest);
    return res.error ?? null;
  }, [runAction]);

  const handleAdvanceMonth = useCallback(() => {
    if (!gameState || monthLockRef.current) return;
    monthLockRef.current = true;
    setIsAdvancingMonth(true);
    imperialAudio.playMonthGong();

    const { nextState, blockedReason } = advanceMonth(gameState);
    if (!blockedReason) {
      setGameState(nextState);
      const report = nextState.lastMonthReport;
      if (report) {
        pushDeltas([
          { label: 'lượng', value: report.netTreasuryDelta },
          { label: 'Dân tâm', value: Math.round(report.moraleDelta * 10) / 10 },
          { label: 'Ổn định', value: report.stabilityDelta },
        ]);
        if ((report.debt ?? 0) > 0) {
          pushToast({
            text: `Dư nợ quốc gia ${(report.debt ?? 0).toLocaleString('vi-VN')} lượng — hãy cân đối chi tiêu.`,
            tone: 'negative',
          });
        }
      }
      if (nextState.gameOverReason) {
        setPhase('GAME_OVER');
      } else if (nextState.lastMonthReport) {
        setActiveModal('END_OF_MONTH');
      }
    } else {
      pushToast({ text: blockedReason, tone: 'neutral' });
    }

    setTimeout(() => {
      monthLockRef.current = false;
      setIsAdvancingMonth(false);
    }, 320);
  }, [gameState, pushDeltas, pushToast]);

  const handleToggleAi = useCallback(() => {
    setGameState((curr) =>
      curr
        ? {
            ...curr,
            settings: {
              ...curr.settings,
              aiMemorialEnabled: !curr.settings.aiMemorialEnabled,
            },
          }
        : curr
    );
  }, []);

  if (phase === 'TITLE_MENU') {
    return (
      <TitleScreen
        savedGame={savedGame}
        saveSlots={saveSlots}
        audioMuted={audioMuted}
        onToggleAudio={handleToggleAudio}
        onContinue={handleContinueSaved}
        onLoadSlot={handleLoadSlot}
        onStartNew={() => setPhase('CHARACTER_CREATION')}
        onImportSave={handleImportSave}
      />
    );
  }

  if (phase === 'CHARACTER_CREATION') {
    return (
      <CharacterCreationModal
        onBack={() => setPhase('TITLE_MENU')}
        onCreate={handleCreateDynasty}
      />
    );
  }

  if (phase === 'GAME_OVER' && gameState) {
    return (
      <DynastySummaryView
        state={gameState}
        onRestart={() => {
          clearLocalSave();
          setSavedGame(null);
          setGameState(null);
          setPhase('CHARACTER_CREATION');
        }}
      />
    );
  }

  if (!gameState) {
    return null;
  }

  return (
    <>
      {saveError && (
        <div className="fixed top-2 left-1/2 -translate-x-1/2 z-50 max-w-lg w-[calc(100%-1rem)] px-3 py-2 rounded border border-[#B91C1C]/70 bg-[#3B1212] text-xs text-[#FECACA] shadow-lg flex items-start gap-2">
          <span className="flex-1">{saveError}</span>
          <button
            type="button"
            onClick={() => setSaveError(null)}
            className="shrink-0 min-h-[24px] min-w-[24px] rounded border border-[#FECACA]/40 hover:border-[#FECACA] text-[#FECACA]"
            aria-label="Đóng cảnh báo lưu"
          >
            ×
          </button>
        </div>
      )}
      <ImperialPalaceView
        state={gameState}
        isAdvancingMonth={isAdvancingMonth}
        onOpenModal={handleOpenModal}
        onAdvanceMonth={handleAdvanceMonth}
        onToggleAudio={handleToggleAudio}
      />

      {activeModal === 'COURT' && (
        <MorningCourtModal
          state={gameState}
          initialDepartment={courtDepartment}
          onClose={() => setActiveModal('NONE')}
          onResolveMemorial={handleResolveMemorial}
          onUpdateMemorialAi={handleUpdateMemorialAi}
        />
      )}

      {activeModal === 'OFFICIALS' && (
        <Suspense fallback={<ModalFallback label="Đang mở Sổ Quan Viên…" />}>
        <OfficialsModal
          state={gameState}
          onClose={() => setActiveModal('NONE')}
          onAction={handleOfficialAction}
          onHoldExam={handleHoldExam}
          onAppointCandidate={handleAppointCandidate}
          onArrangeMarriage={handleArrangeMarriage}
          onRetireHonorably={handleRetireHonorably}
        />
        </Suspense>
      )}

      {activeModal === 'MILITARY' && (
        <Suspense fallback={<ModalFallback label="Đang triệu Quân Cơ Xứ…" />}>
        <MilitaryModal
          state={gameState}
          onClose={() => setActiveModal('NONE')}
          onRecruitCorps={handleRecruitCorps}
          onUpgradeCorps={handleUpgradeCorps}
          onRewardCorps={handleRewardCorps}
          onSuppressMutiny={handleSuppressMutiny}
          onHoldTournament={handleHoldTournament}
          onAssignGeneral={handleAssignGeneral}
          onLaunchCampaign={handleLaunchCampaign}
          onCampaignTactic={handleCampaignTactic}
          onNegotiatePeace={handleNegotiatePeace}
        />
        </Suspense>
      )}

      {activeModal === 'EVENTS' && (
        <DynamicEventModal
          state={gameState}
          onClose={() => setActiveModal('NONE')}
          onResolveEvent={handleResolveDynamicEvent}
        />
      )}

      {activeModal === 'HAREM' && (
        <HaremModal
          state={gameState}
          onClose={() => setActiveModal('NONE')}
          onSelectConsort={handleSelectConsort}
          onHaremAction={handleHaremAction}
        />
      )}

      {activeModal === 'CLAN' && (
        <ClanSuccessionModal
          state={gameState}
          onClose={() => setActiveModal('NONE')}
          onChildAction={handleChildAction}
        />
      )}

      {activeModal === 'DIPLOMACY' && (
        <DiplomacyModal
          state={gameState}
          onClose={() => setActiveModal('NONE')}
          onDiplomaticAction={handleDiplomaticAction}
        />
      )}

      {activeModal === 'ESPIONAGE' && (
        <EspionageModal
          state={gameState}
          onClose={() => setActiveModal('NONE')}
          onEspionageAction={handleEspionageAction}
        />
      )}

      {activeModal === 'POLICIES' && (
        <NationalPoliciesModal
          state={gameState}
          onClose={() => setActiveModal('NONE')}
          onTogglePolicy={handleTogglePolicy}
          onClaimGoal={handleClaimGoal}
        />
      )}

      {activeModal === 'PROFILE' && (
        <EmperorProfileModal
          state={gameState}
          onClose={() => setActiveModal('NONE')}
          onRest={handleRest}
          onCultivate={handleCultivate}
        />
      )}

      {activeModal === 'TREASURY' && (
        <Suspense fallback={<ModalFallback label="Đang kiểm kê Quốc khố…" />}>
        <TreasuryModal
          state={gameState}
          onClose={() => setActiveModal('NONE')}
          onChangeTaxRate={handleChangeTaxRate}
          onRelief={handleRelief}
          onNationalPolicy={handleNationalPolicy}
          onConstructProject={handleConstructProject}
          onOpenMap={() => setActiveModal('MAP')}
          onTradeGrain={handleTradeGrain}
        />
        </Suspense>
      )}

      {activeModal === 'MAP' && (
        <Suspense fallback={<ModalFallback label="Đang trải Cửu Châu Đại Đồ…" />}>
        <WorldMapModal
          state={gameState}
          onClose={() => setActiveModal('NONE')}
          onProvinceAction={handleProvinceAction}
          onAppointGovernor={handleAppointGovernor}
        />
        </Suspense>
      )}

      {activeModal === 'END_OF_MONTH' && gameState.lastMonthReport && (
        <EndOfMonthModal
          report={gameState.lastMonthReport}
          onConfirm={() => {
            if (gameState.pendingSuccession) {
              setActiveModal('SUCCESSION');
            } else if (gameState.pendingDynamicEvent) {
              setActiveModal('EVENTS');
            } else {
              setActiveModal('NONE');
            }
          }}
        />
      )}

      {(activeModal === 'SUCCESSION' || (gameState.pendingSuccession && activeModal !== 'END_OF_MONTH')) && (
        <SuccessionCeremonyModal
          state={gameState}
          onConfirmSuccession={handleConfirmSuccession}
        />
      )}

      {activeModal === 'CHRONICLE' && (
        <ChronicleSaveModal
          state={gameState}
          onClose={() => setActiveModal('NONE')}
          onToggleAudio={handleToggleAudio}
          onToggleAi={handleToggleAi}
          onImportSave={handleImportSave}
          onLoadState={(loaded) => {
            setGameState(loaded);
            setActiveModal('NONE');
          }}
          onExitToTitle={() => {
            setActiveModal('NONE');
            setSaveSlots(listSaveSlots());
            setPhase('TITLE_MENU');
          }}
        />
      )}
    </>
  );
}
