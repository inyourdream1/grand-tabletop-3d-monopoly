import { COLOR_GROUP_LABELS } from '../game/boardData';
import { getTycoonLandmarkCost, getUnmortgageCost } from '../game/engine';
import type { BoardSpace, GameMode, Player, PropertyOwnership } from '../game/types';

interface TitleDeedCardProps {
  space: BoardSpace;
  ownership?: PropertyOwnership;
  owner?: Player;
  gameMode?: GameMode;
  festivalMultiplier?: number;
}

export function TitleDeedCard({
  space,
  ownership,
  owner,
  gameMode = 'classic',
  festivalMultiplier = 1,
}: TitleDeedCardProps) {
  const isStreet = space.kind === 'street';
  const isRailroad = space.kind === 'railroad';
  const isUtility = space.kind === 'utility';
  const isTycoon = gameMode === 'tycoon_rush';
  const headerBg = space.colorHex ?? '#2c221b';

  return (
    <div className="w-full max-w-sm rounded-lg border-2 border-[#c8a253]/70 bg-[#f6eedb] text-[#1e1610] shadow-2xl overflow-hidden">
      {/* Header Band */}
      <div
        className="px-5 py-3.5 text-center border-b-2 border-[#1e1610]/80"
        style={{ backgroundColor: headerBg, color: space.colorGroup === 'yellow' ? '#1c150e' : '#faf2e1' }}
      >
        <div className="text-[11px] tracking-[0.2em] uppercase opacity-90 font-semibold">
          {space.colorGroup ? COLOR_GROUP_LABELS[space.colorGroup] : 'Board Space'}
        </div>
        <h3 className="font-display text-xl font-bold leading-tight mt-0.5">
          {isTycoon && space.kind === 'free_parking' ? 'World Travel' : space.name}
        </h3>
      </div>

      {/* Special Tycoon Badges */}
      {isTycoon && (ownership?.isLandmark || isRailroad || isUtility || festivalMultiplier > 1) && (
        <div className="bg-[#23180f] text-[#f5d57a] px-4 py-1.5 text-[11px] font-bold tracking-wide flex flex-wrap items-center justify-center gap-2 border-b border-[#c8a253]/40">
          {ownership?.isLandmark && <span>★ LANDMARK · TAKEOVER IMMUNE</span>}
          {!ownership?.isLandmark && (isRailroad || isUtility) && (
            <span>★ PROTECTED · TAKEOVER IMMUNE</span>
          )}
          {festivalMultiplier > 1 && <span>★ FESTIVAL {festivalMultiplier}× RENT</span>}
        </div>
      )}

      {/* Body */}
      <div className="px-5 py-4 space-y-3 text-sm">
        {owner && (
          <div className="flex items-center justify-between border-b border-[#1e1610]/15 pb-2.5 text-xs">
            <span className="text-[#5d4b3a] font-medium">Owner</span>
            <span className="font-semibold flex items-center gap-2">
              <span
                className="inline-block w-2.5 h-2.5 rounded-full border border-black/30"
                style={{ backgroundColor: owner.color }}
              />
              {owner.name}
              {ownership?.mortgaged ? ' · Mortgaged' : ''}
            </span>
          </div>
        )}

        {isStreet && space.rents && (
          <>
            {isTycoon ? (
              <>
                <div className="flex justify-between font-semibold text-base">
                  <span>Land Rent</span>
                  <span className="font-tabular">${Math.round(space.rents[0] * 1.5)}</span>
                </div>
                <div className="flex justify-between text-xs text-[#544334]">
                  <span>With Full Color Set</span>
                  <span className="font-tabular font-semibold">${space.rents[0] * 3}</span>
                </div>

                <div className="border-t border-[#1e1610]/15 pt-2.5 space-y-1.5 text-xs">
                  {[
                    { label: 'Villa (Tier 1)', rent: space.rents[1], active: !ownership?.isLandmark && ownership?.houses === 1 },
                    { label: 'Estate (Tier 2)', rent: space.rents[3], active: !ownership?.isLandmark && ownership?.houses === 2 },
                    { label: 'Grand Hotel (Tier 3)', rent: space.rents[5], active: !ownership?.isLandmark && ownership?.houses === 3 },
                    { label: 'Landmark (Protected)', rent: Math.round(space.rents[5] * 1.5), active: Boolean(ownership?.isLandmark) },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className={`flex justify-between px-2 py-0.5 rounded ${
                        row.active ? 'bg-[#1e1610] text-[#f6eedb] font-semibold' : ''
                      }`}
                    >
                      <span>{row.label}</span>
                      <span className="font-tabular">${row.rent.toLocaleString()}</span>
                    </div>
                  ))}
                </div>

                <div className="border-t border-[#1e1610]/15 pt-2.5 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <div className="text-[#695543]">Land Price</div>
                    <div className="font-tabular font-bold text-sm">${space.price}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[#695543]">Tier Upgrade Cost</div>
                    <div className="font-tabular font-bold text-sm">${space.houseCost} / tier</div>
                  </div>
                  <div>
                    <div className="text-[#695543]">Landmark Crown</div>
                    <div className="font-tabular font-semibold">${getTycoonLandmarkCost(space)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[#695543]">Mortgage Value</div>
                    <div className="font-tabular font-semibold">${space.mortgageValue}</div>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="flex justify-between font-semibold text-base">
                  <span>Base Rent</span>
                  <span className="font-tabular">${space.rents[0]}</span>
                </div>
                <div className="flex justify-between text-xs text-[#544334]">
                  <span>With Full Color Set</span>
                  <span className="font-tabular font-semibold">${space.rents[0] * 2}</span>
                </div>

                <div className="border-t border-[#1e1610]/15 pt-2.5 space-y-1.5 text-xs">
                  {['1 House', '2 Houses', '3 Houses', '4 Houses', 'Hotel'].map((label, idx) => {
                    const active = ownership && ownership.houses === idx + 1;
                    return (
                      <div
                        key={label}
                        className={`flex justify-between px-2 py-0.5 rounded ${
                          active ? 'bg-[#1e1610] text-[#f6eedb] font-semibold' : ''
                        }`}
                      >
                        <span>{label}</span>
                        <span className="font-tabular">${space.rents![idx + 1]}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-[#1e1610]/15 pt-2.5 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <div className="text-[#695543]">Purchase Price</div>
                    <div className="font-tabular font-bold text-sm">${space.price}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[#695543]">House / Hotel Cost</div>
                    <div className="font-tabular font-bold text-sm">${space.houseCost} each</div>
                  </div>
                  <div>
                    <div className="text-[#695543]">Mortgage Value</div>
                    <div className="font-tabular font-semibold">${space.mortgageValue}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[#695543]">Unmortgage (+10%)</div>
                    <div className="font-tabular font-semibold">${getUnmortgageCost(space)}</div>
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {isRailroad && (
          <>
            <div className="space-y-1.5 text-xs">
              {(isTycoon
                ? [
                    ['1 Railroad Owned', '$50'],
                    ['2 Railroads Owned', '$100'],
                    ['3 Railroads Owned', '$200'],
                    ['4 Railroads Owned', '$400 · INSTANT WIN!'],
                  ]
                : [
                    ['1 Railroad Owned', '$25'],
                    ['2 Railroads Owned', '$50'],
                    ['3 Railroads Owned', '$100'],
                    ['4 Railroads Owned', '$200'],
                  ]
              ).map(([label, val]) => (
                <div key={label} className="flex justify-between">
                  <span>{label}</span>
                  <span className="font-tabular font-semibold">{val}</span>
                </div>
              ))}
            </div>
            <div className="border-t border-[#1e1610]/15 pt-2.5 flex justify-between text-xs">
              <span>Price: <strong className="font-tabular">${space.price}</strong></span>
              <span>Mortgage: <strong className="font-tabular">${space.mortgageValue}</strong></span>
            </div>
          </>
        )}

        {isUtility && (
          <>
            <div className="space-y-2 text-xs leading-relaxed text-[#3b2e23]">
              <p>
                If one Utility is owned, rent is{' '}
                <strong>{isTycoon ? '6 times' : '4 times'}</strong> amount shown on dice.
              </p>
              <p>
                If both Utilities are owned, rent is{' '}
                <strong>{isTycoon ? '15 times' : '10 times'}</strong> amount shown on dice.
              </p>
            </div>
            <div className="border-t border-[#1e1610]/15 pt-2.5 flex justify-between text-xs">
              <span>Price: <strong className="font-tabular">${space.price}</strong></span>
              <span>Mortgage: <strong className="font-tabular">${space.mortgageValue}</strong></span>
            </div>
          </>
        )}

        {!isStreet && !isRailroad && !isUtility && (
          <p className="text-xs leading-relaxed text-[#3b2e23]">
            {space.kind === 'go' &&
              (isTycoon
                ? 'Collect $450 salary when passing GO. Landing directly on GO lets you host a 2×–4× Festival on any owned property!'
                : 'Collect $200 salary every time your token passes or lands on GO.')}
            {space.kind === 'jail' &&
              'Just Visiting when landing normally. Inmates may pay $50 bail, use a card, or roll doubles within 3 turns.'}
            {space.kind === 'free_parking' &&
              (isTycoon
                ? 'World Travel Airport! Fly directly to any board space of your choice, collecting $450 if you pass GO.'
                : 'A peaceful resting space on the board with no fees or penalties.')}
            {space.kind === 'go_to_jail' &&
              'Move directly to Jail. Do not pass GO and do not collect salary.'}
            {space.kind === 'tax' &&
              `Pay $${space.taxAmount} directly to the Bank upon landing here.`}
            {space.kind === 'chance' &&
              (isTycoon
                ? 'Draw a Tycoon Fortune Chance card — Angel Cards, World Travel, Festivals, Coin Flips & Express Upgrades!'
                : 'Draw the top card from the Chance deck and follow its instructions.')}
            {space.kind === 'community_chest' &&
              (isTycoon
                ? 'Draw a Tycoon Community Fortune card for cash windfalls, free upgrades, or special events.'
                : 'Draw the top card from the Community Chest deck and follow its instructions.')}
          </p>
        )}
      </div>
    </div>
  );
}
