import { dollars, type Cents } from '../sim/core/money';
import type { AreaId } from './city';
import type { Trait } from './industry';
import type { GenreId } from './music';

/**
 * The empire (Milestone 6): a headquarters Downtown with one group account,
 * and the companies it runs: distribution, publishing, a club on The Strip
 * and artist management with merch. Directors do the daily work if you hire
 * them. See docs/GAME_DESIGN.md §8.
 */

// ---------- The group ----------

export const COMPANY_IDS = ['distro', 'publishing', 'mgmt', 'club'] as const;
export type CompanyId = (typeof COMPANY_IDS)[number];
/** Where money in the group's books belongs. */
export type UnitId = 'group' | CompanyId;

export const COMPANIES: Record<CompanyId, { name: string; what: string; setup: Cents; needs: string }> = {
  distro: { name: 'Distribution', what: 'Get other labels and artists onto every platform and keep a cut of what they earn.', setup: dollars(9_000), needs: '' },
  publishing: { name: 'Publishing', what: 'Pitch your songs and beats to movies, shows, games and ads.', setup: dollars(4_000), needs: '' },
  mgmt: { name: 'Management', what: 'Look after a few artists for a part of what they earn, and sell their merch.', setup: dollars(6_000), needs: '' },
  club: { name: 'Club', what: 'Your own place on The Strip, with shows you plan yourself.', setup: 0, needs: 'Look at the three clubs on The Strip.' },
};
export const UNIT_NAMES: Record<UnitId, string> = {
  group: 'Headquarters', distro: COMPANIES.distro.name, publishing: COMPANIES.publishing.name, mgmt: COMPANIES.mgmt.name, club: COMPANIES.club.name,
};

export const GROUP = {
  nameMax: 24,
  /** Registering the group, on top of the first month at the office. */
  registerFee: dollars(1_500),
  rent: dollars(950),
  depositWeeks: 4,
  /** What you can move into the group when you start. */
  startMoney: [10_000, 25_000, 50_000, 100_000].map(dollars),
  /** Rent missed this many weeks in a row, and the office is gone. */
  maxMissed: 3,
  hintCash: dollars(45_000),
  applicantsPerWeek: 3,
} as const;

export type GroupBook = 'income' | 'costs' | 'wages' | 'owner';

// ---------- Distribution ----------

export const DISTRO_CUTS = [0.1, 0.15, 0.2, 0.25, 0.3] as const;
export type AdvanceId = 'none' | 'small' | 'big';

export const PIPES = {
  /** Your platform: how many clients it carries, and how happy it keeps them. Each step is bought once. */
  levels: [
    { name: 'Spreadsheets and email', clients: 4, care: 0, price: 0, weekly: dollars(60) },
    { name: 'A proper upload tool', clients: 9, care: 4, price: dollars(12_000), weekly: dollars(220) },
    { name: 'Dashboard with live numbers', clients: 18, care: 8, price: dollars(55_000), weekly: dollars(700) },
    { name: 'Worldwide delivery network', clients: 34, care: 12, price: dollars(210_000), weekly: dollars(2_100) },
  ],
} as const;

export const CLIENTS = {
  /** Applications a week, with a new name and with a big one. */
  perWeek: (name: number) => 1.6 + name * 2.8,
  /** Applications wait this long. */
  waitDays: 14,
  /** Part of applications that come from small labels, the rest are artists without a label. */
  labelShare: 0.55,
  /** What an artist's streams bring in a month, all platforms, by how known they are. */
  artistMonthly: (fame: number): Cents => Math.round(dollars(16) * Math.pow(10, fame / 23.5)),
  /** A small label's month: from its size, 0-1. */
  labelMonthly: (size: number): Cents => Math.round(dollars(1_100) * Math.pow(10, size * 1.8)),
  advance: { none: 0, small: 1.5, big: 4 } as Record<AdvanceId, number>,
  /** How much they want to join, 0-100: 50 or more and they sign. */
  interest: { base: 86, cut: 220, name: 16, care: 0.7 },
  /** What an advance does, by what they were hoping for. */
  wish: {
    none: { none: 0, small: 6, big: 10 }, small: { none: -4, small: 13, big: 19 }, big: { none: -9, small: 5, big: 20 },
  } as Record<AdvanceId, Record<AdvanceId, number>>,
  sign: 50,
  weeks: 52,
  startMood: 62,
  /** Below this they leave when the year is over, and below `quit` they leave at once. */
  stay: 42,
  quit: 12,
  /** What their mood drifts towards: a fair cut and a good platform keep people. */
  moodTarget: (cut: number, care: number, director: number) => 62 - (cut - 0.15) * 170 + care + director * 8,
  /** Your name in distribution, 0-1: more clients and more money make it bigger. */
  name: (monthly: Cents, clients: number) => Math.min(1, 0.12 * Math.log10(1 + monthly / dollars(1_000)) * 2.2 + clients * 0.008),
} as const;

