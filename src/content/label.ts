import { dollars, type Cents } from '../sim/core/money';
import type { GenreId } from './music';
import type { Trait } from './industry';

/**
 * Running a record label (Milestone 5): what it takes to sign someone, the
 * three deals, campaigns, what artists want, and the people who work for you.
 * See docs/GAME_DESIGN.md §8.
 */

/** `Person.label` for artists signed to the player. */
export const YOUR_LABEL = 'yours';

export const LABEL = {
  registerFee: dollars(350),
  /** Money you can start the company account with. */
  startMoney: [1_000, 2_500, 5_000, 10_000].map(dollars),
  nameMax: 24,
  /** Mo brings it up once your studio has been open this long and you have this much. */
  hint: { days: 14, cash: dollars(6_000) },

  /** What BeeMI keeps for getting songs on every platform and collecting the money. */
  distribution: 0.15,
  /** What the producer of a song gets when it isn't you, and what you get when it is. */
  outsideProducer: 0.03,
  yourPoints: 0.05,

  /** What shows and merch bring in for an artist each week. */
  shows: (fame: number): Cents => Math.round(dollars(2.2) * Math.pow(10, fame / 22)),

  /** 0-1, like the big labels' prestige: from all streams so far and the best chart position. */
  prestige: (streams: number, bestRank: number | null) =>
    Math.min(1, 0.13 * Math.log10(1 + streams / 20_000) + (bestRank === null ? 0 : 0.1 + (50 - bestRank) * 0.004)),
  /** The biggest artist who would think about signing with you (fame). */
  reach: (prestige: number, sound: number, business: number) => 29 + prestige * 44 + sound * 0.07 + business * 0.06,

  /** Points of fame your attention adds to a release. Unknown artists gain the most from having a label at all. */
  support: (fame: number) => 5 * Math.max(0, 1 - fame / 70),
  /** Going viral multiplies a song's best day by at most this. */
  viralMax: 6,
  /** Part of the gap they close each week while a song does better than they are known for. Slower the bigger they are, and it stops a bit above what their talent carries. */
  growth: (fame: number, talent: number) => 0.34 * Math.max(0, 1 - fame / 72) * Math.max(0, Math.min(1, (talent + 5 - fame) / 12)),
} as const;

/** How many artists you can look after. */
export const ROSTER = {
  base: 2,
  perStaff: 1,
  /** One more at each of these Management levels. */
  management: [20, 45, 70] as const,
} as const;

// ---------- Deals ----------

export const LABEL_DEAL_IDS = ['classic', 'split', 'full'] as const;
export type LabelDealId = (typeof LABEL_DEAL_IDS)[number];

export interface LabelDealType {
  name: string;
  /** One line on who gets what. */
  what: string;
  /** The artist's part of what songs bring in. */
  royalty: number;
  /** Your part of shows and merch. */
  shows: number;
  /** Multiplies the normal advance. */
  advance: number;
  weeks: number;
  /** Part of a campaign they pay back out of their share. Every deal pays back the advance and the recording. */
  campaign: number;
  /** How interested they are, before you talk about anything else. */
  appeal: number;
  taste: Record<Trait, number>;
}

export const LABEL_DEALS: Record<LabelDealId, LabelDealType> = {
  classic: {
    name: 'Traditional deal', what: 'You keep most of the money and carry the costs.', royalty: 0.18, shows: 0, advance: 1, weeks: 104, campaign: 0.5, appeal: 0,
    taste: { humble: 4, flashy: -4, hothead: -8, joker: 2, workaholic: 2, mysterious: 0 },
  },
  split: {
    name: '50/50 split', what: 'Costs come off the top, then you share the rest.', royalty: 0.5, shows: 0, advance: 0.35, weeks: 52, campaign: 1, appeal: 12,
    taste: { humble: 2, flashy: -6, hothead: 8, joker: 2, workaholic: 6, mysterious: 6 },
  },
  full: {
    name: '360 deal', what: 'A big advance, and you also get part of their shows and merch.', royalty: 0.2, shows: 0.2, advance: 1.8, weeks: 78, campaign: 0.5, appeal: -4,
    taste: { humble: 0, flashy: 12, hothead: -6, joker: 4, workaholic: -6, mysterious: -12 },
  },
};

