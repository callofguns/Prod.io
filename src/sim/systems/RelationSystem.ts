import type { Simulation, System } from '../Simulation';
import { fail, ok, type CommandResult } from '../core/commands';
import { formatMoney } from '../core/money';
import { nextFloat, nextInt, pick } from '../core/rng';
import { formatClock, MINUTES_PER_DAY, MINUTES_PER_HOUR, toCalendar } from '../core/time';
import { addChirp, isArtist, sortChirps, PLAYER_ID, type Person } from '../industry';
import { fillIn, hash, levelOf, newContact, talkEffect, type Ask, type ChatLine, type Coming, type Contact } from '../relations';
import { ANSWERS, ASKS, PLAIN, PLAIN_ANSWERS, TOPICS, VOICES, type AskId, type TopicId } from '../../content/dms';
import { BOND, CREDITS, DM, TASTE, TONES, standing, type Level, type Tone } from '../../content/relations';
import { MOOD, YOUR_LABEL } from '../../content/label';
import { GENRES, type GenreId } from '../../content/music';
import type { Trait } from '../../content/industry';
import type { SkillId } from '../../content/skills';
import type { Beat } from '../core/state';

type Lines = Partial<Record<Trait, string[]>> & { any: string[] };

/** Something you can send. */
export interface DmOption {
  choice: string;
  text: string;
  detail?: string;
  blocked?: string;
}
export interface TopicOption {
  id: TopicId;
  label: string;
  blocked?: string;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const DAY = MINUTES_PER_DAY;
/** What a producer teaches best, by genre. */
const TEACHES: Record<GenreId, SkillId> = { trap: 'drums', drill: 'soundDesign', rnb: 'melody', pop: 'mixing' };
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHOUT_OUTS = ['Go listen to {other}. That is the post.', 'If you are not on {other} yet, fix your week.', 'Name a better voice in {genre} than {other}. I will wait.', '{other} is one of the good ones.'];

/**
 * Your relationships: who knows you, how they feel, and every DM. You pick a
 * topic and then one of a few written lines; how it lands depends on their
 * personality. People also write first, and notice when you don't answer.
 */
export class RelationSystem implements System {
  readonly id = 'relations';

  constructor(private sim: Simulation) {
    sim.handle('sendDm', ({ personId, topic, tone }) => this.send(personId, topic, tone));
    sim.handle('answerDm', ({ personId, choice }) => this.answer(personId, choice));
    sim.handle('readDm', ({ personId }) => {
      const c = this.find(personId);
      if (c && c.unread > 0) {
        c.unread = 0;
        this.changed();
      }
      return ok;
    });
    sim.handle('sendGift', ({ personId }) => this.gift(personId));
    sim.handle('shoutOut', ({ personId }) => this.shoutOut(personId));
    sim.handle('sayHi', () => this.sayHi());
    sim.events.on('minute', ({ totalMinutes }) => this.arrivals(totalMinutes));
    sim.events.on('hour', ({ time, totalMinutes }) => {
      this.expire(totalMinutes);
      if (time.hour >= 10 && time.hour < 23) this.maybeInbound(totalMinutes);
    });
    sim.events.on('dayStarted', ({ time, totalMinutes }) => this.daily(time.day, totalMinutes));
  }

  private get state() {
    return this.sim.state.relations;
  }

  private get now() {
    return this.sim.state.clock.totalMinutes;
  }

  private roll(): number {
    return nextFloat(this.state.rng);
  }

  // ---------- Queries ----------

  find(id: number): Contact | undefined {
    return this.state.contacts.find((c) => c.id === id);
  }

  /** People you've written with, latest first. */
  chats(): Contact[] {
    return this.state.contacts.filter((c) => c.chat.length > 0).sort((a, b) => b.lastAt - a.lastAt);
  }

  bond(id: number): number {
    return this.find(id)?.bond ?? BOND.start + Math.min(BOND.boughtMax, BOND.perPurchase * this.sim.industry.purchases(id));
  }

  level(id: number): Level {
    return levelOf(this.bond(id), this.state.beef?.id === id);
  }

