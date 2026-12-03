import { useCallback, useEffect, useRef, useState } from 'react';
import { announcerEngine } from './audio/announcerEngine';
import { soundEngine } from './audio/soundEngine';
import { type ActionToastData, GameHud, type PlayerCashFlash } from './components/GameHud';
import { LobbyOverlay } from './components/LobbyOverlay';
import {
  AngelDefenseModal,
  AuctionModal,
  BuyOrAuctionModal,
  DebtPromptModal,
  DeckCardModal,
  FestivalPickModal,
  IncomingTradeModal,
  LeaderboardModal,
  ManagePropertiesDrawer,
  MiniGameModal,
  RulesModal,
  TakeoverModal,
  TileInspectorModal,
  TradeModal,
  TycoonBuildModal,
  VictoryModal,
  WorldTravelModal,
} from './components/Modals';
import {
  getPassGoCueId,
  PREWARM_CUE_ORDER,
  resolveMatchAudioOutcome,
} from './game/announcerCues';
import { DEFAULT_LOBBY_SLOTS } from './game/boardData';
import type { CameraMode } from './game/cameraPolicy';
import {
  applyDiceRoll,
  applyDrawnCard,
  attemptAiTradeOnEndTurn,
  buildHouseOnSpace,
  buyPromptProperty,
  cashOutMiniGame,
  confirmTycoonBuild,
  createInitialGameState,
  decideAiAngelDefense,
  decideAiAuctionBid,
  decideAiFestivalSpace,
  decideAiJailAction,
  decideAiMiniGameAction,
  decideAiPropertyPurchase,
  decideAiTakeover,
  decideAiTycoonBuild,
  decideAiWorldTravelTarget,
  declareBankruptcy,
  endTurn,
  executeTycoonTakeover,
  executeWorldTravel,
  getCurrentPlayer,
  getPlayerById,
  hostFestivalOnSpace,
  mortgageSpace,
  passAuctionTurn,
  payJailFine,
  placeAuctionBid,
  playMiniGameFlip,
  resolveAngelDefense,
  resolveLandedSpace,
  respondToTradePrompt,
  rollDiceValues,
  runAiDebtLiquidation,
  runAiPortfolioManagement,
  sellHouseOnSpace,
  setArmedParityBoost,
  settlePendingDebt,
  skipFestivalPick,
  skipTycoonBuild,
  skipTycoonTakeover,
  startAuctionFromPrompt,
  submitTradeOffer,
  takeTycoonBankLoan,
  unmortgageSpace,
  useGetOutOfJailCard,
} from './game/engine';
import { detectCashTransaction, type TransferBannerData } from './game/transactions';
import type { GameMode, GameState, LobbyPlayerSlot, TradeOffer } from './game/types';
import { BoardSceneManager } from './three/BoardSceneManager';

type AppScreen = 'title' | 'playing';

function shouldAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

function getInitialMode(): GameMode {
  if (typeof window === 'undefined') return 'tycoon_rush';
  return new URLSearchParams(window.location.search).get('mode') === 'classic'
    ? 'classic'
    : 'tycoon_rush';
}

function createBootGameState(mode: GameMode): GameState {
  const params =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;

  if (params?.get('demoAiTrade') === '1') {
    const base = createInitialGameState(DEFAULT_LOBBY_SLOTS, Math.random, 'classic');
    return {
      ...base,
      turnNumber: 3,
      currentPlayerIndex: 1,
      phase: 'END_TURN',
      ownership: {
        16: { ownerId: 'p2', houses: 0, mortgaged: false },
        18: { ownerId: 'p2', houses: 0, mortgaged: false },
        19: { ownerId: 'p1', houses: 0, mortgaged: false },
      },
    };
  }

  const base = createInitialGameState(DEFAULT_LOBBY_SLOTS, Math.random, mode);

  if (params?.get('demoTycoon') === '1' && mode === 'tycoon_rush') {
    return {
      ...base,
      turnNumber: 6,
      festivalSpaceIndex: 37,
      festivalMultiplier: 2,
      players: base.players.map((p, idx) =>
        idx === 0
          ? { ...p, position: 37, cash: 4650 }
          : idx === 1
            ? { ...p, position: 16, cash: 3840 }
            : idx === 2
              ? { ...p, position: 24, cash: 3520 }
              : { ...p, position: 10, cash: 3710 },
      ),
      ownership: {
        5: { ownerId: 'p1', houses: 0, mortgaged: false, isLandmark: false },
        6: { ownerId: 'p1', houses: 1, mortgaged: false, isLandmark: false },
        8: { ownerId: 'p1', houses: 2, mortgaged: false, isLandmark: false },
        9: { ownerId: 'p1', houses: 2, mortgaged: false, isLandmark: false },
        15: { ownerId: 'p1', houses: 0, mortgaged: false, isLandmark: false },
        16: { ownerId: 'p2', houses: 1, mortgaged: false, isLandmark: false },
        18: { ownerId: 'p2', houses: 2, mortgaged: false, isLandmark: false },
        24: { ownerId: 'p3', houses: 3, mortgaged: false, isLandmark: false },
        37: { ownerId: 'p1', houses: 3, mortgaged: false, isLandmark: false },
        39: { ownerId: 'p1', houses: 3, mortgaged: false, isLandmark: true },
      },
    };
  }

  return base;
}