export const SIGNING = {
  /** A normal advance by how known they are. */
  advance: (fame: number): Cents => {
    const raw = dollars(250) * Math.pow(10, Math.max(0, fame - 20) / 26);
    const step = raw < dollars(1_000) ? dollars(50) : raw < dollars(10_000) ? dollars(250) : dollars(1_000);
    return Math.round(raw / step) * step;
  },
  /** Interest, 0-100: 50 or more and they sign. */
  interest: { base: 57, gap: 1.6, gapMax: 30, bond: 0.45, bondFrom: 30, renewBond: 1.1, renewFrom: 45 },
  sign: 50,
  /** They come to a meeting with at least this much interest in your best deal. */
  meet: 52,
  maybe: 38,
  /** Pushing once: a smaller advance, or fewer points for them. */
  push: { advance: 0.7, royalty: 0.03, splitRoyalty: 0.05, base: 0.42, interest: 1 / 70, business: 1 / 240, cost: 12, bond: -4 },
  /** Offers they turn down before they get up and leave. */
  patience: 2,
  minutes: 60,
  /** Days before you can ask someone again. */
  againDays: 14,
  /** Everybody starts out hopeful. */
  startBond: 50,
  bondUp: 8,
  /** Renewing is possible this many days before the end. */
  renewDays: 60,
  /** With less than this they leave when the contract is over. */
  stayBond: 45,
} as const;

// ---------- Scouting ----------

export const SCOUT = {
  report: dollars(90),
  /** A friend points you to someone: chance per week, with at least one friend. */
  tipChance: 0.4,
  staffTipChance: 0.55,
  tipsKept: 6,
  tipDays: 42,
  /** Talent a tip is about, at least. */
  tipTalent: 50,
  /** How often a tip is about someone brand new that nobody has heard of. */
  newcomer: 0.6,
} as const;

/** 1-5 from talent. */
export const potentialOf = (talent: number) => (talent < 34 ? 1 : talent < 48 ? 2 : talent < 62 ? 3 : talent < 76 ? 4 : 5);
export const POTENTIAL_NAMES = ['', 'Limited', 'Decent', 'Good', 'Special', 'Once in a decade'] as const;

// ---------- Songs ----------

export const RECORDING = {
  /** Days between songs they record by themselves, by personality. */
  days: { humble: 24, flashy: 26, hothead: 22, joker: 25, workaholic: 15, mysterious: 36 } as Record<Trait, number>,
  /** New artists are hungry: they record faster than big names. */
  pace: (fame: number) => 0.45 + fame / 115,
  /** Beat, engineer and mix, in your own studio or somewhere else. */
  cost: dollars(80),
  costAway: dollars(200),
  /** Finished songs per artist that can wait before they stop recording. */
  vault: 3,
  /** Their own songs: what the artist and the beat they find are worth. */
  quality: { talent: 0.6, producer: 0.28, base: 6, studio: 0.5, luck: 8 },
} as const;

// ---------- Campaigns ----------

export const CHANNEL_IDS = ['video', 'playlists', 'ads', 'radio'] as const;
export type ChannelId = (typeof CHANNEL_IDS)[number];
export type CampaignSplit = Record<ChannelId, number>;

export const CHANNELS: Record<ChannelId, { name: string; what: string; genre: Record<GenreId, number> }> = {
  video: { name: 'Music video', what: 'People remember a face. Good songs last longer.', genre: { trap: 1, drill: 1.15, rnb: 0.85, pop: 1.15 } },
  playlists: { name: 'Playlist pitching', what: 'Curators only add songs they like.', genre: { trap: 1, drill: 0.8, rnb: 1.2, pop: 1.05 } },
  ads: { name: 'Social ads', what: 'Snippets in front of new people.', genre: { trap: 1.2, drill: 1.1, rnb: 0.85, pop: 0.95 } },
  radio: { name: 'Radio', what: 'Stations play names people know.', genre: { trap: 0.85, drill: 0.55, rnb: 1.15, pop: 1.25 } },
};

