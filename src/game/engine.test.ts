import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOARD_SPACES,
  CHANCE_CARDS,
  COMMUNITY_CHEST_CARDS,
  DEFAULT_LOBBY_SLOTS,
  TYCOON_CHANCE_CARDS,
  TYCOON_COMMUNITY_CARDS,
} from './boardData';
import {
  applyDiceRoll,
  applyDrawnCard,
  attemptAiTradeOnEndTurn,
  buildHouseOnSpace,
  buyPromptProperty,
  calculateRent,
  canBuildOnSpace,
  canSellOnSpace,
  canTakeTycoonBankLoan,
  cashOutMiniGame,
  checkTycoonVictory,
  confirmTycoonBuild,
  createInitialGameState,
  declareBankruptcy,
  endTurn,
  evaluateAiTradeOffer,
  executeTradeOffer,
  executeTycoonTakeover,
  executeWorldTravel,
  generateAiTradeOffer,
  getPlayerMonopolyProgress,
  getTycoonTakeoverCost,
  hostFestivalOnSpace,
  isTycoonTakeoverEligible,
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
  sellHouseOnSpace,
  setArmedParityBoost,
  settlePendingDebt,
  startAuctionFromPrompt,
  submitTradeOffer,
  takeTycoonBankLoan,
  unmortgageSpace,
  useGetOutOfJailCard,
} from './engine';

test('board has 40 classic spaces and 16 cards per deck', () => {
  assert.equal(BOARD_SPACES.length, 40);
  assert.equal(CHANCE_CARDS.length, 16);
  assert.equal(COMMUNITY_CHEST_CARDS.length, 16);
  assert.equal(BOARD_SPACES[0].name, 'GO');
  assert.equal(BOARD_SPACES[39].name, 'Boardwalk');
});

test('rolling dice moves player, collects $200 passing GO, and handles 3 consecutive doubles to Jail', () => {
  let state = createInitialGameState(DEFAULT_LOBBY_SLOTS);
  state.players[0].position = 37;

  const roll1 = applyDiceRoll(state, { d1: 2, d2: 2, total: 4, isDoubles: true });
  assert.equal(roll1.passedGo, true);
  assert.equal(roll1.toPosition, 1);
  assert.equal(roll1.state.players[0].cash, 1700);
  assert.equal(roll1.state.extraRollEarned, true);

  // Simulate 2 more consecutive doubles -> 3rd sends to Jail
  const s2 = { ...roll1.state, phase: 'ROLL' as const };
  const roll2 = applyDiceRoll(s2, { d1: 3, d2: 3, total: 6, isDoubles: true });
  assert.equal(roll2.state.consecutiveDoubles, 2);

  const s3 = { ...roll2.state, phase: 'ROLL' as const };
  const roll3 = applyDiceRoll(s3, { d1: 1, d2: 1, total: 2, isDoubles: true });
  assert.equal(roll3.sentToJail, true);
  assert.equal(roll3.state.players[0].inJail, true);
  assert.equal(roll3.state.players[0].position, 10);
  assert.equal(roll3.state.phase, 'END_TURN');
});

test('rent calculation covers base, 2x monopoly, houses/hotels, railroads, and utilities', () => {
  const state = createInitialGameState(DEFAULT_LOBBY_SLOTS);
  const p1 = state.players[0].id;

  // Single brown street (Mediterranean Ave, index 1) -> base rent $2
  state.ownership[1] = { ownerId: p1, houses: 0, mortgaged: false };
  assert.equal(calculateRent(state, 1, 7), 2);

  // Full brown set (1 & 3) -> 2x base rent ($4)
  state.ownership[3] = { ownerId: p1, houses: 0, mortgaged: false };
  assert.equal(calculateRent(state, 1, 7), 4);

  // 3 houses on Mediterranean -> $90, Hotel (5) -> $250
  state.ownership[1].houses = 3;
  assert.equal(calculateRent(state, 1, 7), 90);
  state.ownership[1].houses = 5;
  assert.equal(calculateRent(state, 1, 7), 250);

  // Mortgaged property -> $0
  state.ownership[3].mortgaged = true;
  assert.equal(calculateRent(state, 3, 7), 0);

  // Railroads: 1 -> $25, 2 -> $50, 3 -> $100, 4 -> $200
  state.ownership[5] = { ownerId: p1, houses: 0, mortgaged: false };
  assert.equal(calculateRent(state, 5, 7), 25);
  state.ownership[15] = { ownerId: p1, houses: 0, mortgaged: false };
  assert.equal(calculateRent(state, 5, 7), 50);
  state.ownership[25] = { ownerId: p1, houses: 0, mortgaged: false };
  assert.equal(calculateRent(state, 5, 7), 100);
  state.ownership[35] = { ownerId: p1, houses: 0, mortgaged: false };
  assert.equal(calculateRent(state, 5, 7), 200);

  // Utilities: 1 -> 4x dice, 2 -> 10x dice
  state.ownership[12] = { ownerId: p1, houses: 0, mortgaged: false };
  assert.equal(calculateRent(state, 12, 8), 32);
  state.ownership[28] = { ownerId: p1, houses: 0, mortgaged: false };
  assert.equal(calculateRent(state, 12, 8), 80);
});

test('even-build rule enforces balanced building and selling across color groups', () => {
  let state = createInitialGameState(DEFAULT_LOBBY_SLOTS);
  const p1 = state.players[0].id;
  state.ownership[1] = { ownerId: p1, houses: 0, mortgaged: false };
  state.ownership[3] = { ownerId: p1, houses: 0, mortgaged: false };

  assert.equal(canBuildOnSpace(state, p1, 1), true);
  state = buildHouseOnSpace(state, p1, 1);
  assert.equal(state.ownership[1].houses, 1);
  assert.equal(state.players[0].cash, 1450);

  // Cannot build a 2nd house on space 1 while space 3 has 0 houses
  assert.equal(canBuildOnSpace(state, p1, 1), false);
  assert.equal(canBuildOnSpace(state, p1, 3), true);

  state = buildHouseOnSpace(state, p1, 3);
  assert.equal(canBuildOnSpace(state, p1, 1), true);

  // Selling must also follow even rule
  state = buildHouseOnSpace(state, p1, 1); // 1 has 2H, 3 has 1H
  assert.equal(canSellOnSpace(state, p1, 3), false);
  assert.equal(canSellOnSpace(state, p1, 1), true);
  state = sellHouseOnSpace(state, p1, 1);
  assert.equal(state.ownership[1].houses, 1);
});

test('mortgaging and unmortgaging applies 50% value and +10% interest', () => {
  let state = createInitialGameState(DEFAULT_LOBBY_SLOTS);
  const p1 = state.players[0].id;
  state.ownership[39] = { ownerId: p1, houses: 0, mortgaged: false }; // Boardwalk $400, mortgage $200

  state = mortgageSpace(state, p1, 39);
  assert.equal(state.ownership[39].mortgaged, true);
  assert.equal(state.players[0].cash, 1700);

  state = unmortgageSpace(state, p1, 39);
  assert.equal(state.ownership[39].mortgaged, false);
  assert.equal(state.players[0].cash, 1700 - 220);
});

test('buying and multi-bidder auction assign ownership and deduct funds', () => {
  let state = createInitialGameState(DEFAULT_LOBBY_SLOTS);
  state.players[0].position = 1;
  state = resolveLandedSpace(state);
  assert.equal(state.pendingPrompt?.type, 'BUY_OR_AUCTION');

  const bought = buyPromptProperty(state);
  assert.equal(bought.ownership[1]?.ownerId, 'p1');
  assert.equal(bought.players[0].cash, 1440);

  // Test auction path from the same prompt
  let aucState = startAuctionFromPrompt(state);
  assert.equal(aucState.pendingPrompt?.type, 'AUCTION');
  aucState = placeAuctionBid(aucState, 'p1', 40);
  aucState = placeAuctionBid(aucState, 'p2', 55);
  aucState = passAuctionTurn(aucState, 'p3');
  aucState = passAuctionTurn(aucState, 'p4');
  aucState = passAuctionTurn(aucState, 'p1');
  assert.equal(aucState.pendingPrompt, null);
  assert.equal(aucState.ownership[1]?.ownerId, 'p2');
  assert.equal(aucState.players[1].cash, 1445);
});

