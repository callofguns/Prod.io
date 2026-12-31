import type { EquipmentSlot, HoursId, SiteId } from '../../content/business';
import type { PackKind } from '../../content/packs';
import type { CampaignSplit, LabelDealId } from '../../content/label';
import type { AdvanceId, ClubId, CompanyId, DirectorId, MerchId, RigSlot, RuleId } from '../../content/empire';
import type { WorkRef } from '../empire';
import type { Cents } from './money';
import type { Facing } from './state';
import type { Speed } from './time';
import type { SleepPlan } from '../systems/ActivitySystem';
import type { Meal } from '../systems/HomeSystem';
import type { BeatSettings, Pattern } from '../../content/music';
import type { SkillId } from '../../content/skills';
import type { LeaseTier } from '../../content/beathub';
import type { DealId } from '../../content/royalties';
import type { ComebackId, TopicId } from '../../content/dms';
import type { Tone } from '../../content/relations';
import type { RoomId } from '../../content/sessions';
import type { TravelMode } from '../../content/city';
import type { Destination, Shop } from '../systems/CitySystem';

/**
 * Every action the view can ask the simulation to perform. The view never
 * mutates state directly; it dispatches one of these and the owning system
 * validates and applies it.
 */
export interface SimCommands {
  setSpeed: { speed: Speed };
  setPaused: { paused: boolean };
  togglePause: Record<string, never>;
  setPlayerLocation: { area: string; x: number; y: number; facing: Facing };
  markMessageRead: { id: number };
  startSleep: { plan: SleepPlan };
  wakeUp: Record<string, never>;
  eat: { meal: Meal };
  orderDelivery: { itemId: string };
  takeLoan: { amount: Cents };
  performAction: { objectId: string; actionId: string };
  saveDraft: { settings: BeatSettings; pattern: Pattern };
  discardDraft: Record<string, never>;
  finishBeat: { title: string };
  startTutorial: { skill: SkillId };
  buyCourse: { courseId: string };
  startCourseSession: { courseId: string };
  listBeat: { beatId: number };
  unlistBeat: { beatId: number };
  setDefaultPrice: { tier: LeaseTier; price: Cents };
  setBeatPrice: { beatId: number; tier: LeaseTier; price: Cents };
  resetBeatPrices: { beatId: number };
  promoteBeat: { beatId: number; days: number };
  upgradePlan: Record<string, never>;
  cancelPro: Record<string, never>;
  resumePro: Record<string, never>;
  /** `deal`: more cash, balanced or a bigger royalty (balanced if left out). */
  acceptOffer: { offerId: number; deal?: DealId };
  declineOffer: { offerId: number };
  counterOffer: { offerId: number; raise: number; deal?: DealId };
  joinSociety: Record<string, never>;
  seeSongs: Record<string, never>;
  /** A song is past its stream limit: sell the bigger license, or have it taken down. */
  sellLicense: { placementId: number };
  pullSong: { placementId: number };
  travel: { to: Destination; mode: TravelMode };
  buyShopItem: { shop: Shop; itemId: string };
  buyGear: { itemId: string };
  subscribeLoops: Record<string, never>;
  cancelLoops: Record<string, never>;
  resumeLoops: Record<string, never>;
  buyCredits: Record<string, never>;
  buyLoop: { loopId: string };
  postSnippet: { beatId: number };
  boostPost: { postId: number; tier: number };
  uploadVideo: { beatId: number; tag: string };
  followPerson: { personId: number; follow: boolean };
  setTutorial: { status: 'offered' | 'active' | 'off'; step: number; baseline: Record<string, number>; finished?: boolean };
  sendDm: { personId: number; topic: TopicId; tone: Tone };
  /** Answers their open question: a tone, or one of the practical choices. */
  answerDm: { personId: number; choice: string };
  readDm: { personId: number };
  sendGift: { personId: number };
  shoutOut: { personId: number };
  sayHi: Record<string, never>;
  cancelSession: { bookingId: number };
  startSession: { beatId: number; room: RoomId };
  playMoment: { optionId: string };
  settleSplit: { ask: 'accept' | 'more' | 'less' };
  joinDistro: Record<string, never>;
  /** `day` is one of the next Fridays, `promo` an index into DISTRO.promos. */
  scheduleRelease: { collabId: number; day: number; promo: number; featId: number | null };
  fileClaim: { placementId: number };
  callOut: { personId: number; tone: Tone };
  answerBeef: { move: ComebackId };
  takeSite: { site: SiteId; how: 'rent' | 'buy' | 'mortgage' };
  leaveSite: Record<string, never>;
  buyEquipment: { slot: EquipmentSlot };
  repairEquipment: { slot: EquipmentSlot };
  renameStudio: { name: string };
  setStudioRate: { rate: Cents };
  setStudioHours: { hours: HoursId };
  setSelfRun: { on: boolean };
  setAutoRate: { on: boolean };
  hire: { workerId: number };
  fire: { workerId: number };
  runBooking: { bookingId: number };
  makePack: { kind: PackKind; beatIds: number[]; title: string };
  setPackPrice: { packId: number; price: Cents };
  listPack: { packId: number; on: boolean };
  foundLabel: { name: string; money: Cents };
  renameLabel: { name: string };
  /** Your money into the label (positive) or out of it (negative). */
  moveLabelMoney: { amount: Cents };
  orderReport: { personId: number };
  inviteArtist: { personId: number; at: number };
  startMeeting: Record<string, never>;
  offerDeal: { kind: LabelDealId };
  pushDeal: { what: 'advance' | 'share' };
  signDeal: Record<string, never>;
  leaveMeeting: Record<string, never>;
  /** `split` is percent of the budget per channel, in steps of CAMPAIGN.step. */
  planLabelRelease: { songId: number; day: number; budget: Cents; split: CampaignSplit };
  scrapLabelSong: { songId: number };
  answerIssue: { contractId: number; answer: string };
  hireForLabel: { workerId: number };
  fireFromLabel: { workerId: number };
  debugLabel: Record<string, never>;

