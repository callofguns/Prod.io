import type { GenreId } from './music';

/**
 * The music industry around the player: the hand-written cast, labels, name
 * pools and career balance. Everyone and everything here is fictional.
 * See docs/GAME_DESIGN.md §7.
 */

export type Role = 'rapper' | 'singer' | 'producer';
export type Trait = 'humble' | 'flashy' | 'hothead' | 'joker' | 'workaholic' | 'mysterious';
export const TRAITS: Trait[] = ['humble', 'flashy', 'hothead', 'joker', 'workaholic', 'mysterious'];
export const TRAIT_NAMES: Record<Trait, string> = {
  humble: 'Humble', flashy: 'Flashy', hothead: 'Hothead', joker: 'Joker', workaholic: 'Workaholic', mysterious: 'Mysterious',
};

export type Stage = 'unknown' | 'rising' | 'buzzing' | 'signed' | 'star' | 'fading';
export const STAGE_NAMES: Record<Stage, string> = {
  unknown: 'Unknown', rising: 'Rising', buzzing: 'Buzzing', signed: 'Signed', star: 'Star', fading: 'Fading',
};

export interface Label {
  id: string;
  name: string;
  /** 0-1: how much fame it expects before signing someone, and how much it can push. */
  prestige: number;
  genres: GenreId[];
}

export const LABELS: Label[] = [
  { id: 'meridian', name: 'Meridian Records', prestige: 1, genres: ['pop', 'rnb', 'trap'] },
  { id: 'crownline', name: 'Crownline', prestige: 0.85, genres: ['trap', 'drill'] },
  { id: 'velour', name: 'Velour Music Group', prestige: 0.7, genres: ['rnb', 'pop'] },
  { id: 'concrete', name: 'Concrete Bloom', prestige: 0.45, genres: ['drill', 'trap'] },
  { id: 'lowtide', name: 'Low Tide', prestige: 0.3, genres: ['pop', 'rnb', 'drill'] },
];
export const labelById = (id: string | null) => LABELS.find((l) => l.id === id);

export interface Landmark {
  name: string;
  role: Role;
  genre: GenreId;
  trait: Trait;
  fame: number;
  talent: number;
  label: string | null;
  bio: string;
}

/** The fixed cast: always in the game, and they never retire. */
export const LANDMARKS: Landmark[] = [
  { name: 'Lil Vexx', role: 'rapper', genre: 'trap', trait: 'flashy', fame: 86, talent: 86, label: 'crownline', bio: 'Went from Eastside parking lots to arenas in three years. Never owns fewer than four cars.' },
  { name: 'Yung Saturn', role: 'rapper', genre: 'trap', trait: 'mysterious', fame: 72, talent: 78, label: 'meridian', bio: 'No interviews, no face reveals until his second album. Raps like he is calling from orbit.' },
  { name: 'Kodo Blue', role: 'rapper', genre: 'trap', trait: 'humble', fame: 54, talent: 74, label: null, bio: 'Still lives with his grandmother on Eastside. Independent by choice, and proud of it.' },
  { name: 'OT Marlo', role: 'rapper', genre: 'drill', trait: 'hothead', fame: 78, talent: 80, label: 'crownline', bio: 'The voice of Bayport drill. Has started more feuds than albums.' },
  { name: 'Shotta Cee', role: 'rapper', genre: 'drill', trait: 'joker', fame: 55, talent: 66, label: 'concrete', bio: 'Funniest person in drill. Half the punchlines you quote are his.' },
  { name: 'Amara Vale', role: 'singer', genre: 'rnb', trait: 'workaholic', fame: 83, talent: 90, label: 'velour', bio: 'Writes every day before sunrise. Producers say she finishes songs before the beat is done.' },
  { name: 'Dante Moon', role: 'singer', genre: 'rnb', trait: 'mysterious', fame: 60, talent: 80, label: null, bio: 'Turned down three label deals. Drops music at midnight without a word.' },
  { name: 'Coco Starling', role: 'singer', genre: 'pop', trait: 'flashy', fame: 89, talent: 84, label: 'meridian', bio: "Bayport's biggest pop export. Every single comes with a dance and a headline." },
  { name: 'The Hartleys', role: 'singer', genre: 'pop', trait: 'joker', fame: 52, talent: 68, label: 'lowtide', bio: 'Three siblings, one microphone, endless arguments about harmonies.' },
  { name: 'Vanta Keys', role: 'producer', genre: 'trap', trait: 'flashy', fame: 74, talent: 85, label: null, bio: 'The tag you hear on half the chart. Charges more than your rent for a voice note.' },
  { name: '808 Ines', role: 'producer', genre: 'drill', trait: 'hothead', fame: 61, talent: 81, label: null, bio: 'Built the sliding 808 sound everyone copies, and she will tell you so.' },
  { name: 'Saint Cassette', role: 'producer', genre: 'rnb', trait: 'mysterious', fame: 57, talent: 83, label: null, bio: 'Records everything to tape. Nobody is sure where the studio is.' },
  { name: 'Tobi Overtime', role: 'producer', genre: 'pop', trait: 'workaholic', fame: 48, talent: 72, label: null, bio: 'Uploads a beat a day and has not missed one in four years.' },
  { name: 'Rui Midnight', role: 'producer', genre: 'trap', trait: 'joker', fame: 24, talent: 70, label: null, bio: 'Started selling beats the same month as you. Already calls you his rival.' },
  { name: 'Mo Lavelle', role: 'producer', genre: 'rnb', trait: 'humble', fame: 44, talent: 79, label: null, bio: 'Twenty years of Eastside records. Teaches anyone who asks, including you.' },
];