test('jail fine, GOOJF card, and doubles escape work cleanly', () => {
  let state = createInitialGameState(DEFAULT_LOBBY_SLOTS);
  state.players[0].inJail = true;
  state.players[0].position = 10;
  state.players[0].getOutOfJailCards = 1;

  const afterFine = payJailFine(state, 'p1');
  assert.equal(afterFine.players[0].inJail, false);
  assert.equal(afterFine.players[0].cash, 1450);

  const afterCard = useGetOutOfJailCard(state, 'p1');
  assert.equal(afterCard.players[0].inJail, false);
  assert.equal(afterCard.players[0].getOutOfJailCards, 0);

  const afterDoubles = applyDiceRoll(state, { d1: 4, d2: 4, total: 8, isDoubles: true });
  assert.equal(afterDoubles.state.players[0].inJail, false);
  assert.equal(afterDoubles.toPosition, 18);
});

test('Chance repair card, debt settlement, trading, and bankruptcy win condition', () => {
  let state = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 2));
  state.ownership[1] = { ownerId: 'p1', houses: 2, mortgaged: false };
  state.ownership[3] = { ownerId: 'p1', houses: 5, mortgaged: false };
  state.players[0].cash = 50; // Not enough for 2*25 + 1*100 = $150 repairs

  state.pendingPrompt = {
    type: 'CARD',
    drawn: {
      card: CHANCE_CARDS.find((c) => c.id === 'ch_11')!,
      playerId: 'p1',
      applied: false,
    },
  };
  const afterCard = applyDrawnCard(state);
  assert.equal(afterCard.state.pendingPrompt?.type, 'DEBT');
  assert.equal(afterCard.state.pendingPrompt?.debt.amount, 150);

  // Give p1 cash and settle
  const funded = {
    ...afterCard.state,
    players: afterCard.state.players.map((p) => (p.id === 'p1' ? { ...p, cash: 200 } : p)),
  };
  const settled = settlePendingDebt(funded);
  assert.equal(settled.pendingPrompt, null);
  assert.equal(settled.players[0].cash, 50);

  // Trade evaluation & execution
  let tradeState = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 2));
  tradeState.ownership[1] = { ownerId: 'p1', houses: 0, mortgaged: false };
  tradeState.ownership[3] = { ownerId: 'p2', houses: 0, mortgaged: false };
  const offer = {
    fromPlayerId: 'p1',
    toPlayerId: 'p2',
    offerCash: 150,
    requestCash: 0,
    offerProperties: [],
    requestProperties: [3],
    offerJailCards: 0,
    requestJailCards: 0,
  };
  const evalResult = evaluateAiTradeOffer(tradeState, offer);
  assert.equal(evalResult.accepted, true);
  tradeState = executeTradeOffer(tradeState, offer);
  assert.equal(tradeState.ownership[3]?.ownerId, 'p1');

  // Bankruptcy declares remaining player winner
  const over = declareBankruptcy(tradeState, 'p1', 'p2');
  assert.equal(over.phase, 'GAME_OVER');
  assert.equal(over.winnerId, 'p2');
  assert.equal(over.ownership[1]?.ownerId, 'p2');

  // Turn cycling skips bankrupt players
  let threePlayer = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 3));
  threePlayer.players[1].bankrupt = true;
  const nextTurn = endTurn(threePlayer);
  assert.equal(nextTurn.currentPlayerIndex, 2);
});

test('3D die has opposite faces summing to 7, exact +Y top rotations, and external pips on all 6 faces', async () => {
  const THREE = await import('three');
  const { DIE_FACE_NORMALS, DIE_FACE_ROTATIONS, HALF_DIE, createDieMesh } = await import(
    '../three/proceduralModels'
  );

  // Opposite faces must sum to 7: 1<->6, 2<->5, 3<->4
  for (let v = 1; v <= 6; v++) {
    const n = new THREE.Vector3(...DIE_FACE_NORMALS[v]);
    const opp = new THREE.Vector3(...DIE_FACE_NORMALS[7 - v]);
    assert.ok(n.clone().add(opp).length() < 1e-6, `Face ${v} and ${7 - v} must be opposite`);

    // Applying DIE_FACE_ROTATIONS[v] (+ any world-Y yaw) must point face v straight UP (+Y)
    const rotated = n.clone().applyEuler(DIE_FACE_ROTATIONS[v]);
    assert.ok(Math.abs(rotated.x) < 1e-6 && Math.abs(rotated.y - 1) < 1e-6 && Math.abs(rotated.z) < 1e-6);

    const yawed = rotated.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), 1.23);
    assert.ok(Math.abs(yawed.y - 1) < 1e-6);
  }

  // Verify constructed die mesh has 1 body + 6 pip groups + 6 rim groups, all outside ±HALF_DIE
  const die = createDieMesh();
  const bodyMesh = die.children[0] as InstanceType<typeof THREE.Mesh>;
  bodyMesh.geometry.computeBoundingBox();
  const bb = bodyMesh.geometry.boundingBox!;
  assert.ok(Math.abs(bb.max.x - HALF_DIE) < 0.002);
  assert.ok(Math.abs(bb.max.y - HALF_DIE) < 0.002);
  assert.ok(Math.abs(bb.max.z - HALF_DIE) < 0.002);

  // Count total pips across all 6 faces: 1 + 2 + 3 + 4 + 5 + 6 = 21 pips (plus 21 rims = 42 child meshes)
  let pipAndRimCount = 0;
  for (let i = 1; i < die.children.length; i++) {
    const grp = die.children[i];
    assert.ok(grp.position.length() > HALF_DIE, 'Every pip/rim group must sit outside the die face');
    pipAndRimCount += grp.children.length;
  }
  assert.equal(pipAndRimCount, 42);
});

test('detectCashTransaction classifies rent transfers, multi-player cards, purchases, gains, and losses', async () => {
  const { detectCashTransaction } = await import('./transactions');
  const state = createInitialGameState(DEFAULT_LOBBY_SLOTS);
  const basePrev = Object.fromEntries(state.players.map((p) => [p.id, p.cash]));

  // 1. Direct 1-to-1 rent payment: Arthur pays $50 to Victoria (YOU)
  const afterRent = state.players.map((p) =>
    p.id === 'p2' ? { ...p, cash: p.cash - 50 } : p.id === 'p1' ? { ...p, cash: p.cash + 50 } : p,
  );
  const rentTx = detectCashTransaction(
    basePrev,
    afterRent,
    1,
    'Arthur paid $50 rent to Victoria for Boardwalk.',
  );
  assert.equal(rentTx.deltas.length, 2);
  assert.ok(rentTx.transfer);
  assert.equal(rentTx.transfer.from.name, 'Arthur');
  assert.equal(rentTx.transfer.to.name, 'Victoria');
  assert.equal(rentTx.transfer.to.isHuman, true);
  assert.equal(rentTx.transfer.amount, 50);
  assert.equal(rentTx.transfer.reason, 'Rent');
  assert.equal(rentTx.sfxKind, 'gain');

  // 2. Property purchase: Victoria buys Ventnor Ave for $260
  const afterBuy = state.players.map((p) => (p.id === 'p1' ? { ...p, cash: p.cash - 260 } : p));
  const buyTx = detectCashTransaction(basePrev, afterBuy, 2, 'Victoria bought Ventnor Ave for $260.');
  assert.equal(buyTx.transfer, null);
  assert.equal(buyTx.deltas[0].delta, -260);
  assert.equal(buyTx.sfxKind, 'purchase');

  // 3. Bank gain: Victoria collects $200 passing GO
  const afterGo = state.players.map((p) => (p.id === 'p1' ? { ...p, cash: p.cash + 200 } : p));
  const goTx = detectCashTransaction(basePrev, afterGo, 3, 'Victoria passed GO and collected $200.');
  assert.equal(goTx.transfer, null);
  assert.equal(goTx.sfxKind, 'gain');

  // 4. Bank loss: Victoria pays $200 Income Tax
  const afterTax = state.players.map((p) => (p.id === 'p1' ? { ...p, cash: p.cash - 200 } : p));
  const taxTx = detectCashTransaction(basePrev, afterTax, 4, 'Victoria paid $200 Income Tax.');
  assert.equal(taxTx.transfer, null);
  assert.equal(taxTx.sfxKind, 'loss');

  // 5. Many-to-1 Birthday transfer: 3 players pay $10 each to Victoria
  const afterBirthday = state.players.map((p) =>
    p.id === 'p1' ? { ...p, cash: p.cash + 30 } : { ...p, cash: p.cash - 10 },
  );
  const bdayTx = detectCashTransaction(
    basePrev,
    afterBirthday,
    5,
    'It is your birthday! Victoria collected $10 from each player.',
  );
  assert.ok(bdayTx.transfer);
  assert.equal(bdayTx.transfer.from.name, '3 Players');
  assert.equal(bdayTx.transfer.to.name, 'Victoria');
  assert.equal(bdayTx.transfer.amount, 30);
  assert.equal(bdayTx.transfer.reason, 'Birthday');
  assert.equal(bdayTx.sfxKind, 'gain');
});

