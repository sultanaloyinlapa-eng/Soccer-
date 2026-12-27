export type Position = 'GK' | 'CB' | 'LB' | 'RB' | 'CDM' | 'CM' | 'CAM' | 'LW' | 'RW' | 'ST';

export type FormationName = '4-3-3' | '4-4-2' | '4-2-3-1' | '3-5-2' | '5-3-2';

export type Mentality = 'Defensive' | 'Balanced' | 'Attacking' | 'All-Out Attack';
export type PressingIntensity = 'Low Block' | 'Mid Press' | 'High Gegenpress';
export type PassingStyle = 'Short' | 'Mixed' | 'Direct';
export type TempoStyle = 'Patient' | 'Balanced' | 'Fast';
export type TrainingFocus = 'Balanced' | 'Attacking' | 'Defending' | 'Fitness' | 'Tactical';

export type GrowthTier = 'Standard' | 'Talented' | 'Wonderkid' | 'Generational';
export type WorkRate = 'Low' | 'Medium' | 'High';
export type ConsistencyGrade = 'A' | 'B' | 'C' | 'D';
export type PlayerLetterGrade = 'F' | 'D' | 'C' | 'B' | 'A' | 'A+' | 'S' | 'SS' | 'SSS';

export type PlayerTrait =
  | 'Clinical Finisher'
  | 'Playmaker'
  | 'Speedster'
  | 'Ball-Winning Midfielder'
  | 'Finesse Shot'
  | 'Power Header'
  | 'Whipped Cross'
  | 'Interceptor'
  | 'Clutchness'
  | 'Sweeper Keeper'
  | 'Super-Sub'
  | 'One-Club Leader';

export type SpecialCardEdition =
  | 'Ace of Spades'
  | 'TOTW'
  | 'Future Stars'
  | 'Club Legend'
  | 'Flashback'
  | 'Derby Hero'
  | 'Golden Boot'
  | 'Golden Glove'
  | 'Marquee';

export type CardRarity = 'Bronze' | 'Silver' | 'Gold' | 'Elite' | 'Legendary';

export interface PlayerAttributes {
  pace: number;
  shooting: number;
  passing: number;
  dribbling: number;
  defending: number;
  physicality: number;
  // GK stats
  diving: number;
  handling: number;
  reflexes: number;
  positioning: number;
}

export interface PlayerSeasonStats {
  appearances: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  yellowCards: number;
  redCards: number;
  avgRating: number;
  ratingsHistory: number[];
  motmCount: number;
}

export interface PlayerAvatarConfig {
  skinTone: string;
  hairColor: string;
  hairStyle: 'short' | 'fade' | 'curly' | 'long' | 'bald' | 'mohawk';
  facialHair: 'none' | 'stubble' | 'beard';
}

export interface Player {
  id: string;
  name: string;
  nationality: string;
  flag: string;
  age: number;
  position: Position;
  secondaryPosition?: Position;
  jerseyNumber: number;
  clubId: string;
  attributes: PlayerAttributes;
  ovr: number;
  potential: number;
  preferredFoot: 'Right' | 'Left' | 'Both';
  marketValue: number; // in Euros
  weeklyWage: number; // in Euros
  contractYears: number;
  releaseClause?: number;
  morale: number; // 0-100
  fitness: number; // 0-100
  form: number; // 1.0 - 10.0
  injuredWeeks: number;
  suspendedMatches: number;
  traits: PlayerTrait[];
  growthTier: GrowthTier;
  workRate: WorkRate;
  consistency: ConsistencyGrade;
  limitBroken: boolean;
  xp: number;
  xpToNext: number;
  scoutedFull: boolean;
  avatar: PlayerAvatarConfig;
  stats: PlayerSeasonStats;
  boughtFor?: number;
  isYouthAcademy?: boolean;
  isLoanedIn?: boolean;
  loanFromClubId?: string;
  previousClubId?: string;
}

export type CrestShape = 'shield' | 'circle' | 'laurel' | 'diamond';
export type KitPattern = 'solid' | 'stripes' | 'hoops' | 'sash' | 'half' | 'chevron' | 'retro';

export interface ClubKit {
  primary: string;
  secondary: string;
  accent: string;
  pattern: KitPattern;
}

export interface ClubCrest {
  shape: CrestShape;
  primary: string;
  secondary: string;
  accent: string;
  initials: string;
  founded: number;
  stars: number;
  stripeStyle: 'none' | 'vertical' | 'diagonal' | 'halves';
}

export type TurfPattern = 'Stripes' | 'Checkered' | 'Circles';
export type StadiumLighting = 'Night' | 'Sunset' | 'Rain';

export interface StadiumUpgrades {
  northStand: number; // 1-5
  southStand: number;
  eastStand: number;
  westStand: number;
  roof: number; // 0-3
  floodlights: number; // 1-5
  pitchQuality: number; // 1-5
  vipHospitality: number; // 0-5
  fanZone: number; // 0-5
  jumbotron: number; // 0-3
  trainingGrounds: number; // 1-5
  medicalCenter: number; // 1-5
  youthAcademy: number; // 1-5
}

