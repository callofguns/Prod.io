import type { Simulation, System } from '../Simulation';
import { fail, ok, type CommandResult } from '../core/commands';
import { formatMoney, type Cents } from '../core/money';
import { nextFloat, pick } from '../core/rng';
import { MINUTES_PER_DAY, toCalendar, type CalendarTime } from '../core/time';
import { mixTotal, spread } from '../catalog';
import { appealOf, type Person, type Song, type YourBeat } from '../industry';
import { popularityOf } from '../trends';
import type { Collab } from '../relations';
import type { Campaign, Contract, LabelSong, LabelWorker } from '../label';
import { BRANDS } from '../../content/brands';
import { STAFF_FIRST, STAFF_LAST } from '../../content/business';
import { INDUSTRY, songTitle } from '../../content/industry';
import { BILLING_HOUR } from '../../content/living';
import { GENRES } from '../../content/music';
import { mixFor } from '../../content/royalties';
import {
  ANSWER, BOOKS, CAMPAIGN, CHANNEL_IDS, CHANNELS, ISSUES, LABEL, LABEL_DEALS, LABEL_ROLE_IDS, LABEL_ROLES, LABEL_STAFF, MOOD, RECORDING, ROSTER, SIGNING, YOUR_LABEL,
  type BookId, type CampaignSplit, type ChannelId, type IssueId, type LabelRoleId,
} from '../../content/label';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const monthOf = (t: CalendarTime) => t.year * 12 + t.monthIndex;
const FRIDAY = 5;
/** Songs the label remembers once they stop earning. */
const KEEP_SONGS = 200;

/**
 * Your record label: a company with its own account. Artists record songs,
 * you plan the release and the campaign, and on the 1st the streaming money
 * is split according to each contract. Signing happens in ScoutSystem.
 */
export class LabelSystem implements System {
  readonly id = 'label';

  constructor(private sim: Simulation) {
    sim.handle('foundLabel', ({ name, money }) => this.found(name, money));
    sim.handle('renameLabel', ({ name }) => {
      const clean = name.trim().slice(0, LABEL.nameMax);
      if (!this.active()) return fail('Register your label first.');
      if (!clean) return fail('Your label needs a name.');
      this.state.name = clean;
      sim.state.industry.yourLabel!.name = clean;
      return this.changed();
    });
    sim.handle('moveLabelMoney', ({ amount }) => this.move(amount));
    sim.handle('planLabelRelease', ({ songId, day, budget, split }) => this.plan(songId, day, budget, split));
    sim.handle('scrapLabelSong', ({ songId }) => {
      const song = this.song(songId);
      if (song?.status !== 'vault') return fail('You can only scrap a song that is still waiting.');
      this.state.songs = this.state.songs.filter((s) => s !== song);
      sim.relations.change(song.artistId, -4, `You scrapped "${song.title}"`);
      return this.changed();
    });
    sim.handle('answerIssue', ({ contractId, answer }) => this.answer(contractId, answer));
    sim.handle('hireForLabel', ({ workerId }) => this.hire(workerId));
    sim.handle('fireFromLabel', ({ workerId }) => this.fire(workerId));
    sim.events.on('dayStarted', ({ time }) => {
      if (this.active()) this.daily(time);
      else if (!this.state.hinted) this.hint(time.day);
    });
    sim.events.on('hour', ({ time }) => {
      if (this.active() && time.weekdayIndex === 1 && time.hour === BILLING_HOUR) this.monday(time.day);
    });
    sim.events.on('monthStarted', ({ time }) => {
      if (this.active()) this.settleMonth(monthOf(time) - 1);
    });
  }

  private get state() {
    return this.sim.state.label;
  }

  private get now() {
    return this.sim.state.clock.totalMinutes;
  }

  private get today() {
    return toCalendar(this.now).day;
  }

  private roll(): number {
    return nextFloat(this.state.rng);
  }

  // ---------- Queries ----------

  active(): boolean {
    return this.state.foundedDay !== null;
  }

  /** Why you can't register a label, or null. */
  foundBlocker(): string | null {
    if (this.active()) return 'You already have a label.';
    return this.sim.property.site() ? null : 'A label needs an address. Get your own studio first.';
  }

  contract(id: number): Contract | undefined {
    return this.state.contracts.find((c) => c.id === id);
  }

  /** The running contract with someone. */
  contractWith(personId: number): Contract | undefined {
    return this.state.contracts.find((c) => c.artistId === personId && c.status === 'active');
  }

  /** Your artists, in the order they signed. */
  roster(): { contract: Contract; person: Person }[] {
    return this.state.contracts.flatMap((contract) => {
      const person = contract.status === 'active' ? this.sim.industry.person(contract.artistId) : undefined;
      return person ? [{ contract, person }] : [];
    });
  }