test('resolveAutoCameraAction keeps camera steady on AI turns and respects manual user orbit', async () => {
  const { resolveAutoCameraAction } = await import('./cameraPolicy');

  // Steady mode (default): never moves during AI turns
  assert.equal(resolveAutoCameraAction('steady', false, false), 'none');
  assert.equal(resolveAutoCameraAction('steady', false, true), 'none');

  // Steady mode on human turn: gently frames only when user hasn't manually orbited
  assert.equal(resolveAutoCameraAction('steady', true, false), 'gentle_frame');
  assert.equal(resolveAutoCameraAction('steady', true, true), 'none');

  // Follow mode: tracks both human and AI unless user grabbed orbit controls
  assert.equal(resolveAutoCameraAction('follow', false, false), 'follow_orbit');
  assert.equal(resolveAutoCameraAction('follow', true, false), 'follow_orbit');
  assert.equal(resolveAutoCameraAction('follow', false, true), 'none');
  assert.equal(resolveAutoCameraAction('follow', true, true), 'none');
});

test('announcerCues catalog defines multi-variant Let\'s Get Rich cues and non-repeating rotation', async () => {
  const {
    ANNOUNCER_CUES,
    PREWARM_CUE_ORDER,
    getCueVariant,
    getPassGoCueId,
    isValidCueId,
    LETS_GET_RICH_SYSTEM_STYLE,
    pickNextVariantIndex,
  } = await import('./announcerCues');

  assert.ok(LETS_GET_RICH_SYSTEM_STYLE.length > 20);
  const allCueIds = Object.keys(ANNOUNCER_CUES);
  assert.equal(allCueIds.length, 24);
  assert.equal(new Set(PREWARM_CUE_ORDER).size, allCueIds.length);

  for (const id of PREWARM_CUE_ORDER) {
    assert.equal(isValidCueId(id), true);
    const cue = ANNOUNCER_CUES[id];
    assert.equal(cue.id, id);
    assert.ok(cue.text.trim().length > 0);
    assert.ok(cue.style.trim().length > 0);
    assert.equal(cue.voiceName, 'Puck');
    assert.ok(cue.variants.length >= 3, `${id} should have at least 3 voice variants`);
    assert.equal(new Set(cue.variants.map((v) => v.text)).size, cue.variants.length);
    for (const v of cue.variants) {
      assert.ok(v.text.trim().length > 0);
      assert.ok(v.style.trim().length > 0);
      assert.equal(v.voiceName, 'Puck');
    }
    assert.ok(cue.priority >= 1 && cue.priority <= 10);
    assert.ok(cue.cooldownMs >= 1000);
  }

  // getCueVariant safely handles valid and out-of-range indices
  assert.equal(getCueVariant('double', 1).text, ANNOUNCER_CUES.double.variants[1].text);
  assert.equal(getCueVariant('double', 99).text, ANNOUNCER_CUES.double.variants[0].text);

  // pickNextVariantIndex cycles through all variants before repeating and never repeats back-to-back
  const history: number[] = [];
  const totalVariants = ANNOUNCER_CUES.your_turn.variants.length;
  for (let i = 0; i < totalVariants; i++) {
    const picked = pickNextVariantIndex('your_turn', history, () => 0.37);
    assert.equal(history.includes(picked), false);
    history.push(picked);
  }
  assert.equal(new Set(history).size, totalVariants);

  const nextAfterCycle = pickNextVariantIndex('your_turn', history, () => 0.1);
  assert.notEqual(nextAfterCycle, history[history.length - 1]);

  assert.equal(isValidCueId('match_start'), true);
  assert.equal(isValidCueId('pass_go_tycoon'), true);
  assert.equal(isValidCueId('build_landmark'), true);
  assert.equal(isValidCueId('takeover'), true);
  assert.equal(isValidCueId('angel_shield'), true);
  assert.equal(isValidCueId('world_travel'), true);
  assert.equal(isValidCueId('festival'), true);
  assert.equal(isValidCueId('nonexistent_cue'), false);

  // Mode-aware GO narration: Classic announces +$200, Tycoon Rush announces +$450
  assert.equal(getPassGoCueId('classic'), 'pass_go');
  assert.equal(getPassGoCueId('tycoon_rush'), 'pass_go_tycoon');
  for (const v of ANNOUNCER_CUES.pass_go_tycoon.variants) {
    assert.ok(
      /four/i.test(v.text) || v.text.includes('450'),
      `pass_go_tycoon variant must reflect $450 salary: ${v.text}`,
    );
    assert.equal(
      /two hundred/i.test(v.text),
      false,
      `pass_go_tycoon variant must never mention $200: ${v.text}`,
    );
  }
  for (const v of ANNOUNCER_CUES.build_hotel.variants) {
    assert.equal(
      /landmark/i.test(v.text),
      false,
      `build_hotel should not say Landmark (reserved for build_landmark): ${v.text}`,
    );
  }
});

test('3D board tile specs and display names match Tycoon Rush vs Classic rules', async () => {
  const { BOARD_SPACES, getSpaceDisplayName } = await import('./boardData');
  const { getSpaceDisplaySpec } = await import('../three/proceduralTextures');

  // Space 0 (GO): $200 in Classic vs $450 + Festival in Tycoon Rush
  const classicGo = getSpaceDisplaySpec(BOARD_SPACES[0], 'classic');
  assert.equal(classicGo.goSalary, 200);
  assert.deepEqual(classicGo.titleLines, ['COLLECT $200', 'AS YOU PASS']);
  assert.equal(classicGo.hasFestivalBadge, false);

  const tycoonGo = getSpaceDisplaySpec(BOARD_SPACES[0], 'tycoon_rush');
  assert.equal(tycoonGo.goSalary, 450);
  assert.deepEqual(tycoonGo.titleLines, ['COLLECT $450', 'AS YOU PASS']);
  assert.equal(tycoonGo.hasFestivalBadge, true);
  assert.ok(tycoonGo.subtitle?.includes('FESTIVAL'));

  // Space 20: Free Parking in Classic vs World Travel in Tycoon Rush
  const classicCorner20 = getSpaceDisplaySpec(BOARD_SPACES[20], 'classic');
  assert.equal(classicCorner20.isWorldTravel, false);
  assert.deepEqual(classicCorner20.titleLines, ['FREE', 'PARKING']);

  const tycoonCorner20 = getSpaceDisplaySpec(BOARD_SPACES[20], 'tycoon_rush');
  assert.equal(tycoonCorner20.isWorldTravel, true);
  assert.deepEqual(tycoonCorner20.titleLines, ['WORLD', 'TRAVEL']);
  assert.equal(tycoonCorner20.subtitle, 'FLY ANYWHERE');

  // Mode-aware display names for HUD & logs
  assert.equal(getSpaceDisplayName(20, 'classic'), 'Free Parking');
  assert.equal(getSpaceDisplayName(20, 'tycoon_rush'), 'World Travel');
  assert.equal(getSpaceDisplayName(20, 'tycoon_rush', true), 'World Travel');
  assert.equal(getSpaceDisplayName(0, 'tycoon_rush'), 'GO');
});