export const ADVANCE_NAMES: Record<AdvanceId, string> = { none: 'No advance', small: 'Small advance', big: 'Big advance' };

/** Small labels that look for a distributor. */
export const INDIE_LABELS = [
  'Back Porch Tapes', 'Coldwater', 'Night Bus Records', 'Paper Lantern', 'Third Rail', 'Sugar Hill Road', 'Goldmouth', 'Loose Change', 'Kitchen Table', 'Bluff City Sound',
  'Paloma', 'No Refunds', 'Static Bloom', 'Corner Pocket', 'Red Clay', 'Soft Landing', 'Tall Order', 'Basement Light', 'Moonroof', 'Second Helping', 'Good Trouble', 'Velcro',
  'Hot Pavement', 'Lucky Seven', 'Slow Leak', 'Big Umbrella', 'Wet Cement', 'Homeroom', 'Four Doors Down', 'Ghost Note', 'Rooftop Season', 'Magnolia Street', 'Overcast', 'Sunday Shoes',
] as const;

// ---------- Publishing: film, shows, games and ads ----------

export const MOOD_IDS = ['dark', 'hype', 'smooth', 'sad', 'bright'] as const;
export type MoodId = (typeof MOOD_IDS)[number];
export const MOOD_NAMES: Record<MoodId, string> = { dark: 'Dark', hype: 'High energy', smooth: 'Smooth', sad: 'Sad', bright: 'Bright' };
/** How likely each feeling is in a genre. */
export const GENRE_MOODS: Record<GenreId, Record<MoodId, number>> = {
  trap: { dark: 3, hype: 4, smooth: 1, sad: 1, bright: 1 },
  drill: { dark: 5, hype: 4, smooth: 0, sad: 1, bright: 0 },
  rnb: { dark: 1, hype: 0, smooth: 5, sad: 3, bright: 1 },
  pop: { dark: 0, hype: 3, smooth: 1, sad: 2, bright: 4 },
};
/** Feelings that are close enough to be worth a try. */
export const NEAR_MOODS: Record<MoodId, MoodId[]> = { dark: ['sad', 'hype'], hype: ['dark', 'bright'], smooth: ['sad', 'bright'], sad: ['smooth', 'dark'], bright: ['hype', 'smooth'] };

export type BriefKind = 'indie' | 'show' | 'game' | 'ad' | 'movie';
export interface BriefKindDef {
  name: string;
  /** Fee range at an average match, and the quality they expect. */
  fee: [Cents, Cents];
  quality: [number, number];
  /** Your publishing name (0-1) before they write to you. */
  name0: number;
  weight: number;
  /** Points of fame a released song gains from being in it. */
  boost: number;
  clients: string[];
  scenes: string[];
}

export const BRIEFS: Record<BriefKind, BriefKindDef> = {
  indie: {
    name: 'Short film', fee: [dollars(250), dollars(900)], quality: [35, 52], name0: 0, weight: 3, boost: 0.5,
    clients: ['Two Lamps Pictures', 'Bayport Film School', 'Borrowed Camera', 'Late Rent Films'],
    scenes: ['two brothers drive home without talking', 'someone waits at a bus stop all night', 'the first day at a new school', 'a break-up in a laundromat'],
  },
  show: {
    name: 'TV show', fee: [dollars(900), dollars(3_600)], quality: [50, 68], name0: 0.04, weight: 3, boost: 2,
    clients: ['Harbor Lights', 'Precinct Nine', 'Rich Neighbors', 'The Understudy', 'Night Shift Nurses'],
    scenes: ['the chase in episode four', 'the scene where they finally kiss', 'the opening titles', 'a party that goes wrong', 'the last two minutes of the season'],
  },
  game: {
    name: 'Video game', fee: [dollars(1_500), dollars(6_000)], quality: [54, 72], name0: 0.12, weight: 2, boost: 2.5,
    clients: ['Dunk Season 27', 'Asphalt Kings', 'Pocket Monarchs', 'Skate Bayport'],
    scenes: ['the main menu', 'the street race at night', 'the radio station in the car', 'the championship trailer'],
  },
  ad: {
    name: 'Commercial', fee: [dollars(3_000), dollars(15_000)], quality: [58, 78], name0: 0.28, weight: 1.6, boost: 1.5,
    clients: ['Fizzly Soda', 'Stride Sneakers', 'Pear Phones', 'Bayport Savings', 'Glow Up Skincare', 'Zoomo Cars'],
    scenes: ['thirty seconds of people dancing in a kitchen', 'a sneaker drop', 'a road trip with four friends', 'a very serious phone'],
  },
  movie: {
    name: 'Movie', fee: [dollars(9_000), dollars(48_000)], quality: [68, 88], name0: 0.55, weight: 0.7, boost: 5,
    clients: ['Meridian Pictures', 'Big Harbor Studios', 'Silver Pier'],
    scenes: ['the heist', 'the end credits', 'the moment the hero loses everything', 'the club scene'],
  },
};