export interface Stadium {
  name: string;
  capacity: number;
  atmosphere: number; // 0-100
  turfPattern: TurfPattern;
  netColor: string;
  lighting: StadiumLighting;
  upgrades: StadiumUpgrades;
}

export interface ClubTactics {
  formation: FormationName;
  mentality: Mentality;
  pressing: PressingIntensity;
  passing: PassingStyle;
  tempo: TempoStyle;
  starterIds: string[]; // exactly 11 slots matching formation positions
  benchIds: string[]; // up to 7
}

export interface Club {
  id: string;
  name: string;
  shortName: string;
  country: string;
  division: 1 | 2 | 0; // 1 = Premier, 2 = Championship, 0 = Continental Elite External
  prestige: number; // 1-100
  fanbase: number; // in thousands
  transferBudget: number;
  wageBudget: number; // weekly budget
  cash: number;
  crest: ClubCrest;
  kits: {
    home: ClubKit;
    away: ClubKit;
    third: ClubKit;
  };
  stadium: Stadium;
  tactics: ClubTactics;
  tableStats: {
    played: number;
    won: number;
    drawn: number;
    lost: number;
    gf: number;
    ga: number;
    points: number;
    form: ('W' | 'D' | 'L')[];
  };
  div2Stats?: {
    played: number;
    won: number;
    drawn: number;
    lost: number;
    gf: number;
    ga: number;
    points: number;
    form: ('W' | 'D' | 'L')[];
  };
}

export type CompetitionType = 'League1' | 'League2' | 'DomesticCup' | 'ContinentalCup';

export interface MatchEvent {
  minute: number;
  type: 'goal' | 'assist' | 'save' | 'yellow' | 'red' | 'sub' | 'injury' | 'offside' | 'corner' | 'penalty' | 'chance';
  teamId: string;
  playerId?: string;
  playerName?: string;
  secondaryPlayerName?: string;
  text: string;
}

export interface MatchStats {
  homePossession: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homeXG: number;
  awayXG: number;
  homeFouls: number;
  awayFouls: number;
  homeCorners: number;
  awayCorners: number;
}

export interface Fixture {
  id: string;
  competition: CompetitionType;
  roundLabel: string;
  matchday: number;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  events?: MatchEvent[];
  stats?: MatchStats;
  isKnockout?: boolean;
  winnerClubId?: string;
}

export interface StructuredTransferOffer {
  id: string;
  playerId: string;
  fromClubId: string;
  toClubId: string;
  upfrontFee: number;
  installmentTotal: number;
  installmentMonths: 0 | 12 | 24 | 36;
  addOnGoalsAmount: number;
  addOnGoalsTarget: number;
  addOnAppsAmount: number;
  addOnAppsTarget: number;
  addOnTrophyAmount: number;
  sellOnPercent: number;
  swapPlayerId?: string;
  isLoan?: boolean;
  isLoanToBuy?: boolean;
  buyOptionFee?: number;
  loanFee?: number;
  wageSharePercent?: number;
  status: 'pending' | 'accepted' | 'rejected' | 'completed';
  createdMatchday: number;
  isDeadlineDay?: boolean;
}

export interface EscrowObligation {
  id: string;
  description: string;
  playerId: string;
  playerName: string;
  counterpartyClubName: string;
  direction: 'outgoing' | 'incoming';
  type: 'Installment' | 'Goal Bonus' | 'Appearance Bonus' | 'Trophy Bonus' | 'Sell-On' | 'Agent Fee';
  totalAmount: number;
  remainingAmount: number;
  weeklyPayment: number;
  weeksRemaining: number;
  conditionText?: string;
  triggered: boolean;
}

export interface SponsorDeal {
  id: string;
  name: string;
  industry: string;
  tier: 'Standard' | 'Premium' | 'Global';
  weeklyBase: number;
  bonusTarget: string;
  bonusCondition: 'top4' | 'goals60' | 'promotion' | 'title';
  bonusAmount: number;
}

export interface InboxMessage {
  id: string;
  matchday: number;
  category: 'Transfer' | 'Board' | 'Medical' | 'Press' | 'Squad' | 'Award' | 'Tournament';
  title: string;
  body: string;
  read: boolean;
  actionOfferId?: string;
  isUrgent?: boolean;
}

export interface PressConference {
  id: string;
  context: string;
  question: string;
  options: {
    label: string;
    tone: 'Confident' | 'Calm' | 'Fiery';
    moraleDelta: number;
    boardDelta: number;
    fanDelta: number;
    responseHeadline: string;
  }[];
  answered: boolean;
}

export interface SpecialCard {
  id: string;
  playerId: string;
  playerName: string;
  clubId: string;
  clubName: string;
  clubColors: [string, string];
  position: Position;
  nationality: string;
  flag: string;
  edition: SpecialCardEdition;
  rarity: CardRarity;
  ovrBoost: number;
  displayOvr: number;
  stats: PlayerAttributes;
  trait: PlayerTrait;
  originNote: string;
  unlockedAtMatchday: number;
  seasonUnlocked: number;
  avatar: PlayerAvatarConfig;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  category: 'Trophies' | 'Manager Career' | 'Tactics & Matches' | 'Transfers & Economy' | 'Youth Development';
  tier: 'Bronze' | 'Silver' | 'Gold' | 'Legend';
  coinReward: number;
  progress: number;
  target: number;
  unlocked: boolean;
  unlockedDate?: string;
}