  /** How many artists you can look after. */
  slots(): number {
    const skill = this.sim.state.player.skills.management;
    return ROSTER.base + this.state.staff.length * ROSTER.perStaff + ROSTER.management.filter((m) => skill >= m).length;
  }

  song(id: number): LabelSong | undefined {
    return this.state.songs.find((s) => s.id === id);
  }

  /** Finished songs waiting for a plan, oldest first. */
  vault(personId?: number): LabelSong[] {
    return this.state.songs.filter((s) => s.status === 'vault' && (personId === undefined || s.artistId === personId));
  }

  planned(): LabelSong[] {
    return this.state.songs.filter((s) => s.status === 'planned').sort((a, b) => a.day! - b.day!);
  }

  /** Newest first. */
  released(personId?: number): LabelSong[] {
    return this.state.songs.filter((s) => s.status === 'out' && (personId === undefined || s.artistId === personId)).sort((a, b) => b.day! - a.day! || b.id - a.id);
  }

  worker(role: LabelRoleId): LabelWorker | undefined {
    return this.state.staff.find((w) => w.role === role);
  }

  /** 0-1: how much a perfect person in this job would do. */
  private help(role: LabelRoleId): number {
    return (this.worker(role)?.skill ?? 0) / 100;
  }

  prestige(): number {
    return LABEL.prestige(this.state.totalStreams, this.state.bestRank);
  }

  weeklyCosts(): Cents {
    return this.state.staff.reduce((s, w) => s + w.wage, 0);
  }

  /** Money coming in on the 1st, before anyone gets their share. */
  pending(): Cents {
    return Math.floor(this.state.contracts.reduce((s, c) => s + c.pending, 0));
  }

  recordingCost(): Cents {
    return this.sim.property.site() ? RECORDING.cost : RECORDING.costAway;
  }

  /** "Happy", "Fine", "Unhappy" or "Done with you". */
  moodWord(personId: number): string {
    const bond = this.sim.relations.bond(personId);
    return bond >= 65 ? 'Happy' : bond >= SIGNING.stayBond ? 'Fine' : bond >= MOOD.stop ? 'Unhappy' : 'Done with you';
  }

  /** Profit and loss of a month, or of everything so far. */
  profit(month?: number): { totals: Partial<Record<BookId, Cents>>; profit: Cents } {
    const totals: Partial<Record<BookId, Cents>> = {};
    for (const m of this.state.months) if (month === undefined || m.month === month) for (const [k, v] of Object.entries(m.totals)) totals[k as BookId] = (totals[k as BookId] ?? 0) + v;
    const profit = Object.entries(totals).reduce((s, [k, v]) => s + (BOOKS[k as BookId].dir === 0 ? 0 : v), 0);
    return { totals, profit };
  }

  // ---------- The company ----------

  private found(name: string, money: Cents): CommandResult {
    const blocked = this.foundBlocker();
    if (blocked) return fail(blocked);
    const clean = name.trim().slice(0, LABEL.nameMax);
    if (!clean) return fail('Your label needs a name.');
    if (!(LABEL.startMoney as Cents[]).includes(money)) return fail('Pick how much money to start with.');
    if (this.sim.state.player.cash < LABEL.registerFee + money) return fail(`Card declined. You need ${formatMoney(LABEL.registerFee + money)}.`);
    this.sim.economy.record(-LABEL.registerFee, `City of Bayport: registered ${clean}`, 'fees');
    Object.assign(this.state, { name: clean, foundedDay: this.today, hinted: true });
    this.sim.state.industry.yourLabel = { name: clean, prestige: 0 };
    this.move(money);
    this.newApplicants();
    this.sim.skills.gain('business', 2);
    this.sim.events.emit('notice', { text: `${clean} is official.`, tone: 'good' });
    this.sim.messages.send('Mo Lavelle', `${clean}, huh?`, `I like the name. Now you need artists. Look for people nobody is listening to yet who should be a lot bigger, and get them to your studio for a talk. Your friends in the business know some.`);
    return this.changed();
  }

  /** Books money in or out of the company account. */
  book(amount: Cents, description: string, book: BookId): void {
    if (amount === 0) return;
    const s = this.state;
    s.cash += amount;
    s.ledger.push({ id: s.nextTxId++, minute: this.now, amount, description, book, balanceAfter: s.cash });
    if (s.ledger.length > 150) s.ledger.splice(0, s.ledger.length - 150);
    // The 1st settles last month, so it belongs in last month's books.
    const month = monthOf(toCalendar(this.now - 1));
    let m = s.months.at(-1);
    if (m?.month !== month) {
      m = { month, totals: {} };
      s.months.push(m);
      if (s.months.length > 24) s.months.shift();
    }
    m.totals[book] = (m.totals[book] ?? 0) + amount;
  }

