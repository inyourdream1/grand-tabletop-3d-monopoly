export type AnnouncerCueId =
  | 'match_start'
  | 'your_turn'
  | 'double'
  | 'triple_double_jail'
  | 'pass_go'
  | 'pass_go_tycoon'
  | 'buy_prompt'
  | 'sold'
  | 'takeover'
  | 'build_house'
  | 'build_hotel'
  | 'build_landmark'
  | 'rent_gain'
  | 'rent_pay'
  | 'angel_shield'
  | 'world_travel'
  | 'festival'
  | 'chance'
  | 'community_chest'
  | 'jail'
  | 'jail_free'
  | 'bankrupt'
  | 'victory'
  | 'defeat';

export type AnnouncerVoiceName = 'Puck' | 'Kore' | 'Charon' | 'Fenrir' | 'Zephyr';

export interface AnnouncerCueVariant {
  text: string;
  style: string;
  voiceName: AnnouncerVoiceName;
}

export interface AnnouncerCueDefinition {
  id: AnnouncerCueId;
  text: string;
  style: string;
  voiceName: AnnouncerVoiceName;
  variants: AnnouncerCueVariant[];
  priority: number;
  cooldownMs: number;
}

export const LETS_GET_RICH_SYSTEM_STYLE =
  'Upbeat, charismatic arcade game-show host in the style of a lively mobile board game. Crisp studio clarity, snappy pacing, bright upward inflections, zero dead air.';

function defineCue(
  id: AnnouncerCueId,
  priority: number,
  cooldownMs: number,
  variants: [AnnouncerCueVariant, ...AnnouncerCueVariant[]],
): AnnouncerCueDefinition {
  const primary = variants[0];
  return {
    id,
    text: primary.text,
    style: primary.style,
    voiceName: primary.voiceName,
    variants,
    priority,
    cooldownMs,
  };
}

