import type { Protection, ProtectionKind } from "./sustainedSupport";
import type { Resistances } from "./damageTypes";
import type { Guard, GuardRedirect } from "./bodyguard";
import type { OathAttack, OathRole } from "./eternalOath";
import type { CombatReport } from "./combatReport";
import type { EliteBossId, EliteBossAction, EliteBossRecord, EliteOutcome } from "./eliteBoss";
import type { AilmentOrigins, EnemyLedger, EnemyOrigin, EnemyResult } from "./enemyLedger";
import type { ResolvedCombatOutcome } from "./combatOutcomes";
import type { RelicRanks } from "./relics";
import type { AgonyState } from "./ascensionAgony";
import type { AscensionDeck, AscensionStoreOffer } from "./ascensionDeck";
import type { AscensionState } from "./ascension";

export const ATTRIBUTES = [
  "stamina",
  "fortitude",
  "strength",
  "dexterity",
  "agility",
  "wisdom",
  "focus",
  "charisma",
  "intelligence",
] as const;

export type Attribute = (typeof ATTRIBUTES)[number];
export type Points = Record<Attribute, number>;

export const CLASS_IDS = [
  "warrior",
  "paladin",
  "rogue",
  "ranger",
  "wizard",
  "necromancer",
  "cleric",
  "shamon",
] as const;

export type ClassId = (typeof CLASS_IDS)[number];
export type FactionId = "computer" | "bandit" | "goblin" | "undead";

export type BanditTier = "rank" | "pro" | "captain" | "boss";
export type BanditStyle = "tank" | "ranger" | "rogue";
export type BanditAbility = "none" | "dirt" | "bleed" | "knife" | "pilfer" | "rush";
export type BanditPlay = "melee" | "ranged" | "special";

export type BanditMark = {
  tier: BanditTier;
  style: BanditStyle;
  ability: BanditAbility;
  /** 0 means this foe never calls a rank-and-file back. */
  backupEvery: number;
};
export type GoblinId = "scrapper" | "assassin" | "skirmisher" | "trapper" | "cutthroat" | "shaman" | "soothsayer" | "warboss" | "elder" | "guntak" | "grukk" | "varkish" | "driggs";
export type GoblinTier = "rank" | "professional" | "captain" | "boss";
export type GoblinMark = {
  id: GoblinId;
  tier: GoblinTier;
  /** Reinforcement thresholds are total defeated goblins, not remaining foes. */
  waves?: { at: number; amount: number; fired?: boolean }[];
  smokeTurns?: number;
  focusTargetId?: string;
};
export type UndeadId = "specter" | "banshee" | "rotting-zombie" | "skeleton-soldier" | "grave-abomination" | "skeletal-archer" | "wraith" | "undead-necromancer" | "plaguebearer" | "gravebound" | "soul-eater" | "ancient" | "soul-tyrant" | "deathless" | "unhallowed";
export type UndeadTier = "rank" | "professional" | "officer" | "boss";
export type UndeadMark = { id: UndeadId; tier: UndeadTier; soulCharges?: number; graveMarked?: boolean; ephemeral?: boolean; raised?: boolean };
export type CardKind = "stoneguard" | "spirit-ward" | "bodyguard" | "melee" | "ranged" | "block" | "mend" | "taunt" | "give-blood" | "take-blood" | "resurrect" | "backstab" | "piercing-wind" | "old-toby" | "scorching-wave" | "grappling" | "enfeeble" | "root" | "fear" | "debris" | "curse-of-agony";
export type CardInst = { uid: string; kind: CardKind; rank: number; curseDamage?: number; retiredRank?: number; enemyOrigin?: EnemyOrigin; /** Assigned once, in the order the card was acquired. */ no: number };
export type PotionId = "heal" | "fortitude" | "mana-juice" | "sleep";
export type Backpack = [PotionId | null, PotionId | null];
export const GEAR_SLOTS = ["weapon", "head", "chest", "legs", "feet", "finger"] as const;
export type GearSlot = (typeof GEAR_SLOTS)[number];
export type GearItemId = (typeof import("./items").GEAR_CATALOG)[number]["id"];
export type FighterSlot = 1 | 2 | 3 | 4;