  /** Your money into the label (positive) or out of it (negative). */
  private move(amount: Cents): CommandResult {
    if (!this.active()) return fail('Register your label first.');
    if (!Number.isInteger(amount) || amount === 0) return fail('Pick an amount.');
    if (amount > 0 && this.sim.state.player.cash < amount) return fail("You don't have that much.");
    if (amount < 0 && this.state.cash < -amount) return fail(`${this.state.name} doesn't have that much.`);
    this.sim.economy.record(-amount, amount > 0 ? `To ${this.state.name}` : `From ${this.state.name}`, 'label');
    this.book(amount, amount > 0 ? 'You put money in' : 'You took money out', 'owner');
    if (amount > 0) this.state.dry = false;
    return this.changed();
  }

  /** Pays from the company account. False when it can't. */
  pay(amount: Cents, description: string, book: BookId): boolean {
    if (this.state.cash < amount) {
      if (!this.state.dry) {
        this.state.dry = true;
        this.sim.messages.send(BRANDS.labelApp, `${this.state.name} is out of money`, `The company account has ${formatMoney(this.state.cash)}, and that doesn't cover ${description}. Nobody records and nothing new gets planned until there is money again. You can move some of your own in under Money.`);
        this.sim.events.emit('notice', { text: `${this.state.name} is out of money.`, tone: 'bad' });
      }
      return false;
    }
    this.book(-amount, description, book);
    this.state.dry = false;
    return true;
  }

  private hint(day: number): void {
    const lease = this.sim.state.business.lease;
    if (!lease || day - lease.since < LABEL.hint.days || this.sim.state.player.cash < LABEL.hint.cash) return;
    this.state.hinted = true;
    this.sim.messages.send('Mo Lavelle', 'You have a studio. Why not a label?', `Artists walk in and out of your place every day, and somebody else puts out their songs. Register a label in ${BRANDS.labelApp} and sign a couple yourself. Start small: it takes a while before a new name makes money.`);
  }

  // ---------- Songs ----------

  /** Artists record on their own when they feel like it. */
  private record(c: Contract, p: Person): void {
    const bond = this.sim.relations.bond(p.id);
    if (bond < MOOD.stop || this.state.dry || this.vault(p.id).length >= RECORDING.vault || this.sim.state.relations.beef?.id === p.id) return;
    c.progress += (1 / (RECORDING.days[p.trait] * RECORDING.pace(p.fame))) * (bond < MOOD.slow ? MOOD.slowFactor : 1) * (1 + this.help('manager') * LABEL_STAFF.managerSpeed) * (0.7 + this.roll() * 0.6);
    if (c.progress < 1) return;
    const cost = this.recordingCost();
    if (!this.pay(cost, `Recording: ${p.name}`, 'recording')) return;
    c.progress = 0;
    c.balance += cost;
    const q = RECORDING.quality;
    // A beat they bought from you and haven't used yet comes first.
    const beat = this.vault(p.id).some((s) => s.store) ? null : this.sim.catalog.beatFor(p);
    if (beat) this.sim.catalog.forLabel(p.id);
    const producer = beat?.talent ?? clamp(p.talent + (this.roll() - 0.5) * 30, 15, 95);
    const studio = this.sim.property.site() ? this.sim.property.sessionQuality() * q.studio : 0;
    const quality = Math.round(clamp(q.talent * p.talent + q.producer * producer + q.base + studio + (this.roll() + this.roll() - 1) * q.luck, 10, 99));
    const genre = beat?.genre ?? p.genre;
    const song = this.add(c, p, { title: songTitle(genre, () => this.roll()), genre, quality, store: !!beat, costs: cost });
    this.sim.events.emit('notice', { text: `${p.name} finished "${song.title}".`, tone: 'info' });
  }

  private add(c: Contract, p: Person, song: Pick<LabelSong, 'title' | 'genre' | 'quality' | 'costs'> & Partial<LabelSong>): LabelSong {
    const full: LabelSong = {
      id: this.state.nextSongId++, contractId: c.id, artistId: p.id, artist: p.name, beatId: null, collabId: null, store: false, madeDay: this.today,
      status: 'vault', day: null, campaign: null, songId: null, mix: null, counted: 0, streams: 0, recent: [], firstWeek: 0, received: 0, bestRank: null, ...song,
    };
    this.state.songs.push(full);
    return full;
  }

  /** A song you made together in a session goes into the label's vault. */
  fromSession(collab: Collab, p: Person): void {
    const c = this.contractWith(p.id);
    const beat = this.sim.beathub.beat(collab.beatId);
    if (!c || !beat) return;
    this.add(c, p, { title: collab.title, genre: beat.settings.genre, quality: collab.quality, beatId: collab.beatId, collabId: collab.id, costs: 0 });
    c.attention = this.now;
    this.changed();
  }

