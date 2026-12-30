import { dollars, type Cents } from '../sim/core/money';
import type { AreaId } from './city';

/**
 * Owning a studio (Milestone 4): the three buildings you can rent or buy in
 * the Arts District, the equipment, who books you, and the people you hire.
 * See docs/GAME_DESIGN.md §8.
 */

// ---------- Buildings ----------

export const SITE_IDS = ['dock', 'brickhouse', 'foundry'] as const;
/** Each building is a finished studio, and an area you can walk into. */
export type SiteId = (typeof SITE_IDS)[number] & AreaId;

export interface Site {
  id: SiteId;
  name: string;
  blurb: string;
  /** Rooms you can book out at the same time. */
  rooms: number;
  /** Rent per week, and the price to buy. */
  rent: Cents;
  price: Cents;
  /** Adds to how good the place sounds and looks (0-100 scale, see `soundOf`). */
  build: number;
  /** How many artists look for a studio around here, compared to average. */
  traffic: number;
}

export const SITES: Record<SiteId, Site> = {
  dock: { id: 'dock', name: 'The Loading Dock', blurb: 'One room behind a roller door. Trucks at 6 AM.', rooms: 1, rent: dollars(325), price: dollars(42_000), build: 0, traffic: 0.75 },
  brickhouse: { id: 'brickhouse', name: 'The Brickhouse', blurb: 'Two rooms, high windows, real isolation.', rooms: 2, rent: dollars(850), price: dollars(125_000), build: 7, traffic: 1.4 },
  foundry: { id: 'foundry', name: 'The Foundry', blurb: 'Three rooms and a lounge people take photos in.', rooms: 3, rent: dollars(2_400), price: dollars(340_000), build: 14, traffic: 2.2 },
};

export const PROPERTY = {
  /** Weeks of rent paid up front, returned when you move out. */
  depositWeeks: 2,
  /** What the agency keeps when you sell a building. */
  sellingFee: 0.06,
  mortgage: { down: 0.25, months: 180, minCredit: 640, apr: (credit: number) => 0.055 + ((850 - credit) / 550) * 0.06 },
  /** Missed rent this many weeks in a row ends the lease. */
  maxMissed: 3,
  lateFee: dollars(75),
  /** Mo tells you about the Arts District once you have this much. */
  hintCash: dollars(4_000),
} as const;

// ---------- Equipment ----------

export const EQUIPMENT_SLOTS = ['mics', 'desk', 'acoustics', 'lounge'] as const;
export type EquipmentSlot = (typeof EQUIPMENT_SLOTS)[number];

export interface EquipmentLevel {
  name: string;
  price: Cents;
  /** Total this level adds to how the studio sounds. */
  sound: number;
}

/** Level 0 comes with the building. You always own the levels below, and everything moves with you. */
export const EQUIPMENT: Record<EquipmentSlot, { name: string; blurb: string; levels: EquipmentLevel[] }> = {
  mics: {
    name: 'Microphones', blurb: 'The first thing every singer asks about.',
    levels: [
      { name: 'A borrowed dynamic', price: 0, sound: 0 },
      { name: 'Condenser pair', price: dollars(650), sound: 8 },
      { name: 'Tube microphone', price: dollars(2_600), sound: 15 },
      { name: 'Vintage collection', price: dollars(8_500), sound: 20 },
    ],
  },
  desk: {
    name: 'Mixing desk', blurb: 'Where the engineer lives.',
    levels: [
      { name: 'Laptop and a small mixer', price: 0, sound: 0 },
      { name: '16-channel desk', price: dollars(1_300), sound: 8 },
      { name: '32-channel console', price: dollars(5_800), sound: 16 },
      { name: 'Analog flagship', price: dollars(21_000), sound: 22 },
    ],
  },
  acoustics: {
    name: 'Acoustics', blurb: 'So the neighbours stay neighbours.',
    levels: [
      { name: 'Blankets', price: 0, sound: 0 },
      { name: 'Foam and bass traps', price: dollars(450), sound: 5 },
      { name: 'Built-in panels', price: dollars(1_900), sound: 10 },
      { name: 'Floating rooms', price: dollars(7_200), sound: 14 },
    ],
  },
  lounge: {
    name: 'Lounge', blurb: 'Half of every session happens on the couch.',
    levels: [
      { name: 'Two folding chairs', price: 0, sound: 0 },
      { name: 'Couch and a coffee machine', price: dollars(350), sound: 4 },
      { name: 'Leather, plants, a console', price: dollars(1_400), sound: 8 },
      { name: 'Private lounge with a bar', price: dollars(4_800), sound: 12 },
    ],
  },
};

export const SOUND = {
  base: 18,
  /** What artists expect to pay per hour for a room that sounds this good. */
  fairRate: (sound: number): Cents => dollars(18 + 0.36 * sound + 0.0035 * sound * sound),
  /** Equipment above level 0 breaks sometimes: chance per item per day, and the repair as a share of its price. */
  breaks: 0.009,
  repair: 0.07,
  /** Points your beats gain when you make them here (multiplier on the score at the best possible sound). */
  beatBonus: 0.05,
  /** Quality points your own sessions gain here, at the best possible sound. */
  sessionBonus: 10,
} as const;