export type Fighter = {
  id: string;
  name: string;
  classId: ClassId;
  points: Points;
  unspent: number;
  /** This fighter's own level. It is not the spire's campaign level. */
  level: number;
  /** Experience toward the next character level. It is not a lifetime total. */
  xp: number;
  /** Null means the fighter is with the company but not in this fight. */
  slot: FighterSlot | null;
  hp: number;
  /** Persistent current MP. Missing in ledgers created before expedition endurance. */
  mana?: number;
  /** Two items carried into a fight. Loaded in camp. */
  backpack: Backpack;
  equipment?: Partial<Record<GearSlot, GearItemId>>;
};

export type BossReward = { itemId: GearItemId; potionId: PotionId; cardKind: CardKind; cardClassId: ClassId; claimed?: boolean };

export type Profile = {
  expeditionReport?: CombatReport;
  lastExpeditionReport?: CombatReport;
  lastEliteReport?: CombatReport;
  eliteBattle?: BattleState;
  colossusElixirs?: number;
  colossusElixirClaimed?: boolean;
  eliteRecords?: Partial<Record<EliteBossId, EliteBossRecord>>;
  version: 1;
  id: string;
  name: string;
  campaignLevel: number;
  room: number;
  credits: number;
  /** How many cards have been removed. The next removal costs more. */
  removals: number;
  tonics: number;
  /** Potions bought and not yet packed. */
  potions: Record<PotionId, number>;
  /** Gear picked up during the expedition, waiting to be equipped in camp. */
  itemStash?: GearItemId[];
  /** Permanent owned copies. Older saves use deck as their initial collection. */
  cardCollection?: CardInst[];
  deck: CardInst[];
  /** Bought class points not yet placed on a fighter. */
  pointPool: number;
  /** Number of class points purchased from the training facility. */
  pointPurchases?: number;
  fighters: Fighter[];
  /** All eight classes travel. Only four enter each fight, chosen again before every room. */
  expedition: boolean;
  setup: "draft" | "points" | "ready";
  draftPicks: ClassId[];
  draftNames: Partial<Record<ClassId, string>>;
  tended: boolean;
  wins: number;
  losses: number;
  createdAt: number;
  updatedAt: number;
  /** The syndicate's card prize has already been paid for this climb. */
  banditPrize: boolean;
  /** Shown on the landing when a prize was just paid. Empty otherwise. */
  prizeNote: string;
  /** Cards played on this climb, by class. Kept with the save. */
  cardStats: RunStats;
  enemyLedger?: EnemyLedger;
  /** The next number to stamp on a card that is acquired. */
  nextCard: number;
  /** The last finished fight, line by line. Cleared when the next fight starts. */
  fightLog: string[];
  /** Fight-by-fight logs retained for an optional run report download. */
  fightRecords?: FightRecord[];
  /** Totals from the most recently completed fight. */
  lastFightStats?: FightStats;
  /** Snapshot retained until the next climb, shown after the boss reward. */
  completedRunStats?: FightStats;
  completedRoomStats?: RunRoomStats[];
  /** Generated scouting map for the current expedition. */
  runTree?: RunTree;
  bossReward?: BossReward;
  ascension?: AscensionState;
  dealer?: { owned: true; charged: boolean };
};

export type RoomKind = "fight" | "elite" | "rest" | "store" | "treasure" | "boss";
export type FightStats = {
  rounds: number;
  enemiesDowned: number;
  heroesDowned: number;
  damageGivenHit: number;
  damageGivenBlocked: number;
  damageGivenMissed: number;
  damageReceivedHit: number;
  damageReceivedBlocked: number;
  damageReceivedMissed: number;
  mending: number;
};
export type RunRoomStats = { level: number; kind: RoomKind; stats: FightStats };
export type FightRecord = {
  mode?: "ascension";
  faction: FactionId;
  level: number;
  combatRoom: number;
  kind: RoomKind;
  outcome: "victory" | "defeat" | "retreated";
  stats: FightStats;
  log: string[];
};
export type RunNode = {
  id: string;
  level: number;
  kind: RoomKind;
  links: string[];
  hidden: boolean;
  storeCardId?: CardKind;
  ascensionStoreCards?: AscensionStoreOffer[];
  ascensionTreasureCard?: CardKind;
  storeCardBought?: boolean;
  storeGearId?: GearItemId;
  storeGearBought?: boolean;
  rewardItemId?: GearItemId;
  rewardPotionId?: PotionId;
  rewardClaimed?: boolean;
  fightStats?: FightStats;
};
export type AscensionReward =
  | { kind: "gear"; choices: GearItemId[]; cards?: CardKind[] }
  | { kind: "summit"; choices: GearItemId[]; relicRank?: number };