export const SYNC = {
  perWeek: (name: number) => 1.7 + name * 1.3,
  waitDays: [7, 16] as const,
  answerDays: [2, 5] as const,
  /** Match points, 0-100. */
  match: { genre: 34, mood: 34, near: 17, quality: 32, slope: 1.6 },
  /** Chance to win at a perfect match, and how fast it drops. */
  chance: (match: number, name: number, business: number) => Math.max(0.02, Math.min(0.92, ((match - 40) / 60) * 0.55 + name * 0.12 + business * 0.001)),
  /** What each win adds to your publishing name. */
  win: 0.022,
  lose: 0.002,
  /** A song that is used somewhere can't be pitched again for this long. */
  restDays: 90,
  /** Collecting your label's songwriting money yourself: this much on top of what its songs bring in. */
  admin: 0.1,
} as const;
export const matchWord = (m: number) => (m >= 88 ? 'Perfect for this' : m >= 70 ? 'Good match' : m >= 52 ? 'A stretch' : 'Wrong song');

// ---------- Management ----------

export const MGMT = {
  cuts: [0.15, 0.2] as const,
  base: 2,
  skill: [25, 50, 75] as const,
  weeks: 52,
  /** Asking someone: 50 or more and they say yes. */
  interest: { base: 44, bond: 0.5, bondFrom: 30, cut: 9, name: 26, gap: 1.1, own: 8 },
  /** The biggest artist who takes you seriously, by your management name. */
  reach: (name: number, skill: number) => 36 + name * 50 + skill * 0.1,
  sign: 50,
  againDays: 21,
  /** Small jobs and features that come in without you, each week. */
  weekly: (fame: number): Cents => Math.round(dollars(4) * Math.pow(10, fame / 24)),
  /** How often a job comes in for someone, per week. */
  jobs: (fame: number, skill: number) => 0.55 + fame / 90 + skill / 220,
  jobDays: 9,
  /** A push for more money: +25%, or they walk. */
  push: { more: 1.25, base: 0.45, business: 1 / 220 },
  /** Tiredness, 0-100. Above `tired` they do worse and get annoyed, and at `burnt` they stop. */
  tired: 62,
  burnt: 88,
  rest: 14,
  name: (earned: Cents, clients: number) => Math.min(1, 0.16 * Math.log10(1 + earned / dollars(4_000)) + clients * 0.03),
} as const;

