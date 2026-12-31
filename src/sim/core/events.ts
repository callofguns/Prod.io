import type { Cents } from './money';
import type { CalendarTime } from './time';
import type { Activity, Beat, Debt, Message, NeedsState, Offer, Sale } from './state';
import type { FridgeItem } from '../../content/living';
import type { SkillId, Skills } from '../../content/skills';

/**
 * Every event the simulation can announce. Add new events here so that
 * emitters and listeners stay type-checked.
 */
export interface SimEvents {
  minute: { totalMinutes: number };
  hour: { totalMinutes: number; time: CalendarTime };
  dayStarted: { totalMinutes: number; time: CalendarTime };
  weekStarted: { totalMinutes: number; time: CalendarTime };
  monthStarted: { totalMinutes: number; time: CalendarTime };
  speedChanged: { speed: number; paused: boolean };
  cashChanged: { cash: Cents; delta: Cents; reason: string };
  notice: { text: string; tone: 'info' | 'good' | 'bad' };
  messageReceived: { message: Message };
  inboxChanged: { unread: number };
  needsChanged: { needs: NeedsState };
  activityChanged: { activity: Activity | null; woke?: { inBed: boolean; minutes: number } };
  fridgeChanged: { fridge: Record<FridgeItem, number> };
  debtsChanged: { debts: Debt[]; credit: number };
  beatFinished: { beat: Beat };
  /** The player chose "Make a beat" at the computer. */
  studioRequested: Record<string, never>;
  /** The player chose "Study" at the computer. */
  learnRequested: Record<string, never>;
  skillsChanged: { skills: Skills };
  skillLevelUp: { skill: SkillId; level: number };
  learningChanged: Record<string, never>;
  beatSold: { sale: Sale; beatTitle: string; net: Cents };
  offerReceived: { offer: Offer; beatTitle: string };
  offersChanged: Record<string, never>;
  beathubChanged: Record<string, never>;
  trendsChanged: Record<string, never>;
  /** The player moved to another area (the view loads that scene). */
  areaChanged: { area: string; spawn: string };
  gearChanged: Record<string, never>;
  loopsChanged: Record<string, never>;
  socialChanged: Record<string, never>;
  /** A new day in the industry, or who you follow changed. */
  industryChanged: Record<string, never>;
  /** An artist released a song on one of your beats. */
  songReleased: { artist: string; title: string; beatTitle: string };
  /** Your songs, streams or royalties changed. */
  catalogChanged: Record<string, never>;
  /** Someone wrote to you. */
  dmReceived: { personId: number; name: string };
  /** Chats, feelings, sessions or beef changed. */
  relationsChanged: Record<string, never>;
  /** A session was planned, or someone arrived or left. */
  sessionsChanged: Record<string, never>;
  /** The player walked up to the artist waiting for them. */
  sessionRequested: Record<string, never>;
  /** It's your turn: they posted about you. */
  beefPost: { name: string };
  tutorialChanged: Record<string, never>;
  /** The player chose a shop counter that opens a full catalog (gear store). */
  shopRequested: { shop: 'gear' | 'realty' };
  /** The player sat down at the desk in their own studio. */
  studioAppRequested: Record<string, never>;
  /** Your studio changed: the building, equipment, staff, bookings or money. */
  businessChanged: Record<string, never>;
  packsChanged: Record<string, never>;
  /** The player wants to run their label from the desk in their studio. */
  labelAppRequested: Record<string, never>;
  /** The player walked up to an artist who came to talk about a contract. */
  meetingRequested: Record<string, never>;
  /** You sat down at your desk in the headquarters, or asked about a club. */
  empireAppRequested: { tab: 'group' | 'club' };
  /** It's show time and you're at the club: open the night. */
  nightRequested: Record<string, never>;
  /** Anything in the group or one of its companies. */
  empireChanged: Record<string, never>;
  /** Your label changed: artists, songs, money, staff or the meeting. */
  labelChanged: Record<string, never>;
}

export type SimEventName = keyof SimEvents;
type Listener<K extends SimEventName> = (payload: SimEvents[K]) => void;

export class EventBus {
  private listeners = new Map<SimEventName, Set<(payload: never) => void>>();

  on<K extends SimEventName>(name: K, listener: Listener<K>): () => void {
    let set = this.listeners.get(name);
    if (!set) this.listeners.set(name, (set = new Set()));
    const fn = listener as (payload: never) => void;
    set.add(fn);
    return () => void set.delete(fn);
  }

  emit<K extends SimEventName>(name: K, payload: SimEvents[K]): void {
    const set = this.listeners.get(name);
    if (!set) return;
    for (const listener of [...set]) (listener as Listener<K>)(payload);
  }
}
