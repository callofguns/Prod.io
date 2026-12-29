import type { Simulation, System } from '../Simulation';
import { fail, ok, type CommandResult } from '../core/commands';
import { nextFloat, nextInt } from '../core/rng';
import { MINUTES_PER_DAY, MINUTES_PER_HOUR, toCalendar } from '../core/time';
import { PLAYER_ID, report, say, sortChirps, type Person } from '../industry';
import { fillIn, hash } from '../relations';
import { CALL_OUTS, COMEBACKS, type BeefReason, type ComebackId } from '../../content/dms';
import { BEEF, CREDITS, TONES, opinionFactor, type Tone } from '../../content/relations';
import { GENRES } from '../../content/music';
import type { DmOption } from './RelationSystem';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Beef in public. An artist you wronged may post about you, or you call
 * someone out yourself. Each round you clap back, joke, settle it in private
 * or stay quiet; it brings followers and moves what people think of you.
 */
export class BeefSystem implements System {
  readonly id = 'beef';

  constructor(private sim: Simulation) {
    sim.handle('callOut', ({ personId, tone }) => this.callOut(personId, tone));
    sim.handle('answerBeef', ({ move }) => this.answer(move));
    sim.handle('debugBeef', () => {
      if (this.state.beef) return fail('You already have beef.');
      const list = sim.industry.artists().filter((p) => p.trait === 'hothead' && p.fame < 60);
      this.start(list[0] ?? sim.industry.artists()[0]!, 'attention', false);
      return ok;
    });
    sim.events.on('minute', ({ totalMinutes }) => {
      const b = this.state.beef;
      if (b && totalMinutes >= b.at) this.due();
    });
    sim.events.on('dayStarted', () => {
      this.state.opinion = Math.abs(this.state.opinion) < 0.5 ? 0 : this.state.opinion * BEEF.opinion.fade;
    });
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

  /** Who you have beef with. */
  rival(): Person | null {
    const b = this.state.beef;
    return b ? this.sim.industry.person(b.id) ?? null : null;
  }

  /** It's your turn to answer. */
  yourTurn(): boolean {
    return this.state.beef?.turn === 'you';
  }

  /** What your name does to store traffic. */
  storeFactor(): number {
    return opinionFactor(this.state.opinion);
  }

  /** "People are on your side", in words. */
  mood(): string {
    const o = this.state.opinion;
    return o >= 18 ? 'People are on your side' : o >= 5 ? 'People like you right now' : o > -5 ? 'Nobody has picked a side' : o > -18 ? 'People are a bit tired of you' : 'People are against you';
  }

  callOutBlocker(p: Person): string | null {
    if (this.state.beef) return this.state.beef.id === p.id ? 'It is already going.' : 'One fight at a time.';
    const left = this.state.callOutAt - this.now;
    const days = Math.ceil(left / MINUTES_PER_DAY);
    return left > 0 ? `People are tired of it. Again in ${days === 1 ? 'a day' : `${days} days`}.` : null;
  }

  /** The posts you could call them out with. */
  callOuts(p: Person): DmOption[] {
    const hit = this.sim.catalog.missingFrom(p.id);
    const lines = CALL_OUTS[hit ? 'credit' : 'attention'];
    const vars = { other: p.name, genre: GENRES[p.genre].name, hit: hit?.title ?? '' };
    return TONES.flatMap((t) => {
      const list = lines[t];
      return list ? [{ choice: t, text: fillIn(list[hash(p.id, t, this.state.callOutAt) % list.length]!, vars) }] : [];
    });
  }

  /** What you can post when it's your turn. */
  comebacks(): { id: ComebackId; label: string; hint: string; text: string }[] {
    const p = this.rival();
    const b = this.state.beef;
    if (!p || !b) return [];
    return (Object.keys(COMEBACKS) as ComebackId[]).map((id) => {
      const c = COMEBACKS[id];
      return { id, label: c.label, hint: c.hint, text: fillIn(c.lines[hash(p.id, id, b.startedDay, b.round) % c.lines.length]!, { other: p.name }) };
    });
  }

  // ---------- Starting ----------

  /** You did something they'll remember. Some of them take it to Chirp. */
  provoke(p: Person, reason: BeefReason, scale = 1): boolean {
    if (this.state.beef || !p.active) return false;
    if (this.roll() >= BEEF.provoked[p.trait] * scale * (1.1 - this.sim.relations.bond(p.id) / 120)) return false;
    this.start(p, reason, false);
    return true;
  }

  private start(p: Person, reason: BeefReason, byYou: boolean): void {
    const { day } = toCalendar(this.now);
    this.state.beef = { id: p.id, reason, byYou, startedDay: day, round: 1, score: 0, turn: 'them', at: this.now + nextInt(this.state.rng, 30, 180), followers: 0 };
    this.sim.state.industry.beefs.push({ a: p.id, b: PLAYER_ID, untilDay: day + 28 });
    const c = this.sim.relations.contact(p.id);
    c.known = true;
    c.ask = null;
    // Nothing you planned survives this: no session, and no answer that would plan one or make peace.
    if (c.coming?.ask || c.coming?.peace) c.coming = null;
    this.state.bookings = this.state.bookings.filter((x) => x.artistId !== p.id);
    this.sim.relations.change(p.id, Math.min(0, BEEF.bondCap - c.bond), byYou ? 'You called them out' : 'They turned on you');
    if (byYou) this.news('youBeef', p);
  }

  private callOut(personId: number, tone: Tone): CommandResult {
    const p = this.sim.industry.person(personId);
    if (!p?.active) return fail('This account is gone.');
    const blocked = this.callOutBlocker(p);
    if (blocked) return fail(blocked);
    const line = this.callOuts(p).find((o) => o.choice === tone);
    if (!line) return fail('Pick one of the posts.');
    const missing = this.sim.catalog.missingFrom(p.id);
    this.state.callOutAt = this.now + BEEF.startEveryDays * MINUTES_PER_DAY;
    this.sim.relations.post(line.text);
    if (missing && this.roll() < CREDITS.callOutFixes) this.sim.catalog.fixCredit(missing.id);
    // The bigger they are, the easier it is to pretend you don't exist.
    const gap = p.fame - this.sim.relations.standing();
    if (this.roll() < clamp((gap - 18) / 55, 0, 0.9) * (missing ? 0.5 : 1)) {
      this.sim.relations.change(p.id, Math.min(0, BEEF.bondCap - this.sim.relations.bond(p.id)), 'You called them out');
      this.opinion(missing ? 3 : BEEF.ignored);
      this.follow(p, 0.12);
      this.sim.events.emit('notice', { text: `${p.name} ignored it. ${missing ? 'People noticed, though.' : 'That looked a bit desperate.'}`, tone: missing ? 'info' : 'bad' });
      return ok;
    }
    this.start(p, missing ? 'credit' : 'attention', true);
    this.follow(p, 0.5);
    if (missing) this.opinion(4);
    return ok;
  }

  // ---------- Going back and forth ----------

  private due(): void {
    const b = this.state.beef!;
    const p = this.rival();
    if (!p?.active) return this.end('quiet');
    if (b.turn === 'you') {
      this.answer('quiet');
      return;
    }
    say(this.sim.state.industry, p, b.round === 1 && !b.byYou ? 'dissYou' : 'answerYou', this.now, { you: this.sim.state.player.alias });
    sortChirps(this.sim.state.industry);
    if (b.round === 1 && !b.byYou) this.news('youBeef', p);
    b.turn = 'you';
    b.at = this.now + BEEF.answerDays * MINUTES_PER_DAY;
    this.sim.events.emit('beefPost', { name: p.name });
    this.changed();
  }

  /** Chance your post lands better than theirs. */
  odds(move: 'clapBack' | 'joke', p: Person): number {
    const gap = this.sim.relations.standing() - p.fame;
    const right = { credit: 0.18, claim: 0.08, copied: 0.05, session: 0, noShow: -0.15, attention: 0 }[this.state.beef?.reason ?? 'attention'];
    const marketing = this.sim.state.player.skills.marketing / 350;
    if (move === 'clapBack') return clamp(0.5 + gap / 95 + right + marketing, 0.08, 0.9);
    const funny = p.trait === 'joker' ? -0.18 : p.trait === 'hothead' || p.trait === 'flashy' ? 0.12 : 0;
    return clamp(0.5 + gap / 160 + right / 2 + marketing + funny, 0.1, 0.9);
  }

  settleOdds(p: Person): number {
    const open = { humble: 0.85, workaholic: 0.75, mysterious: 0.6, joker: 0.6, flashy: 0.4, hothead: 0.35 }[p.trait];
    return clamp(open - (this.state.beef?.byYou ? 0.12 : 0), 0.05, 0.95);
  }

  private answer(move: ComebackId): CommandResult {
    const b = this.state.beef;
    const p = this.rival();
    if (!b || !p || b.turn !== 'you') return fail('There is nothing to answer.');
    if (move === 'quiet') {
      this.opinion(BEEF.quiet);
      this.follow(p, 0.15);
      this.end('quiet');
      return ok;
    }
    if (move === 'settle') {
      this.sim.relations.wrote(p, this.comebacks().find((c) => c.id === move)!.text);
      if (this.roll() < this.settleOdds(p)) {
        this.sim.relations.tell(p, 'peaceYes');
        this.settled();
        return ok;
      }
      this.sim.relations.tell(p, 'peaceNo');
      this.sim.events.emit('notice', { text: `${p.name} posted a screenshot of your message.`, tone: 'bad' });
      this.opinion(-4);
      this.next(b);
      return ok;
    }
    const line = this.comebacks().find((c) => c.id === move)!;
    this.sim.relations.post(line.text);
    const won = this.roll() < this.odds(move, p);
    const size = move === 'clapBack' ? 1 : 0.5;
    b.score += won ? 1 : -1;
    this.opinion((won ? BEEF.win : BEEF.lose) * size);
    this.follow(p, won ? 1 : 0.6);
    this.sim.needs.change({ mood: won ? 4 * size : -5 * size });
    this.sim.events.emit('notice', { text: won ? `That landed. ${this.mood()}.` : `That did not land. ${this.mood()}.`, tone: won ? 'good' : 'bad' });
    if (b.round >= BEEF.maxRounds || this.roll() < 0.3) this.end('scored');
    else this.next(b);
    return ok;
  }

  private next(b: { round: number; turn: 'you' | 'them'; at: number }): void {
    b.round += 1;
    b.turn = 'them';
    const [lo, hi] = BEEF.replyHours;
    b.at = this.now + nextInt(this.state.rng, lo * MINUTES_PER_HOUR, hi * MINUTES_PER_HOUR);
    this.changed();
  }

  // ---------- Ending ----------

  /** You worked it out in private. */
  settled(): void {
    const p = this.rival();
    if (!p) return;
    const c = this.sim.relations.contact(p.id);
    c.bond = Math.max(c.bond, BEEF.settled);
    c.log.push({ day: toCalendar(this.now).day, delta: 0, why: 'You made peace' });
    say(this.sim.state.industry, p, 'peaceYou', this.now + 45, { you: this.sim.state.player.alias });
    sortChirps(this.sim.state.industry);
    this.end('settled');
  }

  private end(how: 'quiet' | 'scored' | 'settled'): void {
    const b = this.state.beef;
    if (!b) return;
    const p = this.rival();
    this.state.beef = null;
    this.sim.state.industry.beefs = this.sim.state.industry.beefs.filter((x) => x.b !== PLAYER_ID);
    if (p && how === 'scored' && b.score !== 0) this.news(b.score > 0 ? 'youWon' : 'youLost', p);
    if (p) {
      const extra = b.followers > 0 ? ` It brought you ${b.followers.toLocaleString('en-US')} followers.` : '';
      const text = how === 'settled' ? `You and ${p.name} settled it.` : how === 'quiet' ? `The beef with ${p.name} blew over.` : b.score > 0 ? `You won the beef with ${p.name}.` : `The beef with ${p.name} is over, and you came off worse.`;
      this.sim.events.emit('notice', { text: text + extra, tone: how === 'scored' && b.score <= 0 ? 'bad' : 'good' });
      // People on their label heard one side of the story.
      if (how !== 'settled' && p.label) for (const c of this.state.contacts) if (c.id !== p.id && this.sim.industry.person(c.id)?.label === p.label) this.sim.relations.change(c.id, -4, `You had beef with ${p.name}`);
    }
    this.changed();
  }

  // ---------- Effects ----------

  private opinion(delta: number): void {
    const { limit } = BEEF.opinion;
    this.state.opinion = clamp(this.state.opinion + delta, -limit, limit);
  }

  private follow(p: Person, share: number): void {
    const n = Math.round(BEEF.attention(p.fame) * share * (0.7 + this.roll() * 0.6));
    this.sim.state.social.insta.followers += n;
    if (this.state.beef) this.state.beef.followers += n;
    this.sim.events.emit('socialChanged', {});
  }

  private news(kind: 'youBeef' | 'youWon' | 'youLost', p: Person): void {
    report(this.sim.state.industry, kind, this.now + nextInt(this.state.rng, 30, 150), { artist: p.name, other: this.sim.state.player.alias });
    sortChirps(this.sim.state.industry);
  }


  private changed(): void {
    this.sim.events.emit('industryChanged', {});
    this.sim.relations.changed();
  }
}