  // ---------- Campaigns ----------

  /** Release days you can pick. */
  fridays(): number[] {
    const from = this.today + CAMPAIGN.minDays;
    const weekday = toCalendar((from - 1) * MINUTES_PER_DAY).weekdayIndex;
    const first = from + ((FRIDAY - weekday + 7) % 7);
    return Array.from({ length: CAMPAIGN.weeks }, (_, i) => first + i * 7);
  }

  /** How well a channel suits a song, 0.1-1.5, and why. */
  fit(song: LabelSong, channel: ChannelId): { value: number; why: string } {
    const p = this.sim.industry.person(song.artistId);
    if (!p) return { value: CAMPAIGN.fitMin, why: '' };
    const f = CAMPAIGN.fit;
    const genre = CHANNELS[channel].genre[song.genre];
    const raw = channel === 'video' ? f.video.base + (song.quality - 50) * f.video.quality + f.video.traits[p.trait]
      : channel === 'playlists' ? (song.quality - f.playlists.from) * f.playlists.quality + 0.4
        : channel === 'ads' ? f.ads.base + p.fame * f.ads.fame
          : (p.fame - f.radio.from) * f.radio.fame;
    const value = clamp(raw * genre, CAMPAIGN.fitMin, CAMPAIGN.fitMax);
    // The reason always agrees with the verdict: what helps when it fits, what holds it back when it doesn't.
    const good = value >= CAMPAIGN.goodFit;
    const kind = GENRES[song.genre].name;
    let why: string;
    if (channel === 'video') {
      const camera = f.video.traits[p.trait];
      why = good ? (camera >= 0.15 ? `${p.name} loves a camera` : song.quality >= 65 ? 'A song worth watching' : `People watch ${kind} videos`)
        : camera < 0 ? `${p.name} is shy on camera` : song.quality < 65 ? 'Needs a stronger song' : `${kind} rarely needs a video`;
    } else if (channel === 'playlists') {
      why = good ? 'Curators will like this song' : value >= 0.5 ? 'Could make a few playlists' : 'Curators will skip this song';
    } else if (channel === 'ads') {
      why = good ? `Puts ${p.name} in front of new people` : p.fame >= 45 ? 'Most people already know this name' : `Ads don't do much for ${kind}`;
    } else {
      why = good ? 'Stations already know this name' : value >= 0.5 ? 'Some stations might bite' : p.fame < 42 ? 'Stations have never heard of them' : `Stations play little ${kind}`;
    }
    return { value, why };
  }

  /** What a plan is worth in points of fame. */
  campaign(song: LabelSong, budget: Cents, split: CampaignSplit): { push: number; points: CampaignSplit } {
    const fame = this.sim.industry.person(song.artistId)?.fame ?? 20;
    const scale = CAMPAIGN.scale(fame);
    const points = {} as CampaignSplit;
    let push = 0;
    for (const id of CHANNEL_IDS) {
      points[id] = CAMPAIGN.max * this.fit(song, id).value * (1 - Math.exp(-(budget * (split[id] / 100)) / scale));
      push += points[id];
    }
    if (budget > 0) push *= 1 + this.help('marketer') * (LABEL_STAFF.marketer / 10);
    return { push: push + LABEL.support(fame) + this.sim.state.player.skills.marketing * CAMPAIGN.marketing, points };
  }

  /** First week over all platforms, from a careful guess to a hopeful one. */
  forecast(song: LabelSong, budget: Cents, split: CampaignSplit): [number, number] {
    const p = this.sim.industry.person(song.artistId);
    if (!p) return [0, 0];
    const { push } = this.campaign(song, budget, split);
    const appeal = appealOf(this.sim.state.industry, p, song.day ?? this.today, { genre: song.genre, quality: song.quality, feat: null, push }, popularityOf(this.sim.state.trends));
    const week = (a: number) => INDUSTRY.listeners(clamp(a, 0, 100)) * INDUSTRY.peakShare * 4.8 * mixTotal(p.fame);
    const off = CAMPAIGN.forecast(this.sim.state.player.skills.marketing, this.worker('marketer')?.skill ?? 0);
    return [week(appeal - off), week(appeal + off)];
  }

  planBlocker(song: LabelSong): string | null {
    if (song.status !== 'vault') return 'This song is already on its way.';
    if (this.state.dry) return `${this.state.name} is out of money.`;
    if (!this.sim.industry.person(song.artistId)?.active) return `${song.artist} is not making music any more.`;
    return null;
  }