export const ANNOUNCER_CUES: Record<AnnouncerCueId, AnnouncerCueDefinition> = {
  match_start: defineCue('match_start', 9, 4000, [
    {
      text: "Welcome! Let's get rich!",
      style:
        'Energetic arcade game-show host, bright welcoming excitement, crisp studio voice, under 1.5 seconds.',
      voiceName: 'Puck',
    },
    {
      text: "Showtime! Let's roll and rule!",
      style:
        'Charismatic upbeat game-show announcer, hyped kick-off energy, snappy delivery.',
      voiceName: 'Puck',
    },
    {
      text: "Table's hot! Time to build an empire!",
      style:
        'Lively mobile board-game host, inviting theatrical excitement, bright upward cadence.',
      voiceName: 'Puck',
    },
  ]),

  your_turn: defineCue('your_turn', 4, 5000, [
    {
      text: 'Your turn! Roll the dice!',
      style:
        'Snappy upbeat mobile board-game announcer, cheerful upward inflection, crisp and brisk.',
      voiceName: 'Puck',
    },
    {
      text: "You're up! Let's see some luck!",
      style:
        'Playful encouraging arcade game-show host, bright conversational punch, quick pace.',
      voiceName: 'Puck',
    },
    {
      text: 'Your move, high roller!',
      style:
        'Confident charismatic board-game host, warm grin in the voice, snappy short delivery.',
      voiceName: 'Puck',
    },
    {
      text: "Step right up! Give 'em a roll!",
      style:
        'Lively carnival game-show announcer, energetic inviting lift, under 1.5 seconds.',
      voiceName: 'Puck',
    },
  ]),

  double: defineCue('double', 8, 1800, [
    {
      text: 'Double!',
      style:
        'High-energy celebratory game-show shout, punchy excited exclamation, bright smiling tone.',
      voiceName: 'Puck',
    },
    {
      text: 'Doubles! Roll again!',
      style:
        'Thrilled arcade announcer, quick triumphant bounce, bright upward snap.',
      voiceName: 'Puck',
    },
    {
      text: 'Twin dice! Bonus roll!',
      style:
        'Playful hyped game-show host, sparkling excitement, fast crisp delivery.',
      voiceName: 'Puck',
    },
    {
      text: 'Jackpot pair! Keep rolling!',
      style:
        'Ecstatic board-game announcer, big smiling surge of energy, snappy finish.',
      voiceName: 'Puck',
    },
  ]),

  triple_double_jail: defineCue('triple_double_jail', 9, 3000, [
    {
      text: 'Three doubles! Straight to Jail!',
      style:
        'Playful dramatic arcade announcer, astonished rising pitch then comical drop on Jail.',
      voiceName: 'Puck',
    },
    {
      text: 'Too lucky! Triple doubles, lock it down!',
      style:
        'Mischievous theatrical game-show host, cheeky surprise and punchy dramatic twist.',
      voiceName: 'Puck',
    },
    {
      text: 'Hat trick of doubles! Off to Jail!',
      style:
        'Animated playful sports-meets-gameshow announcer, amused shock and crisp finish.',
      voiceName: 'Puck',
    },
  ]),

  pass_go: defineCue('pass_go', 7, 2500, [
    {
      text: 'Passing GO! Plus two hundred!',
      style:
        'Jubilant celebratory game-show host, rising triumphant excitement, snappy delivery.',
      voiceName: 'Puck',
    },
    {
      text: 'Payday! Two hundred crisp bills!',
      style:
        'Delighted arcade announcer, sparkling cheerful momentum, punchy crisp cadence.',
      voiceName: 'Puck',
    },
    {
      text: 'GO bonus! Stack that cash!',
      style:
        'Upbeat high-energy mobile game host, celebratory bright lift, short and punchy.',
      voiceName: 'Puck',
    },
    {
      text: 'Around the corner, cash in hand!',
      style:
        'Smooth charismatic game-show announcer, cheerful rhythmic bounce, under 1.6 seconds.',
      voiceName: 'Puck',
    },
  ]),

  pass_go_tycoon: defineCue('pass_go_tycoon', 7, 2500, [
    {
      text: 'Passing GO! Plus four fifty!',
      style:
        'Jubilant celebratory game-show host, rising triumphant excitement, snappy delivery.',
      voiceName: 'Puck',
    },
    {
      text: 'Payday! Four hundred fifty in the bank!',
      style:
        'Delighted arcade announcer, sparkling cheerful momentum, punchy crisp cadence.',
      voiceName: 'Puck',
    },
    {
      text: 'Tycoon GO bonus! Stack that four fifty!',
      style:
        'Upbeat high-energy mobile game host, celebratory bright lift, short and punchy.',
      voiceName: 'Puck',
    },
  ]),

  buy_prompt: defineCue('buy_prompt', 5, 3500, [
    {
      text: 'Ooh, want to buy this?',
      style:
        'Playful enticing game-show host, curious upbeat lilt, crisp short delivery.',
      voiceName: 'Puck',
    },
    {
      text: 'Prime real estate! Grab the deed?',
      style:
        'Excited deal-maker game-show announcer, intrigued rising inflection, quick pace.',
      voiceName: 'Puck',
    },
    {
      text: 'Up for grabs! Make it yours?',
      style:
        'Lively encouraging arcade host, tempting upward question, crisp articulation.',
      voiceName: 'Puck',
    },
    {
      text: 'Sweet spot! Going to claim it?',
      style:
        'Bright teasing board-game host, energetic playful prompt, under 1.5 seconds.',
      voiceName: 'Puck',
    },
  ]),

  sold: defineCue('sold', 7, 2200, [
    {
      text: "Sold! It's yours!",
      style:
        'Crisp punchy auctioneer and game-show celebration, bright decisive snap.',
      voiceName: 'Puck',
    },
    {
      text: 'Stamp the deed! New owner!',
      style:
        'Upbeat celebratory arcade announcer, rhythmic punchy triumph, crisp finish.',
      voiceName: 'Puck',
    },
    {
      text: 'Locked it in! Nice pickup!',
      style:
        'Approving energetic game-show host, bright smiling exclamation.',
      voiceName: 'Puck',
    },
    {
      text: 'Boom! Another property in the bag!',
      style:
        'Hyped charismatic mobile game announcer, playful explosive pop on Boom.',
      voiceName: 'Puck',
    },
  ]),

  takeover: defineCue('takeover', 8, 2200, [
    {
      text: 'Hostile takeover! Stolen right away!',
      style:
        'Hyped dramatic game-show host, bold mischievous punch and bright triumphant energy.',
      voiceName: 'Puck',
    },
    {
      text: 'Bought out! Under new management!',
      style:
        'Charismatic energetic arcade announcer, crisp decisive snap and rising excitement.',
      voiceName: 'Puck',
    },
    {
      text: "Power play! That property's yours now!",
      style:
        'Thrilled mobile board-game host, high-energy celebratory swing, under 1.6 seconds.',
      voiceName: 'Puck',
    },
  ]),

  build_house: defineCue('build_house', 6, 2200, [
    {
      text: 'Property upgraded! Nice!',
      style:
        'Upbeat approving arcade announcer, bright energetic pop, short and punchy.',
      voiceName: 'Puck',
    },
    {
      text: 'Moving on up! Fresh construction!',
      style:
        'Cheerful lively game-show host, rising optimistic bounce, crisp delivery.',
      voiceName: 'Puck',
    },
    {
      text: 'Rent just went up! Sweet!',
      style:
        'Playful delighted arcade announcer, mischievous celebratory grin in the voice.',
      voiceName: 'Puck',
    },
    {
      text: 'Upgrading the block!',
      style:
        'Snappy confident board-game host, bright crisp punch under 1.3 seconds.',
      voiceName: 'Puck',
    },
  ]),

  build_hotel: defineCue('build_hotel', 8, 2500, [
    {
      text: 'Grand hotel! Watch out!',
      style:
        'Thrilled hyped arcade game-show host, bold triumphant emphasis, celebratory energy.',
      voiceName: 'Puck',
    },
    {
      text: 'Five-star hotel! Big rent incoming!',
      style:
        'Ecstatic dramatic game-show announcer, booming cheerful excitement.',
      voiceName: 'Puck',
    },
    {
      text: 'Hotel luxury! Pure power!',
      style:
        'Dazzled charismatic mobile game host, soaring triumphant cadence.',
      voiceName: 'Puck',
    },
  ]),

  build_landmark: defineCue('build_landmark', 9, 2500, [
    {
      text: 'Golden Landmark crowned! Untouchable!',
      style:
        'Grand thrilled game-show announcer, booming golden celebration, soaring upward pitch.',
      voiceName: 'Puck',
    },
    {
      text: 'Monument built! Takeover proof!',
      style:
        'Ecstatic high-energy arcade host, bold triumphant emphasis and crisp studio punch.',
      voiceName: 'Puck',
    },
    {
      text: 'Landmark majesty! Massive rent ahead!',
      style:
        'Dazzled charismatic mobile board-game host, triumphant celebratory cadence.',
      voiceName: 'Puck',
    },
  ]),

  rent_gain: defineCue('rent_gain', 8, 2200, [
    {
      text: 'Big payday! Collect that rent!',
      style:
        'Gleeful triumphant game-show announcer, bright celebratory energy, crisp articulation.',
      voiceName: 'Puck',
    },
    {
      text: 'Cha-ching! Pay the boss!',
      style:
        'Playful hyped arcade host, bright snappy celebratory sparkle.',
      voiceName: 'Puck',
    },
    {
      text: 'Rent check! Straight to your pocket!',
      style:
        'Cheerful thrilled game-show announcer, brisk triumphant lilt.',
      voiceName: 'Puck',
    },
    {
      text: 'Money talks! Thanks for visiting!',
      style:
        'Cheeky delighted arcade host, bright smiling sarcasm and upbeat energy.',
      voiceName: 'Puck',
    },
  ]),

  rent_pay: defineCue('rent_pay', 7, 2200, [
    {
      text: 'Pay up! Rent time!',
      style:
        'Playful teasing arcade game-show host, mischievous dramatic punch, snappy delivery.',
      voiceName: 'Puck',
    },
    {
      text: 'Ouch! Wrong neighborhood!',
      style:
        'Comical sympathetic game-show announcer, amused dramatic wince then brisk snap.',
      voiceName: 'Puck',
    },
    {
      text: 'Time to tip the landlord!',
      style:
        'Cheeky upbeat board-game host, playful teasing lilt, crisp studio voice.',
      voiceName: 'Puck',
    },
    {
      text: 'Rent due! Open that wallet!',
      style:
        'Animated mischievous arcade announcer, punchy bright rhythm.',
      voiceName: 'Puck',
    },
  ]),

  angel_shield: defineCue('angel_shield', 8, 2200, [
    {
      text: 'Angel Card! Rent blocked!',
      style:
        'Radiant relieved arcade game-show host, sparkling triumphant lift and crisp punch.',
      voiceName: 'Puck',
    },
    {
      text: 'Divine defense! Zero rent paid!',
      style:
        'Delighted charismatic board-game announcer, bright miraculous surprise and upbeat snap.',
      voiceName: 'Puck',
    },
    {
      text: 'Saved by the Angel! Keep your cash!',
      style:
        'Upbeat playful game-show host, joyful celebratory energy, under 1.6 seconds.',
      voiceName: 'Puck',
    },
  ]),

  world_travel: defineCue('world_travel', 8, 2500, [
    {
      text: 'World Travel! Fly anywhere on the board!',
      style:
        'Excited jet-setting game-show announcer, bright soaring inflection, crisp energetic delivery.',
      voiceName: 'Puck',
    },
    {
      text: 'Wheels up! Pick your destination!',
      style:
        'Playful charismatic arcade host, snappy adventurous upward bounce.',
      voiceName: 'Puck',
    },
    {
      text: 'Charter flight ready! Where to next?',
      style:
        'Lively mobile board-game host, inviting high-energy anticipation.',
      voiceName: 'Puck',
    },
  ]),

  festival: defineCue('festival', 8, 2500, [
    {
      text: 'Festival time! Rent multiplied!',
      style:
        'Jubilant carnival game-show announcer, sparkling festive celebration, bright upbeat tempo.',
      voiceName: 'Puck',
    },
    {
      text: 'Party on the block! Double rent fever!',
      style:
        'Hyped energetic arcade host, playful joyous bounce and crisp delivery.',
      voiceName: 'Puck',
    },
    {
      text: 'Grand Festival! Watch those tolls soar!',
      style:
        'Thrilled charismatic board-game announcer, soaring festive enthusiasm.',
      voiceName: 'Puck',
    },
  ]),

  chance: defineCue('chance', 6, 2500, [
    {
      text: 'Chance card! Good luck!',
      style:
        'Excited suspenseful game-show host, bright energetic upward lift.',
      voiceName: 'Puck',
    },
    {
      text: "Take a chance! What's it gonna be?",
      style:
        'Playful intrigued arcade announcer, lively suspenseful curiosity.',
      voiceName: 'Puck',
    },
    {
      text: 'Mystery draw! Cross your fingers!',
      style:
        'Thrilled game-show host, sparkling suspense and upbeat tempo.',
      voiceName: 'Puck',
    },
  ]),

  community_chest: defineCue('community_chest', 6, 2500, [
    {
      text: 'Community Chest!',
      style:
        'Warm cheerful arcade game-show announcer, crisp bright delivery.',
      voiceName: 'Puck',
    },
    {
      text: "Let's crack open the Community Chest!",
      style:
        'Upbeat theatrical board-game host, cheerful curious bounce.',
      voiceName: 'Puck',
    },
    {
      text: 'Chest draw! Surprise inside!',
      style:
        'Lively sparkling game-show announcer, warm anticipation and bright finish.',
      voiceName: 'Puck',
    },
  ]),

  jail: defineCue('jail', 8, 3000, [
    {
      text: 'Oh no! Caught in Jail!',
      style:
        'Theatrical playful arcade announcer, comical sympathetic drop, crisp delivery.',
      voiceName: 'Puck',
    },
    {
      text: 'Busted! Behind bars!',
      style:
        'Dramatic cheeky game-show host, punchy comical shock, fast studio cadence.',
      voiceName: 'Puck',
    },
    {
      text: 'Oops! Take a seat in Jail!',
      style:
        'Amused teasing board-game announcer, playful descending inflection.',
      voiceName: 'Puck',
    },
  ]),

  jail_free: defineCue('jail_free', 7, 3000, [
    {
      text: "You're free! Back in the game!",
      style:
        'Triumphant energetic game-show host, upbeat celebratory bounce.',
      voiceName: 'Puck',
    },
    {
      text: "Out of Jail! Let's roll!",
      style:
        'Hyped relieved arcade announcer, snappy upward excitement.',
      voiceName: 'Puck',
    },
    {
      text: 'Bail posted! Back on the board!',
      style:
        'Playful cheerful game-show host, crisp triumphant energy.',
      voiceName: 'Puck',
    },
  ]),

  bankrupt: defineCue('bankrupt', 9, 3000, [
    {
      text: 'Bankrupt! Better luck next time!',
      style:
        'Dramatic sympathetic arcade announcer, bold theatrical finish.',
      voiceName: 'Puck',
    },
    {
      text: "Cleaned out! That's the match for them!",
      style:
        'Theatrical shocked game-show host, big dramatic punch and crisp wrap-up.',
      voiceName: 'Puck',
    },
    {
      text: 'Empty pockets! Down and out!',
      style:
        'Playful dramatic mobile board-game announcer, descending theatrical cadence.',
      voiceName: 'Puck',
    },
  ]),

  victory: defineCue('victory', 10, 5000, [
    {
      text: 'Victory! You own the board!',
      style:
        'Grand jubilant game-show champion announcement, maximum celebratory enthusiasm.',
      voiceName: 'Puck',
    },
    {
      text: 'Champion tycoon! You got rich!',
      style:
        'Ecstatic finale arcade game-show host, soaring triumphant celebration.',
      voiceName: 'Puck',
    },
    {
      text: 'What a sweep! Total monopoly!',
      style:
        'Thrilled championship announcer, awe-struck celebratory punch.',
      voiceName: 'Puck',
    },
  ]),

  defeat: defineCue('defeat', 10, 5000, [
    {
      text: 'Tough break! Better luck next round!',
      style:
        'Dramatic sympathetic arcade game-show host, warm descending inflection, crisp studio clarity.',
      voiceName: 'Puck',
    },
    {
      text: 'Defeat! The rival owns the board!',
      style:
        'Theatrical game-show announcer, bold dramatic sympathetic punch and crisp wrap-up.',
      voiceName: 'Puck',
    },
    {
      text: 'Outplayed this time! Ready for a rematch?',
      style:
        'Charismatic arcade board-game host, playful descending finish with inviting comeback energy.',
      voiceName: 'Puck',
    },
  ]),
};