  /** How big a name you are, on the same scale as an artist's fame. */
  standing(): number {
    const { catalog, beathub } = this.sim.state;
    const best = catalog.placements.reduce<number | null>((b, p) => (p.credit === 'ok' && p.bestRank !== null ? Math.min(b ?? 99, p.bestRank) : b), null);
    return standing({ audience: this.sim.social.audience(), streams: catalog.totalStreams, leases: beathub.leaseSales, bestRank: best, opinion: this.state.opinion });
  }

  unread(): number {
    return this.state.contacts.reduce((n, c) => n + (c.unread > 0 ? 1 : 0), 0);
  }

  /** Artists who bought from you or that you follow, but haven't talked to: people worth writing to. */
  suggestions(): Person[] {
    const ids = [...this.sim.state.beathub.sales.map((s) => s.buyerId), ...this.sim.state.industry.following].reverse();
    const seen = new Set<number>();
    const out: Person[] = [];
    for (const id of ids) {
      if (id === undefined || seen.has(id)) continue;
      seen.add(id);
      const p = this.sim.industry.person(id);
      if (p?.active && !(this.find(id)?.chat.length)) out.push(p);
      if (out.length === 6) break;
    }
    return out;
  }

  // ---------- What you can say ----------

  private vars(p: Person, extra: Record<string, string> = {}): Record<string, string> {
    const song = this.sim.industry.songsOf(p.id)[0];
    const hit = (this.sim.catalog.missingFrom(p.id) ?? this.sim.catalog.latestWith(p.id))?.title;
    return { you: this.sim.state.player.alias, genre: GENRES[p.genre].name, ...(song ? { song: song.title } : {}), ...(hit ? { hit } : {}), ...extra };
  }

  /** Three tones to choose from, always including one that suits them. */
  private tones(p: Person, seed: string, available: (t: Tone) => boolean): Tone[] {
    const order = TONES.filter(available).sort((a, b) => hash(seed, a) - hash(seed, b));
    const three = order.slice(0, 3);
    if (three.some((t) => TASTE[p.trait][t] >= 1)) return three;
    const best = order.reduce((a, b) => (TASTE[p.trait][b] > TASTE[p.trait][a] ? b : a));
    return [...three.slice(0, 2), best];
  }

  private options(p: Person, key: string, lines: Record<Tone, string[]>, extra: Record<string, string> = {}): DmOption[] {
    const vars = this.vars(p, extra);
    const usable = (t: Tone) => lines[t].filter((l) => [...l.matchAll(/\{(\w+)\}/g)].every((m) => vars[m[1]!]));
    const seed = `${p.id}|${key}|${this.find(p.id)?.lastAt ?? 0}`;
    return this.tones(p, seed, (t) => usable(t).length > 0)
      .map((t) => {
        const list = usable(t);
        return { choice: t, text: fillIn(list[hash(seed, t, 'line') % list.length]!, vars) };
      });
  }

  lines(personId: number, topic: TopicId): DmOption[] {
    const p = this.sim.industry.person(personId);
    return p ? this.options(p, topic, TOPICS[topic].lines) : [];
  }

  private waiting(c: Contact | undefined, key: keyof Contact['wait']): string | undefined {
    const left = (c?.wait[key] ?? 0) - this.now;
    if (left <= 0) return undefined;
    return left <= DAY ? 'Give it a bit of time.' : `Again in ${Math.ceil(left / DAY)} days.`;
  }

  /** What you can bring up right now. */
  topics(personId: number): TopicOption[] {
    const p = this.sim.industry.person(personId);
    const c = this.find(personId);
    if (!p?.active || c?.coming || c?.ask) return [];
    const add = (id: TopicId, blocked?: string): TopicOption => ({ id, label: TOPICS[id].label, ...(blocked ?? this.waiting(c, id) ? { blocked: blocked ?? this.waiting(c, id)! } : {}) });
    const out: TopicOption[] = [];
    const missing = this.sim.catalog.missingFrom(personId);
    if (missing && !missing.refused) out.push(add('credit'));
    const level = this.level(personId);
    if (level === 'beef' || (level === 'cold' && c)) return [...out, add('peace')];
    if (!c?.known) return [...out, add('hello')];
    out.push(add('chat'));
    if (isArtist(p)) out.push(add('work', this.sim.sessions.askBlocker(p) ?? undefined));
    if (p.role === 'producer') out.push(add('advice', c.bond < BOND.friend ? 'For friends.' : undefined));
    out.push(add('intro', c.bond < BOND.friend ? 'For friends.' : undefined));
    return out;
  }

