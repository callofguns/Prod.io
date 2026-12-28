import { describe, expect, it } from 'vitest';
import { createNewGameState, DEFAULT_SETUP, STATE_VERSION, type Beat } from '../src/sim/core/state';
import { Simulation } from '../src/sim/Simulation';
import { MINUTES_PER_DAY, toCalendar } from '../src/sim/core/time';
import { dollars } from '../src/sim/core/money';
import { planSong, spread, weekOf, type Placement } from '../src/sim/catalog';
import { PLAYER_ID, type Song } from '../src/sim/industry';
import { DEALS, LEASE_ROYALTY, OVER_LIMIT, SOCIETY, STREAM_LIMITS, creditReputation, type SongTier } from '../src/content/royalties';
import { LEASES } from '../src/content/beathub';
import { migrate } from '../src/save/migrations';

/** A producer with a few listed beats and money in the bank. */
function newSim(seed = 1): Simulation {
  const sim = new Simulation(createNewGameState(seed, DEFAULT_SETUP));
  sim.economy.record(dollars(5000), 'Gift', 'income');
  sim.dispatch('debugAddBeats', { count: 3 });
  for (const b of sim.state.studio.beats) sim.dispatch('listBeat', { beatId: b.id });
  return sim;
}
const today = (sim: Simulation) => toCalendar(sim.state.clock.totalMinutes).day;
const nextDay = (sim: Simulation, days = 1) => sim.dispatch('debugSkipMinutes', { minutes: days * MINUTES_PER_DAY });

/** One song out on your first beat, under the given deal. */
function withSong(sim: Simulation, tier: SongTier = 'mp3', royalty = LEASE_ROYALTY): { p: Placement; song: Song; beat: Beat } {
  const beat = sim.state.studio.beats[0]!;
  const artist = sim.industry.buyer(beat.settings.genre, false);
  const p = planSong(sim.state.catalog, sim.state.industry, { beatId: beat.id, artistId: artist.id, tier, royalty }, today(sim))!;
  sim.industry.releaseNow(artist);
  return { p, song: sim.industry.song(p.songId!)!, beat };
}

/** Pushes the song past its limit and lets the day turn. */
function blowUp(sim: Simulation, song: Song, p: Placement) {
  song.streams += STREAM_LIMITS[p.tier]!;
  nextDay(sim);
}

describe('songs on your beats', () => {
  it('a buyer releases a song that credits you, on a Friday', () => {
    const sim = newSim();
    const beat = sim.state.studio.beats[0]!;
    const artist = sim.industry.buyer(beat.settings.genre, false);
    const p = planSong(sim.state.catalog, sim.state.industry, { beatId: beat.id, artistId: artist.id, tier: 'mp3', royalty: LEASE_ROYALTY }, today(sim))!;
    expect(p.status).toBe('planned');
    for (let i = 0; i < 35 && p.status === 'planned'; i++) nextDay(sim);
    expect(p.status).toBe('out');
    expect(toCalendar((p.day - 1) * MINUTES_PER_DAY).weekday).toBe('Fri');
    const song = sim.industry.song(p.songId!)!;
    expect(song.producerId).toBe(PLAYER_ID);
    expect(sim.industry.producerName(song)).toBe(sim.state.player.alias);
    expect(sim.state.inbox.messages.some((m) => m.subject === 'Your first credit')).toBe(true);
    nextDay(sim);
    expect(sim.industry.feed().some((c) => c.by === artist.id && c.text.includes(sim.state.player.alias))).toBe(true);
    expect(p.streams).toBeGreaterThan(0);
    expect(p.streams).toBeGreaterThanOrEqual(p.counted);
    expect(sim.state.catalog.unseen).toBeGreaterThan(0);
    sim.dispatch('seeSongs', {});
    expect(sim.state.catalog.unseen).toBe(0);
  });

  it('counts every platform once and keeps a seven-day total', () => {
    const sim = newSim();
    const { p, song } = withSong(sim, 'unlimited');
    nextDay(sim, 10);
    expect(p.counted).toBe(song.streams);
    expect(p.recent).toHaveLength(7);
    expect(weekOf(p)).toBeLessThan(p.streams);
    expect(sim.state.catalog.totalStreams).toBe(p.streams);
    const { plays, total, made } = spread({ streamly: 1, pearMusic: 0.5, video: 0, cloudSound: 0 }, 1000);
    expect([plays.streamly, plays.pearMusic, total]).toEqual([1000, 500, 1500]);
    expect(made).toBeCloseTo(1000 * 0.4 + 500 * 0.8);
  });

  it('a song that is out makes its beat sell better, and credits raise your reputation', () => {
    const sim = newSim();
    const { p } = withSong(sim, 'unlimited');
    const before = sim.catalog.buzz(p.beatId);
    nextDay(sim, 5);
    expect(sim.catalog.buzz(p.beatId)).toBeGreaterThan(before);
    expect(sim.catalog.buzz(sim.state.studio.beats[2]!.id)).toBe(1);
    expect(creditReputation(1e6)).toBeGreaterThan(creditReputation(1e4));
    expect(creditReputation(1e15)).toBe(1.25);
  });

  it('buying the same beat again improves the terms instead of making a second song', () => {
    const sim = newSim();
    const { p } = withSong(sim, 'mp3');
    planSong(sim.state.catalog, sim.state.industry, { beatId: p.beatId, artistId: p.artistId, tier: 'exclusive', royalty: 0.1 }, today(sim));
    expect(sim.state.catalog.placements.filter((x) => x.beatId === p.beatId && x.artistId === p.artistId)).toHaveLength(1);
    expect([p.tier, p.royalty]).toEqual(['exclusive', 0.1]);
  });
});