export const CAMPAIGN = {
  budgets: [0, 100, 250, 600, 1_500, 4_000, 10_000].map(dollars),
  /** You split the budget in steps of this. */
  step: 25,
  weeks: 6,
  minDays: 3,
  /** Best a channel can do, in points of fame. */
  max: 4.4,
  /** Money that gets a channel to about two thirds of its best. Bigger names need bigger campaigns. */
  scale: (fame: number): Cents => dollars(5) * Math.pow(10, fame / 25),
  /** How well a channel suits the song and the artist, on top of the genre. */
  fit: {
    video: { base: 0.75, quality: 0.012, traits: { flashy: 0.25, joker: 0.15, mysterious: 0.1, humble: -0.1, workaholic: -0.1, hothead: 0.05 } as Record<Trait, number> },
    playlists: { from: 45, quality: 0.024 },
    ads: { base: 1.25, fame: -0.009 },
    radio: { from: 28, fame: 0.028 },
  },
  /** From here on a channel counts as a good fit. */
  goodFit: 0.85,
  fitMin: 0.1,
  fitMax: 1.5,
  /** A video this well made keeps a song alive longer and can take off. */
  video: { fade: 0.3, viral: 0.1 },
  marketing: 1 / 50,
  /** How far off the forecast can be, in points of fame. */
  forecast: (marketing: number, staff: number) => Math.max(2.5, 6.5 - marketing * 0.03 - staff * 0.02),
} as const;

/** "Great", "Good", "Okay" or "Weak" for a channel. */
export const fitWord = (fit: number) => (fit >= 1.15 ? 'Great fit' : fit >= CAMPAIGN.goodFit ? 'Good fit' : fit >= 0.5 ? 'Okay' : 'Weak');

// ---------- How artists feel ----------

export type IssueId = 'release' | 'attention' | 'money';

export const MOOD = {
  /** Bond with you: below this they slow down, and below that they stop recording. */
  slow: 35,
  stop: 18,
  slowFactor: 0.5,
  /** Weeks without a new song before they start to worry, by personality. */
  releaseDays: { humble: 63, flashy: 49, hothead: 45, joker: 56, workaholic: 38, mysterious: 84 } as Record<Trait, number>,
  /** Days without hearing from you. */
  attentionDays: 28,
  /** They have outgrown their deal: this much more fame than when they signed. */
  moneyFame: 11,
  /** Days between two complaints, and days to answer one. */
  every: 21,
  answerDays: 7,
  unanswered: -7,
  weekly: { release: -2.5, attention: -1.5 },
  released: 6,
  charted: 8,
  noCampaign: -3,
  unpaid: -12,
} as const;

export interface IssueAnswer {
  id: string;
  label: string;
  hint: string;
  bond: number;
}

export const ISSUES: Record<IssueId, { title: string; answers: IssueAnswer[] }> = {
  release: {
    title: 'Wants a release',
    answers: [
      { id: 'promise', label: 'Promise a release within 5 weeks', hint: 'They will remember it', bond: 4 },
      { id: 'wait', label: 'Tell them the song is not there yet', hint: 'Honest, but not what they want to hear', bond: -2 },
    ],
  },
  attention: {
    title: 'Feels ignored',
    answers: [
      { id: 'call', label: 'Call them', hint: 'Takes 30 min', bond: 6 },
      { id: 'dinner', label: 'Take them out for dinner', hint: 'Takes 2 hours, the label pays', bond: 12 },
    ],
  },
  money: {
    title: 'Wants a better deal',
    answers: [
      { id: 'raise', label: 'Give them a bigger share', hint: '', bond: 14 },
      { id: 'bonus', label: 'Pay a bonus', hint: '', bond: 9 },
      { id: 'no', label: 'A deal is a deal', hint: 'They will not like it', bond: -9 },
    ],
  },
};