  /** The replies to what they asked. */
  answers(personId: number): DmOption[] {
    const p = this.sim.industry.person(personId);
    const ask = this.find(personId)?.ask;
    if (!p || !ask) return [];
    const beat = ask.beatId !== undefined ? this.sim.beathub.beat(ask.beatId) : undefined;
    const b = { beat: beat?.title ?? 'that beat', price: formatMoney(DM.halfPrice) };
    const own = ASKS[ask.id].replies;
    if (own) return this.options(p, ask.id, own, b);
    const plain = (choice: keyof typeof PLAIN): DmOption => ({ choice, text: fillIn(PLAIN[choice], b) });
    if (ask.id === 'freeBeat' && !this.sim.beathub.active().some((l) => l.beatId === ask.beatId)) return [plain('freeNo')];
    if (ask.id === 'freeBeat') return [plain('freeYes'), plain('freeHalf'), plain('freeNo')];
    if (ask.id === 'flaked') return [plain('flakedOk'), plain('flakedMad'), plain('flakedLeave')];
    const place = this.sim.sessions.placeName(this.sim.sessions.placeFor(p));
    return [
      ...(ask.slots ?? []).filter((at) => at > this.now + 60 && !this.sim.sessions.clashes(at)).map((at) => ({ choice: `slot:${at}`, text: `${this.when(at)}.`, detail: `At ${place}` })),
      plain('later'),
    ];
  }

  /** "Tomorrow at 15:00". */
  when(at: number): string {
    const t = toCalendar(at);
    const days = t.day - toCalendar(this.now).day;
    const name = days === 0 ? (t.hour >= 17 ? 'Tonight' : 'Today') : days === 1 ? 'Tomorrow' : WEEKDAYS[t.weekdayIndex];
    return `${name} at ${formatClock(t)}`;
  }

  // ---------- Changing how they feel ----------

  contact(id: number): Contact {
    const found = this.find(id);
    if (found) return found;
    const c = newContact(id, this.bond(id), this.now);
    this.state.contacts.push(c);
    return c;
  }

  change(id: number, delta: number, why: string): Contact {
    const c = this.contact(id);
    const before = c.bond;
    c.bond = clamp(c.bond + delta, 0, 100);
    if (c.bond !== before) {
      c.log.push({ day: toCalendar(this.now).day, delta: c.bond - before, why });
      if (c.log.length > 12) c.log.shift();
    }
    this.changed();
    return c;
  }

  private voice(p: Person, lines: Lines, extra: Record<string, string> = {}): string {
    const own = lines[p.trait] ?? [];
    return fillIn(pick(this.state.rng, [...own, ...own, ...lines.any]), this.vars(p, extra));
  }

  /** They write to you. */
  hear(p: Person, text: string, ask: Ask | null = null, mood?: 'up' | 'down'): void {
    const c = this.contact(p.id);
    this.write(c, { you: false, text, at: this.now, ...(mood ? { mood } : {}) });
    c.known = true;
    c.seen = false;
    c.unread += 1;
    c.lastAt = this.now;
    if (ask) c.ask = ask;
    this.sim.events.emit('dmReceived', { personId: p.id, name: p.name });
    this.changed();
  }

  /** A line from `ANSWERS`, right away. */
  tell(p: Person, id: keyof typeof ANSWERS, extra: Record<string, string> = {}): void {
    this.hear(p, this.voice(p, ANSWERS[id], extra));
  }

  /** They write in a while. */
  private soon(p: Person, text: string, ask?: Ask): void {
    const c = this.contact(p.id);
    if (!c.coming) c.coming = { at: this.now + nextInt(this.state.rng, 10, 70), text, bond: 0, why: '', ...(ask ? { ask } : {}) };
  }