export type JobKind = 'show' | 'feature' | 'brand' | 'tour' | 'tv';
export const JOBS: Record<JobKind, { name: string; fee: (fame: number) => Cents; tires: number; fame: number; minFame: number; weight: number; from: string[]; what: string[]; taste: Partial<Record<Trait, number>> }> = {
  show: {
    name: 'Show', fee: (f) => Math.round(dollars(38) * Math.pow(10, f / 24)), tires: 14, fame: 0.25, minFame: 0, weight: 4,
    from: ['The Lantern Room', 'Pier Nine', 'State College', 'Club Mirage', 'The Armory'], what: ['A support slot on Friday', 'A headline night', 'A campus party', 'Two sets on a Saturday'],
    taste: { hothead: 1, flashy: 1, mysterious: -1 },
  },
  feature: {
    name: 'Guest verse', fee: (f) => Math.round(dollars(30) * Math.pow(10, f / 23)), tires: 8, fame: 0.15, minFame: 15, weight: 2,
    from: ['An artist from the next city', 'A producer with a deadline', 'Low Tide'], what: ['Sixteen bars by Monday', 'A hook for a single', 'A remix'],
    taste: { workaholic: 1, humble: 1 },
  },
  brand: {
    name: 'Brand deal', fee: (f) => Math.round(dollars(75) * Math.pow(10, f / 23)), tires: 6, fame: -0.1, minFame: 22, weight: 2.4,
    from: ['Fizzly Soda', 'Stride Sneakers', 'Glow Up Skincare', 'Zoomo Cars', 'DashBite'], what: ['Three posts and a smile', 'A photo shoot', 'A jingle, sort of', 'Wearing the shoes for a month'],
    taste: { flashy: 2, joker: 1, humble: -1, mysterious: -2, hothead: -1 },
  },
  tv: {
    name: 'TV appearance', fee: (f) => Math.round(dollars(22) * Math.pow(10, f / 25)), tires: 9, fame: 0.7, minFame: 38, weight: 1,
    from: ['Good Morning Bayport', 'The Late Couch', 'Rich Neighbors'], what: ['Two songs and a chat', 'A part with four lines', 'Cooking with a chef'],
    taste: { flashy: 1, joker: 2, mysterious: -2, humble: -1 },
  },
  tour: {
    name: 'Tour', fee: (f) => Math.round(dollars(210) * Math.pow(10, f / 24)), tires: 44, fame: 1.4, minFame: 34, weight: 0.8,
    from: ['Overland Touring', 'Big Bus Live'], what: ['Eight cities in two weeks', 'Opening for a bigger name', 'A month on the road'],
    taste: { workaholic: 2, hothead: 1, humble: -1 },
  },
};

export const MGMT_MOOD = { fits: 3, clash: -4, quiet: -1.5, quietDays: 28, tired: -3, rested: 1, merch: 2, stay: 45 } as const;

// ---------- Merch ----------

export const MERCH_IDS = ['tee', 'hoodie', 'cap', 'vinyl'] as const;
export type MerchId = (typeof MERCH_IDS)[number];
export const MERCH: Record<MerchId, { name: string; cost: Cents; prices: Cents[]; fair: Cents; appeal: number; genre: Partial<Record<GenreId, number>> }> = {
  tee: { name: 'T-shirt', cost: dollars(9), prices: [20, 25, 30, 35, 45].map(dollars), fair: dollars(30), appeal: 1, genre: {} },
  hoodie: { name: 'Hoodie', cost: dollars(24), prices: [45, 55, 65, 80, 100].map(dollars), fair: dollars(65), appeal: 0.45, genre: { drill: 1.4, trap: 1.15 } },
  cap: { name: 'Cap', cost: dollars(8), prices: [18, 22, 28, 35, 45].map(dollars), fair: dollars(28), appeal: 0.55, genre: { trap: 1.3, pop: 0.8 } },
  vinyl: { name: 'Vinyl record', cost: dollars(13), prices: [25, 30, 35, 45, 60].map(dollars), fair: dollars(35), appeal: 0.4, genre: { rnb: 1.8, pop: 1.1, drill: 0.6 } },
};
export const MERCH_RULES = {
  sizes: [50, 150, 500, 1_500, 5_000] as const,
  /** Bigger orders are cheaper per piece. */
  discount: { 50: 1.1, 150: 1, 500: 0.86, 1500: 0.74, 5000: 0.64 } as Record<number, number>,
  design: dollars(70),
  makeDays: 7,
  /** Buyers in the first week, by monthly listeners. */
  buyers: (listeners: number) => 0.0024 * Math.pow(listeners, 0.85),
  /** Each week sells this much of the week before. */
  fade: 0.8,
  /** The artist's part of every sale. */
  artistShare: 0.35,
  /** A show at your club sells this many pieces per guest. */
  atShow: 0.07,
  live: 3,
} as const;

// ---------- The club ----------