export const ANSWER = {
  promiseDays: 35,
  broken: -15,
  callMinutes: 30,
  dinnerMinutes: 120,
  dinner: dollars(90),
  raise: { classic: 0.04, split: 0.05, full: 0.04 } as Record<LabelDealId, number>,
  /** A bonus is this part of today's normal advance. They keep it. */
  bonus: 0.35,
} as const;

// ---------- People who work for the label ----------

export const LABEL_ROLE_IDS = ['scout', 'marketer', 'manager'] as const;
export type LabelRoleId = (typeof LABEL_ROLE_IDS)[number];

export const LABEL_ROLES: Record<LabelRoleId, { name: string; what: string }> = {
  scout: { name: 'Talent scout', what: 'Finds promising artists, and reports are free' },
  marketer: { name: 'Marketer', what: 'Stronger campaigns and better forecasts' },
  manager: { name: 'Artist manager', what: 'Keeps your artists happy and busy' },
};

export const LABEL_STAFF = {
  wage: (skill: number): Cents => Math.round(dollars(110 + skill * 2.4 + skill * skill * 0.03) / 1000) * 1000,
  skill: (prestige: number) => 30 + prestige * 45,
  spread: 20,
  /** Points of fame a perfect marketer adds to a campaign. */
  marketer: 2.5,
  /** A perfect artist manager makes them record this much faster, and lifts moods this much a week. */
  managerSpeed: 0.35,
  managerBond: 1.8,
} as const;

/** The company books. */
export const BOOKS = {
  songs: { name: 'Streams', dir: 1 },
  shows: { name: 'Shows and merch', dir: 1 },
  royalties: { name: 'Paid to artists', dir: -1 },
  advances: { name: 'Advances and bonuses', dir: -1 },
  recording: { name: 'Recording', dir: -1 },
  campaigns: { name: 'Campaigns', dir: -1 },
  wages: { name: 'Wages', dir: -1 },
  other: { name: 'Everything else', dir: -1 },
  /** Your own money going in and out: not part of the profit. */
  owner: { name: 'You', dir: 0 },
} as const;
export type BookId = keyof typeof BOOKS;

// ---------- At the table ----------

type Lines = Partial<Record<Trait, string[]>> & { any: string[] };

/** What artists say in a meeting. {label} is your label. */
export const TABLE = {
  open: {
    any: ['So this is where it happens. Alright, what do you have for me?', 'I have never signed anything bigger than a parking ticket. Explain it to me.'],
    flashy: ['Nice place. I pictured a bigger door. So, impress me.'], hothead: ['Let us not waste time. What is the offer?'],
    joker: ['Do I sign in blood or is a pen fine?'], mysterious: ['I am listening.'], workaholic: ['I have a session at six. Show me the numbers.'], humble: ['Thank you for having me. I am a bit nervous, honestly.'],
  },
  renew: { any: ['So, do we keep doing this?', 'Time flies. What does the next round look like?'], hothead: ['Better be a better deal than last time.'], humble: ['I like it here. Let us find something that works.'] },
  like: { any: ['I could see myself signing that.', 'That sounds fair to me.'], flashy: ['Now we are talking.'], hothead: ['Okay. That I respect.'], joker: ['Where is the pen? I lost mine being poor.'], mysterious: ['Good.'], workaholic: ['Clear. I like clear.'] },
  no: { any: ['No. Not that one.', 'That is not going to work for me.'], flashy: ['Is that a typo?'], hothead: ['Do I look desperate?'], joker: ['Good one. And the real offer?'], mysterious: ['No.'] },
  pushYes: { any: ['Fine, I can live with that.', 'You are lucky I like you. Okay.'], hothead: ['Alright. But I will remember it.'], joker: ['You drive a hard bargain for someone with a couch like that.'] },
  pushNo: { any: ['No. The first number was already low.', 'That is as far as I go.'], flashy: ['My shoes cost more than what you just took off.'], hothead: ['Try that again and I walk.'] },
} satisfies Record<string, Lines>;