  private delay(p: Person): number {
    const [lo, hi] = p.fame > this.standing() + 25 && this.bond(p.id) < BOND.friend ? DM.bigNameDelay : DM.delay;
    return this.now + nextInt(this.state.rng, lo, hi);
  }

  private write(c: Contact, line: ChatLine): void {
    c.chat.push(line);
    if (c.chat.length > DM.keepLines) c.chat.splice(0, c.chat.length - DM.keepLines);
  }

  /** Your message in the chat, without a topic (like settling beef from Chirp). */
  wrote(p: Person, text: string): void {
    this.mine(this.contact(p.id), text);
  }

  private mine(c: Contact, text: string): void {
    this.write(c, { you: true, text, at: this.now });
    c.seen = false;
    c.unread = 0;
    c.lastAt = this.now;
  }

  // ---------- You write ----------

  /** Chance that someone you don't know answers. */
  replyChance(p: Person, tone: Tone): number {
    const c = this.find(p.id);
    const gap = p.fame - this.standing();
    return clamp(DM.replyBase - Math.max(0, gap) * DM.perFame + TASTE[p.trait][tone] * DM.perTaste
      + (this.sim.industry.purchases(p.id) > 0 ? DM.bought : 0) + (c?.met ? DM.met : 0), DM.floor, 0.97);
  }

  private send(personId: number, topic: TopicId, tone: Tone): CommandResult {
    const p = this.sim.industry.person(personId);
    if (!p?.active) return fail('This account is gone.');
    const t = this.topics(personId).find((x) => x.id === topic);
    if (!t) return fail('Wait for their answer first.');
    if (t.blocked) return fail(t.blocked);
    const line = this.lines(personId, topic).find((l) => l.choice === tone);
    if (!line) return fail('You can\'t say that right now.');
    const c = this.contact(personId);
    const placement = this.sim.catalog.missingFrom(personId);
    this.mine(c, line.text);
    const taste = TASTE[p.trait][tone];
    c.coming = { at: this.delay(p), ...this.outcome(p, c, topic, tone, taste, placement?.id) };
    const wait: Partial<Record<TopicId, number>> = {
      hello: DM.coolDown * DAY, chat: DM.talkEvery * MINUTES_PER_HOUR, work: 2 * DAY, credit: DAY, peace: 2 * DAY,
      intro: (c.coming.introId ? DM.introEveryDays : 5) * DAY, advice: DM.adviceEveryDays * DAY,
    };
    c.wait[topic] = this.now + (wait[topic] ?? 0);
    this.changed();
    return ok;
  }