  private plan(songId: number, day: number, budget: Cents, split: CampaignSplit): CommandResult {
    const song = this.song(songId);
    if (!song) return fail('That song is gone.');
    const blocked = this.planBlocker(song);
    if (blocked) return fail(blocked);
    if (!this.fridays().includes(day)) return fail('Pick one of the dates.');
    if (this.planned().some((s) => s.artistId === song.artistId && s.day === day)) return fail(`${song.artist} already releases something that day.`);
    if (!(CAMPAIGN.budgets as Cents[]).includes(budget)) return fail('Pick one of the budgets.');
    const parts = CHANNEL_IDS.map((id) => split[id]);
    if (budget > 0 && (parts.some((v) => v < 0 || v % CAMPAIGN.step !== 0) || parts.reduce((a, b) => a + b, 0) !== 100)) return fail('Split the whole budget.');
    if (this.state.cash < budget) return fail(`${this.state.name} has ${formatMoney(this.state.cash)}. Move some money in or pick a smaller budget.`);
    const plan: Campaign = { budget, split: { ...split }, ...this.campaign(song, budget, split), forecast: this.forecast(song, budget, split) };
    const c = this.contract(song.contractId)!;
    if (budget > 0) this.pay(budget, `Campaign: "${song.title}"`, 'campaigns');
    c.balance += budget * LABEL_DEALS[c.kind].campaign;
    song.costs += budget;
    song.campaign = plan;
    song.day = day;
    song.status = 'planned';
    this.sim.skills.gain('marketing', 0.5 + plan.push * 0.12);
    this.sim.skills.gain('management', 0.4);
    return this.changed();
  }

  private release(song: LabelSong): void {
    const p = this.sim.industry.person(song.artistId);
    const c = this.contract(song.contractId);
    if (!p?.active || !c) {
      song.status = 'vault';
      return;
    }
    const collab = this.sim.state.relations.collabs.find((x) => x.id === song.collabId);
    const mine = song.beatId === null ? undefined : this.sim.beathub.beat(song.beatId);
    const beat: YourBeat | null = mine
      ? { talent: mine.quality.score, genre: song.genre, you: this.sim.state.player.alias, credited: true }
      : song.store ? this.sim.catalog.beatFor(p) : null;
    const out = this.sim.industry.releaseLabel(p, beat, { title: song.title, quality: song.quality, featId: null, push: song.campaign!.push, genre: song.genre });
    const video = song.campaign!.points.video / CAMPAIGN.max;
    out.fade *= 1 + video * CAMPAIGN.video.fade;
    if (out.viralDay === null && this.roll() < video * CAMPAIGN.video.viral) {
      out.viralDay = 6 + Math.floor(this.roll() * 20);
      out.viralPeak = out.peak * (2 + this.roll() * 5);
    }
    out.viralPeak = Math.min(out.viralPeak, out.peak * LABEL.viralMax);
    Object.assign(song, { status: 'out', songId: out.id, day: out.day, mix: mixFor(p.fame, () => this.roll()) });
    if (collab) {
      collab.status = 'out';
      collab.day = out.day;
      this.sim.catalog.collabOut(collab, out);
    } else if (beat && song.store) this.sim.catalog.released(out);
    c.lastRelease = this.today;
    c.promise = null;
    if (c.issue?.kind === 'release') c.issue = null;
    this.sim.relations.change(p.id, song.campaign!.budget > 0 ? MOOD.released : MOOD.released + MOOD.noCampaign, `"${song.title}" came out`);
    this.sim.events.emit('notice', { text: `"${song.title}" by ${p.name} is out on ${this.state.name}.`, tone: 'good' });
  }

  // ---------- Every day ----------

  private daily(time: CalendarTime): void {
    for (const s of this.state.songs) if (s.status === 'out') this.count(s, time);
    for (const { contract, person } of this.roster()) this.record(contract, person);
    for (const s of this.planned()) if (time.day >= s.day!) this.release(s);
    this.state.contracts.filter((c) => c.status === 'active').forEach((c) => this.contractDay(c, time.day));
    if (time.weekdayIndex === 1) this.grow(time.day);
    this.sim.state.industry.yourLabel!.prestige = this.prestige();
    this.tidy();
    this.changed();
  }

  /** What the producer gets from a song. Your own points are paid through BeeMI. */
  producerShare(s: LabelSong): number {
    if (s.collabId === null && !s.store) return LABEL.outsideProducer;
    return this.sim.catalog.bySong(s.songId ?? -1)?.royalty ?? LABEL.yourPoints;
  }

  private count(s: LabelSong, time: CalendarTime): void {
    const song = this.sim.industry.song(s.songId!);
    const gained = song ? song.streams - s.counted : 0;
    if (song) s.counted = song.streams;
    const { total, made } = spread(s.mix!, gained);
    s.streams += total;
    if (time.day - s.day! <= 7) s.firstWeek += total;
    this.state.totalStreams += total;
    s.recent.push(total);
    if (s.recent.length > 7) s.recent.shift();
    const received = made * (1 - this.sim.distro.labelFee()) * (1 - this.producerShare(s));
    s.received += received;
    const c = this.contract(s.contractId);
    if (c) c.pending += received;
    this.sim.publishing.collect(received);
    if (time.day - s.day! === 7) this.firstWeek(s);
    if (song && time.weekdayIndex === 1) this.chartNews(s, song);
  }