// ---------- Bookings ----------

export const RATES: Cents[] = [15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 115, 130, 150, 175].map(dollars);

export const HOURS = [
  { id: 'day', name: 'Days', open: 10, close: 18 },
  { id: 'long', name: 'Long days', open: 10, close: 22 },
  { id: 'late', name: 'Late', open: 14, close: 24 },
] as const;
export type HoursId = (typeof HOURS)[number]['id'];

export const BOOKINGS = {
  /** Artists looking for a room per day at an average place, fair price, average reviews. */
  interest: 3,
  /** Tomorrow's bookings are decided at this hour. */
  planHour: 20,
  hours: [2, 2, 3, 3, 4, 5] as const,
  /** An engineer works at most this many hours a day. You take one session a day. */
  engineerHours: 9,
  /** Nobody knows a new studio: interest grows from this share to all of it over this many sessions. */
  startKnown: 0.5,
  knownAfter: 50,
  priceFactor: (rate: Cents, fair: Cents) => Math.min(1.5, Math.exp(1.15 * (1 - rate / fair))),
  /** Average stars → interest. */
  starFactor: (stars: number) => 0.4 + (stars - 1) * 0.24,
  marketing: (skill: number) => 1 + skill / 160,
  /** People wait this long for you to show up before they leave (minutes). */
  patience: 45,
  /** You can start this many minutes before they booked. */
  early: 30,
  minEnergy: 20,
  energyFactor: 1.4,
  timeScale: 80,
  /** The artists who come: around this fame for how the place sounds, give or take. */
  clientFame: (sound: number) => 8 + sound * 0.62,
  clientSpread: 11,
  /** Stars: a base, the engineer, the place, and what they paid compared to what it's worth. */
  stars: (skill: number, sound: number, priceRatio: number) => 1.75 + skill / 45 + sound / 65 - Math.max(0, priceRatio - 1) * 2.2,
  starLuck: 0.7,
  reviewsKept: 20,
  /** New studios start as if they had this many reviews of this many stars. */
  prior: { stars: 3.4, weight: 5 },
  xp: { vocalEngineering: 0.9, management: 0.18, business: 0.05 },
  bond: 4,
  historyDays: 60,
} as const;

/** What they write afterwards, by stars. */
export const REVIEWS: Record<1 | 2 | 3 | 4 | 5, string[]> = {
  1: ['Paid to hear a fridge.', 'My phone would have done it better.', 'Asked for more vocals in the headphones. Got a shrug.', 'Left early.'],
  2: ['It works, mostly.', 'Nice people. Bad sound.', 'Something kept buzzing. Nobody knew what.', 'Not for that price.'],
  3: ['Fine. Got it done.', 'Does what it says.', 'Decent room, slow start.', 'Okay for demos.'],
  4: ['Good room, good ears.', 'Quick setup and a clean vocal. Coming back.', 'The engineer knew what I meant.', 'Solid. Bring your own snacks.'],
  5: ['Best vocal I ever recorded.', 'Booked the next one before I left.', 'I would live here.', 'They heard things in my song I did not.'],
};
export const NO_SHOW_REVIEWS = ['Stood outside for 45 minutes. Nobody came.', 'Booked it, went there, door locked.'];

// ---------- Staff ----------

export type RoleId = 'engineer' | 'manager';

export const ROLES: Record<RoleId, { name: string; what: string }> = {
  engineer: { name: 'Engineer', what: 'Runs sessions' },
  manager: { name: 'Manager', what: 'More bookings, repairs, and the price if you like' },
};

export const STAFF = {
  /** Pay per week for a skill from 0 to 100. */
  wage: (skill: number, role: RoleId): Cents => Math.round((dollars(230 + skill * 5.5 + skill * skill * 0.055) * (role === 'manager' ? 1.1 : 1)) / 1000) * 1000,
  applicants: 4,
  /** Skill of the people who apply: around this, for how the place sounds. */
  applicantSkill: (sound: number) => 24 + sound * 0.5,
  spread: 16,
  maxManagers: 1,
  /** Engineers: two shifts per room. */
  engineersPerRoom: 2,
  /** A manager with skill 100 brings in this much more interest. */
  managerInterest: 0.4,
  /** Your Management skill makes the whole team this much better at 100. */
  managementBoost: 0.15,
} as const;

export const STAFF_FIRST = ['Ana', 'Ben', 'Cleo', 'Dario', 'Edie', 'Farah', 'Gus', 'Hana', 'Ines', 'Jonah', 'Kaya', 'Leo', 'Mina', 'Noel', 'Oona', 'Priya', 'Quinn', 'Remy', 'Sol', 'Tess', 'Uma', 'Vince', 'Wes', 'Yara', 'Zed'];
export const STAFF_LAST = ['Abbott', 'Bauer', 'Castillo', 'Duarte', 'Ellison', 'Fontaine', 'Greer', 'Hassan', 'Ito', 'Jansen', 'Kaplan', 'Lund', 'Mbeki', 'Novak', 'Okafor', 'Petrov', 'Quist', 'Rossi', 'Silva', 'Tran'];