  private outcome(p: Person, c: Contact, topic: TopicId, tone: Tone, taste: number, placementId?: number): Omit<Coming, 'at'> {
    const lucky = (chance: number) => this.roll() < clamp(chance, 0.03, 0.97);
    const say = (lines: Lines, bond: number, why: string, more: Partial<Coming> = {}): Omit<Coming, 'at'> => ({ text: this.voice(p, lines), bond, why, ...more });
    const effect = talkEffect(p.trait, tone, c.bond);
    switch (topic) {
      case 'hello': {
        if (!lucky(this.replyChance(p, tone))) return { text: null, bond: 0, why: '' };
        return say(this.reaction(p, taste), effect + 3, 'You introduced yourself');
      }
      case 'chat':
        return say(this.reaction(p, taste), effect, taste > 0 ? 'A good talk' : taste < 0 ? 'A bad joke, or worse' : 'You talked');
      case 'work': {
        // Your own artists only say no when they are done with you.
        if (p.label === YOUR_LABEL && c.bond >= MOOD.stop) return say(ANSWERS.workYes, Math.max(0, taste), 'You planned a session', { ask: this.makeAsk('when') });
        const gap = p.fame - this.standing();
        if (gap > DM.workReach && c.bond < BOND.close && !lucky((c.bond - 55) / 90)) return say(ANSWERS.workBig, 0, '');
        // Every "not now" makes a yes more likely, so nobody keeps you waiting forever.
        const patience = (c.turnedDown ?? 0) * 0.2;
        c.turnedDown = (c.turnedDown ?? 0) + 1;
        if (lucky(0.55 + (c.bond - BOND.warm) / 50 - Math.max(0, gap) / 60 + taste * 0.1 + patience)) return say(ANSWERS.workYes, Math.max(0, taste), 'You planned a session', { ask: this.makeAsk('when') });
        return say(ANSWERS.workNo, Math.min(0, taste), 'Asked at a bad time');
      }
      case 'intro': {
        const other = lucky(0.6 + taste * 0.12 + (c.bond - BOND.friend) / 100) ? this.friendOf(p) : undefined;
        return other ? { ...say(ANSWERS.introYes, 0, ''), text: this.voice(p, ANSWERS.introYes, { other: other.name }), introId: other.id } : say(ANSWERS.introNo, 0, '');
      }
      case 'advice':
        return lucky(0.7 + taste * 0.12) ? say(ANSWERS.advice, 1, 'They taught you something', { skill: TEACHES[p.genre] }) : say(ANSWERS.adviceNo, Math.min(0, taste), 'Asked at a bad time');
      case 'credit': {
        const agreed = lucky(CREDITS.askBase + taste * 0.13 + (c.bond - 25) / 130);
        const credit = { placementId: placementId!, agreed };
        return agreed ? say(ANSWERS.creditYes, 1, 'They fixed your credit', { credit }) : say(ANSWERS.creditNo, -4, 'You argued about a credit', { credit });
      }
      case 'peace': {
        const agreed = this.state.beef?.id === p.id ? lucky(this.sim.beef.settleOdds(p) + taste * 0.12) : lucky(0.5 + taste * 0.15);
        return agreed ? say(ANSWERS.peaceYes, 0, '', { peace: true }) : say(ANSWERS.peaceNo, 0, '');
      }
    }
  }

  private reaction(p: Person, taste: number): Lines {
    const v = VOICES[p.trait];
    return { any: taste > 0 ? v.good : taste < 0 ? v.bad : v.ok };
  }

  /** Someone a friend could introduce you to: a step up from what you'd reach alone. */
  private friendOf(p: Person): Person | undefined {
    const reach = this.standing() + 38;
    const pool = this.sim.state.industry.people.filter((x) => x.active && x.id !== p.id && !this.find(x.id)?.known
      && Math.abs(x.fame - p.fame) < 24 && x.fame <= Math.max(reach, p.fame) && (x.genre === p.genre || x.label === p.label));
    return pool.length > 0 ? pick(this.state.rng, pool.sort((a, b) => b.fame - a.fame).slice(0, 6)) : undefined;
  }

  // ---------- Answers arrive ----------

  private arrivals(now: number): void {
    for (const c of this.state.contacts) {
      if (!c.coming || now < c.coming.at) continue;
      const a = c.coming;
      c.coming = null;
      const p = this.sim.industry.person(c.id);
      if (!p) continue;
      if (a.text === null) {
        c.seen = true;
        this.changed();
        continue;
      }
      if (a.peace) this.madePeace(p, c);
      else if (a.bond !== 0) this.change(c.id, a.bond, a.why);
      if (a.ask) this.refreshAsk(a.ask, p);
      this.hear(p, a.text, a.ask ?? null, a.bond >= 3 ? 'up' : a.bond <= -2 ? 'down' : undefined);
      if (a.credit?.agreed) this.sim.catalog.fixCredit(a.credit.placementId);
      else if (a.credit) this.sim.catalog.refuseCredit(a.credit.placementId);
      if (a.skill) {
        this.sim.skills.gain(a.skill, DM.adviceXp);
        this.sim.needs.change({ mood: 2 });
      }
      if (a.introId !== undefined) this.introduce(a.introId, p);
    }
  }

  private madePeace(p: Person, c: Contact): void {
    if (this.state.beef?.id === p.id) return this.sim.beef.settled();
    c.bond = Math.max(c.bond, 24);
    c.log.push({ day: toCalendar(this.now).day, delta: 0, why: 'You made peace' });
  }

  private introduce(id: number, by: Person): void {
    const other = this.sim.industry.person(id);
    if (!other) return;
    const c = this.contact(id);
    c.bond = Math.max(c.bond, BOND.introTo);
    c.known = true;
    c.log.push({ day: toCalendar(this.now).day, delta: 0, why: `${by.name} introduced you` });
    this.soon(other, this.voice(other, ANSWERS.hi, { other: by.name }));
  }