export const CLUB_IDS = ['backRoom', 'velvet', 'grand'] as const;
export type ClubId = (typeof CLUB_IDS)[number] & AreaId;
export interface ClubSite {
  id: ClubId;
  name: string;
  blurb: string;
  capacity: number;
  rent: Cents;
  price: Cents;
  vibe: number;
  /** Staff, power and security on a normal weekend, and for a show. */
  weekend: Cents;
  night: Cents;
}
export const CLUBS: Record<ClubId, ClubSite> = {
  backRoom: { id: 'backRoom', name: 'The Back Room', blurb: 'A stage the size of a bed. Everybody started here.', capacity: 150, rent: dollars(700), price: dollars(120_000), vibe: 0, weekend: dollars(520), night: dollars(350) },
  velvet: { id: 'velvet', name: 'Velvet Hall', blurb: 'Red curtains, a balcony and a real sound booth.', capacity: 550, rent: dollars(2_600), price: dollars(460_000), vibe: 8, weekend: dollars(1_700), night: dollars(1_300) },
  grand: { id: 'grand', name: 'The Grand', blurb: 'An old theater. Your name goes on the big sign.', capacity: 1_800, rent: dollars(14_000), price: dollars(2_400_000), vibe: 16, weekend: dollars(6_000), night: dollars(7_000) },
};

export const RIG_SLOTS = ['sound', 'lights', 'bar'] as const;
export type RigSlot = (typeof RIG_SLOTS)[number];
/** Upgrades move along with you. Level 0 comes with the building. */
export const RIG: Record<RigSlot, { name: string; blurb: string; levels: { name: string; price: Cents; vibe: number }[] }> = {
  sound: {
    name: 'Sound system', blurb: 'If they can feel the bass, they come back.',
    levels: [
      { name: 'Two tired speakers', price: 0, vibe: 0 }, { name: 'Club stack', price: dollars(6_500), vibe: 9 },
      { name: 'Line array', price: dollars(32_000), vibe: 17 }, { name: 'Festival rig', price: dollars(110_000), vibe: 24 },
    ],
  },
  lights: {
    name: 'Lights', blurb: 'What people film.',
    levels: [
      { name: 'One lamp with a red bulb', price: 0, vibe: 0 }, { name: 'Moving heads', price: dollars(4_800), vibe: 7 },
      { name: 'LED wall', price: dollars(24_000), vibe: 13 }, { name: 'Lasers and smoke', price: dollars(78_000), vibe: 18 },
    ],
  },
  bar: {
    name: 'Bar', blurb: 'Tickets pay the artist. The bar pays you.',
    levels: [
      { name: 'A folding table', price: 0, vibe: 0 }, { name: 'A real bar', price: dollars(5_500), vibe: 5 },
      { name: 'Two bars and a cellar', price: dollars(26_000), vibe: 10 }, { name: 'Bottle service', price: dollars(90_000), vibe: 15 },
    ],
  },
};

export const TICKETS: Cents[] = [10, 15, 20, 25, 30, 40, 50, 65, 80, 100, 130, 170].map(dollars);

export const CLUB = {
  baseVibe: 26,
  depositWeeks: 4,
  sellingFee: 0.06,
  maxMissed: 3,
  /** The same people don't come twice in a week. */
  crowding: { days: 6, factor: 0.62 },
  /** An artist plays your club at most once in this many days. */
  actGap: 21,
  /** Cancelling costs this much of what the artists would have got. */
  cancelFee: 0.5,
  /** The biggest name who would play here. */
  reach: (vibe: number, buzz: number, capacity: number) => 34 + vibe * 0.22 + buzz * 0.16 + Math.log10(capacity) * 3.5,
  /** Dates you can book: this many days ahead at least, and this many at most. */
  minDays: 5,
  maxDays: 30,
  showHour: 21,
  supports: 2,
  promos: [0, 200, 600, 1_800, 5_000, 15_000].map(dollars),
  /** People in town who would come to see someone, by how known they are. */
  draw: (fame: number) => 13 * Math.pow(10, fame / 34),
  /** What an artist asks for a night. Your own and managed artists play for less. */
  fee: (fame: number): Cents => {
    const raw = dollars(65) * Math.pow(10, fame / 25);
    const step = raw < dollars(1_000) ? dollars(25) : raw < dollars(10_000) ? dollars(250) : dollars(1_000);
    return Math.max(dollars(50), Math.round(raw / step) * step);
  },
  /** They ask more for a bigger room. */
  roomFee: (capacity: number) => Math.pow(capacity / 550, 0.65),
  ownFee: 0.55,
  supportFee: 0.6,
  /** What people think a ticket to see them is worth. */
  fairTicket: (fame: number, vibe: number): Cents => dollars(5 + Math.pow(fame / 11.5, 2.05) * (0.75 + vibe / 160)),
  /** Bar profit per guest. */
  barSpend: (level: number, vibe: number): Cents => dollars(5.5 + level * 2.4 + vibe * 0.045),
  /** A normal weekend: part of the room that fills without a show. */
  weekendFill: (vibe: number, buzz: number, capacity: number) => (0.16 + vibe * 0.0034 + buzz * 0.0026) * Math.pow(150 / capacity, 0.25),
  /** People talk about good nights. */
  buzzStart: 12,
  buzzFade: 0.94,
  /** A small room can only get so famous. */
  buzzMax: { backRoom: 45, velvet: 72, grand: 100 },
  /** Fame for everyone on the bill after a good night. */
  fame: 0.55,
} as const;