  private firstWeek(s: LabelSong): void {
    const [low, high] = s.campaign!.forecast;
    const word = s.firstWeek > high ? 'better than expected' : s.firstWeek < low ? 'worse than expected' : 'about what you expected';
    this.sim.events.emit('notice', { text: `"${s.title}" got ${s.firstWeek.toLocaleString('en-US')} streams in its first week, ${word}.`, tone: s.firstWeek < low ? 'info' : 'good' });
  }

  private chartNews(s: LabelSong, song: Song): void {
    const rank = this.sim.industry.rankOf(song.id);
    if (rank === null) return;
    const before = s.bestRank;
    s.bestRank = Math.min(before ?? 999, rank);
    this.state.bestRank = Math.min(this.state.bestRank ?? 999, rank);
    if (before !== null && !(rank === 1 && before > 1)) return;
    this.sim.relations.change(s.artistId, MOOD.charted, `"${s.title}" is on the chart`);
    this.sim.needs.change({ mood: rank === 1 ? 12 : 6 });
    // Songs on your beats are announced by the catalog already.
    if (!this.sim.catalog.bySong(song.id)) {
      this.sim.messages.send(BRANDS.streaming, `"${s.title}" is on the chart`, `"${s.title}" by ${s.artist}, released by ${this.state.name}, is number ${rank} in this week's Top 50.`);
    }
  }

  /** Songs that beat what an artist is known for make them bigger. */
  private grow(day: number): void {
    for (const { person: p } of this.roster()) {
      const best = this.released(p.id).filter((s) => day - s.day! <= 42)
        .reduce((b, s) => Math.max(b, (Math.log10(Math.max(1, s.counted === 0 ? 1 : this.weekly(s) / 7 / INDUSTRY.peakShare)) - 2) / 0.06), 0);
      if (best > p.fame) p.fame = Math.min(98, p.fame + (best - p.fame) * LABEL.growth(p.fame, p.talent));
    }
  }

  /** Streamly streams in the last seven days. */
  private weekly(s: LabelSong): number {
    return s.recent.reduce((a, b) => a + b, 0) / Object.values(s.mix!).reduce((a, b) => a + b, 0);
  }

  private tidy(): void {
    const out = this.state.songs.filter((s) => s.status === 'out' && !this.sim.industry.song(s.songId!));
    const drop = new Set(out.slice(0, Math.max(0, out.length - KEEP_SONGS)));
    if (drop.size > 0) this.state.songs = this.state.songs.filter((s) => !drop.has(s));
    // Ended contracts are only needed while there is something left to earn.
    const needed = new Set(this.state.songs.map((s) => s.contractId));
    this.state.contracts = this.state.contracts.filter((c) => c.status === 'active' || needed.has(c.id) || c.pending >= 1 || c.unpaid > 0);
  }

  // ---------- Money, on Mondays and on the 1st ----------

  private monday(day: number): void {
    for (const w of [...this.state.staff]) {
      const owed = this.owed(w, day);
      if (this.pay(owed, `Pay: ${w.name}`, 'wages')) {
        w.paidDay = day;
        continue;
      }
      this.state.staff = this.state.staff.filter((x) => x !== w);
      this.sim.messages.send(w.name, 'I have to go', `My pay from ${this.state.name} didn't arrive, so I took another job. I hope it works out for you.`);
    }
    for (const { contract: c, person: p } of this.roster()) {
      if (c.shows > 0) this.book(Math.round(LABEL.shows(p.fame) * c.shows), `Shows and merch: ${p.name}`, 'shows');
      this.feelings(c, p, day);
    }
    this.newApplicants();
    this.sim.skills.gain('management', this.roster().length * 0.15);
    this.changed();
  }

  owed(w: LabelWorker, today = this.today): Cents {
    return Math.round((w.wage * Math.min(7, today - w.paidDay)) / 7);
  }