export const INDUSTRY = {
  /** Generated people on top of the fixed cast. */
  artists: 86,
  producers: 19,
  genreShare: { trap: 0.32, drill: 0.22, rnb: 0.24, pop: 0.22 } as Record<GenreId, number>,

  /** Monthly listeners on Streamly for a fame of 0-100: 100 up to 100 million. */
  listeners: (fame: number) => Math.round(Math.pow(10, 2 + 0.06 * fame)),
  /** A song's best day, as a share of that many listeners. */
  peakShare: 0.05,

  song: {
    /** Songs drop on Fridays. Days between releases by personality. */
    gap: { humble: [21, 49], flashy: [21, 42], hothead: [18, 42], joker: [21, 49], workaholic: [10, 28], mysterious: [42, 84] } as Record<Trait, [number, number]>,
    featChance: 0.22,
    luck: 5,
    viralChance: 0.03,
    viralBoost: [14, 26] as [number, number],
    /** Points of fame a label's marketing is worth at full prestige. */
    labelPush: 5,
    beefPush: 3,
    trendPush: 10,
    /** Forget songs after this many days (unless they're still charting). */
    keepDays: 100,
  },

  career: {
    /** How fast fame follows results each week. */
    follow: 0.07,
    /** Weekly fame lost once an artist hasn't released for two months. */
    idle: 0.5,
    /** Weeks until talent fully shows, and how long a career stays strong. */
    riseWeeks: 60,
    primeWeeks: [130, 420] as [number, number],
    signAt: 38,
    signChance: 0.05,
    contractWeeks: [52, 110] as [number, number],
    beefChance: 0.16,
    beefWeeks: [2, 6] as [number, number],
    /** Independent artists below this fame may quit once past their prime. */
    quitBelow: 22,
    quitChance: 0.05,
  },

  chartSize: 50,
  historyWeeks: 12,
  chirpLimit: 160,
  /** Average number of everyday posts an hour between 8:00 and midnight. */
  chirpsPerHour: 0.6,
  /** How much the Top 50 pulls genre trends each week. */
  chartTrendPull: 0.06,

  /** Leases a rival producer sells on BeatHub in a week. */
  rivalSales: (fame: number) => Math.pow(10, fame / 45) * 0.8,
  /** Demand multiplier range for how crowded a genre is with rival producers. */
  crowding: { min: 0.9, max: 1.1, slope: 0.12 },
} as const;

/** Career stage from the numbers (checked in this order). */
export function stageOf(p: { fame: number; peakFame: number; label: string | null }): Stage {
  if (p.fame >= 75) return 'star';
  if (p.peakFame >= 50 && p.peakFame - p.fame >= 14) return 'fading';
  if (p.label) return 'signed';
  if (p.fame >= 42) return 'buzzing';
  if (p.fame >= 25) return 'rising';
  return 'unknown';
}

