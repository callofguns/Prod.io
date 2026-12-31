import type { Cents } from './core/money';
import { createRng, type RngState } from './core/rng';
import type { GenreId } from '../content/music';
import type {
  AdvanceId, BriefKind, ClubId, CompanyId, DirectorId, GroupBook, JobKind, MerchId, MoodId, RigSlot, RuleId, UnitId,
} from '../content/empire';

/** Your group: the headquarters, its account, and the companies it runs. Plain data, saved with the game. */

export interface GroupTx {
  id: number;
  minute: number;
  amount: Cents;
  description: string;
  unit: UnitId;
  book: GroupBook;
  balanceAfter: Cents;
}

export interface GroupMonth {
  /** Year × 12 + month index. */
  month: number;
  /** What each company made and spent. Your own money going in and out is not in here. */
  units: Partial<Record<UnitId, { in: Cents; out: Cents }>>;
}

export interface Director {
  id: number;
  name: string;
  role: DirectorId;
  skill: number;
  wage: Cents;
  paidDay: number;
}

// ---------- Distribution ----------

export interface Application {
  id: number;
  kind: 'label' | 'artist';
  name: string;
  genre: GenreId;
  /** Set for artists. */
  personId: number | null;
  /** What their music brings in a month, before anyone takes a cut. */
  monthly: Cents;
  /** Change per month they show you, like 0.04 for +4%. */
  growth: number;
  /** The advance that would win them over. */
  wants: AdvanceId;
  /** Hidden: what the growth really is. */
  real: number;
  untilDay: number;
  /** They turned your offer down. */
  refused: boolean;
}

export interface DistroClient {
  id: number;
  kind: 'label' | 'artist';
  name: string;
  genre: GenreId;
  personId: number | null;
  monthly: Cents;
  growth: number;
  cut: number;
  advance: Cents;
  /** Advance they still pay back out of their part. */
  owed: Cents;
  /** Your part so far. */
  earned: Cents;
  mood: number;
  sinceDay: number;
  endsDay: number;
  /** Money since the last 1st (fractional cents). */
  pending: number;
}

// ---------- Publishing ----------

export type WorkRef = { kind: 'song'; id: number } | { kind: 'collab'; id: number } | { kind: 'beat'; id: number };

export interface Brief {
  id: number;
  kind: BriefKind;
  client: string;
  scene: string;
  genre: GenreId;
  mood: MoodId;
  quality: number;
  fee: Cents;
  untilDay: number;
  pitch: { ref: WorkRef; title: string; match: number; answerDay: number } | null;
}

export interface Placement {
  id: number;
  title: string;
  client: string;
  kind: BriefKind;
  fee: Cents;
  won: boolean;
  day: number;
}

// ---------- Management ----------

export interface Job {
  id: number;
  kind: JobKind;
  from: string;
  what: string;
  fee: Cents;
  untilDay: number;
  pushed: boolean;
}

export interface Managed {
  id: number;
  personId: number;
  name: string;
  cut: number;
  sinceDay: number;
  endsDay: number;
  tired: number;
  jobs: Job[];
  /** Your part so far, and what they made through you. */
  earned: Cents;
  made: Cents;
  lastJobDay: number;
}

export interface MerchDrop {
  id: number;
  personId: number;
  artist: string;
  item: MerchId;
  size: number;
  price: Cents;
  left: number;
  cost: Cents;
  revenue: Cents;
  readyDay: number;
  /** Weeks it has been on sale. */
  weeks: number;
}

// ---------- The club ----------

export interface Show {
  id: number;
  festival: boolean;
  day: number;
  /** Headliner first. */
  acts: { personId: number; name: string; fee: Cents }[];
  ticket: Cents;
  promo: Cents;
  /** Index into FESTIVAL.stages. */
  stage: number;
  /** Tickets sold so far, and how many people want one in the end. */
  sold: number;
  demand: number;
  plannedDay: number;
}

export interface NightResult { momentId: string; optionId: string; ok: boolean; points: number; text: string }

export interface LiveNight {
  showId: number;
  moments: string[];
  results: NightResult[];
  points: number;
}

export interface ShowReport {
  id: number;
  festival: boolean;
  day: number;
  name: string;
  /** Person ids. */
  acts: number[];
  guests: number;
  capacity: number;
  tickets: Cents;
  bar: Cents;
  merch: Cents;
  costs: Cents;
  profit: Cents;
  /** 0-1. */
  night: number;
  there: boolean;
}

export interface ClubState {
  name: string;
  lease: { site: ClubId; tenure: 'rent' | 'own'; since: number; deposit: Cents; missed: number } | null;
  rig: Record<RigSlot, number>;
  /** How much people talk about your place, 0-100. */
  buzz: number;
  shows: Show[];
  nextShowId: number;
  live: LiveNight | null;
  reports: ShowReport[];
  soldOut: number;
  lastFestival: number | null;
}

// ---------- Everything ----------

export interface EmpireState {
  /** Null until you open the headquarters. */
  foundedDay: number | null;
  /** You still have the floor in Harbor Tower. */
  office: boolean;
  name: string;
  cash: Cents;
  deposit: Cents;
  missed: number;
  /** Day each company started. */
  companies: Partial<Record<CompanyId, number>>;
  ledger: GroupTx[];
  nextTxId: number;
  months: GroupMonth[];
  directors: Director[];
  applicants: Director[];
  nextDirectorId: number;
  rules: Record<DirectorId, RuleId>;
  dry: boolean;
  hinted: boolean;

  pipes: number;
  applications: Application[];
  clients: DistroClient[];
  nextClientId: number;

  /** 0-1. */
  publishingName: number;
  briefs: Brief[];
  placements: Placement[];
  nextBriefId: number;
  /** "song:3" → day it can be pitched again. */
  resting: Record<string, number>;
  /** Songwriting money from your label since the last 1st (fractional cents). */
  songwriting: number;

  managed: Managed[];
  nextManagedId: number;
  nextJobId: number;
  /** All commission so far. */
  commission: Cents;
  /** Person id → day you can ask again. */
  askAgain: Record<number, number>;
  drops: MerchDrop[];
  nextDropId: number;

  club: ClubState;
  rng: RngState;
}

export function emptyEmpire(seed: number, alias: string): EmpireState {
  const clean = alias.replace(/\.$/, '');
  return {
    foundedDay: null, office: false, name: `${clean} Group`.slice(0, 24), cash: 0, deposit: 0, missed: 0, companies: {}, ledger: [], nextTxId: 1, months: [],
    directors: [], applicants: [], nextDirectorId: 1, rules: { distro: 'normal', publishing: 'normal', mgmt: 'normal', club: 'normal', label: 'normal' }, dry: false, hinted: false,
    pipes: 0, applications: [], clients: [], nextClientId: 1,
    publishingName: 0, briefs: [], placements: [], nextBriefId: 1, resting: {}, songwriting: 0,
    managed: [], nextManagedId: 1, nextJobId: 1, commission: 0, askAgain: {}, drops: [], nextDropId: 1,
    club: { name: `Club ${clean}`.slice(0, 24), lease: null, rig: { sound: 0, lights: 0, bar: 0 }, buzz: 0, shows: [], nextShowId: 1, live: null, reports: [], soldOut: 0, lastFestival: null },
    rng: createRng((seed ^ 0xe3b17e) >>> 0),
  };
}
