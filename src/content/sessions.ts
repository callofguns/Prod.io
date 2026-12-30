import { dollars, type Cents } from '../sim/core/money';
import type { SkillId } from './skills';
import type { Tone } from './relations';
import type { Trait } from './industry';

/**
 * Studio sessions: where they happen, the moments you handle, how good the
 * song gets, and how you split it. See docs/GAME_DESIGN.md §7.2 and §8.
 */

export type Place = 'home' | 'studio' | 'own';
export type RoomId = 'home' | 'roomB' | 'roomA' | 'own';

export const ROOMS: Record<RoomId, { name: string; detail: string; hourly: Cents; quality: number }> = {
  home: { name: 'Your apartment', detail: 'Free, and it sounds like it', hourly: 0, quality: -2 },
  roomB: { name: 'Room B', detail: 'Small, clean, good microphone', hourly: dollars(35), quality: 2 },
  roomA: { name: 'Room A', detail: 'The big desk and the vintage microphone', hourly: dollars(75), quality: 6 },
  /** Your own studio: plus up to SOUND.sessionBonus for how it sounds. */
  own: { name: 'Your studio', detail: 'Free, and nobody rushes you', hourly: 0, quality: 0 },
};

export const SESSION = {
  /** Artists above this fame won't come to an apartment on Eastside. */
  homeMaxFame: 38,
  /** They come to your own studio up to this fame, plus this much for each point of sound. */
  ownFame: { base: 34, perSound: 0.7 },
  hours: 3,
  /** You can start this many minutes early, and this late before it counts as not showing up. */
  early: 30,
  late: 60,
  remindBefore: 120,
  /** Start times offered: day offset and hour. */
  slots: [[0, 19], [1, 15], [1, 19], [2, 16], [3, 18]] as const,
  /** Tonight is only offered this many minutes ahead. */
  notice: 120,
  maxBooked: 3,
  /** Days before the same person wants another session. */
  againDays: 9,
  minEnergy: 20,
  minBond: 35,
  /** Chance they don't show up, at no friendship at all. */
  flake: { humble: 0.02, workaholic: 0.01, joker: 0.12, hothead: 0.14, flashy: 0.18, mysterious: 0.2 } as Record<Trait, number>,
  /** Song quality: what the artist, the beat and the day itself are worth. */
  quality: { talent: 0.42, beat: 0.34, base: 8, vocal: 0.07, offGenre: -6, perPoint: 3.4, min: -12, max: 14, luck: 3 },
  /** What a moment is worth: how the way you say it lands, and whether you have the skill for it. */
  taste: 1.1,
  skillSpan: 22,
  luck: 1.2,
  xp: { vocalEngineering: 3, used: 1.4 },
} as const;

/** Watching an engineer at Midtown Sound: how you get better at recording people. */
export const SIT_IN = { price: dollars(30), minutes: 90, xp: 1.8 } as const;

/** How the song is split. Shares are of everything it earns. */
export const SPLIT = {
  /** Independent artists: your share by their fame. Half with an unknown, 30% around fame 40, a few points with a star. */
  share: (fame: number) => (fame < 45 ? Math.round(Math.min(50, 60 - fame * 0.7) / 5) / 20 : Math.max(0.03, Math.round(28 * Math.pow(10, (45 - fame) / 22)) / 100)),
  /** Signed artists: the label pays you once and gives you two points of the song (stars: one). */
  signedShare: (fame: number) => (fame < 65 ? 0.02 : 0.01),
  advance: (fame: number): Cents => Math.round((dollars(180) * Math.pow(10, Math.max(0, fame - 40) / 36)) / 2500) * 2500,
  /** Asking for more, or giving some away. */
  step: (share: number) => (share >= 0.2 ? 0.05 : share > 0.07 ? 0.02 : share > 0.01 ? 0.01 : 0.005),
  advanceStep: 0.4,
  more: { base: 0.45, business: 1 / 220, bond: 1 / 130, fame: 1 / 260, badBond: -6 },
  less: { bond: 7 },
  /** A label puts the song out by itself after this many days (on a Friday). */
  labelDays: [10, 30] as [number, number],
} as const;

/** Releasing through BeeMI's distribution. */
export const DISTRO = {
  yearly: dollars(24.99),
  days: 365,
  /** Fridays you can pick from. */
  weeks: 5,
  /** Songs need two days to reach every platform; a week's notice gets them pitched to playlists. */
  minDays: 2,
  pitchDays: 7,
  /** What each thing is worth in points of fame on release. */
  pitch: 1.5,
  promos: [
    { price: 0, push: 0, name: 'No promo' },
    { price: dollars(60), push: 2, name: 'Playlist push' },
    { price: dollars(180), push: 4, name: 'Small campaign' },
    { price: dollars(500), push: 6.5, name: 'Full campaign' },
  ],
  audience: (audience: number, marketing: number) => 1.4 * Math.log10(1 + audience / 500) + marketing / 45,
  /** A friend on the song: what they take, off the top. */
  featShare: 0.15,
  /** They ask what's going on after this many days, and put it out themselves after more. */
  impatientDays: 30,
  leakDays: 60,
} as const;