// ---------- Names ----------

export const RAPPER_PREFIXES = ['Lil', 'Yung', 'Big', 'Baby', 'Lord', 'King', 'OT', 'Rich', '', '', '', ''];
export const RAPPER_NAMES = [
  'Kairo', 'Juno', 'Rellz', 'Tavi', 'Nexo', 'Mookie', 'Zaylo', 'Corvo', 'Dex', 'Bando', 'Saint', 'Ghosty', 'Vito', 'Keyz', 'Rocco', 'Shiloh', 'Tre Vibe',
  'Nova', 'Brisco', 'Dreamz', 'Kace', 'Lucci Lane', 'Omari', 'Pharo', 'Zeke', 'Mazi', 'Quan Rell', 'Deuce', 'Santi', 'Jaylo', 'Koda', 'Bo Ransom', 'Truth', 'Iggy Don', 'Ray Riot', 'Midas',
  'Cairo Jones', 'Dutch', 'Havoc Lee', 'Lonzo', 'Remo', 'Stacks Avery', 'Tyso', 'Velo', 'Wolfe', 'Yaro', 'Benji Cole', 'Casino Rey', 'Drako', 'Echo Ty', 'Fonzo', 'Gio',
  'Huxley', 'Jett', 'Krueger', 'Lazo', 'Menace Lou', 'Nino', 'Pablo Reese', 'Rakeem', 'Sosa Bleu', 'Trell', 'Uno', 'Vance', 'Zion Ace', 'Cutty',
];
export const SINGER_FIRST = [
  'Jade', 'Nia', 'Selene', 'Tasha', 'Mila', 'Aria', 'Kenzo', 'Luca', 'Imani', 'Rae', 'Solange', 'Noor', 'Theo', 'Ivy', 'Malik', 'Paloma', 'Remy', 'Yara',
  'Elio', 'Farrah', 'June', 'Cassius', 'Wren', 'Zola',
];
export const SINGER_LAST = [
  'Rivers', 'Belle', 'Monroe', 'Sky', 'Hart', 'Lane', 'Cruz', 'West', 'Day', 'Okafor', 'Winters', 'Blaise', 'Santos', 'Quinn', 'Marsh', 'Adeyemi', 'Frost', 'Delgado',
];
export const PRODUCER_FIRST = ['Cobalt', 'Nite', 'Mango', 'Pixel', 'Kilo', 'Echo', 'Velvet', 'Turbo', 'Lotus', 'Static', 'Copper', 'Ghost', 'Neon', 'Papa'];
export const PRODUCER_LAST = ['Loops', 'Onthetrack', 'Keys', 'Drums', 'Beats', 'Tapes', 'Waves', 'Audio', 'Sounds', 'Kits'];

const TITLE_WORDS: Record<GenreId, { a: string[]; b: string[] }> = {
  trap: { a: ['Icy', 'Late', 'Foreign', 'Double', 'Cold', 'Fast', 'Silent', 'Gold', 'No'], b: ['Whip', 'Nights', 'Sleep', 'Racks', 'Stairs', 'Signal', 'Friends', 'Motion', 'Ceiling'] },
  drill: { a: ['Block', 'Grey', 'Night', 'Heavy', 'Tinted', 'Back', 'Southside', 'Broken', 'First'], b: ['Talk', 'Smoke', 'Shift', 'Glass', 'Steps', 'Weather', 'Bus', 'Alarm', 'Corner'] },
  rnb: { a: ['Slow', 'Velvet', 'Midnight', 'Honey', 'Borrowed', 'Quiet', 'Summer', 'Almost', 'Your'], b: ['Hours', 'Letters', 'Rain', 'Hands', 'Love', 'Perfume', 'Voicemail', 'Season', 'Window'] },
  pop: { a: ['Neon', 'Paper', 'Electric', 'Perfect', 'Sugar', 'Runaway', 'Golden', 'Polaroid', 'Hey'], b: ['Hearts', 'Planes', 'Weekend', 'Stranger', 'Skies', 'Rush', 'Summer', 'Stars', 'Parade'] },
};
const TITLE_SINGLES = [
  'Overdue', 'Passenger', 'Mirage', 'Bayport', 'Afterparty', 'Ghosted', 'Receipts', 'Wavelength', 'Gravity', 'Patience', 'Sirens', 'Blueprint',
  'Tokyo Drip', 'Eleven', 'Fumes', 'Halo', 'Reruns', 'Penthouse', 'Hometown', 'Static', 'Loose Change', 'Backseat', 'Daydream', 'Exit Sign',
];

