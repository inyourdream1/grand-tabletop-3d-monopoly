import { PLAYER_PALETTE, TOKEN_SPECS } from '../game/boardData';
import { AVATAR_ORDER, AVATAR_SPECS, getDefaultAvatarForPlayer } from '../game/portraits';
import type {
  AvatarId,
  GameMode,
  LobbyPlayerSlot,
  PlayerControlMode,
  TokenId,
} from '../game/types';
import { AVATAR_IMAGES, PlayerPortrait } from './PlayerPortrait';
import { MonopolyCrestLockup, TokenIcon } from './TokenIcons';

interface LobbyOverlayProps {
  gameMode: GameMode;
  onChangeGameMode: (mode: GameMode) => void;
  slots: LobbyPlayerSlot[];
  onChangeSlots: (slots: LobbyPlayerSlot[]) => void;
  onStartGame: () => void;
}

export function LobbyOverlay({
  gameMode,
  onChangeGameMode,
  slots,
  onChangeSlots,
  onStartGame,
}: LobbyOverlayProps) {
  const activeCount = slots.filter((s) => s.mode !== 'off').length;
  const canStart = activeCount >= 2;

  const updateSlot = (id: string, patch: Partial<LobbyPlayerSlot>) => {
    onChangeSlots(slots.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const setTokenUnique = (slotId: string, token: TokenId) => {
    // If another slot uses this token, swap tokens cleanly
    const current = slots.find((s) => s.id === slotId);
    if (!current) return;
    const holder = slots.find((s) => s.id !== slotId && s.token === token);
    onChangeSlots(
      slots.map((s) => {
        if (s.id === slotId) return { ...s, token };
        if (holder && s.id === holder.id) return { ...s, token: current.token };
        return s;
      }),
    );
  };

  const setAvatarChoice = (slotId: string, avatar: AvatarId) => {
    updateSlot(slotId, { avatar });
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between gap-2 p-3 sm:p-6 pointer-events-none">
      {/* Top negative space keeps the gleaming 3D board visible; compact luxury side/center staging */}
      <div className="flex-1 min-h-0 flex items-center justify-center lg:justify-start lg:pl-8">
        <div className="pointer-events-auto w-full max-w-[492px] max-h-full flex flex-col rounded-xl border border-[#d4af5a]/45 bg-[#150f0b]/94 shadow-[0_24px_70px_rgba(0,0,0,0.75)] p-3.5 sm:p-5">
          <div className="shrink-0 flex flex-col items-center text-center mb-2.5 sm:mb-3">
            <MonopolyCrestLockup />
            <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-[#d6c5a3] tracking-wide [@media(max-height:460px)]:hidden">
              2–4 Players · Solo vs. Smart AI or Local Pass-and-Play
            </p>
          </div>

          {/* Game Mode Selector */}
          <div
            className="shrink-0 grid grid-cols-2 gap-2 mb-2.5 sm:mb-3"
            role="radiogroup"
            aria-label="Game Mode"
          >
            <button
              type="button"
              role="radio"
              data-testid="mode-tycoon-rush"
              aria-checked={gameMode === 'tycoon_rush'}
              onClick={() => onChangeGameMode('tycoon_rush')}
              className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                gameMode === 'tycoon_rush'
                  ? 'border-[#e6c169] bg-[#2a1d11] shadow-[0_0_16px_rgba(212,175,90,0.22)]'
                  : 'border-[#d4af5a]/22 bg-[#1c140e]/85 hover:border-[#d4af5a]/45'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-display text-xs sm:text-sm font-bold text-[#f9e7bc]">
                  Tycoon Rush
                </span>
                <span className="text-[9px] uppercase tracking-wider font-bold text-[#e6c169]">
                  Fast
                </span>
              </div>
              <p className="mt-0.5 text-[10px] leading-snug text-[#cbb893]">
                Instant builds, Landmarks, Takeovers &amp; Monopoly Wins
              </p>
            </button>

            <button
              type="button"
              role="radio"
              data-testid="mode-classic"
              aria-checked={gameMode === 'classic'}
              onClick={() => onChangeGameMode('classic')}
              className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                gameMode === 'classic'
                  ? 'border-[#e6c169] bg-[#2a1d11] shadow-[0_0_16px_rgba(212,175,90,0.22)]'
                  : 'border-[#d4af5a]/22 bg-[#1c140e]/85 hover:border-[#d4af5a]/45'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-display text-xs sm:text-sm font-bold text-[#f9e7bc]">
                  Classic
                </span>
                <span className="text-[9px] uppercase tracking-wider font-semibold text-[#a99676]">
                  Original
                </span>
              </div>
              <p className="mt-0.5 text-[10px] leading-snug text-[#cbb893]">
                Traditional rules, full-set houses &amp; property auctions
              </p>
            </button>
          </div>

          {/* Player Slots */}
          <div className="flex-1 min-h-0 space-y-2 overflow-y-auto luxury-scroll pr-1">
            {slots.map((slot, index) => {
              const isOff = slot.mode === 'off';
              const resolvedAvatar =
                slot.avatar ?? getDefaultAvatarForPlayer(slot.id, slot.token, index);
              const avatarSpec = AVATAR_SPECS[resolvedAvatar];

              return (
                <div
                  key={slot.id}
                  className={`rounded-lg border px-3 py-2 transition-colors ${
                    isOff
                      ? 'border-[#d4af5a]/12 bg-[#1e1610]/45 opacity-60'
                      : 'border-[#d4af5a]/30 bg-[#211711]/90'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <PlayerPortrait
                        avatarId={resolvedAvatar}
                        name={slot.name}
                        color={slot.color}
                        token={slot.token}
                        size="sm"
                        mood={isOff ? 'bankrupt' : 'idle'}
                      />
                      <div className="min-w-0 flex-1">
                        <label htmlFor={`player-name-${slot.id}`} className="sr-only">
                          Player {index + 1} Name
                        </label>
                        <input
                          id={`player-name-${slot.id}`}
                          type="text"
                          value={slot.name}
                          disabled={isOff}
                          maxLength={16}
                          onChange={(e) => updateSlot(slot.id, { name: e.target.value })}
                          className="w-full min-w-0 bg-transparent text-sm font-semibold text-[#f7eedc] border-b border-transparent focus:border-[#d4af5a] focus:outline-none py-0.5 leading-tight"
                        />
                        <div className="text-[10px] text-[#bda984] leading-none truncate">
                          {avatarSpec.title} · {avatarSpec.role}
                        </div>
                      </div>
                    </div>

                    {/* Mode segmented toggle */}
                    <div className="flex items-center rounded-md bg-[#120d09] p-0.5 border border-[#d4af5a]/20 shrink-0">
                      {(['human', 'ai', 'off'] as PlayerControlMode[]).map((mode) => {
                        const disabledOff = mode === 'off' && index < 2;
                        const label = mode === 'human' ? 'Human' : mode === 'ai' ? 'Smart AI' : 'Off';
                        return (
                          <button
                            key={mode}
                            type="button"
                            disabled={disabledOff}
                            onClick={() => updateSlot(slot.id, { mode })}
                            className={`px-2 py-1 text-[11px] font-medium rounded whitespace-nowrap shrink-0 transition-colors ${
                              slot.mode === mode
                                ? 'bg-[#c89d47] text-[#18100a] font-semibold'
                                : disabledOff
                                  ? 'text-[#6c5b48] cursor-not-allowed'
                                  : 'text-[#cbb998] hover:text-[#faf1df]'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {!isOff && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {/* 6 Luxury Portrait Avatars */}
                        <div
                          className="flex items-center gap-1"
                          role="group"
                          aria-label={`Portrait for ${slot.name}`}
                        >
                          {AVATAR_ORDER.map((avId) => {
                            const spec = AVATAR_SPECS[avId];
                            const selected = resolvedAvatar === avId;
                            return (
                              <button
                                key={avId}
                                type="button"
                                data-testid={`lobby-avatar-${slot.id}-${avId}`}
                                title={`${spec.title} — ${spec.role}`}
                                aria-label={`Select ${spec.title} portrait for ${slot.name}`}
                                aria-pressed={selected}
                                onClick={() => setAvatarChoice(slot.id, avId)}
                                className={`w-6 h-6 rounded overflow-hidden border transition-all ${
                                  selected
                                    ? 'border-[#f0cc75] ring-1 ring-[#e6c169] scale-105'
                                    : 'border-[#d4af5a]/20 opacity-65 hover:opacity-100'
                                }`}
                              >
                                <img
                                  src={AVATAR_IMAGES[avId]}
                                  alt={spec.title}
                                  referrerPolicy="no-referrer"
                                  draggable={false}
                                  className="w-full h-full object-cover object-top"
                                />
                              </button>
                            );
                          })}
                        </div>

                        {/* Color swatches */}
                        <div className="flex items-center gap-1.5">
                          {PLAYER_PALETTE.slice(0, 5).map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              aria-label={`Color ${hex} for ${slot.name}`}
                              onClick={() => updateSlot(slot.id, { color: hex })}
                              className={`w-4 h-4 rounded-full border transition-transform ${
                                slot.color === hex
                                  ? 'border-white scale-115'
                                  : 'border-black/40 opacity-70 hover:opacity-100'
                              }`}
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      </div>

                      {/* 6 Metallic Token Selector */}
                      <div className="flex items-center gap-1" role="group" aria-label={`Token for ${slot.name}`}>
                        {TOKEN_SPECS.map((spec) => {
                          const selected = slot.token === spec.id;
                          return (
                            <button
                              key={spec.id}
                              type="button"
                              title={`${spec.label} (${spec.finishName})`}
                              aria-label={`Select ${spec.label} for ${slot.name}`}
                              aria-pressed={selected}
                              onClick={() => setTokenUnique(slot.id, spec.id)}
                              className={`w-6 h-6 rounded flex items-center justify-center border transition-colors ${
                                selected
                                  ? 'bg-[#c89d47]/25 border-[#e2bd68] text-[#f5e3b3]'
                                  : 'bg-[#140e0a] border-[#d4af5a]/15 text-[#9a886f] hover:text-[#e6d6b8]'
                              }`}
                            >
                              <TokenIcon token={spec.id} className="w-3.5 h-3.5" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Primary Start CTA */}
          <div className="shrink-0 mt-3 sm:mt-5">
            <button
              type="button"
              data-start="true"
              disabled={!canStart}
              onClick={onStartGame}
              className="w-full min-h-[44px] py-2.5 sm:py-3 px-6 rounded-lg bg-[#c89d47] hover:bg-[#d7ae57] active:bg-[#b58b39] disabled:opacity-45 text-[#18100a] font-display font-bold text-base tracking-wide shadow-lg transition-colors whitespace-nowrap"
            >
              Start {gameMode === 'tycoon_rush' ? 'Tycoon Rush' : 'Classic'} ({activeCount} Players)
            </button>
          </div>
        </div>
      </div>

      {/* Single flat control hint in bottom safe margin */}
      <div className="shrink-0 text-center text-[11px] sm:text-xs text-[#efe3ca] tracking-wide [text-shadow:0_1px_8px_rgba(0,0,0,0.95)] [@media(max-height:460px)]:hidden">
        <span className="sm:hidden">Drag to Orbit · Pinch to Zoom · Tap Tile to Inspect</span>
        <span className="hidden sm:inline">
          Drag to Orbit · Scroll to Zoom · Click Tile to Inspect · Press Space or Enter to Start
        </span>
      </div>
    </div>
  );
}