test('3D ownership markers, houses, and hotels render in owner color and dim when mortgaged', async () => {
  const THREE = await import('three');
  const { createOwnershipMarkerMesh, createHouseMesh, createHotelMesh } = await import(
    '../three/proceduralModels'
  );

  const countColorMatches = (group: import('three').Group, hex: string): number => {
    const target = new THREE.Color(hex);
    let matches = 0;
    group.traverse((obj) => {
      if ((obj as import('three').Mesh).isMesh) {
        const m = obj as import('three').Mesh;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          const std = mat as import('three').MeshStandardMaterial;
          if (std.emissive) {
            const dr = std.emissive.r - target.r;
            const dg = std.emissive.g - target.g;
            const db = std.emissive.b - target.b;
            if (dr * dr + dg * dg + db * db < 0.02) {
              matches += 1;
            }
          }
        }
      }
    });
    return matches;
  };

  const countMeshes = (group: import('three').Group): number => {
    let n = 0;
    group.traverse((obj) => {
      if ((obj as import('three').Mesh).isMesh) n += 1;
    });
    return n;
  };

  // Unimproved street shows house miniature (plinth+collar+body+roof+ridge+chimney+2 doors = 8 meshes)
  const unimprovedStreet = createOwnershipMarkerMesh('street', 1, '#c94a4a', false, false);
  assert.equal(unimprovedStreet.name, 'ownershipMarker');
  assert.equal(countMeshes(unimprovedStreet), 8);
  assert.ok(countColorMatches(unimprovedStreet, '#c94a4a') >= 3);

  // Improved street switches outer marker to pennant flag (plinth+collar+pole+finial+flag = 5 meshes)
  const improvedStreet = createOwnershipMarkerMesh('street', 1, '#d4a84f', false, true);
  assert.equal(countMeshes(improvedStreet), 5);
  assert.ok(countColorMatches(improvedStreet, '#d4a84f') >= 1);

  // Railroad locomotive and distinct Utility markers
  const railroad = createOwnershipMarkerMesh('railroad', 5, '#3e8e7e', false, false);
  const electric = createOwnershipMarkerMesh('utility', 12, '#5a7fc4', false, false);
  const waterWorks = createOwnershipMarkerMesh('utility', 28, '#5a7fc4', false, false);
  assert.ok(countMeshes(railroad) >= 8);
  assert.ok(countMeshes(electric) >= 6);
  assert.ok(countMeshes(waterWorks) >= 8);
  assert.ok(countColorMatches(railroad, '#3e8e7e') >= 3);
  assert.ok(countColorMatches(electric, '#5a7fc4') >= 3);
  assert.ok(countColorMatches(waterWorks, '#5a7fc4') >= 2);

  // Mortgaged marker desaturates/dims away from vivid owner color
  const mortgagedStreet = createOwnershipMarkerMesh('street', 1, '#c94a4a', true, false);
  assert.equal(countColorMatches(mortgagedStreet, '#c94a4a'), 0);

  // Built houses and hotels carry the owner's player color (and dim when mortgaged)
  const houseGold = createHouseMesh('#d4a84f', false);
  const houseBlue = createHouseMesh('#5a7fc4', false);
  const houseMort = createHouseMesh('#5a7fc4', true);
  assert.ok(countColorMatches(houseGold, '#d4a84f') >= 3);
  assert.ok(countColorMatches(houseBlue, '#5a7fc4') >= 3);
  assert.equal(countColorMatches(houseMort, '#5a7fc4'), 0);

  const hotelTeal = createHotelMesh('#3e8e7e', false);
  assert.ok(countColorMatches(hotelTeal, '#3e8e7e') >= 3);
});

test('announcer serves exclusively bundled static WAV clips with zero runtime API calls', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const {
    ANNOUNCER_CUES,
    PREWARM_CUE_ORDER,
    STATIC_ANNOUNCER_CLIPS,
    getAnnouncerClipUrls,
    getPlaybackClipUrls,
    getStaticClipUrls,
    isStaticAnnouncerUrl,
    resolveMatchAudioOutcome,
  } = await import('./announcerCues');

  const root = process.cwd();
  const entries = Object.values(STATIC_ANNOUNCER_CLIPS).flat();
  assert.ok(entries.length >= 20);

  for (const url of entries) {
    assert.ok(url.startsWith('/audio/announcer/'), `Expected static audio path, got ${url}`);
    const filePath = path.join(root, 'public', url.replace(/^\/+/, ''));
    assert.equal(fs.existsSync(filePath), true, `Missing static WAV clip: ${filePath}`);
    const stat = fs.statSync(filePath);
    assert.ok(stat.size > 1000, `Invalid WAV size for ${filePath}`);
  }

  assert.equal(getStaticClipUrls('your_turn').length, 3);
  assert.equal(getStaticClipUrls('match_start').length, 2);
  assert.equal(getStaticClipUrls('victory').length, 3);
  assert.deepEqual(getStaticClipUrls('build_landmark'), [
    '/audio/announcer/cue_build_landmark_Puck.wav',
  ]);

  // Every cue resolves strictly to local static WAV assets (never /api/announcer/clip)
  for (const cueId of PREWARM_CUE_ORDER) {
    for (const url of [...getAnnouncerClipUrls(cueId), ...getPlaybackClipUrls(cueId)]) {
      assert.equal(isStaticAnnouncerUrl(url), true, `Non-static URL returned for ${cueId}: ${url}`);
      assert.equal(url.includes('/api/'), false);
    }
  }
  assert.equal(ANNOUNCER_CUES.defeat.variants.length, 3);
  assert.equal(ANNOUNCER_CUES.defeat.voiceName, 'Puck');

  // Match audio outcome distinguishes human win vs human defeat cleanly
  const soloVsAi = [
    { id: 'p1', isAI: false },
    { id: 'p2', isAI: true },
  ];
  assert.equal(resolveMatchAudioOutcome(soloVsAi, 'p1'), 'victory');
  assert.equal(resolveMatchAudioOutcome(soloVsAi, 'p2'), 'defeat');
  assert.equal(resolveMatchAudioOutcome(soloVsAi, null), 'defeat');

  const passAndPlay = [
    { id: 'p1', isAI: false },
    { id: 'p2', isAI: false },
  ];
  assert.equal(resolveMatchAudioOutcome(passAndPlay, 'p2'), 'victory');

  const allAi = [
    { id: 'p1', isAI: true },
    { id: 'p2', isAI: true },
  ];
  assert.equal(resolveMatchAudioOutcome(allAi, 'p2'), 'victory');

  // Neither server.ts nor announcerEngine.ts makes any Gemini or runtime TTS API calls
  const serverSource = fs.readFileSync(path.join(root, 'server.ts'), 'utf8');
  assert.equal(serverSource.includes('/api/announcer/clip'), false);
  assert.equal(serverSource.includes('@google/genai'), false);
  assert.equal(serverSource.includes('GEMINI_API_KEY'), false);

  const engineSource = fs.readFileSync(path.join(root, 'src/audio/announcerEngine.ts'), 'utf8');
  assert.equal(engineSource.includes('GEMINI_API_KEY'), false);
  assert.equal(engineSource.includes('@google/genai'), false);
  assert.equal(engineSource.includes('/api/announcer/clip'), false);
  assert.equal(engineSource.includes('getStaticClipUrls'), true);
});