export type RunTree = {
  faction: FactionId;
  /** Standard expeditions do not carry an Ascension level. */
  ascensionLevel?: number;
  ascensionDeck?: AscensionDeck;
  ascensionReward?: AscensionReward;
  standardGearReward?: GearItemId[];
  nodes: RunNode[];
  currentLevel: number;
  currentNodeId: string | null;
  selectedNodeId: string | null;
  completedNodeIds: string[];
};

export type CardTally = {
  uses: number;
  damage: number;
  healing: number;
  barrier: number;
  mana: number;
};

/** Key is `kind:rank`. Inside, each acquired card keeps its own row. */
export type RunGroup = {
  cards: Record<string, Partial<Record<ClassId, CardTally>>>;
};

export type RunStats = Record<string, RunGroup>;

export type CardPlay = {
  classId: ClassId;
  kind: CardKind;
  rank: number;
  /** The card's acquisition number. 0 is plays from before numbers existed. */
  serial: number;
  uses: number;
  damage: number;
  healing: number;
  barrier: number;
  mana: number;
};

export type AiKind = "player" | "strike" | "guard" | "hex" | "boss";

export type MendEcho = {
  targetId: string;
  /** Start-of-turn heals still owed. */
  left: number;
  /** Heal granted by the card that was cast, including its rank. */
  amount: number;
  /** Rank of the Mend that started this blessing. */
  rank?: number;
  /** Acquisition number of that Mend. */
  no?: number;
};

export type WindEcho = {
  left: number;
  /** Mana restored when this tick fires. */
  amount: number;
  /** Extra ranged-damage fraction while this wind is running. 0.5 is +50%. */
  bonus: number;
  rank?: number;
  no?: number;
};

export type TobyEcho = {
  left: number;
  sourceId?: string;
  amount: number;
  /** The class that invoked Old Toby, so later ticks stay on that column. */
  classId?: ClassId;
  rank?: number;
  no?: number;
};

export type Fortitude = {
  bonus: number;
  /** Turns of the larger pool still left, including the current one before it is ticked. */
  left: number;
};

export type Combatant = {
  protections?: Protection[];
  eliteBossId?: EliteBossId;
  resistances?: Resistances;
  oathRole?: OathRole;
  oathActions?: number;
  oathSurvivorActions?: number;
  oathWardStart?: number;
  oathMarkedId?: string | null;
  oathInvoked?: boolean;
  guard?: Guard;
  enemyAilments?: AilmentOrigins;
  id: string;
  /** Set when an enemy corpse is temporarily raised as a friendly combatant. */
  raisedFromId?: string;
  relicRanks?: RelicRanks;
  relicRecovery?: Partial<Record<"blood" | "breeze", number>>;
  name: string;
  subtitle: string;
  side: "ally" | "enemy";
  /** Active formation position while alive. For a fallen enemy, its last visual position. */
  slot: number;
  hp: number;
  maxHp: number;
  /** Spent by ranged attacks and Mend. Enemies do not use it. */
  mana: number;
  maxMana: number;
  barrier: number;
  alive: boolean;
  portrait: string;
  classId: ClassId | null;
  /** This ally's own level. Card effects use the lower of this and the card's rank. */
  characterLevel?: number;
  melee: number;
  /** Dexterity gift. Allies only. Compared with melee (Strength) to roll a swing. */
  dexterity: number;
  cast: number;
  blockPower: number;
  healPower: number;
  recovery: number;
  /** Mana restored at the start of a round. From Focus. */
  manaRegen: number;
  ai: AiKind;
  justGuarded: boolean;
  /** Misses the next turn. Cleared when that turn is skipped. */
  stunned?: boolean;
  /** Raised this turn. Single-target attacks pass over them until the round ends. */
  sheltered?: boolean;
  /** Damage taken at the end of each round while bleedTurns remains. */
  bleed?: number;
  bleedTurns?: number;
  /** Remaining Piercing Wind ticks. */
  windEchoes?: WindEcho[];
  /** Remaining Old Toby ticks. */
  tobyEchoes?: TobyEcho[];
  /** Set for a round the Ranger is still under Piercing Wind. Not kept after the round. */
  gustBonus?: number;
  /** Cleric and Shaman only. Each entry heals its target at the start of a later turn. */
  mendEchoes?: MendEcho[];
  /** Unmodified hit-point pool, before Fortitude. */
  hpBase?: number;
  fortitudes?: Fortitude[];
  /** Enemy turns of sleep still owed. */
  asleep?: number;
  /** Enemy turns with attacks reduced by 25%. */
  weakenedTurns?: number;
  fearCardUid?: string;
  /** Prevents enemy movement and melee attacks for the current turn. */
  rooted?: boolean;
  backpack?: Backpack;
  armor?: number;
  bandit?: BanditMark;
  /** Next attack is the last entry. Empty until the fight deals the deck. */
  banditDraw?: BanditPlay[];
  banditDiscard?: BanditPlay[];
  goblin?: GoblinMark;
  undead?: UndeadMark;
  infection?: number;
  /** Current Rot damage per turn. */
  rot?: number;
  burnTurns?: number;
  tangled?: boolean;
};