export const PREWARM_CUE_ORDER: AnnouncerCueId[] = [
  'match_start',
  'your_turn',
  'double',
  'buy_prompt',
  'sold',
  'pass_go',
  'pass_go_tycoon',
  'rent_gain',
  'rent_pay',
  'chance',
  'community_chest',
  'build_house',
  'build_hotel',
  'build_landmark',
  'takeover',
  'angel_shield',
  'world_travel',
  'festival',
  'jail',
  'jail_free',
  'triple_double_jail',
  'bankrupt',
  'victory',
  'defeat',
];

export function isValidCueId(value: string): value is AnnouncerCueId {
  return Object.prototype.hasOwnProperty.call(ANNOUNCER_CUES, value);
}

export function getCueVariant(cueId: AnnouncerCueId, variantIndex = 0): AnnouncerCueVariant {
  const cue = ANNOUNCER_CUES[cueId];
  const idx =
    Number.isInteger(variantIndex) && variantIndex >= 0 && variantIndex < cue.variants.length
      ? variantIndex
      : 0;
  return cue.variants[idx];
}

/**
 * Picks a variant index without repeating recently played variants until the full set is exhausted.
 */
export function pickNextVariantIndex(
  cueId: AnnouncerCueId,
  recentHistory: number[],
  randomFn: () => number = Math.random,
  candidatePool?: number[],
): number {
  const count = ANNOUNCER_CUES[cueId].variants.length;
  const pool =
    candidatePool && candidatePool.length > 0
      ? candidatePool.filter((i) => Number.isInteger(i) && i >= 0 && i < count)
      : Array.from({ length: count }, (_, i) => i);

  if (pool.length <= 1) {
    return pool[0] ?? 0;
  }

  const lastPlayed = recentHistory.length > 0 ? recentHistory[recentHistory.length - 1] : -1;
  const recentWindow = new Set(recentHistory.slice(-Math.max(1, pool.length - 1)));

  let available = pool.filter((idx) => !recentWindow.has(idx));
  if (available.length === 0) {
    available = pool.filter((idx) => idx !== lastPlayed);
  }
  if (available.length === 0) {
    available = pool;
  }

  const choice = Math.floor(Math.max(0, Math.min(0.999999, randomFn())) * available.length);
  return available[choice];
}