test('submitTradeOffer transfers property ownership for cash and rejects one-sided or invalid offers', () => {
  const base = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 2));
  base.ownership[3] = { ownerId: 'p2', houses: 0, mortgaged: false }; // Baltic Ave ($60) owned by AI

  // 1. Valid cash-for-property purchase transfers ownership & updates both balances
  const buyRes = submitTradeOffer(base, {
    fromPlayerId: 'p1',
    toPlayerId: 'p2',
    offerCash: 150,
    requestCash: 0,
    offerProperties: [],
    requestProperties: [3],
    offerJailCards: 0,
    requestJailCards: 0,
  });
  assert.equal(buyRes.accepted, true);
  assert.notEqual(buyRes.nextState, base);
  assert.equal(buyRes.nextState.ownership[3]?.ownerId, 'p1');
  assert.equal(buyRes.nextState.players[0].cash, 1350);
  assert.equal(buyRes.nextState.players[1].cash, 1650);
  assert.ok(buyRes.nextState.logs[0].text.includes('Baltic'));

  // 2. Mortgaged property traded for cash preserves mortgaged status while transferring ownership
  const mortgagedBase = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 2));
  mortgagedBase.ownership[5] = { ownerId: 'p2', houses: 0, mortgaged: true };
  const mortRes = submitTradeOffer(mortgagedBase, {
    fromPlayerId: 'p1',
    toPlayerId: 'p2',
    offerCash: 350,
    requestCash: 0,
    offerProperties: [],
    requestProperties: [5],
    offerJailCards: 0,
    requestJailCards: 0,
  });
  assert.equal(mortRes.accepted, true);
  assert.equal(mortRes.nextState.ownership[5]?.ownerId, 'p1');
  assert.equal(mortRes.nextState.ownership[5]?.mortgaged, true);

  // 3. One-sided cash giveaway (forgot to select partner's property) MUST be rejected, never steal cash
  const giveawayRes = submitTradeOffer(base, {
    fromPlayerId: 'p1',
    toPlayerId: 'p2',
    offerCash: 200,
    requestCash: 0,
    offerProperties: [],
    requestProperties: [],
    offerJailCards: 0,
    requestJailCards: 0,
  });
  assert.equal(giveawayRes.accepted, false);
  assert.equal(giveawayRes.nextState, base);
  assert.equal(giveawayRes.nextState.players[0].cash, 1500);

  // 4. Unaffordable cash offer MUST be rejected
  const brokeRes = submitTradeOffer(base, {
    fromPlayerId: 'p1',
    toPlayerId: 'p2',
    offerCash: 5000,
    requestCash: 0,
    offerProperties: [],
    requestProperties: [3],
    offerJailCards: 0,
    requestJailCards: 0,
  });
  assert.equal(brokeRes.accepted, false);
  assert.equal(brokeRes.nextState, base);
  assert.equal(brokeRes.nextState.ownership[3]?.ownerId, 'p2');

  // 5. NaN cash or unowned/non-tradable property MUST be rejected safely
  const nanRes = submitTradeOffer(base, {
    fromPlayerId: 'p1',
    toPlayerId: 'p2',
    offerCash: Number.NaN,
    requestCash: 0,
    offerProperties: [],
    requestProperties: [3],
    offerJailCards: 0,
    requestJailCards: 0,
  });
  assert.equal(nanRes.accepted, false);
  assert.equal(nanRes.nextState, base);

  const unownedRes = submitTradeOffer(base, {
    fromPlayerId: 'p1',
    toPlayerId: 'p2',
    offerCash: 200,
    requestCash: 0,
    offerProperties: [],
    requestProperties: [1],
    offerJailCards: 0,
    requestJailCards: 0,
  });
  assert.equal(unownedRes.accepted, false);
  assert.equal(unownedRes.nextState, base);
});

test('AI initiates trade offers to complete color sets, respects cooldowns, and handles human accept/decline', () => {
  const base = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 3));
  base.turnNumber = 4;
  // AI p2 (Arthur) owns 2/3 Orange (16, 18) and Human p1 (Victoria) owns New York Ave (19, $200)
  base.ownership[16] = { ownerId: 'p2', houses: 0, mortgaged: false };
  base.ownership[18] = { ownerId: 'p2', houses: 0, mortgaged: false };
  base.ownership[19] = { ownerId: 'p1', houses: 0, mortgaged: false };

  const offer = generateAiTradeOffer(base, 'p2');
  assert.ok(offer, 'AI should generate a trade offer for the missing Orange street');
  assert.equal(offer.fromPlayerId, 'p2');
  assert.equal(offer.toPlayerId, 'p1');
  assert.deepEqual(offer.requestProperties, [19]);
  assert.ok(offer.offerCash >= 240);

  // attemptAiTradeOnEndTurn opens TRADE_RESPONSE prompt for human and sets cooldown
  const prompted = attemptAiTradeOnEndTurn(base, 'p2');
  assert.equal(prompted.pendingPrompt?.type, 'TRADE_RESPONSE');
  assert.equal(prompted.aiTradeCooldownUntilTurn?.p2, 8);

  // Declining clears prompt, preserves ownership, logs decline, and keeps cooldown active
  const declined = respondToTradePrompt(prompted, false);
  assert.equal(declined.pendingPrompt, null);
  assert.equal(declined.ownership[19]?.ownerId, 'p1');
  assert.ok(declined.logs[0].text.includes('declined'));
  assert.equal(generateAiTradeOffer(declined, 'p2'), null);

  // Accepting transfers ownership, adjusts cash, and clears prompt
  const accepted = respondToTradePrompt(prompted, true);
  assert.equal(accepted.pendingPrompt, null);
  assert.equal(accepted.ownership[19]?.ownerId, 'p2');
  assert.equal(accepted.players[0].cash, 1500 + offer.offerCash);
  assert.equal(accepted.players[1].cash, 1500 - offer.offerCash);

  // AI-to-AI mutual trade executes cleanly without opening a human modal
  const aiVsAi = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 3));
  aiVsAi.turnNumber = 4;
  aiVsAi.ownership[1] = { ownerId: 'p2', houses: 0, mortgaged: false }; // Brown 1
  aiVsAi.ownership[3] = { ownerId: 'p3', houses: 0, mortgaged: false }; // Brown 2 owned by AI p3
  const afterAiTrade = attemptAiTradeOnEndTurn(aiVsAi, 'p2');
  assert.equal(afterAiTrade.pendingPrompt, null);
  assert.equal(afterAiTrade.ownership[3]?.ownerId, 'p2');
});

test('formatTileLabelLines wraps all 40 board spaces cleanly for high-contrast 3D tile textures', async () => {
  const { formatTileLabelLines } = await import('../three/proceduralTextures');

  for (const space of BOARD_SPACES) {
    if (
      space.kind === 'go' ||
      space.kind === 'jail' ||
      space.kind === 'free_parking' ||
      space.kind === 'go_to_jail'
    ) {
      continue;
    }
    const lines = formatTileLabelLines(space.name);
    assert.ok(lines.length >= 1 && lines.length <= 3, `Expected 1-3 lines for ${space.name}`);
    for (const line of lines) {
      assert.ok(line.trim().length > 0);
      assert.equal(line, line.toUpperCase());
    }
  }

  assert.deepEqual(formatTileLabelLines('St. Charles Place'), ['ST. CHARLES', 'PLACE']);
  assert.deepEqual(formatTileLabelLines('New York Avenue'), ['NEW YORK', 'AVENUE']);
  assert.deepEqual(formatTileLabelLines('B. & O. Railroad'), ['B. & O.', 'RAILROAD']);
  assert.deepEqual(formatTileLabelLines('North Carolina Avenue'), ['NORTH', 'CAROLINA', 'AVENUE']);
  assert.deepEqual(formatTileLabelLines('Mediterranean Avenue'), ['MEDITERRANEAN', 'AVENUE']);
});

