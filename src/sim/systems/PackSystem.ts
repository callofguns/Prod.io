import type { Simulation, System } from '../Simulation';
import { fail, ok, type CommandResult } from '../core/commands';
import type { Cents } from '../core/money';
import { nextFloat } from '../core/rng';
import { MINUTES_PER_DAY } from '../core/time';
import type { Pack } from '../business';
import type { Beat } from '../core/state';
import { PACKS, PACK_KINDS, type PackKind } from '../../content/packs';
import { BRANDS } from '../../content/brands';

/** Drum kits and sample packs: cut from your finished beats, sold in your BeatHub store. */
export class PackSystem implements System {
  readonly id = 'packs';

  constructor(private sim: Simulation) {
    sim.handle('makePack', (plan) => this.make(plan));
    sim.handle('setPackPrice', ({ packId, price }) => {
      const p = this.pack(packId);
      if (!p || !PACKS.prices.includes(price)) return fail('Pick one of the listed prices.');
      p.price = price;
      return this.changed();
    });
    sim.handle('listPack', ({ packId, on }) => {
      const p = this.pack(packId);
      if (!p) return fail('Unknown pack.');
      p.listed = on;
      return this.changed();
    });
    sim.events.on('minute', ({ totalMinutes }) => {
      const a = sim.state.activity;
      if (a?.kind === 'packing' && totalMinutes >= a.until) this.done();
    });
    sim.events.on('dayStarted', ({ totalMinutes }) => this.sell(totalMinutes));
  }

  private get state() {
    return this.sim.state.packs;
  }

  pack(id: number): Pack | undefined {
    return this.state.packs.find((p) => p.id === id);
  }

  /** Beats you can still cut up: each goes into one kit and one sample pack, and not after you sold it outright. */
  beats(kind: PackKind): Beat[] {
    const used = new Set(this.state.packs.filter((p) => p.kind === kind).flatMap((p) => p.beatIds));
    return this.sim.state.studio.beats.filter((b) => !used.has(b.id) && this.sim.beathub.listing(b.id)?.status !== 'soldExclusive')
      .sort((a, b) => b.quality.score - a.quality.score);
  }

  blocker(): string | null {
    if (this.sim.activity.isBusy()) return 'You are busy.';
    if (this.sim.state.needs.energy < PACKS.minEnergy) return 'You are too tired to listen closely.';
    const area = this.sim.city.area();
    if (area !== 'apartment' && !this.sim.property.inside()) return 'Do this at home or in your studio.';
    return null;
  }

  /** The quality a pack of these beats would get, before luck. */
  estimate(beatIds: number[]): number {
    const beats = beatIds.map((id) => this.sim.beathub.beat(id)).filter((b): b is Beat => !!b);
    if (beats.length === 0) return 0;
    const c = PACKS.quality;
    const avg = beats.reduce((s, b) => s + b.quality.score, 0) / beats.length;
    return Math.round(Math.min(99, avg * c.beats + this.sim.state.player.skills.soundDesign * c.soundDesign + beats.length * c.perBeat));
  }

  private make({ kind, beatIds, title }: { kind: PackKind; beatIds: number[]; title: string }): CommandResult {
    const name = title.trim();
    const blocked = this.blocker();
    if (!PACK_KINDS[kind]) return fail('Pick a kind of pack.');
    if (blocked) return fail(blocked);
    if (!name) return fail('Give your pack a name.');
    if (name.length > 40) return fail('Keep the name under 40 characters.');
    const ids = [...new Set(beatIds)];
    if (ids.length < PACKS.minBeats || ids.length > PACKS.maxBeats) return fail(`Pick ${PACKS.minBeats} to ${PACKS.maxBeats} beats.`);
    const free = new Set(this.beats(kind).map((b) => b.id));
    if (!ids.every((id) => free.has(id))) return fail('One of those beats is already in a pack like this.');
    const now = this.sim.state.clock.totalMinutes;
    this.sim.state.activity = { kind: 'packing', startedAt: now, until: now + PACKS.minutes, pack: { kind, beatIds: ids, title: name }, label: `Cutting "${name}"` };
    this.sim.state.clock.paused = false;
    this.sim.events.emit('activityChanged', { activity: this.sim.state.activity });
    return ok;
  }

  private done(): void {
    const a = this.sim.state.activity;
    if (a?.kind !== 'packing') return;
    this.sim.state.activity = null;
    const luck = (nextFloat(this.sim.state.business.rng) * 2 - 1) * PACKS.quality.luck;
    const quality = Math.round(Math.max(5, Math.min(99, this.estimate(a.pack.beatIds) + luck)));
    const fair = PACKS.fair(quality);
    const price = PACKS.prices.reduce((best, p) => (Math.abs(p - fair) < Math.abs(best - fair) ? p : best), PACKS.prices[0]!);
    const pack: Pack = { id: this.state.nextPackId++, ...a.pack, quality, price, madeAt: this.sim.state.clock.totalMinutes, listed: true, sales: 0, revenue: 0 };
    this.state.packs.push(pack);
    this.sim.skills.gain('soundDesign', PACKS.xp.soundDesign);
    this.sim.skills.gain('marketing', PACKS.xp.marketing);
    this.sim.needs.change({ mood: 4 });
    this.sim.events.emit('activityChanged', { activity: null });
    this.sim.events.emit('notice', { text: `"${pack.title}" is on ${BRANDS.beatStore}.`, tone: 'good' });
    this.changed();
  }

  /** How much one pack pulls compared to a fresh, average one. */
  private weight(p: Pack, now: number): number {
    return Math.pow(p.quality / PACKS.qualityPivot, PACKS.qualityExponent) * PACKS.priceFactor(p.price, PACKS.fair(p.quality)) * PACKS.freshness((now - p.madeAt) / MINUTES_PER_DAY);
  }

  /** Yesterday's sales, as one line per pack. */
  private sell(now: number): void {
    const listed = this.state.packs.filter((p) => p.listed);
    if (listed.length === 0) return;
    const { rng } = this.sim.state.business;
    const weights = listed.map((p) => this.weight(p, now));
    const total = weights.reduce((a, b) => a + b, 0);
    const daily = PACKS.base * Math.pow(total, PACKS.catalogExponent) * this.sim.beathub.reputation() * (1 + this.sim.state.player.skills.marketing / 100) * this.sim.social.storeBoost();
    const fee = this.sim.beathub.plan().fee;
    listed.forEach((p, i) => {
      let mean = daily * (weights[i]! / total);
      let n = 0;
      for (; mean > 0; mean -= 1) if (nextFloat(rng) < Math.min(1, mean)) n += 1;
      if (n === 0) return;
      const net: Cents = n * p.price - Math.round(n * p.price * fee);
      p.sales += n;
      p.revenue += net;
      this.sim.economy.record(net, `${BRANDS.beatStore}: ${p.title}, ${n} sold`, 'income');
    });
    this.changed();
  }

  private changed(): CommandResult {
    this.sim.events.emit('packsChanged', {});
    return ok;
  }
}