/** A song title for a genre. `roll` returns floats in [0, 1). */
export function songTitle(genre: GenreId, roll: () => number): string {
  const any = <T>(list: readonly T[]) => list[Math.floor(roll() * list.length)]!;
  if (roll() < 0.3) return any(TITLE_SINGLES);
  const w = TITLE_WORDS[genre];
  const title = `${any(w.a)} ${any(w.b)}`;
  const r = roll();
  if (r < 0.07) return `${title}, Pt. 2`;
  if (r < 0.12) return genre === 'trap' || genre === 'drill' ? `${title} Freestyle` : `${title} (Acoustic)`;
  return title;
}

// ---------- Chirp ----------

/** Accounts that aren't people. Negative ids keep them apart from artists. */
export const OUTLETS = {
  news: { id: -1, name: 'Bayport Beat', handle: 'bayportbeat' },
  charts: { id: -2, name: 'Streamly Charts', handle: 'streamlycharts' },
} as const;

type Lines = Partial<Record<Trait, string[]>> & { any: string[] };

/**
 * What people post. Placeholders: {song}, {other}, {label}, {genre}, {rank},
 * {me} (the poster) and {you} (the player's alias).
 */
export const CHIRPS: Record<
  'release' | 'releaseYours' | 'numberOne' | 'viral' | 'signed' | 'diss' | 'dissReply' | 'peace' | 'life' | 'producerLife' | 'boughtBeat'
  | 'dissYou' | 'answerYou' | 'peaceYou' | 'creditYou' | 'withYou', Lines