  // ---------- You answer ----------

  private answer(personId: number, choice: string): CommandResult {
    const p = this.sim.industry.person(personId);
    const c = this.find(personId);
    const ask = c?.ask;
    if (!p || !c || !ask) return fail('There is nothing to answer.');
    const option = this.answers(personId).find((o) => o.choice === choice);
    if (!option) return fail('That is no longer possible.');
    const beat = ask.beatId !== undefined ? this.sim.beathub.beat(ask.beatId) : undefined;
    const at = choice.startsWith('slot:') ? Number(choice.slice(5)) : null;
    const clash = at === null ? null : this.sim.sessions.book(p, at);
    if (clash) return fail(clash);
    c.ask = null;
    this.mine(c, option.text);
    const reply = (lines: Lines, bond: number, why: string, extra: Record<string, string> = {}) => {
      c.coming = { at: this.now + nextInt(this.state.rng, 2, 14), text: this.voice(p, lines, extra), bond, why };
    };
    if (ask.id === 'bought' || ask.id === 'checkIn' || ask.id === 'copied') {
      const tone = choice as Tone;
      const taste = TASTE[p.trait][tone];
      reply(this.reaction(p, taste), talkEffect(p.trait, tone, c.bond), taste > 0 ? 'A good answer' : taste < 0 ? 'Not the answer they wanted' : 'You talked');
      if (ask.id === 'copied' && taste < 0) this.sim.beef.provoke(p, 'copied');
    } else if (at !== null) {
      const t = this.when(at);
      reply(PLAIN_ANSWERS.booked, 1, 'You planned a session', { time: t.charAt(0).toUpperCase() + t.slice(1), place: this.sim.sessions.placeName(this.sim.sessions.placeFor(p)) });
    } else if (choice === 'later') reply(ANSWERS.cancel, -1, 'You put them off');
    else if (choice === 'freeYes') {
      if (beat) this.sim.catalog.gave(beat, p.id);
      reply(PLAIN_ANSWERS.freeYes, BOND.freeBeat, 'You gave them a beat');
    } else if (choice === 'freeHalf') {
      this.sim.economy.record(DM.halfPrice, `${p.name}: lease of "${beat?.title ?? 'a beat'}"`, 'income');
      if (beat) this.sim.catalog.gave(beat, p.id);
      reply(PLAIN_ANSWERS.freeHalf, 2, 'You met them halfway');
    } else if (choice === 'freeNo') reply(PLAIN_ANSWERS.freeNo, p.trait === 'hothead' ? -6 : -2, 'You said no to a free beat');
    else if (choice === 'flakedOk') {
      this.change(p.id, 4, 'You let it go');
      c.coming = { at: this.now + nextInt(this.state.rng, 2, 14), text: this.voice(p, ANSWERS.workYes), bond: 0, why: '', ask: this.makeAsk('when') };
    } else if (choice === 'flakedMad') {
      const proud = p.trait === 'hothead' || p.trait === 'flashy';
      reply(PLAIN_ANSWERS.flakedMad, proud ? -7 : 2, proud ? 'You told them off' : 'You were honest with them');
    } else reply(PLAIN_ANSWERS.flakedLeave, 0, '');
    this.changed();
    return ok;
  }

  private makeAsk(id: AskId, beatId?: number): Ask {
    return { id, until: this.now + DM.answerDays * DAY, ...(beatId !== undefined ? { beatId } : {}) };
  }

  /** Times are worked out when the message arrives. */
  private refreshAsk(ask: Ask, p: Person): void {
    ask.until = this.now + DM.answerDays * DAY;
    if (ask.id === 'when' || ask.id === 'invite') ask.slots = this.sim.sessions.slots(p);
  }

  // ---------- Gifts, shout-outs, meeting people ----------

  giftBlocker(id: number): string | null {
    const c = this.find(id);
    if (!c?.known) return 'Say hello first.';
    if (this.state.beef?.id === id) return 'Not while you have beef.';
    return this.waiting(c, 'gift') ?? null;
  }

