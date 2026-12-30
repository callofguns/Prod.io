import { BOND, TASTE, type Level, type Tone } from '../content/relations';
import type { AskId, BeefReason, TopicId } from '../content/dms';
import type { SkillId } from '../content/skills';
import type { Trait } from '../content/industry';
import type { Place, RoomId } from '../content/sessions';
import type { Cents } from './core/money';
import { createRng, type RngState } from './core/rng';
import type { IndustryState } from './industry';

/** What you and the people in the industry are to each other: chats, sessions, songs you made together, and beef. */

export interface ChatLine {
  you: boolean;
  text: string;
  at: number;
  /** How your last message went down. */
  mood?: 'up' | 'down';
}

/** A question waiting for your answer. */
export interface Ask {
  id: AskId;
  until: number;
  beatId?: number;
  /** Times they can come to a session. */
  slots?: number[];
}

/** Their answer on its way. Decided when you send, shown when it arrives. */
export interface Coming {
  at: number;
  /** Null: they read it and don't answer. */
  text: string | null;
  bond: number;
  why: string;
  ask?: Ask;
  /** Someone they introduce you to. */
  introId?: number;
  /** A skill their advice helps with. */
  skill?: SkillId;
  /** The missing credit they agree (or refuse) to fix. */
  credit?: { placementId: number; agreed: boolean };
  peace?: boolean;
}

export interface Contact {
  id: number;
  bond: number;
  /** You've actually talked. */
  known: boolean;
  /** You met in person. */
  met: boolean;
  chat: ChatLine[];
  unread: number;
  coming: Coming | null;
  ask: Ask | null;
  /** They read your last message and left it there. */
  seen: boolean;
  /** Minute of the last thing either of you said. */
  lastAt: number;
  /** What you can't do again until this minute. */
  wait: Partial<Record<TopicId | 'gift' | 'shoutOut' | 'freeBeat', number>>;
  /** What moved the relationship, newest last. */
  log: { day: number; delta: number; why: string }[];
  /** Times they said "not now" to a session since the last one you planned. */
  turnedDown?: number;
}

export interface Booking {
  id: number;
  artistId: number;
  place: Place;
  at: number;
  /** They won't turn up. */
  flakes: boolean;
  reminded: boolean;
  /** They come to talk about a contract, not to record. */
  meeting?: true;
}

export interface MomentResult {
  momentId: string;
  optionId: string;
  good: boolean;
}

/** How a finished song is split. */
export interface SongDeal {
  share: number;
  advance: Cents;
}

/** The session you're in right now. */
export interface LiveSession {
  artistId: number;
  place: Place;
  room: RoomId;
  beatId: number;
  startedAt: number;
  moments: string[];
  results: MomentResult[];
  points: number;
  /** Set once the song is done and you talk about the split. */
  song: { title: string; quality: number; offer: SongDeal; answered: 'more' | 'less' | 'refused' | null } | null;
}

/** A song from a session. */
export interface Collab {
  id: number;
  artistId: number;
  artist: string;
  beatId: number;
  title: string;
  quality: number;
  share: number;
  /** Null: you release it. Otherwise the label that does. */
  label: string | null;
  madeDay: number;
  status: 'ready' | 'scheduled' | 'out';
  /** Friday it comes out. */
  day: number | null;
  featId: number | null;
  /** Points of fame from the release plan. */
  push: number;
  reminded: boolean;
}

export interface PlayerBeef {
  id: number;
  reason: BeefReason;
  byYou: boolean;
  startedDay: number;
  round: number;
  /** Rounds won minus rounds lost. */
  score: number;
  /** Whose post is next, and when it's due (yours: the deadline). */
  turn: 'you' | 'them';
  at: number;
  /** New followers it brought you. */
  followers: number;
}

export interface RelationsState {
  /** Its own random stream, like the industry's. */
  rng: RngState;
  contacts: Contact[];
  bookings: Booking[];
  nextBookingId: number;
  live: LiveSession | null;
  collabs: Collab[];
  nextCollabId: number;
  /** Sessions finished so far. */
  sessions: number;
  beef: PlayerBeef | null;
  /** Minute you can call someone out again. */
  callOutAt: number;
  /** -50 to 50: what people on Chirp think of you. */
  opinion: number;
  /** Your distribution plan runs until this minute. */
  distroUntil: number | null;
}

export function emptyRelations(seed: number): RelationsState {
  return {
    rng: createRng((seed ^ 0x3c6ef) >>> 0), contacts: [], bookings: [], nextBookingId: 1, live: null, collabs: [], nextCollabId: 1, sessions: 0,
    beef: null, callOutAt: 0, opinion: 0, distroUntil: null,
  };
}

export const newContact = (id: number, bond: number, now: number): Contact => ({
  id, bond, known: false, met: false, chat: [], unread: 0, coming: null, ask: null, seen: false, lastAt: now, wait: {}, log: [],
});

/** You already know two producers: Mo, your mentor, and Rui, who started the same month as you. */
export function startingRelations(seed: number, industry: IndustryState, now: number): RelationsState {
  const s = emptyRelations(seed);
  for (const [name, bond, text] of [['Rui Midnight', 32, 'First one to a hundred sales buys dinner. Deal?'], ['Mo Lavelle', 64, 'You have my number now. Use it when you get stuck.']] as const) {
    const p = industry.people.find((x) => x.name === name);
    if (p) s.contacts.push({ ...newContact(p.id, bond, now), known: true, met: true, chat: [{ you: false, text, at: now }] });
  }
  return s;
}

export function levelOf(bond: number, beef = false): Level {
  if (beef) return 'beef';
  if (bond < BOND.cold) return 'cold';
  if (bond < BOND.warm) return 'stranger';
  if (bond < BOND.friend) return 'warm';
  return bond < BOND.close ? 'friend' : 'close';
}

/** What a line does to the bond. Gains shrink as you get closer. */
export function talkEffect(trait: Trait, tone: Tone, bond: number): number {
  const raw = BOND.talk[TASTE[trait][tone] + 2]!;
  return raw > 0 ? Math.max(1, Math.round(raw * BOND.talkGain(bond))) : raw;
}

/** A stable pick, so the line you see is the line you send. */
export function hash(...parts: (number | string)[]): number {
  let h = 2166136261;
  for (const c of parts.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  return (h ^ (h >>> 13)) >>> 0;
}

export const fillIn = (text: string, vars: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');
