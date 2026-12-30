import type { Cents } from './core/money';
import { createRng, type RngState } from './core/rng';
import type { BookId, CampaignSplit, IssueId, LabelDealId, LabelRoleId } from '../content/label';
import type { PlatformMix } from '../content/royalties';
import type { GenreId } from '../content/music';

/** Your record label: the company account, contracts, songs, campaigns and staff. Plain data, saved with the game. */

/** What a deal says. */
export interface DealTerms {
  kind: LabelDealId;
  /** The artist's part of what songs bring in. */
  royalty: number;
  /** Your part of shows and merch. */
  shows: number;
  advance: Cents;
  weeks: number;
}

export interface Issue {
  kind: IssueId;
  /** Game day they brought it up. */
  day: number;
}

/** A contract with an artist. It stays on file after it ends, because the songs keep earning. */
export interface Contract extends DealTerms {
  id: number;
  artistId: number;
  /** Kept here too, for when they're gone. */
  artist: string;
  status: 'active' | 'ended';
  signedDay: number;
  endsDay: number;
  /** Fame when they signed (or last got a raise). */
  signedFame: number;
  /** What the artist still pays back out of their share (fractional cents). */
  balance: number;
  /** Streaming money since the last statement, after BeeMI and the producer (fractional cents). */
  pending: number;
  /** Royalties the label should have paid but couldn't. */
  unpaid: Cents;
  /** All time: what came in, and what the artist got out of it (advance not included). */
  received: Cents;
  paid: Cents;
  /** 0-1 of the next song they record by themselves. */
  progress: number;
  lastRelease: number;
  /** Minute you last gave them your time, other than by writing. */
  attention: number;
  issue: Issue | null;
  /** They can bring up something new from this day. */
  issueFrom: number;
  /** You promised a release before this day. */
  promise: number | null;
  /** Told you the contract is running out. */
  endNotice: boolean;
}

export interface Campaign {
  budget: Cents;
  /** Percent of the budget per channel. */
  split: CampaignSplit;
  /** Points of fame it's worth, and each channel's part of that. */
  push: number;
  points: CampaignSplit;
  /** First week over all platforms, as you expected it. */
  forecast: [number, number];
}

/** A song the label owns. */
export interface LabelSong {
  id: number;
  contractId: number;
  artistId: number;
  artist: string;
  title: string;
  genre: GenreId;
  quality: number;
  /** Your beat, if it's on one. */
  beatId: number | null;
  /** Made in a session with you. */
  collabId: number | null;
  /** They bought the beat on your store. */
  store: boolean;
  madeDay: number;
  status: 'vault' | 'planned' | 'out';
  /** Friday it comes out. */
  day: number | null;
  campaign: Campaign | null;
  /** Set when it's out. */
  songId: number | null;
  mix: PlatformMix | null;
  counted: number;
  streams: number;
  recent: number[];
  /** All platforms, first seven days. */
  firstWeek: number;
  /** What it brought in after BeeMI and the producer (fractional cents). */
  received: number;
  /** Recording and campaign. */
  costs: Cents;
  bestRank: number | null;
}

export interface CompanyTx {
  id: number;
  minute: number;
  amount: Cents;
  description: string;
  book: BookId;
  balanceAfter: Cents;
}

/** Totals per month for the profit and loss. */
export interface BookMonth {
  /** Year × 12 + month index. */
  month: number;
  totals: Partial<Record<BookId, Cents>>;
}

/** One artist's royalty statement. */
export interface RoyaltyStatement {
  month: number;
  contractId: number;
  artist: string;
  /** What their songs brought in, their share of it, what of that paid back costs, and what they were paid. */
  received: Cents;
  share: Cents;
  recouped: Cents;
  paid: Cents;
  /** Still to pay back afterwards. */
  balance: Cents;
}

export interface LabelWorker {
  id: number;
  name: string;
  role: LabelRoleId;
  skill: number;
  wage: Cents;
  paidDay: number;
}

export interface Tip {
  artistId: number;
  /** Who told you: a person id, or null for your scout. */
  from: number | null;
  day: number;
}

/** You and an artist at the table. */
export interface Meeting {
  artistId: number;
  /** Set when they are already on your label. */
  contractId: number | null;
  /** Deals they turned down. */
  refused: LabelDealId[];
  offer: DealTerms | null;
  /** They came, so at least one of your deals is worth signing to them: added to how they feel about each. */
  boost: number;
  interest: number;
  pushed: 'advance' | 'share' | null;
  /** How your push went. */
  pushOk: boolean | null;
  /** What they said last. */
  said: string;
}

export interface LabelState {
  /** Null until you register it. */
  foundedDay: number | null;
  name: string;
  cash: Cents;
  contracts: Contract[];
  nextContractId: number;
  songs: LabelSong[];
  nextSongId: number;
  /** Newest last. */
  ledger: CompanyTx[];
  nextTxId: number;
  months: BookMonth[];
  statements: RoyaltyStatement[];
  staff: LabelWorker[];
  applicants: LabelWorker[];
  nextWorkerId: number;
  tips: Tip[];
  /** People whose potential you know. */
  reports: number[];
  /** Person id → day you can invite them again. */
  askAgain: Record<number, number>;
  meeting: Meeting | null;
  /** Streams on every song you released, forgotten ones included. */
  totalStreams: number;
  bestRank: number | null;
  /** The account can't cover its bills. */
  dry: boolean;
  hinted: boolean;
  rng: RngState;
}

export function emptyLabel(seed: number, alias: string): LabelState {
  return {
    foundedDay: null, name: `${alias.replace(/\.$/, '')} Records`.slice(0, 24), cash: 0, contracts: [], nextContractId: 1, songs: [], nextSongId: 1,
    ledger: [], nextTxId: 1, months: [], statements: [], staff: [], applicants: [], nextWorkerId: 1, tips: [], reports: [], askAgain: {},
    meeting: null, totalStreams: 0, bestRank: null, dry: false, hinted: false, rng: createRng((seed ^ 0x1abe1) >>> 0),
  };
}