test('Tycoon Rush initializes with $4,000 cash, 3 Odd/Even charges, 1 Angel Card, Bank Loan ready, and Tycoon decks', () => {
  const state = createInitialGameState(DEFAULT_LOBBY_SLOTS, Math.random, 'tycoon_rush');
  assert.equal(state.gameMode, 'tycoon_rush');
  assert.equal(state.chanceDeck.length, TYCOON_CHANCE_CARDS.length);
  assert.equal(state.communityDeck.length, TYCOON_COMMUNITY_CARDS.length);
  assert.equal(state.festivalSpaceIndex, null);
  assert.equal(state.festivalMultiplier, 1);

  for (const p of state.players) {
    assert.equal(p.cash, 4000);
    assert.equal(p.oddEvenCharges, 3);
    assert.equal(p.angelCards, 1);
    assert.equal(p.bankLoanUsed, false);
  }
});

test('Tycoon Rush precision dice parity enforces Odd/Even totals and consumes 1 charge', () => {
  for (let i = 0; i < 40; i++) {
    const r = () => (i * 0.023 + 0.01) % 1;
    const oddRoll = rollDiceValues(r, { gameMode: 'tycoon_rush', power: 0.85, parity: 'odd' });
    assert.equal(oddRoll.total % 2, 1, `Expected odd total, got ${oddRoll.total}`);

    const evenRoll = rollDiceValues(r, { gameMode: 'tycoon_rush', power: 0.2, parity: 'even' });
    assert.equal(evenRoll.total % 2, 0, `Expected even total, got ${evenRoll.total}`);
  }

  let state = createInitialGameState(DEFAULT_LOBBY_SLOTS, Math.random, 'tycoon_rush');
  state = setArmedParityBoost(state, 'even');
  assert.equal(state.armedParityBoost, 'even');

  const outcome = applyDiceRoll(state, { d1: 4, d2: 2, total: 6, isDoubles: false });
  assert.equal(outcome.state.players[0].oddEvenCharges, 2);
  assert.equal(outcome.state.armedParityBoost, null);
});

test('Tycoon Rush instant multi-tier build and Landmark crowning work without a full color set', () => {
  let state = createInitialGameState(DEFAULT_LOBBY_SLOTS, Math.random, 'tycoon_rush');
  // Land on Park Place (37: price $350, houseCost $200, hotel rent $1500)
  state.players[0].position = 37;
  state = resolveLandedSpace(state);
  assert.equal(state.pendingPrompt?.type, 'TYCOON_BUILD');
  assert.equal(state.pendingPrompt.isUpgrade, false);

  // Build Grand Hotel (tier 3) immediately without owning Boardwalk!
  state = confirmTycoonBuild(state, 3, false);
  assert.equal(state.ownership[37]?.ownerId, 'p1');
  assert.equal(state.ownership[37]?.houses, 3);
  assert.equal(state.ownership[37]?.isLandmark, false);
  assert.equal(state.players[0].cash, 4000 - (350 + 3 * 200));
  assert.equal(calculateRent(state, 37, 7), 1500);

  // Revisit own Grand Hotel -> offers Landmark upgrade
  state = { ...state, phase: 'MOVING', pendingPrompt: null };
  state = resolveLandedSpace(state);
  assert.equal(state.pendingPrompt?.type, 'TYCOON_BUILD');
  assert.equal(state.pendingPrompt.isUpgrade, true);

  state = confirmTycoonBuild(state, 3, true);
  assert.equal(state.ownership[37]?.isLandmark, true);
  // Landmark rent is 1.5x Grand Hotel ($1500 * 1.5 = $2250)
  assert.equal(calculateRent(state, 37, 7), 2250);
});

test('Tycoon Rush Angel Card waives rent, offers Hostile Takeover, and Landmarks block Takeover', () => {
  let state = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 2), Math.random, 'tycoon_rush');
  // p2 owns St. James Place (16: price $180, houseCost $100) at Villa (tier 1)
  state.ownership[16] = { ownerId: 'p2', houses: 1, mortgaged: false, isLandmark: false };
  state.players[0].position = 16;

  // p1 lands on rival street -> Angel Defense prompt because p1 holds 1 Angel Card
  state = resolveLandedSpace(state);
  assert.equal(state.pendingPrompt?.type, 'ANGEL_DEFENSE');
  const rent = state.pendingPrompt.rentAmount;
  assert.ok(rent > 0);

  // Use Angel Card -> waives rent ($0 lost), decrements Angel Card, and immediately offers Takeover
  state = resolveAngelDefense(state, true);
  assert.equal(state.players[0].cash, 4000);
  assert.equal(state.players[0].angelCards, 0);
  assert.equal(state.pendingPrompt?.type, 'TAKEOVER');
  const expectedCost = getTycoonTakeoverCost(BOARD_SPACES[16], state.ownership[16]);
  assert.equal(expectedCost, (180 + 100) * 2);
  assert.equal(state.pendingPrompt.cost, expectedCost);

  // Execute Hostile Takeover -> p1 owns St. James keeping Villa, p2 gets 100% of the 2x buyout ($560)
  state = executeTycoonTakeover(state, false);
  assert.equal(state.ownership[16]?.ownerId, 'p1');
  assert.equal(state.ownership[16]?.houses, 1);
  assert.equal(state.players[0].cash, 4000 - expectedCost);
  assert.equal(state.players[1].cash, 4000 + expectedCost);

  // Verify Buyout + Crown Landmark combo pays full 2x buyout to previous owner and Landmark fee to Bank
  let comboState = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 2), Math.random, 'tycoon_rush');
  comboState.players[0].angelCards = 0;
  comboState.ownership[16] = { ownerId: 'p2', houses: 3, mortgaged: false, isLandmark: false };
  comboState.players[0].position = 16;
  comboState = resolveLandedSpace(comboState);
  assert.equal(comboState.pendingPrompt?.type, 'TAKEOVER');
  const comboCost = comboState.pendingPrompt.cost;
  const comboLmCost = comboState.pendingPrompt.landmarkUpgradeCost ?? 0;
  assert.equal(comboCost, (180 + 3 * 100) * 2);
  assert.ok(comboLmCost > 0);
  const p1Before = comboState.players[0].cash;
  const p2Before = comboState.players[1].cash;
  comboState = executeTycoonTakeover(comboState, true);
  assert.equal(comboState.ownership[16]?.ownerId, 'p1');
  assert.equal(comboState.ownership[16]?.isLandmark, true);
  assert.equal(comboState.players[0].cash, p1Before - comboCost - comboLmCost);
  assert.equal(comboState.players[1].cash, p2Before + comboCost);

  // Verify Landmark is immune to Hostile Takeover
  let lmState = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 2), Math.random, 'tycoon_rush');
  lmState.players[0].angelCards = 0;
  lmState.players[0].cash = 5000;
  lmState.ownership[16] = { ownerId: 'p2', houses: 3, mortgaged: false, isLandmark: true };
  lmState.players[0].position = 16;
  lmState = resolveLandedSpace(lmState);
  assert.equal(lmState.pendingPrompt, null, 'Landmark must never trigger Takeover prompt');

  // Verify Railroads (5) and Utilities (28: Water Works) are immune to Hostile Takeover
  for (const protectedIdx of [5, 28]) {
    let protState = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 2), Math.random, 'tycoon_rush');
    protState.players[0].cash = 5000;
    protState.ownership[protectedIdx] = { ownerId: 'p2', houses: 0, mortgaged: false, isLandmark: false };
    assert.equal(isTycoonTakeoverEligible(BOARD_SPACES[protectedIdx], protState.ownership[protectedIdx]), false);
    assert.equal(getTycoonTakeoverCost(BOARD_SPACES[protectedIdx], protState.ownership[protectedIdx]), Infinity);

    // First test with Angel Card waived -> still no Takeover prompt
    protState.players[0].position = protectedIdx;
    protState = resolveLandedSpace(protState);
    assert.equal(protState.pendingPrompt?.type, 'ANGEL_DEFENSE');
    protState = resolveAngelDefense(protState, true);
    assert.equal(protState.pendingPrompt, null, `${BOARD_SPACES[protectedIdx].name} must not trigger Takeover after Angel Card`);

    // Second test paying rent directly (0 Angel Cards) -> still no Takeover prompt
    let noAngelState = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 2), Math.random, 'tycoon_rush');
    noAngelState.players[0].angelCards = 0;
    noAngelState.players[0].cash = 5000;
    noAngelState.ownership[protectedIdx] = { ownerId: 'p2', houses: 0, mortgaged: false, isLandmark: false };
    noAngelState.players[0].position = protectedIdx;
    noAngelState = resolveLandedSpace(noAngelState);
    assert.equal(noAngelState.pendingPrompt, null, `${BOARD_SPACES[protectedIdx].name} must never trigger Takeover prompt`);
  }
});