  /** Last month's streaming money comes in, and every artist gets a statement. */
  private settleMonth(month: number): void {
    let total = 0;
    for (const c of this.state.contracts) {
      const received = Math.floor(c.pending);
      if (received <= 0 && c.unpaid <= 0) continue;
      c.pending -= received;
      c.received += received;
      total += received;
      if (received > 0) this.book(received, `${BRANDS.royalties}: ${c.artist}`, 'songs');
      let share: number;
      let recouped: number;
      if (c.kind === 'split') {
        // Costs come off the top, then it's shared.
        recouped = Math.min(received, c.balance);
        share = (received - recouped) * c.royalty;
      } else {
        const theirs = received * c.royalty;
        recouped = Math.min(theirs, c.balance);
        share = theirs - recouped;
      }
      c.balance -= recouped;
      const due = Math.round(share) + c.unpaid;
      const paid = due > 0 && this.pay(due, `Royalties: ${c.artist}`, 'royalties') ? due : 0;
      c.paid += paid;
      if (due > paid) {
        c.unpaid = due;
        if (c.status === 'active') this.sim.relations.change(c.artistId, MOOD.unpaid, 'Their royalties never arrived');
      } else c.unpaid = 0;
      this.state.statements.push({
        month, contractId: c.id, artist: c.artist, received, share: Math.round(c.kind === 'split' ? share : received * c.royalty),
        recouped: Math.round(recouped), paid, balance: Math.round(c.balance),
      });
    }
    if (this.state.statements.length > 120) this.state.statements.splice(0, this.state.statements.length - 120);
    if (total > 0) this.sim.messages.send(BRANDS.labelApp, 'Your label got paid', `${formatMoney(total)} came in for last month's streams, and your artists got their statements. ${this.state.name} now has ${formatMoney(this.state.cash)}.`);
    this.changed();
  }

  // ---------- How your artists feel ----------

  private feelings(c: Contract, p: Person, day: number): void {
    const { relations } = this.sim;
    const idle = day - Math.max(c.lastRelease, c.signedDay);
    const wantsRelease = idle > MOOD.releaseDays[p.trait] && !this.planned().some((s) => s.artistId === p.id);
    const quiet = this.now - this.heardFromYou(c) > MOOD.attentionDays * MINUTES_PER_DAY;
    const manager = this.help('manager') * LABEL_STAFF.managerBond;
    if (c.promise !== null && day > c.promise) {
      c.promise = null;
      relations.change(p.id, ANSWER.broken, 'You promised a release');
      relations.tell(p, 'brokenPromise');
    }
    if (c.issue && day - c.issue.day >= MOOD.answerDays) {
      c.issue = null;
      relations.change(p.id, MOOD.unanswered, 'You never answered');
    }
    if (wantsRelease && c.promise === null) relations.change(p.id, MOOD.weekly.release, 'No new song out');
    if (quiet) relations.change(p.id, MOOD.weekly.attention, 'They never hear from you');
    if (manager > 0 && relations.bond(p.id) < 70) relations.change(p.id, manager, `${this.worker('manager')!.name} looks after them`);
    if (c.issue || day < c.issueFrom) return;
    const kind: IssueId | null = wantsRelease && c.promise === null ? 'release' : p.fame - c.signedFame >= MOOD.moneyFame ? 'money' : quiet ? 'attention' : null;
    if (!kind) return;
    c.issue = { kind, day };
    c.issueFrom = day + MOOD.every;
    relations.tell(p, kind === 'release' ? 'wantRelease' : kind === 'money' ? 'wantMoney' : 'wantAttention', { label: this.state.name });
  }

  /** Last time you wrote to them or spent time with them. Them writing to you doesn't count. */
  private heardFromYou(c: Contract): number {
    return Math.max(c.attention, this.sim.relations.find(c.artistId)?.chat.filter((l) => l.you).at(-1)?.at ?? 0);
  }

  /** What an answer costs and why you can't give it. */
  answerInfo(c: Contract, id: string): { detail: string; cost: Cents; blocked: string | null } {
    const p = this.sim.industry.person(c.artistId);
    const cost = id === 'dinner' ? ANSWER.dinner : id === 'bonus' && p ? Math.round((SIGNING.advance(p.fame) * ANSWER.bonus) / 5000) * 5000 : 0;
    const hint = c.issue ? ISSUES[c.issue.kind].answers.find((a) => a.id === id)?.hint ?? '' : '';
    const detail = id === 'raise' ? `From ${Math.round(c.royalty * 100)}% to ${Math.round((c.royalty + ANSWER.raise[c.kind]) * 100)}% of their songs`
      : id === 'bonus' ? `${formatMoney(cost).replace('.00', '')} once, and they keep it` : id === 'dinner' ? `${hint}, ${formatMoney(cost).replace('.00', '')}` : hint;
    const time = id === 'call' || id === 'dinner';
    const blocked = time && this.sim.activity.isBusy() ? 'You are busy.' : this.state.cash < cost ? `${this.state.name} can't pay for that.` : null;
    return { detail, cost, blocked };
  }

  /** Your label head spends time with an artist who feels ignored. */
  lookAfter(c: Contract): void {
    c.issue = null;
    c.attention = this.now;
    this.sim.relations.change(c.artistId, 3, 'Your label head looked after them');
    this.changed();
  }