/**
 * Bundled static announcer audio files served directly from public/audio/announcer/
 * with zero runtime API calls or API keys required.
 */
export const STATIC_ANNOUNCER_CLIPS: Partial<Record<AnnouncerCueId, readonly string[]>> = {
  match_start: [
    '/audio/announcer/cue_match_start_Puck.wav',
    '/audio/announcer/cue_match_start_v1_Puck.wav',
  ],
  your_turn: [
    '/audio/announcer/cue_your_turn_Puck.wav',
    '/audio/announcer/cue_your_turn_v1_Puck.wav',
    '/audio/announcer/cue_your_turn_v2_Puck.wav',
  ],
  double: ['/audio/announcer/cue_double_Puck.wav'],
  triple_double_jail: [
    '/audio/announcer/cue_jail_Puck.wav',
    '/audio/announcer/cue_jail_v1_Puck.wav',
  ],
  pass_go: ['/audio/announcer/cue_pass_go_Puck.wav'],
  buy_prompt: ['/audio/announcer/cue_buy_prompt_Puck.wav'],
  sold: ['/audio/announcer/cue_sold_Puck.wav'],
  takeover: ['/audio/announcer/cue_sold_Puck.wav'],
  build_landmark: ['/audio/announcer/cue_build_landmark_Puck.wav'],
  rent_gain: ['/audio/announcer/cue_rent_gain_Puck.wav'],
  rent_pay: ['/audio/announcer/cue_rent_pay_Puck.wav'],
  chance: ['/audio/announcer/cue_chance_Puck.wav'],
  community_chest: ['/audio/announcer/cue_community_chest_Puck.wav'],
  jail: [
    '/audio/announcer/cue_jail_Puck.wav',
    '/audio/announcer/cue_jail_v1_Puck.wav',
  ],
  jail_free: ['/audio/announcer/cue_jail_free_Puck.wav'],
  victory: [
    '/audio/announcer/cue_victory_Puck.wav',
    '/audio/announcer/cue_victory_v1_Puck.wav',
    '/audio/announcer/cue_victory_v2_Puck.wav',
  ],
};