test('Tycoon Rush World Travel, Festival 2x-4x multiplier, and Double-or-Nothing mini-game work', () => {
  let state = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 2), Math.random, 'tycoon_rush');
  state.ownership[1] = { ownerId: 'p1', houses: 1, mortgaged: false, isLandmark: false };

  // 1. Landing on Free Parking (20) triggers WORLD_TRAVEL
  state.players[0].position = 20;
  state = resolveLandedSpace(state);
  assert.equal(state.pendingPrompt?.type, 'WORLD_TRAVEL');

  // Fly from 20 to GO (0) -> passes GO and collects $450 Tycoon GO salary
  const travel = executeWorldTravel(state, 0);
  assert.equal(travel.moved, true);
  assert.equal(travel.passedGo, true);
  assert.equal(travel.state.players[0].position, 0);
  assert.equal(travel.state.players[0].cash, 4450);

  // Landing on GO triggers FESTIVAL_PICK since p1 owns space 1
  let festState = resolveLandedSpace(travel.state);
  assert.equal(festState.pendingPrompt?.type, 'FESTIVAL_PICK');
  const baseRent = calculateRent(festState, 1, 7);

  festState = hostFestivalOnSpace(festState, 1);
  assert.equal(festState.festivalSpaceIndex, 1);
  assert.equal(festState.festivalMultiplier, 2);
  assert.equal(calculateRent(festState, 1, 7), baseRent * 2);

  // Re-hosting on same space stacks to 3x -> 4x cap
  festState = { ...festState, pendingPrompt: { type: 'FESTIVAL_PICK', playerId: 'p1' } };
  festState = hostFestivalOnSpace(festState, 1);
  assert.equal(festState.festivalMultiplier, 3);
  festState = { ...festState, pendingPrompt: { type: 'FESTIVAL_PICK', playerId: 'p1' } };
  festState = hostFestivalOnSpace(festState, 1);
  assert.equal(festState.festivalMultiplier, 4);

  // 3. Double-or-Nothing coin flip mini-game: $200 -> $400 -> cashout
  let mgState = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 2), Math.random, 'tycoon_rush');
  mgState.pendingPrompt = {
    type: 'MINI_GAME',
    miniGame: {
      playerId: 'p1',
      currentPot: 0,
      round: 1,
      status: 'ready',
      lastFlip: null,
      lastChoice: null,
    },
  };
  mgState = playMiniGameFlip(mgState, 'heads', () => 0.1); // heads -> win $200
  assert.equal(mgState.pendingPrompt?.type, 'MINI_GAME');
  assert.equal(mgState.pendingPrompt.miniGame.currentPot, 200);
  mgState = playMiniGameFlip(mgState, 'tails', () => 0.9); // tails -> win $400
  assert.equal(mgState.pendingPrompt?.type, 'MINI_GAME');
  assert.equal(mgState.pendingPrompt.miniGame.currentPot, 400);
  mgState = cashOutMiniGame(mgState);
  assert.equal(mgState.pendingPrompt, null);
  assert.equal(mgState.players[0].cash, 4400);
});

test('Tycoon Rush instant monopoly victories trigger for Tourism (4 RR), Line, and Triple Color', () => {
  // 1. Tourism Monopoly: all 4 railroads (5, 15, 25, 35)
  let rrState = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 2), Math.random, 'tycoon_rush');
  for (const idx of [5, 15, 25, 35]) {
    rrState.ownership[idx] = { ownerId: 'p1', houses: 0, mortgaged: false };
  }
  const progRR = getPlayerMonopolyProgress(rrState, 'p1');
  assert.equal(progRR.railroadsOwned, 4);
  rrState = checkTycoonVictory(rrState, 'p1');
  assert.equal(rrState.phase, 'GAME_OVER');
  assert.equal(rrState.winnerId, 'p1');
  assert.ok(rrState.victoryReason?.includes('Tourism'));

  // 2. Line Monopoly: South Row (1, 3, 5, 6, 8, 9)
  let lineState = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 2), Math.random, 'tycoon_rush');
  for (const idx of [1, 3, 5, 6, 8, 9]) {
    lineState.ownership[idx] = { ownerId: 'p2', houses: 0, mortgaged: false };
  }
  lineState = checkTycoonVictory(lineState, 'p2');
  assert.equal(lineState.phase, 'GAME_OVER');
  assert.equal(lineState.winnerId, 'p2');
  assert.ok(lineState.victoryReason?.includes('Line'));

  // 3. Triple Color Monopoly: Brown (1,3) + Dark Blue (37,39) + Pink (11,13,14)
  let colorState = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 2), Math.random, 'tycoon_rush');
  for (const idx of [1, 3, 11, 13, 14, 37, 39]) {
    colorState.ownership[idx] = { ownerId: 'p1', houses: 0, mortgaged: false };
  }
  colorState = checkTycoonVictory(colorState, 'p1');
  assert.equal(colorState.phase, 'GAME_OVER');
  assert.equal(colorState.winnerId, 'p1');
  assert.ok(colorState.victoryReason?.includes('Triple Color'));
});

test('3D Golden Landmark monument builds a multi-part composite spire in owner color', async () => {
  const { createLandmarkMesh } = await import('../three/proceduralModels');
  const landmark = createLandmarkMesh('#c94a4a', false);
  let meshCount = 0;
  landmark.traverse((obj) => {
    if ((obj as import('three').Mesh).isMesh) meshCount += 1;
  });
  assert.equal(landmark.name, 'tycoonLandmark');
  assert.ok(meshCount >= 10, `Expected composite landmark with >= 10 meshes, got ${meshCount}`);
});

test('Dynamic portrait system maps distinct luxury avatars and computes live player mood states', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { AVATAR_ORDER, AVATAR_SPECS, computePortraitMood, getDefaultAvatarForPlayer } =
    await import('./portraits');

  assert.equal(AVATAR_ORDER.length, 6);
  for (const id of AVATAR_ORDER) {
    assert.ok(AVATAR_SPECS[id].title.length > 0);
    assert.ok(AVATAR_SPECS[id].role.length > 0);
    assert.equal(AVATAR_SPECS[id].monogram.length, 1);
  }

  // Verify generated portrait files exist on disk and are non-empty
  const imgDir = path.resolve(process.cwd(), 'src/assets/images');
  const files = fs.readdirSync(imgDir).filter((f) => f.startsWith('avatar_') && f.endsWith('.jpg'));
  assert.equal(files.length, 6);
  for (const f of files) {
    const stat = fs.statSync(path.join(imgDir, f));
    assert.ok(stat.size > 10_000, `Expected non-empty avatar image ${f}`);
  }

  // Verify distinct default avatars for the 4 default lobby players
  const state = createInitialGameState(DEFAULT_LOBBY_SLOTS, Math.random, 'tycoon_rush');
  const assigned = state.players.map((p) => p.avatar ?? getDefaultAvatarForPlayer(p.id, p.token));
  assert.equal(new Set(assigned).size, 4);

  const p1 = state.players[0];
  assert.equal(computePortraitMood({ player: p1, isCurrent: true }).mood, 'active');
  assert.equal(computePortraitMood({ player: p1, isCurrent: false }).mood, 'idle');
  assert.equal(
    computePortraitMood({ player: p1, isCurrent: true, cashDelta: 250 }).mood,
    'celebrating',
  );
  assert.equal(
    computePortraitMood({ player: p1, isCurrent: false, cashDelta: -180 }).mood,
    'stressed',
  );
  assert.equal(
    computePortraitMood({ player: { ...p1, cash: 90 }, isCurrent: true }).mood,
    'stressed',
  );
  assert.equal(
    computePortraitMood({ player: { ...p1, inJail: true }, isCurrent: true, cashDelta: 100 }).mood,
    'jailed',
  );
  assert.equal(
    computePortraitMood({ player: { ...p1, bankrupt: true }, isCurrent: true, isWinner: true })
      .mood,
    'bankrupt',
  );
  assert.equal(
    computePortraitMood({ player: p1, isCurrent: false, isWinner: true }).mood,
    'celebrating',
  );
});