  private gift(id: number): CommandResult {
    const p = this.sim.industry.person(id);
    const blocked = this.giftBlocker(id);
    if (!p?.active || blocked) return fail(blocked ?? 'This account is gone.');
    if (this.sim.state.player.cash < DM.gift) return fail(`Card declined. Dinner costs ${formatMoney(DM.gift)}.`);
    this.sim.economy.record(-DM.gift, `Dinner for ${p.name}`, 'other');
    const c = this.change(id, p.trait === 'flashy' ? BOND.gift / 2 : BOND.gift, 'You sent dinner');
    c.wait.gift = this.now + DM.giftEveryDays * DAY;
    this.soon(p, this.voice(p, ANSWERS.gift));
    return ok;
  }

  shoutOutBlocker(id: number): string | null {
    if (this.state.beef?.id === id) return 'Not while you have beef.';
    return this.waiting(this.find(id), 'shoutOut') ?? null;
  }

  private shoutOut(id: number): CommandResult {
    const p = this.sim.industry.person(id);
    const blocked = this.shoutOutBlocker(id);
    if (!p?.active || blocked) return fail(blocked ?? 'This account is gone.');
    this.post(fillIn(pick(this.state.rng, SHOUT_OUTS), this.vars(p, { other: p.name })));
    // Someone who doesn't know you may never notice.
    const c = this.change(id, this.find(id)?.known ? BOND.shoutOut : BOND.shoutOut / 2, 'You gave them a shout-out');
    c.wait.shoutOut = this.now + DM.shoutOutEveryDays * DAY;
    if (c.known) this.soon(p, this.voice(p, ANSWERS.shoutOut));
    this.sim.events.emit('notice', { text: `Posted about ${p.name} on Chirp.`, tone: 'good' });
    return ok;
  }

  /** You post on Chirp. */
  post(text: string): void {
    const { industry } = this.sim.state;
    addChirp(industry, PLAYER_ID, text, this.now, clamp(this.standing(), 0, 100));
    sortChirps(industry);
    this.sim.events.emit('industryChanged', {});
  }

  /** Who is hanging out in the lounge at Midtown Sound today. */
  lounge(): Person | null {
    const t = toCalendar(this.now);
    if (t.hour < 13) return null;
    const pool = this.sim.industry.artists().filter((p) => p.fame >= 32 && p.fame <= 72 && this.state.beef?.id !== p.id);
    return pool.length > 0 ? pool[hash('lounge', this.sim.state.rng.seed, t.day) % pool.length]! : null;
  }

  private sayHi(): CommandResult {
    const p = this.lounge();
    if (!p) return fail('Nobody is around right now.');
    if (this.find(p.id)?.met) return fail('You already talked today.');
    const c = this.change(p.id, BOND.meet, 'You met at Midtown Sound');
    c.met = true;
    this.sim.clock.skip(15);
    this.sim.needs.change({ mood: 3 });
    this.soon(p, this.voice(p, ANSWERS.meet));
    this.sim.events.emit('notice', { text: `You talked to ${p.name} for a while.`, tone: 'good' });
    return ok;
  }

  // ---------- They write first ----------

  private openAsks(): number {
    return this.state.contacts.filter((c) => c.ask || c.coming?.ask).length;
  }

  /** Someone bought a beat. The first buyer always writes. */
  bought(person: Person, beat: Beat): void {
    const c = this.find(person.id);
    if (c?.known) this.change(person.id, 2, `They bought "${beat.title}"`);
    if (c?.ask || c?.coming || this.state.beef?.id === person.id || this.openAsks() >= DM.maxOpen) return;
    const first = !this.state.contacts.some((x) => x.known && this.sim.industry.purchases(x.id) > 0);
    if (!first && this.roll() >= Math.min(0.5, DM.boughtPerWeek / Math.max(1, this.sim.beathub.totals(7).sales))) return;
    this.soon(person, this.voice(person, ASKS.bought.lines, { beat: beat.title }), this.makeAsk('bought', beat.id));
  }