export type CombatUpdate = {
  protections?: Protection[];
  guard?: Guard | null;
  oathInvoked?: boolean;
  oathActions?: number;
  oathSurvivorActions?: number;
  oathWardStart?: number;
  oathMarkedId?: string | null;
  id: string;
  hp: number;
  barrier: number;
  mana: number;
  alive: boolean;
  justGuarded: boolean;
  slot: number;
  stunned: boolean;
  sheltered: boolean;
  bleed: number;
  bleedTurns: number;
  windEchoes: WindEcho[];
  tobyEchoes: TobyEcho[];
  mendEchoes: MendEcho[];
  maxHp: number;
  asleep: number;
  weakenedTurns: number;
  fearCardUid?: string;
  rooted: boolean;
  fortitudes: Fortitude[];
  banditDraw: BanditPlay[];
  banditDiscard: BanditPlay[];
  goblin?: GoblinMark;
  undead?: UndeadMark;
  infection: number;
  rot: number;
  burnTurns: number;
  tangled: boolean;
};

export type CombatEvent = {
  protectionCue?: ProtectionKind;
  protectionUse?: { kind: ProtectionKind; refreshed: boolean };
  protectionRound?: Protection;
  guardRedirect?: GuardRedirect;
  guardApplication?: { protectorId: string; targetId: string };
  guardRound?: { protectorId: string; targetId: string };
  guardAreaDamage?: number;
  oathMark?: { targetId: string; name: string };
  oathVengeance?: { canceled: boolean; targetId?: string };
  oathDefenseChange?: { state: string; expired?: string; activated?: boolean; fullRound?: boolean };

  oathInvocation?: { round: number; trigger: "scheduled" | "health"; lichHp: number; championHp: number };
  oathCue?: OathAttack | "invocation" | "guard" | "intercept" | "transition" | "warning";
  oathIntercept?: { intended: string; recipient: string; potential: number; actual: number };
  oathRecovery?: { potential: number; actual: number };
  oathMana?: { removed: number; fallback?: boolean };
  eliteAction?: EliteBossAction;
  eliteCue?: "windup" | "fracture" | "tremor";
  enemyResults?: EnemyResult[];
  kind: "melee" | "magic" | "block" | "heal" | "recover" | "info";
  /** Presentation cues only; these never participate in combat calculations. */
  avatarAction?: "melee" | "bow" | "crossbow" | "magic" | "scorch" | "goblinFire" | "backstab" | "bleed" | "pilfer" | "rush" | "stone" | "dirtBomb" | "knife" | "net" | "root" | "snared" | "enfeeble" | "infect" | "knit" | "giveBlood" | "takeBlood" | "resurrect" | "bless" | "mend" | "grapple" | "shout" | "backup" | "wind" | "oldToby" | "block" | "shotgun" | "focus" | "sacrifice" | "smokeScreen" | "shadow" | "wail" | "rotGrab" | "graveDust" | "unholyGround" | "boneVolley" | "markGrave" | "consumeSoul" | "lifeSiphon" | "soulHarvest" | "mendGuards";
  /** Apply this hit on the same playback beat as the preceding event. */
  withPreviousHit?: boolean;
  targetAction?: "hit" | "block" | "fall" | "root" | "snared" | "enfeeble" | "bless" | "mendReceive" | "resurrect";
  attackSound?: "metal" | "arrow" | "spell" | "smoke";
  text: string;
  sourceId?: string;
  targetId?: string;
  amount?: number;
  /** Incoming damage absorbed by armor and barriers. */
  absorbed?: number;
  damageOutcome?: ResolvedCombatOutcome;
  healingOutcome?: ResolvedCombatOutcome;
  /** A swing or cast failed to connect. */
  missed?: boolean;
  /** HP restored as a side effect of this event. */
  healing?: number;
  healTargetId?: string;
  stolen?: number;
  /** Automatic between-turn recovery; affects state and stats without a combat log action. */
  silent?: boolean;
  fearCard?: CardInst;
  agony?: { kind: "invoke" | "discard"; cards: CardInst[] } | { kind: "target" | "impact"; card: CardInst };

  exhaustedCardUid?: string;
  updates: CombatUpdate[];
};