export interface CoinTransaction {
  id: string;
  dateLabel: string;
  description: string;
  amount: number; // positive earn, negative spend
}

export interface UpgradeTokens {
  trainingBronze: number;
  trainingSilver: number;
  trainingGold: number;
  attrPace: number;
  attrShooting: number;
  attrPassing: number;
  attrDribbling: number;
  attrDefending: number;
  attrPhysical: number;
  attrGK: number;
  positionModifier: number;
  traitToken: number;
  limitBreaker: number;
}

export interface PackInventory {
  bronze: number;
  silver: number;
  gold: number;
  aceGuarantee: number;
}

export interface HallOfFameSeason {
  season: number;
  div1ChampionName: string;
  div1ChampionId: string;
  div2ChampionName: string;
  domesticCupWinnerName: string;
  continentalWinnerName: string;
  goldenBootPlayer: string;
  goldenBootGoals: number;
  goldenGlovePlayer: string;
  goldenGloveCS: number;
  ballonDorPlayer: string;
  userPosition: number;
  userDivision: 1 | 2;
}

export interface TransferRecord {
  id: string;
  season: number;
  playerName: string;
  fromClub: string;
  toClub: string;
  fee: number;
}

export interface ManagerProfile {
  name: string;
  nationality: string;
  philosophy: 'Gegenpress' | 'Tiki-Taka' | 'Counter-Attack' | 'Total Football';
  reputation: number; // 0-100
  boardConfidence: number; // 0-100
  fanSupport: number; // 0-100
  seasonObjective: string;
  objectiveType: 'title' | 'top4' | 'topHalf' | 'avoidRelegation' | 'promotion';
  careerWins: number;
  careerDraws: number;
  careerLosses: number;
  careerGoalsFor: number;
  trophies: { name: string; season: number; clubName: string }[];
  pinnedCardIds: string[]; // up to 3
  coins: number;
  coinHistory: CoinTransaction[];
  tokens: UpgradeTokens;
  packs: PackInventory;
  unlockedCosmetics: string[];
  activeCelebration: 'Classic' | 'Fireworks' | 'Laser' | 'Gold Rain';
  scoutingPasses: number;
  goldenWhistles: number;
}

export interface DailyChallenge {
  id: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  rewardCoins: number;
  rewardPack?: keyof PackInventory;
  claimed: boolean;
}

export interface NationalTeamMatch {
  round: 'R16' | 'QF' | 'SF' | 'Final';
  opponent: string;
  opponentFlag: string;
  opponentOvr: number;
  played: boolean;
  userGoals?: number;
  oppGoals?: number;
  won?: boolean;
}

export interface NationalTeamState {
  country: string;
  flag: string;
  tournamentYear: number;
  round: 'R16' | 'QF' | 'SF' | 'Final' | 'Won' | 'Eliminated';
  bracket: NationalTeamMatch[];
  worldCupsWon: number;
}

export interface CliquesState {
  lastTalkMatchday: number;
  boosts: Record<string, number>;
}

export interface CareerState {
  version: number;
  season: number;
  matchday: number; // 1 to 38
  userClubId: string;
  manager: ManagerProfile;
  clubs: Record<string, Club>;
  players: Record<string, Player>;
  fixtures: Fixture[];
  cupFixtures: Fixture[];
  continentalFixtures: Fixture[];
  trainingFocus: TrainingFocus;
  activeSponsor: SponsorDeal | null;
  availableSponsors: SponsorDeal[];
  escrowLedger: EscrowObligation[];
  incomingOffers: StructuredTransferOffer[];
  inbox: InboxMessage[];
  pendingPressConference: PressConference | null;
  specialCards: SpecialCard[];
  achievements: Achievement[];
  hallOfFame: HallOfFameSeason[];
  transferRecords: TransferRecord[];
  challenges: DailyChallenge[];
  transferWindowOpen: boolean;
  isDeadlineDay: boolean;
  deadlineHoursLeft: number;
  lastMatchGoldenWhistleBackup?: string; // JSON snapshot before last user match
  soundMuted: boolean;
  unbeatenStreak: number;
  seasonLosses: number;
  shortlistIds?: string[];
  nationalTeam?: NationalTeamState;
  cliques?: CliquesState;
  testimonialsRun?: string[];
  deadlineDayLog?: string[];
}

export type NavTab =
  | 'dashboard'
  | 'squad'
  | 'tactics'
  | 'matchday'
  | 'transfers'
  | 'competitions'
  | 'national'
  | 'trophies'
  | 'stadium'
  | 'finances'
  | 'academy'
  | 'cards'
  | 'achievements'
  | 'calendar';