// ---------- Moments ----------

export interface MomentOption {
  id: string;
  text: string;
  tone: Tone;
  /** The skill it takes, if any. */
  skill?: SkillId;
  good: string;
  bad: string;
}
export interface Moment {
  id: string;
  /** What happens. {artist} is who you're working with. */
  text: string;
  /** Only with these personalities. */
  traits?: Trait[];
  /** Only at Midtown Sound. */
  studio?: boolean;
  options: MomentOption[];
}

/** One from each stage, in this order. Sessions at home skip the last one. */
export const STAGES: { name: string; moments: Moment[] }[] = [
  {
    name: 'Getting started',
    moments: [
      {
        id: 'late', traits: ['flashy', 'mysterious', 'joker', 'hothead'],
        text: '{artist} walks in half an hour late with two friends and a pizza.',
        options: [
          { id: 'laugh', tone: 'funny', text: 'Take a slice and joke about it', good: 'The whole room is laughing. Good start.', bad: 'The joke lands on the floor. So does the pizza.' },
          { id: 'work', tone: 'direct', text: 'Hit play on the beat and get going', good: 'Heads start nodding. Nobody mentions the time.', bad: '"Can I sit down first?" The mood drops.' },
          { id: 'big', tone: 'hype', text: 'Treat it like an arrival', good: '{artist} takes a bow. They are ready to show off.', bad: '{artist} looks at you like you are selling something.' },
        ],
      },
      {
        id: 'nervous', traits: ['humble', 'workaholic', 'mysterious'],
        text: '{artist} sits down, looks at the microphone and goes quiet.',
        options: [
          { id: 'talk', tone: 'real', text: 'Tell them about your own bad days', good: 'They open up, and there is a verse in what they say.', bad: 'Now you are both quiet.' },
          { id: 'plan', tone: 'direct', text: 'Go through the plan for the day', good: 'A plan helps. Shoulders come down.', bad: 'It starts to feel like an exam.' },
          { id: 'loop', tone: 'chill', text: 'Loop the beat, dim the lights and wait', good: 'After four minutes they start humming. There it is.', bad: 'After ten minutes someone checks their phone.' },
        ],
      },
      {
        id: 'nothing',
        text: '{artist} has not written anything yet. "I thought we would just see what happens."',
        options: [
          { id: 'ask', tone: 'real', text: 'Ask what has been on their mind lately', good: 'Ten minutes later the page is full.', bad: '"Nothing much." The page stays empty.' },
          { id: 'melody', tone: 'chill', skill: 'melody', text: 'Play chords until something sticks', good: 'The third idea makes both of you look up.', bad: 'Every idea sounds like the last one.' },
          { id: 'dare', tone: 'funny', text: 'Dare them to rhyme everything on your desk', good: 'It starts as a joke and turns into the hook.', bad: 'Nothing rhymes with "audio interface".' },
          { id: 'clock', tone: 'direct', text: 'Set a timer: hook in fifteen minutes', good: 'Pressure works. The hook is done in twelve.', bad: 'The timer goes off over an empty page.' },
        ],
      },
    ],
  },
  {
    name: 'Recording',
    moments: [
      {
        id: 'flat',
        text: 'The verse is in, but the hook sounds flat.',
        options: [
          { id: 'punch', tone: 'direct', skill: 'vocalEngineering', text: 'Record it again line by line', good: 'Line by line it comes together. That is the take.', bad: 'You can hear every edit.' },
          { id: 'feel', tone: 'real', text: 'Ask who they are singing it to', good: 'The next take gives you goosebumps.', bad: '"To the microphone?"' },
          { id: 'tune', tone: 'chill', skill: 'mixing', text: 'Leave it and fix it in the mix', good: 'A little tuning, a little space, and it floats.', bad: 'Now it is flat and it has an echo.' },
        ],
      },
      {
        id: 'takes',
        text: 'Take 23. {artist} says it can still be better. You are not so sure.',
        options: [
          { id: 'enough', tone: 'direct', text: 'Say take four was the one', good: 'They listen back and grin. Take four it is.', bad: '"You are not even listening, are you?"' },
          { id: 'comp', tone: 'chill', skill: 'vocalEngineering', text: 'Quietly build one take from the best parts', good: 'You play it back. "Wait, I did that?"', bad: 'The joins do not line up, and it shows.' },
          { id: 'praise', tone: 'hype', text: 'Tell them they are unreal and to go again', good: 'Take 24 blows the windows out.', bad: 'By take 31 the voice is gone.' },
        ],
      },
      {
        id: 'noise',
        text: 'Something keeps buzzing in the headphones, and {artist} is losing patience.',
        options: [
          { id: 'fix', tone: 'direct', skill: 'vocalEngineering', text: 'Find the bad cable', good: 'Two minutes, one cable, silence. Respect.', bad: 'Twenty minutes later the buzz has a friend.' },
          { id: 'use', tone: 'funny', skill: 'soundDesign', text: 'Record the buzz and put it in the beat', good: 'It is the best sound in the song now.', bad: 'The song now has a buzz in it.' },
          { id: 'break', tone: 'real', text: 'Call a break and apologize', good: 'Fresh air helps. They come back smiling.', bad: 'The break takes an hour.' },
        ],
      },
    ],
  },
  {
    name: 'Shaping the song',
    moments: [
      {
        id: 'change',
        text: '"The beat is good, but can we lose the drums in the second verse?"',
        options: [
          { id: 'try', tone: 'chill', skill: 'drums', text: 'Mute them and see how it feels', good: 'The verse opens up, and the drums hit twice as hard after it.', bad: 'Without the drums it falls apart.' },
          { id: 'defend', tone: 'direct', text: 'Say no and explain why', good: 'They think about it. "Alright, you know your beat."', bad: '"It is my song too."' },
          { id: 'idea', tone: 'hype', text: 'Call it genius and build on it', good: 'You go back and forth until it is something new.', bad: 'Three ideas later nobody knows where the verse is.' },
        ],
      },
      {
        id: 'bridge',
        text: 'The song is two minutes long and it needs one more thing.',
        options: [
          { id: 'bridge', tone: 'real', skill: 'melody', text: 'Write a bridge together', good: 'The bridge is now everybody\'s favorite part.', bad: 'It sounds like a different song.' },
          { id: 'switch', tone: 'hype', skill: 'soundDesign', text: 'Switch the whole beat up at the end', good: 'The switch makes {artist} jump off the couch.', bad: 'It sounds like someone sat on the keyboard.' },
          { id: 'leave', tone: 'chill', text: 'Leave it short', good: 'Two minutes, no wasted seconds. People will play it twice.', bad: '"That is it?" It feels unfinished.' },
        ],
      },
      {
        id: 'line',
        text: '{artist} loves a line that makes no sense at all.',
        options: [
          { id: 'honest', tone: 'direct', text: 'Say it does not work', good: 'They try three others. The last one is a quote.', bad: 'They keep it, and now they also keep a grudge.' },
          { id: 'laugh', tone: 'funny', text: 'Repeat it back very seriously', good: 'You both crack up, and it gets rewritten.', bad: '"What is funny?"' },
          { id: 'story', tone: 'real', text: 'Ask what they meant by it', good: 'The explanation is better than the line. You record that.', bad: 'The explanation makes even less sense.' },
        ],
      },
    ],
  },
  {
    name: 'Finishing up',
    moments: [
      {
        id: 'mix', studio: true,
        text: 'An hour left. The big speakers are free, and {artist} wants to hear it loud.',
        options: [
          { id: 'mix', tone: 'direct', skill: 'mixing', text: 'Do a proper mix first', good: 'When it finally plays, nobody speaks until the end.', bad: 'You run out of time with half a mix.' },
          { id: 'loud', tone: 'hype', skill: 'mastering', text: 'Turn it all the way up right now', good: 'The room shakes. People from Room A come over to ask who it is.', bad: 'Loud makes it easy to hear everything wrong with it.' },
          { id: 'eyes', tone: 'chill', text: 'Play it once, quietly, lights off', good: 'It holds up in the dark. That is how you know.', bad: 'It sounds small in here.' },
        ],
      },
      {
        id: 'visitor', studio: true,
        text: 'Someone from a label sticks their head in. "Who made this?"',
        options: [
          { id: 'share', tone: 'real', text: 'Say you made it together', good: '{artist} gives you a nod you will remember.', bad: 'The visitor writes down only one name. Not yours.' },
          { id: 'sell', tone: 'hype', skill: 'business', text: 'Make them listen from the start', good: 'They stay for the whole song and leave a card.', bad: 'They leave during the hook.' },
          { id: 'plant', tone: 'funny', text: 'Point at the plant in the corner', good: '{artist} thanks the plant. The visitor is still laughing in the hallway.', bad: 'The visitor nods slowly and writes down "plant".' },
          { id: 'door', tone: 'direct', text: 'Close the door. You are working', good: '{artist} laughs. "Finally." You finish strong.', bad: 'The mood turns a bit tense after that.' },
        ],
      },
    ],
  },
];