test('Tycoon Rush soundEngine methods exist and safely no-op outside browser AudioContext', async () => {
  const { soundEngine } = await import('../audio/soundEngine');
  const methods = [
    () => soundEngine.playVictoryFanfare('classic'),
    () => soundEngine.playVictoryFanfare('tycoon_rush'),
    () => soundEngine.playDefeatFanfare('classic'),
    () => soundEngine.playDefeatFanfare('tycoon_rush'),
    () => soundEngine.playBankruptStinger(),
    () => soundEngine.playLandmarkCrown(),
    () => soundEngine.playTakeoverImpact(),
    () => soundEngine.playAngelChime(),
    () => soundEngine.playWorldTravelWhoosh(),
    () => soundEngine.playFestivalFanfare(),
    () => soundEngine.playCoinFlip(),
    () => soundEngine.playCoinOutcome(true),
    () => soundEngine.playCoinOutcome(false),
    () => soundEngine.playParityToggle('odd'),
    () => soundEngine.playParityToggle('even'),
    () => soundEngine.playParityToggle(null),
  ];

  for (const invoke of methods) {
    assert.doesNotThrow(invoke);
  }
});

test('Tycoon Rush emergency Bank Loan grants +$1,000 once per match, is blocked in Classic, and rescues debt', () => {
  const classic = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 2), Math.random, 'classic');
  assert.equal(canTakeTycoonBankLoan(classic, 'p1'), false);
  assert.equal(takeTycoonBankLoan(classic, 'p1').players[0].cash, 1500);

  let state = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 2), Math.random, 'tycoon_rush');
  assert.equal(canTakeTycoonBankLoan(state, 'p1'), true);

  // Use loan once -> +$1,000 and marks bankLoanUsed
  state = takeTycoonBankLoan(state, 'p1');
  assert.equal(state.players[0].cash, 5000);
  assert.equal(state.players[0].bankLoanUsed, true);
  assert.equal(canTakeTycoonBankLoan(state, 'p1'), false);

  // Second attempt is ignored
  const duplicate = takeTycoonBankLoan(state, 'p1');
  assert.equal(duplicate.players[0].cash, 5000);

  // p2 owes $900 debt with $100 cash -> emergency loan covers debt cleanly without liquidating owned deed
  let debtState = createInitialGameState(DEFAULT_LOBBY_SLOTS.slice(0, 2), Math.random, 'tycoon_rush');
  debtState.players[1].cash = 100;
  debtState.ownership[1] = { ownerId: 'p2', houses: 1, mortgaged: false, isLandmark: false };
  debtState.phase = 'ACTION';
  debtState.pendingPrompt = {
    type: 'DEBT',
    debt: {
      debtorId: 'p2',
      creditorId: 'p1',
      amount: 900,
      reason: 'Rent for Boardwalk',
    },
  };

  // AI debt rescue draws emergency Bank Loan first instead of selling/mortgaging space 1
  const rescuedAi = runAiDebtLiquidation(debtState, 'p2', 900);
  assert.equal(rescuedAi.players[1].cash, 1100);
  assert.equal(rescuedAi.players[1].bankLoanUsed, true);
  assert.equal(rescuedAi.ownership[1]?.houses, 1);
  assert.equal(rescuedAi.ownership[1]?.mortgaged, false);

  const settled = settlePendingDebt(rescuedAi);
  assert.equal(settled.pendingPrompt, null);
  assert.equal(settled.players[1].cash, 200);
  assert.equal(settled.players[0].cash, 4900);
});

test('getLeaderboardRankings ranks players by total net worth (cash + properties/buildings/landmarks) with bankrupt players last', async () => {
  const { getLeaderboardRankings, getPlayerNetWorth, getPlayerPropertyValue, getTycoonLandmarkCost } =
    await import('./engine');
  const { BOARD_SPACES } = await import('./boardData');

  // 1. Fresh game: all 4 players tied at rank #1 with $4,000 cash and $0 properties
  const fresh = createInitialGameState(DEFAULT_LOBBY_SLOTS, Math.random, 'tycoon_rush');
  const initialRankings = getLeaderboardRankings(fresh);
  assert.equal(initialRankings.length, 4);
  for (const row of initialRankings) {
    assert.equal(row.rank, 1);
    assert.equal(row.cash, 4000);
    assert.equal(row.propertyValue, 0);
    assert.equal(row.netWorth, 4000);
    assert.equal(row.sharePercent, 25);
  }

  // 2. Diverse portfolios: cash + unmortgaged deeds + houses + mortgaged deed + Golden Landmark + bankrupt
  const state = createInitialGameState(DEFAULT_LOBBY_SLOTS, Math.random, 'tycoon_rush');
  // p1: $1,200 cash + Boardwalk ($400) with 3 buildings (3 * $200 = $600) + Golden Landmark ($300) = $2,500
  state.players[0].cash = 1200;
  state.ownership[39] = { ownerId: 'p1', houses: 3, mortgaged: false, isLandmark: true };
  // p2: $3,500 cash + Reading RR mortgaged ($100 mortgage value) = $3,600 (leader!)
  state.players[1].cash = 3500;
  state.ownership[5] = { ownerId: 'p2', houses: 0, mortgaged: true, isLandmark: false };
  // p3: $1,000 cash + Mediterranean ($60) + Baltic ($60) full color set = $1,120
  state.players[2].cash = 1000;
  state.ownership[1] = { ownerId: 'p3', houses: 0, mortgaged: false, isLandmark: false };
  state.ownership[3] = { ownerId: 'p3', houses: 0, mortgaged: false, isLandmark: false };
  // p4: bankrupt ($0 net worth, always ranked last)
  state.players[3].cash = 0;
  state.players[3].bankrupt = true;

  const rankings = getLeaderboardRankings(state);
  assert.deepEqual(
    rankings.map((r) => r.player.id),
    ['p2', 'p1', 'p3', 'p4'],
  );
  assert.deepEqual(
    rankings.map((r) => r.rank),
    [1, 2, 3, 4],
  );

  // Verify exact math matches getPlayerNetWorth for every player
  const expectedBoardwalkLandmark = getTycoonLandmarkCost(BOARD_SPACES[39]);
  assert.equal(getPlayerPropertyValue(state, 'p1'), 400 + 3 * 200 + expectedBoardwalkLandmark);
  assert.equal(rankings[0].netWorth, 3600);
  assert.equal(rankings[0].propertyValue, 100);
  assert.equal(rankings[1].netWorth, 1200 + 400 + 600 + expectedBoardwalkLandmark);
  assert.equal(rankings[1].landmarkCount, 1);
  assert.equal(rankings[2].netWorth, 1120);
  assert.equal(rankings[2].monopolyCount, 1);
  assert.equal(rankings[3].netWorth, 0);
  assert.equal(rankings[3].player.bankrupt, true);

  for (const row of rankings) {
    assert.equal(row.cash + row.propertyValue, row.netWorth);
    assert.equal(row.netWorth, getPlayerNetWorth(state, row.player.id));
  }
});