export function getStaticClipUrls(cueId: AnnouncerCueId): readonly string[] {
  return STATIC_ANNOUNCER_CLIPS[cueId] ?? [];
}

/**
 * Returns bundled static WAV clip URLs only (zero runtime API calls).
 */
export function getAnnouncerClipUrls(cueId: AnnouncerCueId): readonly string[] {
  return getStaticClipUrls(cueId);
}

/**
 * Returns true when a clip URL points to a bundled local WAV asset.
 */
export function isStaticAnnouncerUrl(url: string): boolean {
  return url.startsWith('/audio/announcer/');
}

/**
 * Returns the local static WAV URLs eligible for playback (zero API calls).
 */
export function getPlaybackClipUrls(cueId: AnnouncerCueId): readonly string[] {
  return getStaticClipUrls(cueId);
}

/**
 * Classifies match-end audio/UI outcome from the human player's perspective:
 * returns 'defeat' whenever at least one human played and an AI won the match.
 */
export function resolveMatchAudioOutcome(
  players: ReadonlyArray<{ id: string; isAI: boolean }>,
  winnerId: string | null,
): 'victory' | 'defeat' {
  const hasHuman = players.some((p) => !p.isAI);
  if (!hasHuman) return 'victory';
  const winner = winnerId ? players.find((p) => p.id === winnerId) : undefined;
  if (!winner || winner.isAI) {
    return 'defeat';
  }
  return 'victory';
}

/**
 * Returns the mode-accurate Pass GO announcer cue so Classic announces +$200
 * while Tycoon Rush announces +$450.
 */
export function getPassGoCueId(gameMode: 'classic' | 'tycoon_rush'): AnnouncerCueId {
  return gameMode === 'tycoon_rush' ? 'pass_go_tycoon' : 'pass_go';
}