> = {
  release: {
    any: ['"{song}" out now. Run it up.', 'New one: "{song}". Go listen.', '"{song}" is yours now.'],
    humble: ['"{song}" is out. Thank you for even pressing play.', 'Been scared to drop this one. "{song}" is out now.'],
    flashy: ['"{song}" out now. You are welcome.', 'They asked for a hit so I made "{song}".'],
    hothead: ['"{song}" OUT NOW. Do not text me about it.', 'Everybody who doubted me can stream "{song}".'],
    joker: ['"{song}" out now. My mom gave it a 7.', 'Wrote "{song}" in the shower. Out now.'],
    workaholic: ['"{song}" out now. Next one is already mixed.', 'Another Friday, another one. "{song}".'],
    mysterious: ['"{song}".', '12:00. "{song}".'],
  },
  releaseYours: {
    any: ['"{song}" out now. Produced by {you}.', 'New one: "{song}". {you} on the beat.', '{you} made this beat and I could not leave it alone. "{song}" is out.'],
    flashy: ['"{song}" out now. {you} on the beat, me on everything else.'],
    hothead: ['"{song}" OUT NOW. Produced by {you}. Turn it up or move.'],
    joker: ['Bought a beat from {you} instead of lunch. "{song}" out now.'],
    workaholic: ['{you} sent the beat, I sent it back finished. "{song}" out now.'],
    mysterious: ['"{song}". {you}.'],
    humble: ['"{song}" is out. Thank you {you} for the beat.'],
  },
  numberOne: {
    any: ['NUMBER ONE. "{song}" did that.', '"{song}" is the number one song in the country. Wow.'],
    humble: ['Number one. I am crying in a car park. Thank you.'],
    flashy: ['Number one again. Somebody frame it.', 'It is lonely up here. "{song}" #1.'],
    hothead: ['Number one. Say something now.'],
    joker: ['Number one. My ex just liked a photo from 2019.'],
    workaholic: ['Number one. Back to the studio.'],
    mysterious: ['1.'],
  },
  viral: {
    any: ['Why is everybody using "{song}" in their videos?? Keep going.', 'My phone has not stopped since "{song}" took off.'],
    joker: ['Three people recognised me at the laundromat. "{song}" is out of control.'],
    humble: ['I made "{song}" in my bedroom. I do not understand what is happening.'],
  },
  signed: {
    any: ['Officially {label}. We are just getting started.', 'Signed. {label} family.'],
    flashy: ['{label} finally wrote the right number.'],
    joker: ['I read the whole contract. (I did not.) Hello {label}.'],
    humble: ['Signed to {label} today. Called my mom first.'],
  },
  diss: {
    any: ['{other} is not who they say they are.', 'Funny how {other} got quiet when I walked in.', '{other} needs to pay the people who wrote those songs.'],
    hothead: ['{other} better not come to Midtown this weekend.', 'I will say it since nobody else will: {other} is trash.'],
    joker: ['{other} raps like a voicemail.', 'I have seen better live shows at Kwik Mart than {other}.'],
    flashy: ['{other} could not afford my jacket.'],
  },
  dissReply: {
    any: ['{other} is chirping because the album flopped.', 'Imagine {other} having my name in their mouth and no songs in the chart.', 'Not going back and forth with {other}. See you on the chart.'],
    hothead: ['{other} typed that from a very safe place.'],
    joker: ['{other} is mad because I unfollowed them. I never followed them.'],
    humble: ['I wish {other} the best, honestly.'],
  },
  peace: {
    any: ['Spoke to {other}. We are good.', 'Me and {other} talked. Life is too short.'],
    joker: ['{other} and I had tacos. Beef over. Literally.'],
  },
  life: {
    any: [
      'Studio till sunrise again.', 'Who is still awake?', '{genre} is in a good place right now.', 'Some of you never made something out of nothing and it shows.',
      'Bridge or no bridge? Be honest.', 'Need a producer who answers messages.', 'Deleted the whole album. Starting over.', 'Bayport sounds different at night.',
      'What song got you through this year?', 'Hook first or verse first?', 'The bus from Eastside has better acoustics than my booth.', 'Voice is gone. Worth it.',
      'Listening to old demos. Who let me do that?', 'Midtown is loud today.', 'I miss when nobody was watching.', 'Send beats. Real ones.',
    ],
    humble: ['Grateful for every single one of you.', 'Rode the bus today. Wrote two verses.', 'Shout out to whoever let me skip the line at Grindhouse.', 'My first show had nine people. I think about those nine people a lot.', 'Paid off my mom\'s car today.', 'Still nervous every time I press upload.'],
    flashy: ['New car smell.', 'Bought the building I used to get kicked out of.', 'I do not check prices.', 'Courtside. Did not watch the game.', 'My watch has a watch.', 'Private flight, public problems.'],
    hothead: ['Half this industry is fake and I have screenshots.', 'Stop asking me for features if you have no budget.', 'Unfollowing everyone who did not repost.', 'I remember who did not reply in January.', 'Fake love is loud. Real love is a bank transfer.', 'Do not play me your song unless you want the truth.'],
    joker: ['Ordered DashBite to the studio. It went to the wrong studio. They ate it.', 'My bio says artist. My bank says otherwise.', 'Autotune is just a filter for your throat.', 'Therapist said write it down so I made an album.', 'Studio rule: whoever burps on the take keeps it.', 'My dog hates the new single. Good. He has bad taste.'],
    workaholic: ['Four songs today. Two are good.', 'Sleep is a demo. The studio is the album.', 'Recorded 40 takes. Used the first one.', 'Day off. Wrote three hooks.', 'If you are reading this, go finish the song.', 'Album is done. Album two is half done.'],
    mysterious: ['Soon.', '...', 'The next one is different.', 'Look up tonight.', 'It was never about the song.', 'Check the date.', '🌒'],
  },
  producerLife: {
    any: ['New pack up on BeatHub.', 'Drums first. Always.', 'If the 808 does not shake the mirror it is not done.', 'Stop using the same three loops, I am begging you.', 'The snare is louder than you think. Turn it down.', 'Sent 40 beats, got one thumbs up.', 'Your mix is fine. Go outside.', 'Swing is a personality.', 'Bounce it, sleep on it, listen in the car.', 'Half of producing is naming files.'],
    flashy: ['My tag is worth more than your song.', 'Beat price went up again. Inflation.', 'I hear my drums in every car in Midtown.'],
    hothead: ['Somebody copied my drums bar for bar. I hear you.', 'Pay your producers.', 'If I hear my snare on your record we are talking to lawyers.'],
    joker: ['Made a beat with my microwave. It sold.', 'Named the project final_final_REAL_v7. It was not final.', 'My neighbour asked who the drummer is. It is Tuesday, Linda.'],
    workaholic: ['Beat a day, day 1,462.', 'Uploaded at 6 AM. Who else is up?'],
    humble: ['Somebody drove two hours to say my beat got them through a year. That is the job.'],
    mysterious: ['Tape is rolling.'],
  },
  boughtBeat: {
    any: ['Just picked up a crazy beat from {you}. Writing now.', '{you} on the beat. Remember I told you first.', 'Found this producer {you} on BeatHub. Go look.'],
    joker: ['Spent my grocery money on a {you} beat. Worth it. Hungry though.'],
    flashy: ['{you} made one that is almost good enough for me. Bought it.'],
    mysterious: ['{you}.'],
  },
  dissYou: {
    any: ['Stay away from {you}. That is all I will say.', 'Producers like {you} are why artists have trust issues.', 'Whoever told {you} those drums were good is not their friend.'],
    hothead: ['{you} is trash and I have the messages to prove it.', 'Somebody tell {you} to keep my name out of the group chat.'],
    joker: ['{you} makes beats like someone falling down stairs with a tambourine.', 'Asked my dog about {you}. He left the room.'],
    flashy: ['{you} needed me. I have never needed {you}.'],
    mysterious: ['{you} knows what they did.'],
  },
  answerYou: {
    any: ['{you} is still talking? With that catalog?', 'I have songs older than the career of {you}.', 'Reading {you} on here is funnier than anything I follow.'],
    hothead: ['Say that to my face, {you}.', '{you} got real brave behind that laptop.'],
    joker: ['{you} types like the space bar costs money.', 'I showed my grandma what {you} wrote. She wants to fight.'],
    flashy: ['{you} is using my name for followers. It is working, by the way.'],
    humble: ['Not my style to argue on here, {you}, but that was low.'],
    mysterious: ['Noise.'],
  },
  peaceYou: {
    any: ['Talked to {you}. It is handled.', 'Me and {you} are good. Stop asking.'],
    joker: ['Me and {you} hugged it out. It lasted too long.'],
  },
  creditYou: {
    any: ['For the record, {you} made the beat on "{song}". Should have said so sooner.', '{you} produced "{song}". Credit where it is due.'],
    flashy: ['Fine. {you} made the beat on "{song}". Happy?'],
    joker: ['"{song}" was produced by {you} and not, as I claimed, by the moon.'],
  },
  withYou: {
    any: ['In the studio with {you}. Do not call me.', '{you} and I just made something.', 'Session with {you} today. You will hear about it.'],
    joker: ['Studio with {you}. We have one working chair.'],
    mysterious: ['{you}. Tonight.'],
    flashy: ['{you} got to work with me today. Lucky.'],
  },
};