describe('royalties', () => {
  it('only count from the day you join, and joining costs a one-time fee', () => {
    const sim = newSim();
    const { p } = withSong(sim, 'unlimited');
    nextDay(sim, 3);
    expect(p.earned).toBe(0);
    expect(sim.state.catalog.missed).toBeGreaterThan(0);
    const cash = sim.state.player.cash;
    expect(sim.dispatch('joinSociety', {}).ok).toBe(true);
    expect(sim.state.player.cash).toBe(cash - SOCIETY.joinFee);
    expect(sim.dispatch('joinSociety', {}).ok).toBe(false);
    const missed = sim.state.catalog.missed;
    nextDay(sim, 3);
    expect(p.earned).toBeGreaterThan(0);
    expect(sim.state.catalog.missed).toBe(missed);
  });

  it('refuses to join without the money', () => {
    const sim = newSim();
    sim.state.player.cash = SOCIETY.joinFee - 1;
    expect(sim.dispatch('joinSociety', {}).ok).toBe(false);
    expect(sim.state.catalog.joinedAt).toBeNull();
  });

  it('are paid on the 1st, one to two months after the plays, in whole cents', () => {
    const sim = newSim();
    sim.dispatch('joinSociety', {});
    const { p, song } = withSong(sim, 'unlimited');
    song.peak = 50_000;
    const paid: { day: number; amount: number }[] = [];
    sim.events.on('cashChanged', ({ delta, reason }) => { if (reason.includes('royalties')) paid.push({ day: today(sim), amount: delta }); });
    nextDay(sim, 20);
    const next = sim.catalog.upcoming()[0]!;
    const january = sim.state.catalog.accrued[0]!.month;
    nextDay(sim, 45);
    expect(paid).toHaveLength(1);
    expect(paid[0]!.day).toBe(next.payDay);
    expect(paid[0]!.day).toBe(57); // 1 March; the game starts on 4 January
    expect(Number.isInteger(paid[0]!.amount)).toBe(true);
    expect(sim.state.catalog.accrued.some((a) => a.month === january)).toBe(false);
    expect(sim.state.catalog.statements).toHaveLength(1);
    // Nothing is lost or paid twice.
    const waiting = sim.state.catalog.accrued.reduce((t, a) => t + a.amount, 0);
    const earned = sim.state.catalog.placements.reduce((t, x) => t + x.earned, 0);
    expect(Math.abs(waiting + sim.state.catalog.paidTotal - earned)).toBeLessThan(1);
    expect(p.earned).toBeCloseTo(p.made * LEASE_ROYALTY, 4);
  });
});