export const FESTIVAL = {
  name: 'Bayport Sound',
  /** Shows with at least 90% sold before the city trusts you with the pier. */
  needs: 6,
  minDays: 35,
  maxDays: 70,
  gapDays: 180,
  acts: 5,
  permit: dollars(12_000),
  /** Three sizes of stage: price, how many people fit, and how good it looks. */
  stages: [
    { name: 'One stage on the pier', price: dollars(35_000), capacity: 3_500, vibe: 45 },
    { name: 'Two stages and food trucks', price: dollars(95_000), capacity: 7_000, vibe: 62 },
    { name: 'The whole waterfront', price: dollars(240_000), capacity: 14_000, vibe: 80 },
  ],
  promos: [2_000, 10_000, 35_000, 90_000].map(dollars),
  /** A festival pulls people from all over: multiplies the draw of the lineup. */
  pull: 1.2,
  ticket: 1.1,
  feeFactor: 2,
} as const;

/** Things that come up during a show. Points go from -2 to 3 and may lean on a skill or your rig. */
export interface NightOption {
  id: string;
  label: string;
  /** Points if it works and if it doesn't. */
  good: number;
  bad: number;
  chance: number;
  /** Adds to the chance: skill / 200, or the level of the rig / 10. */
  leans?: 'management' | 'business' | 'marketing' | 'mixing' | 'sound' | 'lights' | 'bar';
  cost?: Cents;
  win: string;
  fail: string;
}
export interface NightMoment { id: string; festival?: true; title: string; text: string; options: NightOption[] }