export default function App() {
  const [screen, setScreen] = useState<AppScreen>(() =>
    shouldAutostart() ? 'playing' : 'title',
  );
  const [gameMode, setGameMode] = useState<GameMode>(getInitialMode);
  const [lobbySlots, setLobbySlots] = useState<LobbyPlayerSlot[]>(DEFAULT_LOBBY_SLOTS);
  const [gameState, setGameState] = useState<GameState>(() =>
    createBootGameState(getInitialMode()),
  );

  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 2>(1);
  const [cameraMode, setCameraMode] = useState<CameraMode>('steady');
  const [muted, setMuted] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [announcerError, setAnnouncerError] = useState<string | null>(null);
  const [manageOpen, setManageOpen] = useState(false);
  const [tradeOpen, setTradeOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [inspectedSpace, setInspectedSpace] = useState<number | null>(null);
  const [rollCharge, setRollCharge] = useState<number | null>(null);
  const [isRollingDice, setIsRollingDice] = useState(false);
  const [actionToast, setActionToast] = useState<ActionToastData | null>(null);
  const [transferBanner, setTransferBanner] = useState<TransferBannerData | null>(null);
  const [cashFlashes, setCashFlashes] = useState<Record<string, PlayerCashFlash>>({});

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BoardSceneManager | null>(null);
  const animBusyRef = useRef(false);
  const screenRef = useRef<AppScreen>(screen);
  const gameStateRef = useRef<GameState>(gameState);
  const prevCashByPlayerRef = useRef<Record<string, number>>({});
  const lastToastLogIdRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const transferTimerRef = useRef<number | null>(null);
  const cashFlashTimersRef = useRef<Record<string, number>>({});
  const flashSeqRef = useRef(1);
  const speedRef = useRef<1 | 2>(speedMultiplier);
  const chargingRef = useRef(false);
  const chargeStartRef = useRef(0);
  const chargeValueRef = useRef(0);
  const chargeRafRef = useRef(0);
  const lastRattleAtRef = useRef(0);
  const lastYourTurnKeyRef = useRef<string | null>(null);
  const victoryCuedRef = useRef(false);

  screenRef.current = screen;
  gameStateRef.current = gameState;
  speedRef.current = speedMultiplier;

  // Mirror state machine to document.body.dataset.state for accessibility & testing
  useEffect(() => {
    if (screen === 'title') {
      document.body.dataset.state = 'title';
    } else if (gameState.phase === 'GAME_OVER') {
      document.body.dataset.state = 'gameover';
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [screen, gameState.phase]);

  // Mount imperative Three.js BoardSceneManager once
  useEffect(() => {
    const el = canvasMountRef.current;
    if (!el) return;

    const manager = new BoardSceneManager(
      el,
      {
        onTileClick: (spaceIndex) => {
          if (screenRef.current !== 'playing') return;
          setInspectedSpace(spaceIndex);
        },
      },
      getInitialMode(),
    );
    sceneRef.current = manager;
    manager.setLobbyMode(screenRef.current === 'title');

    return () => {
      manager.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Sync lobby preview tokens or active game tokens, properties, and festival beacon into 3D scene
  useEffect(() => {
    const manager = sceneRef.current;
    if (!manager) return;

    const activeBoardMode = screen === 'title' ? gameMode : gameState.gameMode;
    manager.setGameMode(activeBoardMode);
    manager.setLobbyMode(screen === 'title');
    if (screen === 'title') {
      const preview = createInitialGameState(lobbySlots, Math.random, gameMode);
      manager.syncPlayers(preview.players, true);
      manager.syncOwnership({}, preview.players, gameMode);
      manager.syncFestival(null, 1);
      manager.setActivePlayer(null);
    } else {
      manager.syncPlayers(gameState.players, false);
      manager.syncOwnership(gameState.ownership, gameState.players, gameState.gameMode);
      manager.syncFestival(gameState.festivalSpaceIndex, gameState.festivalMultiplier);
      const active = getCurrentPlayer(gameState);
      manager.setActivePlayer(
        active && !active.bankrupt && gameState.phase !== 'GAME_OVER' ? active.id : null,
        active?.color,
      );
    }
  }, [
    screen,
    gameMode,
    lobbySlots,
    gameState.gameMode,
    gameState.players,
    gameState.ownership,
    gameState.festivalSpaceIndex,
    gameState.festivalMultiplier,
    gameState.currentPlayerIndex,
    gameState.phase,
  ]);

  useEffect(() => {
    sceneRef.current?.setSpeedMultiplier(speedMultiplier);
  }, [speedMultiplier]);

  useEffect(() => {
    sceneRef.current?.setCameraMode(cameraMode);
    document.body.dataset.cameraMode = cameraMode;
  }, [cameraMode]);

  useEffect(() => {
    soundEngine.setMuted(muted);
    announcerEngine.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    announcerEngine.setVoiceEnabled(voiceEnabled);
  }, [voiceEnabled]);

  useEffect(() => {
    const unsubscribe = announcerEngine.onErrorChange(setAnnouncerError);
    if (shouldAutostart()) {
      void announcerEngine.prewarmCues(PREWARM_CUE_ORDER.slice(0, 6));
    }
    return unsubscribe;
  }, []);

  // Show clean top-center floating action toast whenever a new gameplay event occurs
  useEffect(() => {
    if (screen !== 'playing') {
      lastToastLogIdRef.current = null;
      setActionToast(null);
      return;
    }

    const latest = gameState.logs[0];
    if (!latest) return;

    // Seed initial match log without showing a toast on first frame
    if (lastToastLogIdRef.current === null) {
      lastToastLogIdRef.current = latest.id;
      return;
    }

    if (latest.id === lastToastLogIdRef.current) return;
    lastToastLogIdRef.current = latest.id;

    if (latest.text.startsWith('Match begun') || latest.text.startsWith('Tycoon Rush begun')) return;

    const matchedPlayer = gameState.players.find((p) => latest.text.startsWith(p.name));
    setActionToast({
      id: latest.id,
      text: latest.text,
      accentColor: matchedPlayer?.color ?? '#e5bd67',
    });

    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(
      () => {
        setActionToast((curr) => (curr?.id === latest.id ? null : curr));
      },
      speedMultiplier === 2 ? 2100 : 3400,
    );
  }, [screen, gameState.logs, gameState.players, speedMultiplier]);

  // Track every cash change: HUD card flashes + delta badges, 3D token popups,
  // two-part player-to-player transfer banners, and distinct Web Audio SFX.
  useEffect(() => {
    if (screen !== 'playing') {
      prevCashByPlayerRef.current = {};
      setCashFlashes({});
      setTransferBanner(null);
      return;
    }

    const prevMap = prevCashByPlayerRef.current;
    if (Object.keys(prevMap).length === 0) {
      const seeded: Record<string, number> = {};
      for (const p of gameState.players) {
        seeded[p.id] = p.cash;
      }
      prevCashByPlayerRef.current = seeded;
      return;
    }

    const eventId = flashSeqRef.current++;
    const latestLogText = gameState.logs[0]?.text;
    const analysis = detectCashTransaction(prevMap, gameState.players, eventId, latestLogText);

    // Sync cached balances before firing side effects
    for (const p of gameState.players) {
      prevMap[p.id] = p.cash;
    }

    if (analysis.deltas.length === 0) return;

    // 1. Spawn enlarged, bright 3D popups above tokens + trigger HUD card glow & delta badge (~2.1s)
    const nextFlashes: Record<string, PlayerCashFlash> = {};
    for (const { playerId, delta } of analysis.deltas) {
      sceneRef.current?.spawnCashPopup(playerId, delta);
      const flashId = flashSeqRef.current++;
      nextFlashes[playerId] = { id: flashId, delta };

      const prevTimer = cashFlashTimersRef.current[playerId];
      if (typeof prevTimer === 'number') {
        window.clearTimeout(prevTimer);
      }
      cashFlashTimersRef.current[playerId] = window.setTimeout(() => {
        setCashFlashes((curr) => {
          if (curr[playerId]?.id !== flashId) return curr;
          const copy = { ...curr };
          delete copy[playerId];
          return copy;
        });
      }, 2300);
    }
    setCashFlashes((curr) => ({ ...curr, ...nextFlashes }));

    // 2. Display two-part transaction banner for direct player-to-player payments
    if (analysis.transfer) {
      const banner = analysis.transfer;
      setTransferBanner(banner);
      if (transferTimerRef.current !== null) {
        window.clearTimeout(transferTimerRef.current);
      }
      transferTimerRef.current = window.setTimeout(
        () => {
          setTransferBanner((curr) => (curr?.id === banner.id ? null : curr));
        },
        speedRef.current === 2 ? 2600 : 4000,
      );
    }

    // 3. Play distinct Web Audio SFX (unless a dedicated Tycoon Rush signature SFX already fired for this event)
    const lowerLog = (latestLogText ?? '').toLowerCase();
    const hasDedicatedTycoonSfx =
      lowerLog.includes('landmark') ||
      lowerLog.includes('hostile takeover') ||
      lowerLog.includes('bought out') ||
      lowerLog.includes('festival') ||
      lowerLog.includes('angel card') ||
      lowerLog.includes('double-or-nothing');

    if (!hasDedicatedTycoonSfx && gameState.phase !== 'GAME_OVER') {
      if (analysis.sfxKind === 'purchase') {
        soundEngine.playPropertyPurchase();
      } else if (analysis.sfxKind === 'gain') {
        soundEngine.playCashGain();
      } else if (analysis.sfxKind === 'loss') {
        soundEngine.playCashLoss();
      }
    }

    // 4. Trigger announcer voice cues for rent & GO salary (suppressed on match victory)
    if (gameState.phase !== 'GAME_OVER') {
      if (analysis.transfer && latestLogText?.toLowerCase().includes('rent')) {
        if (analysis.transfer.to.isHuman) {
          void announcerEngine.playCue('rent_gain');
        } else if (analysis.transfer.from.isHuman) {
          void announcerEngine.playCue('rent_pay');
        }
      } else if (analysis.sfxKind === 'gain' && latestLogText?.includes('passed GO')) {
        void announcerEngine.playCue(getPassGoCueId(gameState.gameMode));
      }
    }
  }, [screen, gameState.phase, gameState.gameMode, gameState.players, gameState.logs]);

  // Trigger "Your Turn" announcer cue when a human player's roll phase opens
  useEffect(() => {
    if (screen !== 'playing' || gameState.phase === 'GAME_OVER') {
      lastYourTurnKeyRef.current = null;
      return;
    }
    const active = getCurrentPlayer(gameState);
    if (
      !active ||
      active.isAI ||
      active.bankrupt ||
      gameState.phase !== 'ROLL' ||
      gameState.pendingPrompt !== null ||
      isRollingDice
    ) {
      return;
    }
    const turnKey = `${gameState.turnNumber}-${active.id}-${gameState.consecutiveDoubles}`;
    if (lastYourTurnKeyRef.current === turnKey) return;
    lastYourTurnKeyRef.current = turnKey;
    void announcerEngine.playCue('your_turn');
  }, [screen, gameState, isRollingDice]);

  // Trigger Victory or Defeat fanfare and Puck narration once when game ends (both Classic & Tycoon Rush)
  useEffect(() => {
    if (screen !== 'playing' || gameState.phase !== 'GAME_OVER') {
      victoryCuedRef.current = false;
      return;
    }
    if (!victoryCuedRef.current) {
      victoryCuedRef.current = true;
      const outcome = resolveMatchAudioOutcome(
        gameStateRef.current.players,
        gameState.winnerId,
      );
      if (outcome === 'defeat') {
        soundEngine.playDefeatFanfare(gameState.gameMode);
      } else {
        soundEngine.playVictoryFanfare(gameState.gameMode);
      }
      const delayMs = outcome === 'defeat' ? 340 : 320;
      const timer = window.setTimeout(() => {
        void announcerEngine.playCue(outcome, { force: true });
      }, delayMs);
      return () => window.clearTimeout(timer);
    }
  }, [screen, gameState.phase, gameState.gameMode, gameState.winnerId]);

  // Start Game handler
  const handleStartGame = useCallback(() => {
    const activeCount = lobbySlots.filter((s) => s.mode !== 'off').length;
    if (activeCount < 2) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    animBusyRef.current = false;
    lastYourTurnKeyRef.current = null;
    victoryCuedRef.current = false;
    const fresh = createInitialGameState(lobbySlots, Math.random, gameMode);
    prevCashByPlayerRef.current = Object.fromEntries(fresh.players.map((p) => [p.id, p.cash]));
    setCashFlashes({});
    setTransferBanner(null);
    setGameState(fresh);
    setManageOpen(false);
    setTradeOpen(false);
    setLeaderboardOpen(false);
    setRulesOpen(false);
    setInspectedSpace(null);
    setScreen('playing');
    document.body.dataset.state = 'playing';
    soundEngine.playCashGain();
    void announcerEngine.playCue('match_start', { force: true });
    // Prewarm bundled static local WAVs (zero external API calls)
    void announcerEngine.prewarmCues([
      'your_turn',
      'double',
      'buy_prompt',
      'sold',
      gameMode === 'tycoon_rush' ? 'pass_go_tycoon' : 'pass_go',
      'build_house',
      'build_hotel',
      'rent_gain',
      'rent_pay',
      'victory',
    ]);
  }, [lobbySlots, gameMode]);

  // Trigger a dice roll + realistic hand-thrown 3D dice physics + parabolic token hop
  const triggerRoll = useCallback((power = 0.55) => {
    if (animBusyRef.current) return;
    const current = gameStateRef.current;
    if (current.phase !== 'ROLL') return;

    const activePlayer = getCurrentPlayer(current);
    const dice = rollDiceValues(Math.random, {
      gameMode: current.gameMode,
      power,
      parity: current.armedParityBoost,
    });
    animBusyRef.current = true;
    setIsRollingDice(true);
    soundEngine.playDiceRattle(Math.max(0.35, power));

    const finishRoll = () => {
      setIsRollingDice(false);
      const topFaces = sceneRef.current?.getDieTopFaceValues();
      if (topFaces) {
        document.body.dataset.lastDiceRoll = `${dice.d1},${dice.d2}`;
        document.body.dataset.lastDiceTop = `${topFaces.d1},${topFaces.d2}`;
      }

      const wasInJail = activePlayer.inJail;
      const outcome = applyDiceRoll(gameStateRef.current, dice);
      setGameState(outcome.state);

      if (outcome.sentToJail) {
        soundEngine.playJailClang();
        void announcerEngine.playCue(dice.isDoubles ? 'triple_double_jail' : 'jail', {
          force: true,
        });
        sceneRef.current?.syncPlayers(outcome.state.players, true);
        sceneRef.current?.pulseLandingTile(10, activePlayer.color);
        sceneRef.current?.focusOnSpace(10, true, !activePlayer.isAI);
        animBusyRef.current = false;
        return;
      }

      if (wasInJail && !outcome.state.players[outcome.state.currentPlayerIndex]?.inJail) {
        void announcerEngine.playCue('jail_free');
      } else if (dice.isDoubles) {
        void announcerEngine.playCue('double');
      } else if (outcome.passedGo) {
        void announcerEngine.playCue(getPassGoCueId(outcome.state.gameMode));
      }

      if (outcome.shouldAnimateMove && sceneRef.current) {
        // Brief readable beat after dice settle so players can see what was rolled before hopping
        const diceReadPauseMs = activePlayer.isAI
          ? Math.round(950 / speedRef.current)
          : Math.round(320 / speedRef.current);

        window.setTimeout(() => {
          if (!sceneRef.current) {
            animBusyRef.current = false;
            return;
          }
          sceneRef.current.animateTokenPath(
            activePlayer.id,
            outcome.fromPosition,
            outcome.toPosition,
            (step) => soundEngine.playTokenTap(step),
            () => {
              sceneRef.current?.pulseLandingTile(outcome.toPosition, activePlayer.color);
              const prevSnapshot = gameStateRef.current;
              const resolved = resolveLandedSpace(prevSnapshot);
              if (resolved.pendingPrompt?.type === 'CARD') {
                soundEngine.playCardWhoosh();
                void announcerEngine.playCue(
                  resolved.pendingPrompt.drawn.card.deck === 'chance'
                    ? 'chance'
                    : 'community_chest',
                );
              } else if (
                (resolved.pendingPrompt?.type === 'BUY_OR_AUCTION' ||
                  (resolved.pendingPrompt?.type === 'TYCOON_BUILD' &&
                    !resolved.pendingPrompt.isUpgrade)) &&
                !activePlayer.isAI
              ) {
                void announcerEngine.playCue('buy_prompt');
              } else if (resolved.pendingPrompt?.type === 'WORLD_TRAVEL') {
                void announcerEngine.playCue('world_travel');
              } else if (
                resolved.players[resolved.currentPlayerIndex]?.inJail &&
                !prevSnapshot.players[prevSnapshot.currentPlayerIndex]?.inJail
              ) {
                soundEngine.playJailClang();
                void announcerEngine.playCue('jail');
              }
              setGameState(resolved);
              animBusyRef.current = false;
            },
            !activePlayer.isAI,
          );
        }, diceReadPauseMs);
      } else {
        animBusyRef.current = false;
      }
    };

    if (sceneRef.current) {
      sceneRef.current.animateDiceRoll(dice.d1, dice.d2, finishRoll, {
        power,
        launchSpace: activePlayer.position,
        isHuman: !activePlayer.isAI,
        onBounce: (strength) => soundEngine.playDiceBounce(strength),
      });
    } else {
      finishRoll();
    }
  }, []);

  const cancelRollCharge = useCallback(() => {
    if (!chargingRef.current) return;
    cancelAnimationFrame(chargeRafRef.current);
    chargingRef.current = false;
    chargeValueRef.current = 0;
    setRollCharge(null);
    sceneRef.current?.setDiceCharge(null);
  }, []);

  const startRollCharge = useCallback(() => {
    if (animBusyRef.current || chargingRef.current) return;
    if (screenRef.current !== 'playing') return;
    const current = gameStateRef.current;
    if (current.phase !== 'ROLL' || current.pendingPrompt !== null) return;
    const active = getCurrentPlayer(current);
    if (!active || active.isAI || active.bankrupt) return;

    chargingRef.current = true;
    chargeStartRef.current = performance.now();
    chargeValueRef.current = 0.06;
    lastRattleAtRef.current = 0;
    setRollCharge(0.06);
    sceneRef.current?.setDiceCharge(0.06, active.position);

    const step = (now: number) => {
      if (!chargingRef.current) return;
      const elapsedSec = (now - chargeStartRef.current) / 1000;
      const raw = elapsedSec / 1.1;
      const charge = raw <= 1 ? 0.06 + raw * 0.94 : 0.96 + Math.sin((elapsedSec - 1.1) * 14) * 0.04;
      const clamped = Math.max(0.06, Math.min(1, charge));

      chargeValueRef.current = clamped;
      setRollCharge(clamped);
      const curPlayer = getCurrentPlayer(gameStateRef.current);
      sceneRef.current?.setDiceCharge(clamped, curPlayer?.position);

      const rattleCadenceMs = 175 - clamped * 110;
      if (now - lastRattleAtRef.current >= rattleCadenceMs) {
        lastRattleAtRef.current = now;
        soundEngine.playDiceRattle(clamped);
      }

      chargeRafRef.current = requestAnimationFrame(step);
    };

    chargeRafRef.current = requestAnimationFrame(step);
  }, []);

  const releaseRollCharge = useCallback(() => {
    if (!chargingRef.current) return;
    cancelAnimationFrame(chargeRafRef.current);
    chargingRef.current = false;
    const heldMs = performance.now() - chargeStartRef.current;
    const power = heldMs < 150 ? 0.28 : Math.max(0.28, chargeValueRef.current);
    chargeValueRef.current = 0;
    setRollCharge(null);
    triggerRoll(power);
  }, [triggerRoll]);

  useEffect(() => {
    const onWindowBlur = () => cancelRollCharge();
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('blur', onWindowBlur);
      cancelRollCharge();
    };
  }, [cancelRollCharge]);

  // Confirm drawn Chance/Community Chest card (handles card-triggered token hopping!)
  const handleConfirmCard = useCallback(() => {
    if (animBusyRef.current) return;
    const prev = gameStateRef.current;
    if (prev.pendingPrompt?.type !== 'CARD') return;

    const playerId = prev.pendingPrompt.drawn.playerId;
    const actingPlayer = getPlayerById(prev, playerId);
    const outcome = applyDrawnCard(prev);
    setGameState(outcome.state);

    const isHumanActor = actingPlayer ? !actingPlayer.isAI : false;

    if (outcome.sentToJail) {
      soundEngine.playJailClang();
      void announcerEngine.playCue('jail', { force: true });
      sceneRef.current?.syncPlayers(outcome.state.players, true);
      sceneRef.current?.pulseLandingTile(10, actingPlayer?.color);
      sceneRef.current?.focusOnSpace(10, true, isHumanActor);
      return;
    }

    if (outcome.moved && sceneRef.current) {
      animBusyRef.current = true;
      sceneRef.current.animateTokenPath(
        playerId,
        outcome.fromPosition,
        outcome.toPosition,
        (step) => soundEngine.playTokenTap(step),
        () => {
          sceneRef.current?.pulseLandingTile(outcome.toPosition, actingPlayer?.color);
          const resolved = resolveLandedSpace(gameStateRef.current);
          if (
            (resolved.pendingPrompt?.type === 'BUY_OR_AUCTION' ||
              (resolved.pendingPrompt?.type === 'TYCOON_BUILD' &&
                !resolved.pendingPrompt.isUpgrade)) &&
            isHumanActor
          ) {
            void announcerEngine.playCue('buy_prompt');
          } else if (resolved.pendingPrompt?.type === 'WORLD_TRAVEL') {
            void announcerEngine.playCue('world_travel');
          }
          setGameState(resolved);
          animBusyRef.current = false;
        },
        isHumanActor,
      );
    }
  }, []);

  // World Travel Charter flight handler (Tycoon Rush)
  const handleWorldTravel = useCallback((targetSpaceIndex: number) => {
    if (animBusyRef.current) return;
    const prev = gameStateRef.current;
    if (prev.pendingPrompt?.type !== 'WORLD_TRAVEL') return;

    const actingPlayer = getCurrentPlayer(prev);
    const outcome = executeWorldTravel(prev, targetSpaceIndex);
    if (!outcome.moved) return;

    const isHumanActor = !actingPlayer.isAI;
    setGameState(outcome.state);
    soundEngine.playWorldTravelWhoosh();
    if (outcome.passedGo) {
      void announcerEngine.playCue(getPassGoCueId(outcome.state.gameMode));
    }

    if (sceneRef.current) {
      animBusyRef.current = true;
      sceneRef.current.animateTokenPath(
        actingPlayer.id,
        outcome.fromPosition,
        outcome.toPosition,
        (step) => soundEngine.playTokenTap(step),
        () => {
          sceneRef.current?.pulseLandingTile(outcome.toPosition, actingPlayer.color);
          const resolved = resolveLandedSpace(gameStateRef.current);
          if (
            (resolved.pendingPrompt?.type === 'BUY_OR_AUCTION' ||
              (resolved.pendingPrompt?.type === 'TYCOON_BUILD' &&
                !resolved.pendingPrompt.isUpgrade)) &&
            isHumanActor
          ) {
            void announcerEngine.playCue('buy_prompt');
          }
          setGameState(resolved);
          animBusyRef.current = false;
        },
        isHumanActor,
      );
    } else {
      const resolved = resolveLandedSpace(outcome.state);
      setGameState(resolved);
    }
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if (screenRef.current === 'title') {
        if (!inInput && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          handleStartGame();
        }
        return;
      }

      if (e.key === 'Escape') {
        setInspectedSpace(null);
        setLeaderboardOpen(false);
        setRulesOpen(false);
        setManageOpen(false);
        setTradeOpen(false);
        return;
      }

      if (inInput) return;

      if (e.key === 'o' || e.key === 'O') {
        sceneRef.current?.resetOverviewCamera();
      } else if (e.key === 'l' || e.key === 'L') {
        setLeaderboardOpen((prev) => !prev);
      } else if (e.key === 'm' || e.key === 'M') {
        setMuted((prev) => {
          soundEngine.setMuted(!prev);
          return !prev;
        });
      } else if (
        e.key === ' ' &&
        !manageOpen &&
        !tradeOpen &&
        !leaderboardOpen &&
        !rulesOpen &&
        inspectedSpace === null &&
        !gameStateRef.current.pendingPrompt
      ) {
        const cur = getCurrentPlayer(gameStateRef.current);
        if (!cur.isAI && gameStateRef.current.phase === 'ROLL') {
          e.preventDefault();
          if (!e.repeat) {
            startRollCharge();
          }
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ' && chargingRef.current) {
        e.preventDefault();
        releaseRollCharge();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    handleStartGame,
    startRollCharge,
    releaseRollCharge,
    manageOpen,
    tradeOpen,
    leaderboardOpen,
    rulesOpen,
    inspectedSpace,
  ]);

  // Smart AI Automated Turn & Auction Scheduler
  useEffect(() => {
    if (screen !== 'playing' || gameState.phase === 'GAME_OVER') return;
    if (animBusyRef.current) return;

    const delay = (ms: number) => Math.max(260, Math.round(ms / speedMultiplier));
    const aiCardReadDurationMs = Math.max(1200, Math.round(2400 / speedMultiplier));
    const current = getCurrentPlayer(gameState);

    // 1. AI Auction turn (can happen during ANY player's turn!)
    if (gameState.pendingPrompt?.type === 'AUCTION') {
      const auction = gameState.pendingPrompt.auction;
      const bidder = getPlayerById(gameState, auction.currentTurnBidderId);
      if (bidder?.isAI) {
        const timer = window.setTimeout(() => {
          const prev = gameStateRef.current;
          const bid = decideAiAuctionBid(prev, bidder.id, auction);
          if (bid !== null) {
            setGameState(placeAuctionBid(prev, bidder.id, bid));
          } else {
            const next = passAuctionTurn(prev, bidder.id);
            if (next.pendingPrompt === null && next.phase !== 'GAME_OVER') {
              soundEngine.playGavel();
              if (Object.keys(next.ownership).length > Object.keys(prev.ownership).length) {
                void announcerEngine.playCue('sold');
              }
            }
            setGameState(next);
          }
        }, delay(880));
        return () => clearTimeout(timer);
      }
      return;
    }

    // Remaining actions only auto-run if current turn belongs to an AI
    if (!current || !current.isAI || current.bankrupt) return;

    if (gameState.phase === 'ROLL') {
      const timer = window.setTimeout(() => {
        if (current.inJail) {
          const choice = decideAiJailAction(gameStateRef.current, current.id);
          if (choice === 'use_card') {
            void announcerEngine.playCue('jail_free');
            setGameState((prev) => useGetOutOfJailCard(prev, current.id));
            return;
          }
          if (choice === 'pay_fine') {
            void announcerEngine.playCue('jail_free');
            setGameState((prev) => payJailFine(prev, current.id));
            return;
          }
        }
        triggerRoll(0.45 + Math.random() * 0.42);
      }, delay(1150));
      return () => clearTimeout(timer);
    }

    if (gameState.pendingPrompt?.type === 'BUY_OR_AUCTION') {
      const { spaceIndex, playerId } = gameState.pendingPrompt;
      const timer = window.setTimeout(() => {
        const shouldBuy = decideAiPropertyPurchase(gameStateRef.current, playerId, spaceIndex);
        if (shouldBuy) {
          const next = buyPromptProperty(gameStateRef.current);
          if (next.phase !== 'GAME_OVER') {
            void announcerEngine.playCue('sold');
          }
          setGameState(next);
        } else {
          soundEngine.playGavel();
          setGameState((prev) => startAuctionFromPrompt(prev));
        }
      }, delay(1250));
      return () => clearTimeout(timer);
    }

    if (gameState.pendingPrompt?.type === 'TYCOON_BUILD') {
      const { spaceIndex, playerId, isUpgrade } = gameState.pendingPrompt;
      const timer = window.setTimeout(() => {
        const prev = gameStateRef.current;
        const decision = decideAiTycoonBuild(prev, playerId, spaceIndex, isUpgrade);
        if (decision.action === 'build') {
          const next = confirmTycoonBuild(prev, decision.targetTier, decision.buildLandmark);
          if (next.phase !== 'GAME_OVER') {
            if (decision.buildLandmark) {
              soundEngine.playLandmarkCrown();
              void announcerEngine.playCue('build_landmark');
            } else if (decision.targetTier > 0) {
              soundEngine.playBuildThud();
              void announcerEngine.playCue(decision.targetTier >= 3 ? 'build_hotel' : 'build_house');
            } else {
              soundEngine.playPropertyPurchase();
              void announcerEngine.playCue('sold');
            }
          }
          setGameState(next);
        } else {
          setGameState(skipTycoonBuild(prev));
        }
      }, delay(1100));
      return () => clearTimeout(timer);
    }

    if (gameState.pendingPrompt?.type === 'ANGEL_DEFENSE') {
      const { debtorId, rentAmount } = gameState.pendingPrompt;
      const timer = window.setTimeout(() => {
        const prev = gameStateRef.current;
        const useAngel = decideAiAngelDefense(prev, debtorId, rentAmount);
        if (useAngel) {
          soundEngine.playAngelChime();
          void announcerEngine.playCue('angel_shield');
        }
        setGameState(resolveAngelDefense(prev, useAngel));
      }, delay(950));
      return () => clearTimeout(timer);
    }

    if (gameState.pendingPrompt?.type === 'TAKEOVER') {
      const { spaceIndex, playerId, cost, landmarkUpgradeCost } = gameState.pendingPrompt;
      const timer = window.setTimeout(() => {
        const prev = gameStateRef.current;
        const decision = decideAiTakeover(
          prev,
          playerId,
          spaceIndex,
          cost,
          landmarkUpgradeCost !== null,
        );
        if (decision.buy) {
          const next = executeTycoonTakeover(prev, decision.alsoBuildLandmark);
          if (next.phase !== 'GAME_OVER') {
            if (decision.alsoBuildLandmark) {
              soundEngine.playLandmarkCrown();
            } else {
              soundEngine.playTakeoverImpact();
            }
            void announcerEngine.playCue(
              decision.alsoBuildLandmark ? 'build_landmark' : 'takeover',
            );
          }
          setGameState(next);
        } else {
          setGameState(skipTycoonTakeover(prev));
        }
      }, delay(1050));
      return () => clearTimeout(timer);
    }

    if (gameState.pendingPrompt?.type === 'WORLD_TRAVEL') {
      const { playerId } = gameState.pendingPrompt;
      const timer = window.setTimeout(() => {
        const dest = decideAiWorldTravelTarget(gameStateRef.current, playerId);
        handleWorldTravel(dest);
      }, delay(1050));
      return () => clearTimeout(timer);
    }

    if (gameState.pendingPrompt?.type === 'FESTIVAL_PICK') {
      const { playerId } = gameState.pendingPrompt;
      const timer = window.setTimeout(() => {
        const prev = gameStateRef.current;
        const pick = decideAiFestivalSpace(prev, playerId);
        if (pick !== null) {
          soundEngine.playFestivalFanfare();
          void announcerEngine.playCue('festival');
          setGameState(hostFestivalOnSpace(prev, pick));
        } else {
          setGameState(skipFestivalPick(prev));
        }
      }, delay(1000));
      return () => clearTimeout(timer);
    }

    if (gameState.pendingPrompt?.type === 'MINI_GAME') {
      const mg = gameState.pendingPrompt.miniGame;
      const timer = window.setTimeout(() => {
        const prev = gameStateRef.current;
        const decision = decideAiMiniGameAction(prev, mg);
        if (decision.action === 'flip') {
          soundEngine.playCoinFlip();
          const next = playMiniGameFlip(prev, decision.choice);
          if (next.pendingPrompt?.type === 'MINI_GAME') {
            soundEngine.playCoinOutcome(next.pendingPrompt.miniGame.status === 'won_round');
          }
          setGameState(next);
        } else {
          setGameState(cashOutMiniGame(prev));
        }
      }, delay(950));
      return () => clearTimeout(timer);
    }

    if (gameState.pendingPrompt?.type === 'CARD') {
      const timer = window.setTimeout(() => {
        handleConfirmCard();
      }, aiCardReadDurationMs);
      return () => clearTimeout(timer);
    }

    if (gameState.pendingPrompt?.type === 'DEBT') {
      const { debtorId, creditorId, amount } = gameState.pendingPrompt.debt;
      const timer = window.setTimeout(() => {
        const prev = gameStateRef.current;
        const liquidated = runAiDebtLiquidation(prev, debtorId, amount);
        const debtor = getPlayerById(liquidated, debtorId);
        if (debtor && debtor.cash >= amount) {
          setGameState(settlePendingDebt(liquidated));
          return;
        }
        const afterBankrupt = declareBankruptcy(liquidated, debtorId, creditorId);
        if (afterBankrupt.phase !== 'GAME_OVER') {
          soundEngine.playBankruptStinger();
          void announcerEngine.playCue('bankrupt', { force: true });
        }
        setGameState(afterBankrupt);
      }, delay(1250));
      return () => clearTimeout(timer);
    }

    if (gameState.phase === 'END_TURN') {
      const timer = window.setTimeout(() => {
        const prev = gameStateRef.current;
        const managed = runAiPortfolioManagement(prev, current.id);
        if (managed !== prev) {
          soundEngine.playBuildThud();
          const hotelThreshold = prev.gameMode === 'tycoon_rush' ? 3 : 5;
          const builtHotel = Object.entries(managed.ownership).some(
            ([k, v]) =>
              v.houses >= hotelThreshold &&
              (prev.ownership[Number(k)]?.houses ?? 0) < hotelThreshold,
          );
          void announcerEngine.playCue(builtHotel ? 'build_hotel' : 'build_house');
        }
        const afterTrade = attemptAiTradeOnEndTurn(managed, current.id);
        if (afterTrade.phase === 'GAME_OVER') {
          setGameState(afterTrade);
          return;
        }
        if (afterTrade.pendingPrompt?.type === 'TRADE_RESPONSE') {
          setGameState(afterTrade);
          return;
        }
        if (afterTrade.ownership !== managed.ownership) {
          soundEngine.playPropertyPurchase();
        }
        setGameState(endTurn(afterTrade));
      }, delay(1250));
      return () => clearTimeout(timer);
    }
  }, [screen, gameState, speedMultiplier, triggerRoll, handleConfirmCard, handleWorldTravel]);

  const currentPlayer = getCurrentPlayer(gameState);
  const humanModalVisible =
    screen === 'playing' &&
    gameState.pendingPrompt !== null &&
    (gameState.pendingPrompt.type === 'AUCTION' ||
      gameState.pendingPrompt.type === 'CARD' ||
      gameState.pendingPrompt.type === 'TRADE_RESPONSE' ||
      !currentPlayer.isAI);

  const handleSubmitTrade = (offer: TradeOffer): { accepted: boolean; message: string } => {
    const res = submitTradeOffer(gameStateRef.current, offer);
    if (!res.accepted) {
      return { accepted: false, message: res.message };
    }
    setGameState(res.nextState);
    if (res.nextState.phase !== 'GAME_OVER') {
      if (offer.offerProperties.length > 0 || offer.requestProperties.length > 0) {
        soundEngine.playPropertyPurchase();
      }
      if (offer.requestProperties.length > 0) {
        void announcerEngine.playCue('sold');
      }
    }
    return { accepted: true, message: res.message };
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#140e0a]">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        data-testid="board-canvas-container"
        className="fixed inset-0 w-full h-full touch-none"
      />

      {/* Subtle radial studio vignette framing the illuminated dark-walnut tabletop */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at 50% 48%, transparent 52%, rgba(9, 5, 3, 0.62) 100%)',
        }}
      />

      {/* Lobby Screen Overlay */}
      {screen === 'title' && (
        <LobbyOverlay
          gameMode={gameMode}
          onChangeGameMode={setGameMode}
          slots={lobbySlots}
          onChangeSlots={setLobbySlots}
          onStartGame={handleStartGame}
        />
      )}

      {/* Active Gameplay HUD */}
      {screen === 'playing' && (
        <GameHud
          state={gameState}
          speedMultiplier={speedMultiplier}
          cameraMode={cameraMode}
          muted={muted}
          voiceEnabled={voiceEnabled}
          announcerError={announcerError}
          rollCharge={rollCharge}
          actionToast={actionToast}
          transferBanner={transferBanner}
          cashFlashes={cashFlashes}
          showYourTurnBanner={
            !currentPlayer.isAI &&
            gameState.phase === 'ROLL' &&
            !isRollingDice &&
            rollCharge === null &&
            actionToast === null &&
            transferBanner === null &&
            gameState.pendingPrompt === null &&
            !manageOpen &&
            !tradeOpen &&
            !leaderboardOpen &&
            !rulesOpen &&
            inspectedSpace === null
          }
          onRollChargeStart={startRollCharge}
          onRollChargeRelease={releaseRollCharge}
          onRollChargeCancel={cancelRollCharge}
          onQuickRoll={() => triggerRoll(0.28)}
          onPayJailFine={() => {
            void announcerEngine.playCue('jail_free');
            setGameState((prev) => payJailFine(prev, currentPlayer.id));
          }}
          onUseJailCard={() => {
            soundEngine.playCardWhoosh();
            void announcerEngine.playCue('jail_free');
            setGameState((prev) => useGetOutOfJailCard(prev, currentPlayer.id));
          }}
          onEndTurn={() => setGameState((prev) => endTurn(prev))}
          onOpenManage={() => setManageOpen(true)}
          onOpenTrade={() => setTradeOpen(true)}
          onOverviewCamera={() => sceneRef.current?.resetOverviewCamera()}
          onToggleCameraMode={() =>
            setCameraMode((prev) => (prev === 'steady' ? 'follow' : 'steady'))
          }
          onToggleSpeed={() => setSpeedMultiplier((v) => (v === 1 ? 2 : 1))}
          onToggleMute={() => setMuted((prev) => !prev)}
          onToggleVoice={() => setVoiceEnabled((prev) => !prev)}
          onDismissAnnouncerError={() => setAnnouncerError(null)}
          onOpenLeaderboard={() => setLeaderboardOpen(true)}
          onOpenRules={() => setRulesOpen(true)}
          onInspectPlayerSpace={(spaceIndex) => setInspectedSpace(spaceIndex)}
          onToggleParityBoost={(parity) => {
            const next = setArmedParityBoost(gameStateRef.current, parity);
            soundEngine.playParityToggle(next.armedParityBoost);
            setGameState(next);
          }}
        />
      )}

      {/* Turn Prompt Modals */}
      {humanModalVisible && gameState.pendingPrompt?.type === 'BUY_OR_AUCTION' && (
        <BuyOrAuctionModal
          state={gameState}
          spaceIndex={gameState.pendingPrompt.spaceIndex}
          playerId={gameState.pendingPrompt.playerId}
          onBuy={() => {
            const next = buyPromptProperty(gameStateRef.current);
            if (next.phase !== 'GAME_OVER') {
              void announcerEngine.playCue('sold');
            }
            setGameState(next);
          }}
          onAuction={() => {
            soundEngine.playGavel();
            setGameState((prev) => startAuctionFromPrompt(prev));
          }}
        />
      )}

      {humanModalVisible && gameState.pendingPrompt?.type === 'AUCTION' && (
        <AuctionModal
          state={gameState}
          auction={gameState.pendingPrompt.auction}
          onBid={(bidderId, amount) => {
            const prev = gameStateRef.current;
            const next = placeAuctionBid(prev, bidderId, amount);
            if (next.pendingPrompt === null && next.phase !== 'GAME_OVER') {
              soundEngine.playGavel();
              if (Object.keys(next.ownership).length > Object.keys(prev.ownership).length) {
                void announcerEngine.playCue('sold');
              }
            }
            setGameState(next);
          }}
          onPass={(bidderId) => {
            const prev = gameStateRef.current;
            const next = passAuctionTurn(prev, bidderId);
            if (next.pendingPrompt === null && next.phase !== 'GAME_OVER') {
              soundEngine.playGavel();
              if (Object.keys(next.ownership).length > Object.keys(prev.ownership).length) {
                void announcerEngine.playCue('sold');
              }
            }
            setGameState(next);
          }}
        />
      )}

      {humanModalVisible && gameState.pendingPrompt?.type === 'CARD' && (
        <DeckCardModal
          state={gameState}
          drawn={gameState.pendingPrompt.drawn}
          autoConfirmDurationMs={
            getPlayerById(gameState, gameState.pendingPrompt.drawn.playerId)?.isAI
              ? Math.max(1200, Math.round(2400 / speedMultiplier))
              : undefined
          }
          onConfirm={handleConfirmCard}
        />
      )}

      {humanModalVisible && gameState.pendingPrompt?.type === 'DEBT' && !manageOpen && (
        <DebtPromptModal
          state={gameState}
          debt={gameState.pendingPrompt.debt}
          onPayDebt={() => {
            setGameState((prev) => settlePendingDebt(prev));
          }}
          onOpenManage={() => setManageOpen(true)}
          onTakeBankLoan={() => {
            const debtorId =
              gameStateRef.current.pendingPrompt?.type === 'DEBT'
                ? gameStateRef.current.pendingPrompt.debt.debtorId
                : currentPlayer.id;
            soundEngine.playCashGain();
            setGameState((prev) => takeTycoonBankLoan(prev, debtorId));
          }}
          onDeclareBankruptcy={() => {
            const prev = gameStateRef.current;
            const prompt = prev.pendingPrompt;
            const { debtorId, creditorId } =
              prompt?.type === 'DEBT'
                ? prompt.debt
                : { debtorId: currentPlayer.id, creditorId: null };
            const next = declareBankruptcy(prev, debtorId, creditorId);
            if (next.phase !== 'GAME_OVER') {
              soundEngine.playBankruptStinger();
              void announcerEngine.playCue('bankrupt', { force: true });
            }
            setGameState(next);
          }}
        />
      )}

      {/* Tycoon Rush Turn Prompt Modals */}
      {humanModalVisible && gameState.pendingPrompt?.type === 'TYCOON_BUILD' && (
        <TycoonBuildModal
          state={gameState}
          spaceIndex={gameState.pendingPrompt.spaceIndex}
          playerId={gameState.pendingPrompt.playerId}
          isUpgrade={gameState.pendingPrompt.isUpgrade}
          onConfirm={(targetTier, buildLandmark) => {
            const next = confirmTycoonBuild(gameStateRef.current, targetTier, buildLandmark);
            if (next.phase !== 'GAME_OVER') {
              if (buildLandmark) {
                soundEngine.playLandmarkCrown();
                void announcerEngine.playCue('build_landmark');
              } else if (targetTier > 0) {
                soundEngine.playBuildThud();
                void announcerEngine.playCue(targetTier >= 3 ? 'build_hotel' : 'build_house');
              } else {
                soundEngine.playPropertyPurchase();
                void announcerEngine.playCue('sold');
              }
            }
            setGameState(next);
          }}
          onSkip={() => setGameState((prev) => skipTycoonBuild(prev))}
        />
      )}

      {humanModalVisible && gameState.pendingPrompt?.type === 'ANGEL_DEFENSE' && (
        <AngelDefenseModal
          state={gameState}
          spaceIndex={gameState.pendingPrompt.spaceIndex}
          playerId={gameState.pendingPrompt.debtorId}
          ownerId={gameState.pendingPrompt.creditorId}
          rent={gameState.pendingPrompt.rentAmount}
          onResolve={(useAngelCard) => {
            if (useAngelCard) {
              soundEngine.playAngelChime();
              void announcerEngine.playCue('angel_shield');
            }
            setGameState((prev) => resolveAngelDefense(prev, useAngelCard));
          }}
        />
      )}

      {humanModalVisible && gameState.pendingPrompt?.type === 'TAKEOVER' && (
        <TakeoverModal
          state={gameState}
          spaceIndex={gameState.pendingPrompt.spaceIndex}
          playerId={gameState.pendingPrompt.playerId}
          ownerId={gameState.pendingPrompt.fromOwnerId}
          cost={gameState.pendingPrompt.cost}
          canAlsoBuildLandmark={gameState.pendingPrompt.landmarkUpgradeCost !== null}
          onTakeover={(alsoBuildLandmark) => {
            const next = executeTycoonTakeover(gameStateRef.current, alsoBuildLandmark);
            if (next.phase !== 'GAME_OVER') {
              if (alsoBuildLandmark) {
                soundEngine.playLandmarkCrown();
              } else {
                soundEngine.playTakeoverImpact();
              }
              void announcerEngine.playCue(alsoBuildLandmark ? 'build_landmark' : 'takeover');
            }
            setGameState(next);
          }}
          onSkip={() => setGameState((prev) => skipTycoonTakeover(prev))}
        />
      )}

      {humanModalVisible && gameState.pendingPrompt?.type === 'WORLD_TRAVEL' && (
        <WorldTravelModal
          state={gameState}
          playerId={gameState.pendingPrompt.playerId}
          onSelectDestination={(dest) => handleWorldTravel(dest)}
        />
      )}

      {humanModalVisible && gameState.pendingPrompt?.type === 'FESTIVAL_PICK' && (
        <FestivalPickModal
          state={gameState}
          playerId={gameState.pendingPrompt.playerId}
          onPickSpace={(spaceIndex) => {
            soundEngine.playFestivalFanfare();
            void announcerEngine.playCue('festival');
            setGameState((prev) => hostFestivalOnSpace(prev, spaceIndex));
          }}
          onSkip={() => setGameState((prev) => skipFestivalPick(prev))}
        />
      )}

      {humanModalVisible && gameState.pendingPrompt?.type === 'MINI_GAME' && (
        <MiniGameModal
          state={gameState}
          miniGame={gameState.pendingPrompt.miniGame}
          onFlip={(choice) => {
            soundEngine.playCoinFlip();
            const next = playMiniGameFlip(gameStateRef.current, choice);
            if (next.pendingPrompt?.type === 'MINI_GAME') {
              soundEngine.playCoinOutcome(next.pendingPrompt.miniGame.status === 'won_round');
            }
            setGameState(next);
          }}
          onCashOut={() => {
            setGameState((prev) => cashOutMiniGame(prev));
          }}
        />
      )}

      {/* Manage Properties Drawer */}
      {screen === 'playing' && manageOpen && (
        <ManagePropertiesDrawer
          state={gameState}
          playerId={currentPlayer.id}
          onClose={() => setManageOpen(false)}
          onBuild={(idx) => {
            soundEngine.playBuildThud();
            const next = buildHouseOnSpace(gameStateRef.current, currentPlayer.id, idx);
            const houses = next.ownership[idx]?.houses ?? 0;
            const hotelThreshold = next.gameMode === 'tycoon_rush' ? 3 : 5;
            void announcerEngine.playCue(houses >= hotelThreshold ? 'build_hotel' : 'build_house');
            setGameState(next);
          }}
          onSell={(idx) => {
            setGameState((prev) => sellHouseOnSpace(prev, currentPlayer.id, idx));
          }}
          onMortgage={(idx) => {
            setGameState((prev) => mortgageSpace(prev, currentPlayer.id, idx));
          }}
          onUnmortgage={(idx) => {
            setGameState((prev) => unmortgageSpace(prev, currentPlayer.id, idx));
          }}
          onFocusSpace={(idx) => {
            sceneRef.current?.focusOnSpace(idx);
          }}
          onTakeBankLoan={() => {
            soundEngine.playCashGain();
            setGameState((prev) => takeTycoonBankLoan(prev, currentPlayer.id));
          }}
        />
      )}

      {/* Trade Negotiation Modal */}
      {screen === 'playing' && tradeOpen && (
        <TradeModal
          state={gameState}
          fromPlayerId={currentPlayer.id}
          onClose={() => setTradeOpen(false)}
          onSubmitOffer={handleSubmitTrade}
        />
      )}

      {/* Incoming AI Trade Proposal Modal */}
      {humanModalVisible && gameState.pendingPrompt?.type === 'TRADE_RESPONSE' && (
        <IncomingTradeModal
          state={gameState}
          offer={gameState.pendingPrompt.offer}
          onAccept={() => {
            const next = respondToTradePrompt(gameStateRef.current, true);
            if (next.phase !== 'GAME_OVER') {
              soundEngine.playPropertyPurchase();
              void announcerEngine.playCue('sold');
            }
            setGameState(next);
          }}
          onDecline={() => {
            setGameState((prev) => respondToTradePrompt(prev, false));
          }}
        />
      )}

      {/* Title Deed Tile Inspector */}
      {screen === 'playing' && inspectedSpace !== null && (
        <TileInspectorModal
          state={gameState}
          spaceIndex={inspectedSpace}
          onClose={() => setInspectedSpace(null)}
          onFocusSpace={(idx) => sceneRef.current?.focusOnSpace(idx)}
        />
      )}

      {/* Net Worth Leaderboard Modal */}
      {screen === 'playing' && leaderboardOpen && (
        <LeaderboardModal state={gameState} onClose={() => setLeaderboardOpen(false)} />
      )}

      {/* Rules Reference Modal */}
      {rulesOpen && (
        <RulesModal initialMode={gameState.gameMode} onClose={() => setRulesOpen(false)} />
      )}

      {/* Victory / Game Over Modal */}
      {screen === 'playing' && gameState.phase === 'GAME_OVER' && (
        <VictoryModal
          state={gameState}
          onPlayAgain={handleStartGame}
          onReturnToLobby={() => {
            setScreen('title');
            document.body.dataset.state = 'title';
          }}
        />
      )}
    </div>
  );
}