describe('a lease that blows up', () => {
  it('makes the artist come to you, with a license and a buyout on the table', () => {
    const sim = newSim();
    const { p, song } = withSong(sim, 'mp3');
    blowUp(sim, song, p);
    expect(p.overLimit).not.toBeNull();
    expect(sim.catalog.overLimit()).toEqual([p]);
    expect(sim.state.inbox.messages.some((m) => m.subject.includes('blew past the lease'))).toBe(true);
    expect(sim.catalog.upgrade(p)!.tier).toBe('wav');
    expect(sim.catalog.buyout(p)!.amount).toBeGreaterThan(0);
    nextDay(sim);
    expect(sim.state.beathub.offers.filter((o) => o.placementId === p.id)).toHaveLength(1);
  });

  it('selling the bigger license keeps the song up under the new limit', () => {
    const sim = newSim();
    const { p, song } = withSong(sim, 'mp3');
    blowUp(sim, song, p);
    const cash = sim.state.player.cash;
    expect(sim.dispatch('sellLicense', { placementId: p.id }).ok).toBe(true);
    expect(sim.state.player.cash).toBe(cash + Math.round(LEASES.wav.reference * 0.7));
    expect([p.status, p.tier, p.overLimit]).toEqual(['out', 'wav', null]);
    expect(sim.catalog.buyout(p)).toBeUndefined();
    expect(sim.dispatch('sellLicense', { placementId: p.id }).ok).toBe(false);
  });

  it('selling the exclusive moves the song to the deal you picked', () => {
    const sim = newSim();
    const { p, song } = withSong(sim, 'mp3');
    blowUp(sim, song, p);
    const offer = sim.catalog.buyout(p)!;
    expect(sim.dispatch('acceptOffer', { offerId: offer.id, deal: 'royalty' }).ok).toBe(true);
    expect([p.tier, p.royalty, p.overLimit]).toEqual(['exclusive', DEALS.royalty.royalty, null]);
    expect(sim.beathub.listing(p.beatId)!.status).toBe('soldExclusive');
    expect(sim.state.catalog.placements.filter((x) => x.beatId === p.beatId)).toHaveLength(1);
  });

  it('refusing takes the song down for good', () => {
    const sim = newSim();
    const { p, song } = withSong(sim, 'mp3');
    blowUp(sim, song, p);
    expect(sim.dispatch('pullSong', { placementId: p.id }).ok).toBe(true);
    const streams = p.streams;
    nextDay(sim, 5);
    expect(p.status).toBe('down');
    expect(p.streams).toBe(streams);
    expect(sim.catalog.buyout(p)).toBeUndefined();
  });

  it('reminds you once, then the song comes down if you never answer', () => {
    const sim = newSim();
    const { p, song } = withSong(sim, 'mp3');
    blowUp(sim, song, p);
    nextDay(sim, OVER_LIMIT.days - 1);
    expect(p.status).toBe('out');
    expect(sim.state.inbox.messages.filter((m) => m.subject === `Re: "${p.title}"`)).toHaveLength(1);
    nextDay(sim, 1);
    expect(p.status).toBe('down');
  });

  it('still lets the artist upgrade when the exclusive already went to someone else', () => {
    const sim = newSim();
    const { p, song } = withSong(sim, 'trackout');
    sim.beathub.listing(p.beatId)!.status = 'soldExclusive';
    blowUp(sim, song, p);
    expect(sim.catalog.buyout(p)).toBeUndefined();
    expect(sim.catalog.upgrade(p)!.tier).toBe('unlimited');
    expect(sim.dispatch('sellLicense', { placementId: p.id }).ok).toBe(true);
    expect(sim.beathub.listing(p.beatId)!.status).toBe('soldExclusive');
  });
});

describe('exclusive deals', () => {
  it('trade cash up front for a bigger royalty', () => {
    const sim = newSim();
    sim.dispatch('debugSpawnOffer', {});
    const offer = sim.state.beathub.offers[0]!;
    const cash = sim.beathub.dealAmount(offer, 'cash');
    const royalty = sim.beathub.dealAmount(offer, 'royalty');
    expect(cash).toBeGreaterThan(offer.amount);
    expect(royalty).toBeLessThan(offer.amount);
    expect(sim.beathub.dealAmount(offer, 'balanced')).toBe(offer.amount);
    // Asking 10% more is equally likely to work whichever deal it is.
    expect(sim.beathub.counterOdds(offer, royalty * 1.1, 'royalty')).toBeCloseTo(sim.beathub.counterOdds(offer, cash * 1.1, 'cash'), 5);
    const before = sim.state.player.cash;
    sim.dispatch('acceptOffer', { offerId: offer.id, deal: 'royalty' });
    expect(sim.state.player.cash).toBe(before + royalty - Math.round(royalty * 0.3));
    const plan = sim.state.catalog.placements.find((p) => p.beatId === offer.beatId);
    if (plan) expect([plan.tier, plan.royalty]).toEqual(['exclusive', DEALS.royalty.royalty]);
  });
});

it('saves from v1-beta.10 get a catalog, and recent buyers may still release', () => {
  const sim = newSim();
  nextDay(sim, 3);
  const state = structuredClone(sim.state) as unknown as Record<string, unknown> & { beathub: { sales: unknown[] } };
  const beat = sim.state.studio.beats[0]!;
  const artist = sim.industry.buyer(beat.settings.genre, false);
  state.beathub.sales = [
    { id: 1, minute: 600, beatId: beat.id, tier: 'mp3', buyer: 'Old name', gross: 2999, fee: 0 },
    { id: 2, minute: 700, beatId: beat.id, tier: 'mp3', buyer: artist.name, buyerId: artist.id, gross: 2999, fee: 0 },
  ];
  const v10: Record<string, unknown> = { ...state, version: 10 };
  delete v10.catalog;
  const m = migrate(v10);
  expect(m.version).toBe(STATE_VERSION);
  expect(m.catalog.placements.map((p) => p.artistId)).toEqual([artist.id]);
  const later = new Simulation(m);
  nextDay(later, 35);
  expect(later.catalog.songs().length).toBeGreaterThan(0);
});