export const NIGHT_MOMENTS: NightMoment[] = [
  {
    id: 'line', title: 'Doors', text: 'The line goes around the block and it is starting to rain.',
    options: [
      { id: 'early', label: 'Open the doors early', good: 2, bad: -1, chance: 0.62, leans: 'management', win: 'Everybody is inside, dry and already dancing.', fail: 'The sound check is still going. They hear the same kick drum for ten minutes.' },
      { id: 'umbrellas', label: 'Hand out umbrellas and shots', good: 3, bad: 1, chance: 0.6, leans: 'bar', cost: dollars(150), win: 'The line films itself. That is better than any ad.', fail: 'Nice gesture. You run out after the first twenty.' },
      { id: 'wait', label: 'Stick to the schedule', good: 0, bad: -1, chance: 0.6, win: 'They grumble, but they come in.', fail: 'Some of them go to the place next door.' },
    ],
  },
  {
    id: 'soundcheck', title: 'Sound', text: '{artist} says the monitors sound like a phone in a bucket.',
    options: [
      { id: 'fix', label: 'Go to the desk and fix it yourself', good: 3, bad: -1, chance: 0.42, leans: 'mixing', win: 'You cut one frequency and {artist} gives you a thumbs up from the stage.', fail: 'Now there is feedback. Everybody holds their ears.' },
      { id: 'engineer', label: 'Let the engineer handle it', good: 1, bad: -1, chance: 0.6, leans: 'sound', win: 'Two songs later it is fine.', fail: 'It never gets better.' },
      { id: 'calm', label: 'Tell {artist} the crowd loves it', good: 1, bad: -2, chance: 0.5, leans: 'management', win: 'They believe you and play like it.', fail: 'They do not believe you. The set gets shorter.' },
    ],
  },
  {
    id: 'late', title: 'Late', text: '{artist} is stuck in traffic. The crowd starts chanting.',
    options: [
      { id: 'support', label: 'Send the opener back out', good: 2, bad: -1, chance: 0.6, win: 'The opener has the night of their life.', fail: 'They already played everything they know.' },
      { id: 'mic', label: 'Take the microphone yourself', good: 3, bad: -2, chance: 0.36, leans: 'marketing', win: 'You tell the story of your first beat. They cheer for you.', fail: 'You talk about parking. Somebody boos.' },
      { id: 'drinks', label: 'A round on the house', good: 2, bad: 1, chance: 0.7, cost: dollars(400), win: 'Nobody is in a hurry any more.', fail: 'It buys you ten minutes.' },
    ],
  },
  {
    id: 'full', title: 'Too full', text: 'It is packed, and forty people are still outside with cash in their hands.',
    options: [
      { id: 'no', label: 'No. Safety first', good: 1, bad: 1, chance: 1, win: 'The night stays fun, and the fire marshal waves at you.', fail: '' },
      { id: 'some', label: 'Let them in through the back', good: 2, bad: -2, chance: 0.5, leans: 'management', win: 'Loud, sweaty and unforgettable.', fail: 'Somebody faints. The music stops for a while.' },
      { id: 'street', label: 'Put a speaker on the street', good: 3, bad: 0, chance: 0.45, leans: 'sound', cost: dollars(200), win: 'Now it is a block party with your name on it.', fail: 'The neighbors call. You take it back in.' },
    ],
  },
  {
    id: 'lights', title: 'Lights', text: 'The big song is next. The light desk asks what you want.',
    options: [
      { id: 'all', label: 'Everything at once', good: 3, bad: -1, chance: 0.4, leans: 'lights', win: 'Every phone in the room goes up.', fail: 'A fuse goes. The big song happens in the dark.' },
      { id: 'one', label: 'One white light on {artist}', good: 2, bad: 0, chance: 0.65, win: 'The room goes quiet, then it explodes.', fail: 'Pretty, but half the room keeps talking.' },
      { id: 'same', label: 'Keep it as it is', good: 0, bad: 0, chance: 1, win: 'A good song is a good song.', fail: '' },
    ],
  },
  {
    id: 'bar', title: 'Bar', text: 'The bar line is longer than the one outside.',
    options: [
      { id: 'help', label: 'Get behind the bar yourself', good: 2, bad: 0, chance: 0.6, leans: 'bar', win: 'The boss pours drinks. People love that.', fail: 'You give everybody the wrong change.' },
      { id: 'price', label: 'Raise the prices', good: 1, bad: -2, chance: 0.5, leans: 'business', win: 'Shorter line, more money.', fail: 'They notice, and they post about it.' },
      { id: 'extra', label: 'Call in two more people', good: 2, bad: 1, chance: 0.75, cost: dollars(240), win: 'The line is gone in ten minutes.', fail: 'They show up late, but they show up.' },
    ],
  },
  {
    id: 'encore', title: 'Encore', text: 'They want one more. It is past closing time.',
    options: [
      { id: 'more', label: 'One more song', good: 3, bad: -1, chance: 0.62, win: 'The best three minutes of the night.', fail: 'The police want the music off, now.' },
      { id: 'after', label: 'Quiet version, no microphone', good: 2, bad: 0, chance: 0.6, win: 'Everybody sings. Somebody cries.', fail: 'The back of the room hears nothing.' },
      { id: 'end', label: 'Lights on, good night', good: 0, bad: -1, chance: 0.7, win: 'They leave wanting more.', fail: 'They leave annoyed.' },
    ],
  },
  {
    id: 'fight', title: 'Trouble', text: 'Two guys at the front are about to swing at each other.',
    options: [
      { id: 'security', label: 'Send security', good: 1, bad: -1, chance: 0.7, leans: 'management', win: 'Gone in ten seconds. Most people never notice.', fail: 'It gets bigger before it gets smaller.' },
      { id: 'artist', label: 'Let {artist} talk to them', good: 3, bad: -2, chance: 0.45, win: '{artist} gets them to hug. The clip is everywhere.', fail: '{artist} jumps in. So do their friends.' },
      { id: 'cut', label: 'Stop the music', good: 1, bad: -1, chance: 0.6, win: 'The silence embarrasses them.', fail: 'The silence embarrasses you.' },
    ],
  },
  {
    id: 'weather', festival: true, title: 'Weather', text: 'Dark clouds over the water, two hours before {artist}.',
    options: [
      { id: 'move', label: 'Move the big set forward', good: 3, bad: -1, chance: 0.55, leans: 'management', win: 'The last song ends and the first drop falls.', fail: 'Half the crowd is still at the food trucks.' },
      { id: 'ponchos', label: 'Give out ponchos', good: 2, bad: 1, chance: 0.7, cost: dollars(6_000), win: 'A sea of ponchos in your colors.', fail: 'It never rains.' },
      { id: 'hope', label: 'Hope', good: 1, bad: -2, chance: 0.5, win: 'The clouds go somewhere else.', fail: 'They do not go somewhere else.' },
    ],
  },
  {
    id: 'surprise', festival: true, title: 'A visitor', text: 'A very famous face is backstage and offers to do one song.',
    options: [
      { id: 'yes', label: 'Put them on right now', good: 3, bad: 0, chance: 0.75, win: 'You can hear the scream on the other side of the bay.', fail: 'Their microphone is off for the first verse.' },
      { id: 'ask', label: 'Ask {artist} first', good: 3, bad: 1, chance: 0.6, leans: 'management', win: '{artist} brings them out as their guest. Everybody wins.', fail: '{artist} says no, and appreciates that you asked.' },
      { id: 'no', label: 'Stick to the lineup', good: 1, bad: 0, chance: 0.5, win: 'Your artists remember that.', fail: 'Everybody finds out what they missed.' },
    ],
  },
];
/** Moments you handle on a night, and how a night without you turns out. */
export const NIGHT = { moments: 4, best: 11, alone: 0.42, hours: 4 } as const;
export const nightWord = (score: number) => (score >= 0.85 ? 'Legendary' : score >= 0.62 ? 'A great night' : score >= 0.4 ? 'A good night' : score >= 0.22 ? 'It was fine' : 'A rough night');