  // The group and its companies
  openGroup: { name: string; money: Cents };
  renameGroup: { name: string };
  /** Your money into the group (positive) or out of it (negative). */
  moveGroupMoney: { amount: Cents };
  closeOffice: Record<string, never>;
  startCompany: { company: CompanyId };
  hireDirector: { directorId: number };
  fireDirector: { directorId: number };
  setDirectorRule: { role: DirectorId; rule: RuleId };
  offerDistro: { applicationId: number; cut: number; advance: AdvanceId };
  declineDistro: { applicationId: number };
  dropClient: { clientId: number };
  upgradePipes: Record<string, never>;
  pitchBrief: { briefId: number; ref: WorkRef };
  askToManage: { personId: number; cut: number };
  dropManaged: { managedId: number };
  answerJob: { managedId: number; jobId: number; answer: 'yes' | 'no' | 'push' };
  orderMerch: { personId: number; item: MerchId; size: number; price: Cents };
  takeClub: { site: ClubId; how: 'rent' | 'buy' };
  leaveClub: Record<string, never>;
  renameClub: { name: string };
  buyRig: { slot: RigSlot };
  planShow: { day: number; acts: number[]; ticket: Cents; promo: Cents };
  planFestival: { day: number; acts: number[]; ticket: Cents; promo: Cents; stage: number };
  cancelShow: { showId: number };
  startNight: Record<string, never>;
  playNight: { optionId: string };
  endNight: Record<string, never>;
  debugEmpire: Record<string, never>;
  debugStudio: { site: SiteId };
  debugClients: Record<string, never>;
  debugSession: Record<string, never>;
  debugBeef: Record<string, never>;
  debugReleaseSong: { uncredited?: boolean };
  debugBlowUp: Record<string, never>;
  debugSpawnOffer: Record<string, never>;
  debugAddAudience: { followers: number; subscribers: number };
  debugGoTo: { area: string };
  debugAddBeats: { count: number };
  debugAddCash: { amount: Cents };
  debugSkipMinutes: { minutes: number };
  debugSetNeeds: { energy?: number; food?: number; mood?: number };
  debugBoostSkills: { amount: number };
}

export type SimCommandName = keyof SimCommands;
export type CommandResult = { ok: true } | { ok: false; error: string };
export type CommandHandler<K extends SimCommandName> = (payload: SimCommands[K]) => CommandResult;

export const ok: CommandResult = { ok: true };
export const fail = (error: string): CommandResult => ({ ok: false, error });