  private answer(contractId: number, id: string): CommandResult {
    const c = this.contract(contractId);
    const p = c && this.sim.industry.person(c.artistId);
    const option = c?.issue && ISSUES[c.issue.kind].answers.find((a) => a.id === id);
    if (!c || !p || !option) return fail('That is already settled.');
    const { cost, blocked } = this.answerInfo(c, id);
    if (blocked) return fail(blocked);
    if (id === 'promise') c.promise = this.today + ANSWER.promiseDays;
    if (id === 'raise') c.royalty = Math.round((c.royalty + ANSWER.raise[c.kind]) * 1000) / 1000;
    if (c.issue!.kind === 'money') c.signedFame = p.fame;
    if (cost > 0) this.pay(cost, id === 'dinner' ? `Dinner with ${p.name}` : `Bonus: ${p.name}`, id === 'dinner' ? 'other' : 'advances');
    c.issue = null;
    this.sim.relations.change(p.id, option.bond, id === 'no' ? 'You said no to a better deal' : id === 'wait' ? 'Their song has to wait' : 'You listened to them');
    c.attention = this.now;
    this.sim.relations.tell(p, option.bond > 0 ? 'heard' : 'notHeard');
    this.sim.skills.gain('management', 0.5);
    if (id === 'call') this.sim.clock.skip(ANSWER.callMinutes);
    if (id === 'dinner') this.sim.clock.skip(ANSWER.dinnerMinutes);
    return this.changed();
  }

  private contractDay(c: Contract, day: number): void {
    const p = this.sim.industry.person(c.artistId);
    if (!p) {
      c.status = 'ended';
      return;
    }
    if (!c.endNotice && day >= c.endsDay - 28) {
      c.endNotice = true;
      const stays = this.sim.relations.bond(p.id) >= SIGNING.stayBond;
      this.sim.relations.tell(p, stays ? 'renew' : 'wontRenew', { label: this.state.name });
    }
    if (day < c.endsDay || this.state.meeting?.contractId === c.id) return;
    c.status = 'ended';
    c.issue = null;
    p.label = null;
    p.contractUntil = null;
    p.nextRelease = day + 30;
    this.sim.relations.tell(p, 'leaving', { label: this.state.name });
    this.sim.scouting.left(p);
    this.sim.events.emit('notice', { text: `${p.name}'s contract is over. They left ${this.state.name}. The songs they made stay with you.`, tone: 'bad' });
  }

  // ---------- Staff ----------

  hireBlocker(w: LabelWorker): string | null {
    return this.worker(w.role) ? `You already have ${LABEL_ROLES[w.role].name === 'Artist manager' ? 'an' : 'a'} ${LABEL_ROLES[w.role].name.toLowerCase()}.` : null;
  }

  private hire(workerId: number): CommandResult {
    const w = this.state.applicants.find((x) => x.id === workerId);
    if (!w) return fail('They found another job.');
    const blocked = this.hireBlocker(w);
    if (blocked) return fail(blocked);
    this.state.applicants = this.state.applicants.filter((x) => x !== w);
    this.state.staff.push({ ...w, paidDay: this.today });
    this.sim.events.emit('notice', { text: `${w.name} now works for ${this.state.name}.`, tone: 'good' });
    return this.changed();
  }

  /** Letting someone go when it leaves you with more artists than you can look after is fine: they just can't be replaced. */
  private fire(workerId: number): CommandResult {
    const w = this.state.staff.find((x) => x.id === workerId);
    if (!w) return fail('They no longer work here.');
    const owed = this.owed(w);
    if (this.state.cash < owed) return fail(`${this.state.name} still owes ${w.name} ${formatMoney(owed)}.`);
    if (owed > 0) this.pay(owed, `Last pay: ${w.name}`, 'wages');
    this.state.staff = this.state.staff.filter((x) => x !== w);
    return this.changed();
  }

  private newApplicants(): void {
    const { rng } = this.state;
    const used = new Set(this.state.staff.map((w) => w.name));
    this.state.applicants = LABEL_ROLE_IDS.map((role) => {
      const skill = Math.round(clamp(LABEL_STAFF.skill(this.prestige()) + (this.roll() + this.roll() - 1) * LABEL_STAFF.spread * 1.5, 12, 97));
      let name = '';
      while (!name || used.has(name)) name = `${pick(rng, STAFF_FIRST)} ${pick(rng, STAFF_LAST)}`;
      used.add(name);
      return { id: this.state.nextWorkerId++, name, role, skill, wage: LABEL_STAFF.wage(skill), paidDay: 0 };
    });
  }

  /** Whether someone is signed to you. */
  signed(p: Person): boolean {
    return p.label === YOUR_LABEL;
  }

  changed(): CommandResult {
    this.sim.events.emit('labelChanged', {});
    return ok;
  }
}
