import type { Cents } from './core/money';
import { createRng, type RngState } from './core/rng';
import type { EquipmentSlot, HoursId, RoleId, SiteId } from '../content/business';
import type { PackKind } from '../content/packs';
import { dollars } from './core/money';

/** The studio you run: the building, equipment, staff, bookings and reviews. Plain data, saved with the game. */

export interface Lease {
  site: SiteId;
  tenure: 'rent' | 'own';
  /** Game day you moved in. */
  since: number;
  deposit: Cents;
  /** The day rent is paid up to. */
  paidDay: number;
  /** Weeks of rent missed in a row. */
  missed: number;
}

export interface Worker {
  id: number;
  name: string;
  role: RoleId;
  skill: number;
  /** Per week, paid on Mondays. */
  wage: Cents;
  /** The day they were last paid up to. */
  paidDay: number;
}

export interface ClientBooking {
  id: number;
  artistId: number;
  /** 0-based room number. */
  room: number;
  start: number;
  hours: number;
  /** The engineer who runs it; null = you. */
  workerId: number | null;
  status: 'booked' | 'waiting' | 'running';
  rate: Cents;
}

export interface Review {
  artistId: number;
  artist: string;
  stars: number;
  text: string;
  day: number;
}

export interface StudioDay {
  day: number;
  bookings: number;
  income: Cents;
  costs: Cents;
  /** People who wanted a room but couldn't get one. */
  turnedAway: number;
}

export interface BusinessState {
  name: string;
  lease: Lease | null;
  equipment: Record<EquipmentSlot, number>;
  broken: EquipmentSlot[];
  rate: Cents;
  hours: HoursId;
  /** You take sessions yourself when no engineer is free. */
  selfRun: boolean;
  /** Your manager keeps the price right. */
  autoRate: boolean;
  staff: Worker[];
  applicants: Worker[];
  nextWorkerId: number;
  bookings: ClientBooking[];
  nextBookingId: number;
  reviews: Review[];
  /** Sessions finished, over all your studios. */
  done: number;
  history: StudioDay[];
  /** Mo already told you about the Arts District. */
  hinted: boolean;
  rng: RngState;
}

export interface Pack {
  id: number;
  kind: PackKind;
  title: string;
  beatIds: number[];
  quality: number;
  price: Cents;
  madeAt: number;
  listed: boolean;
  sales: number;
  revenue: Cents;
}

export interface PackState {
  packs: Pack[];
  nextPackId: number;
}

export function emptyBusiness(seed: number, alias: string): BusinessState {
  return {
    name: `${alias.replace(/\.$/, '')} Studios`.slice(0, 28), lease: null, equipment: { mics: 0, desk: 0, acoustics: 0, lounge: 0 }, broken: [],
    rate: dollars(25), hours: 'long', selfRun: true, autoRate: false, staff: [], applicants: [], nextWorkerId: 1,
    bookings: [], nextBookingId: 1, reviews: [], done: 0, history: [], hinted: false, rng: createRng((seed ^ 0x57d10) >>> 0),
  };
}

export const emptyPacks = (): PackState => ({ packs: [], nextPackId: 1 });