  private maybeInbound(now: number): void {
    const known = this.state.contacts.filter((c) => c.known && !c.ask && !c.coming && c.bond >= 25 && now - c.lastAt > DAY && this.state.beef?.id !== c.id && this.sim.industry.person(c.id)?.active);
    if (this.openAsks() >= DM.maxOpen) return;
    const perHour = DM.inboundPerDay / 13;
    if (known.length > 0 && this.roll() < perHour * Math.min(1.4, 0.5 + known.length / 8)) {
      let roll = this.roll() * known.reduce((t, c) => t + c.bond, 0);
      const c = known.find((x) => (roll -= x.bond) < 0) ?? known[0]!;
      const p = this.sim.industry.person(c.id)!;
      const id = this.whatFor(p, c);
      const beat = id === 'freeBeat' ? this.sim.beathub.bestFor(p.genre) : undefined;
      const ask = this.makeAsk(id, beat?.id);
      this.refreshAsk(ask, p);
      if (id === 'freeBeat') c.wait.freeBeat = now + 30 * DAY;
      this.hear(p, this.voice(p, ASKS[id].lines), ask);
    } else if (this.sim.state.beathub.leaseSales >= 12 && !this.state.beef && this.roll() < 0.02 / 13) this.accuse();
  }

  private whatFor(p: Person, c: Contact): AskId {
    if (!isArtist(p)) return 'checkIn';
    const r = this.roll();
    if (r < 0.35 && c.bond >= 42 && p.fame - this.standing() <= DM.workReach && !this.sim.sessions.askBlocker(p) && this.sim.sessions.slots(p).length > 0) return 'invite';
    if (r < 0.55 && p.fame < 40 && (c.wait.freeBeat ?? 0) < this.now && this.sim.beathub.bestFor(p.genre)) return 'freeBeat';
    return 'checkIn';
  }

  /** A rival producer hears their own drums in your best seller. */
  private accuse(): void {
    const beats = this.sim.beathub.active().sort((a, b) => b.sales - a.sales);
    const beat = beats[0] && this.sim.beathub.beat(beats[0].beatId);
    const rivals = this.sim.state.industry.people.filter((p) => p.active && p.role === 'producer' && p.genre === beat?.settings.genre && !this.find(p.id)?.ask && !this.find(p.id)?.coming
      && (p.trait === 'hothead' || p.trait === 'flashy' || p.trait === 'joker'));
    if (!beat || rivals.length === 0) return;
    const p = pick(this.state.rng, rivals);
    this.hear(p, this.voice(p, ASKS.copied.lines, { beat: beat.title }), this.makeAsk('copied', beat.id));
  }

  /** They didn't show up, and say something about it. */
  flaked(p: Person): void {
    this.hear(p, this.voice(p, ASKS.flaked.lines), this.makeAsk('flaked'));
  }

  // ---------- Time passes ----------

  private expire(now: number): void {
    for (const c of this.state.contacts) {
      if (!c.ask || now < c.ask.until) continue;
      const { id } = c.ask;
      c.ask = null;
      if (id !== 'bought') this.change(c.id, BOND.ignored, 'You never answered');
      if (id === 'copied') {
        const p = this.sim.industry.person(c.id);
        if (p) this.sim.beef.provoke(p, 'copied');
      }
    }
  }

  private daily(day: number, now: number): void {
    this.state.contacts = this.state.contacts.filter((c) => this.sim.industry.person(c.id));
    if (day % 7 !== 0) return;
    for (const c of this.state.contacts) if (c.bond > BOND.fadeTo && now - c.lastAt > BOND.fadeAfterDays * DAY) c.bond = Math.max(BOND.fadeTo, c.bond - BOND.fadePerWeek);
  }

  /** Beats a friend would rather buy from: used to pick buyers on your store. */
  friends(genre: GenreId): Person[] {
    return this.state.contacts.filter((c) => c.bond >= BOND.warm && c.known)
      .map((c) => this.sim.industry.person(c.id)).filter((p): p is Person => !!p?.active && isArtist(p) && p.genre === genre && this.state.beef?.id !== p.id);
  }

  changed(): void {
    this.sim.events.emit('relationsChanged', {});
  }
}