export type Screen = "training" | "expeditions" | "elite-prep" | "home" | "draft" | "points" | "camp" | "map" | "treasure" | "battle" | "ascend" | "ascension-reward" | "codex";
export type TaskMode = "none" | "shop" | "tonic" | "legends";

export type BattleOutcome = {
  kind: "victory" | "defeat";
  credits: number;
  tonic: boolean;
  ascended: boolean;
  penalty: number;
  stolen: number;
  /** Credits a bandit pickpocket took during the fight. */
  pilfered: number;
  /** Empty unless the syndicate just paid a card. */
  prize: string;
  /** What the room paid in experience. Empty on a defeat. */
  xp: string;
  /** Two eligible gear offers, claimed before continuing from victory. */
  equipmentChoices?: GearItemId[];
  equipmentClaimed?: boolean;
  equipmentChoice?: GearItemId | "rejected";
  equipmentEquippedBy?: string;
};

export type BattleState = {
  combatReport?: CombatReport;
  eliteBossId?: EliteBossId;
  signatureReward?: "bodyguard";
  colossusReward?: boolean;
  elixirTargets?: string[];
  retainedCards?: string[];
  eliteOutcome?: EliteOutcome;
  eliteCardStats?: RunStats;
  eliteEnemyLedger?: EnemyLedger;
  /** Defeat already persisted while its final events are still playing. */
  defeatPenalty?: number;
  dealerActive?: boolean;
  ascensionLevel?: number;
  agony?: AgonyState;
  resolvingDrawCurses?: boolean;
  level: number;
  room: number;
  allies: Combatant[];
  enemies: Combatant[];
  enemyAttackMultiplier?: number;
  enemyHpMultiplier?: number;
  draw: CardInst[];
  discard: CardInst[];
  exhausted: CardInst[];
  hand: CardInst[];
  selectedUid: string | null;
  assignments: Record<string, string>;
  /** Blocker id → ally who receives the barrier. Cleric and Shaman only. */
  wards: Record<string, string>;
  /** Fighter id → "closest" or an enemy id. Missing means their usual aim. */
  aims: Record<string, string>;
  /** Necromancer id → ally who receives Give Blood. */
  gifts: Record<string, string>;
  /** Fighter id → backpack slot to drink or throw this turn. `aim` is the Sleep target. */
  potions: Record<string, { slot: 0 | 1; aim?: string }>;
  /** First click warned that a living fighter still has no card. The next click ends the turn. */
  confirmEnd: boolean;
  phase: "assign" | "playback" | "victory" | "defeat";
  queue: CombatEvent[];
  cursor: number;
  log: string[];
  round: number;
  fightStats: FightStats;
  /** Alive flags from the last event snapshot, used to count each down once. */
  statsAlive: Record<string, boolean>;
  /** Credits a Rogue has lifted this fight. Paid only if the room is cleared. */
  stolen: number;
  /** Credits pickpockets have already taken from the climber. */
  pilfered: number;
  outcome: BattleOutcome | null;
  flashId: string | null;
  /** Boards after the round, including slots, stun, bleed, and called backup. */
  resolvedAllies: Combatant[] | null;
  resolvedEnemies: Combatant[] | null;
};