// ---------- Directors ----------

export const DIRECTOR_IDS = ['distro', 'publishing', 'mgmt', 'club', 'label'] as const;
export type DirectorId = (typeof DIRECTOR_IDS)[number];
export const DIRECTORS: Record<DirectorId, { name: string; what: string; rule: string; options: { id: string; name: string; what: string }[] }> = {
  distro: {
    name: 'Head of distribution', what: 'Answers applications and keeps clients happy.', rule: 'Who gets in',
    options: [
      { id: 'safe', name: 'Only safe ones', what: 'No advances' }, { id: 'normal', name: 'Good ones', what: 'Small advances when it helps' }, { id: 'bold', name: 'Everyone promising', what: 'Big advances for big names' },
    ],
  },
  publishing: {
    name: 'Head of publishing', what: 'Pitches your songs and beats to every brief that fits.', rule: 'What they pitch',
    options: [
      { id: 'safe', name: 'Perfect matches', what: 'Fewer pitches, more wins' }, { id: 'normal', name: 'Good matches', what: 'A healthy mix' }, { id: 'bold', name: 'Anything close', what: 'Every brief gets a song' },
    ],
  },
  mgmt: {
    name: 'Head of management', what: 'Books jobs for your artists and reorders merch that sells.', rule: 'How hard they work',
    options: [
      { id: 'safe', name: 'Easy', what: 'Only jobs they like, lots of rest' }, { id: 'normal', name: 'Steady', what: 'Good jobs, some rest' }, { id: 'bold', name: 'Busy', what: 'As much money as possible' },
    ],
  },
  club: {
    name: 'Club manager', what: 'Plans shows, looks after repairs and runs the night when you are not there.', rule: 'What they book',
    options: [
      { id: 'safe', name: 'Small nights', what: 'Cheap lineups, few risks' }, { id: 'normal', name: 'Regular nights', what: 'Names that fill the room' }, { id: 'bold', name: 'Big nights', what: 'The biggest names you can afford' },
    ],
  },
  label: {
    name: 'Label head', what: 'Plans releases and answers your artists. Signing stays your job.', rule: 'Money per release',
    options: [
      { id: 'safe', name: 'Careful', what: 'Up to $250 a song' }, { id: 'normal', name: 'Normal', what: 'Up to $1,500 a song' }, { id: 'bold', name: 'Big', what: 'Up to $4,000 a song' },
    ],
  },
};
export type RuleId = 'safe' | 'normal' | 'bold';

export const DIRECTOR = {
  wage: (skill: number): Cents => Math.round(dollars(420 + skill * 7 + skill * skill * 0.09) / 1000) * 1000,
  skill: { base: 38, name: 40, spread: 18 },
  /** Chance a day that they get around to something, by skill. */
  works: (skill: number) => 0.35 + skill / 170,
} as const;