/** Headlines from the news account. */
export const NEWS = {
  numberOne: ['{artist} takes the number one spot with "{song}".', '"{song}" by {artist} is the new number one.'],
  debut: ['New name to watch: {artist}, {genre} out of Bayport.', 'Who is {artist}? The {genre} newcomer everyone is asking about.'],
  star: ['It is official: {artist} is a star. {listeners} monthly listeners and climbing.'],
  signed: ['{label} signs {artist}.', '{artist} joins {label} in a multi-year deal.'],
  dropped: ['{label} and {artist} part ways.', '{artist} is independent again after leaving {label}.'],
  fading: ['What happened to {artist}? The numbers keep sliding.'],
  retired: ['{artist} says goodbye to music.', '{artist} is stepping away from the industry.'],
  beef: ['{artist} and {other} are going at it on Chirp. Here is what we know.'],
  viral: ['"{song}" by {artist} is suddenly everywhere.'],
  youBeef: ['{artist} and producer {other} are going at it on Chirp.', 'Things are getting loud between {artist} and {other}.'],
  youWon: ['The internet has decided: {other} won that one against {artist}.', 'Tough week for {artist}. {other} walks away with this round.'],
  youLost: ['{other} picked a fight with {artist} and it did not go well.', '{artist} ends it. {other} might want to log off for a few days.'],
  trend: ['{genre} is having a moment. Expect to hear a lot more of it.', 'Labels are looking for {genre} right now.'],
} as const;
