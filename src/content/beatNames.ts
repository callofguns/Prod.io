import type { BeatSettings, GenreId } from './music';

/** Random names for beats, in the style of real type-beat titles. They fit the beat's genre and tempo. */
const WORDS: Record<GenreId, { first: string[]; second: string[]; alone: string[] }> = {
  trap: {
    first: ['Icy', 'Gold', 'Midnight', 'Foreign', 'Diamond', 'Cold', 'Crooked', 'Empty', 'Chrome', 'Velvet', 'Lucky', 'Purple', 'Marble', 'Quiet', 'Tinted', 'Second'],
    second: ['Garage', 'Racks', 'Elevator', 'Summer', 'Dash', 'Motel', 'Rolex', 'Halo', 'Ceiling', 'Freeway', 'Vault', 'Mansion', 'Winter', 'Signal', 'Tax', 'Parade'],
    alone: ['Overtime', 'Margiela', 'Voltage', 'Codeword', 'Hourglass', 'Bankroll', 'Saturn', 'Jetlag', 'Payday', 'Blackout', 'Goldfish', 'Nightcap'],
  },
  drill: {
    first: ['Block', 'Concrete', 'Broken', 'Grey', 'Late', 'Steel', 'Hollow', 'Wet', 'Dead', 'Last', 'Stolen', 'Heavy', 'Cracked', 'Silent', 'Northern', 'Night'],
    second: ['Pavement', 'Stairwell', 'Sirens', 'Bus', 'Alley', 'Fog', 'Rooftop', 'Corner', 'Shutters', 'Lamps', 'Tower', 'Weather', 'Tunnel', 'Witness', 'Chapel', 'Exit'],
    alone: ['Curfew', 'Balaclava', 'Tripwire', 'Backstreet', 'Alibi', 'Frostbite', 'Getaway', 'Undertow', 'Lookout', 'Warpath', 'Ashes', 'Shiver'],
  },
  rnb: {
    first: ['Slow', 'Honey', 'Silk', 'Candle', 'Borrowed', 'Warm', 'Lilac', 'Unsent', 'Soft', 'Sunday', 'Amber', 'Late', 'Rose', 'Faded', 'Almost', 'Hotel'],
    second: ['Letters', 'Robe', 'Morning', 'Perfume', 'Balcony', 'Rain', 'Whisper', 'Pillow', 'Season', 'Wine', 'Mirror', 'Window', 'Reply', 'Goodbye', 'Slippers', 'Smoke'],
    alone: ['Afterglow', 'Voicemail', 'Lavender', 'Slowburn', 'Goosebumps', 'Moonlit', 'Undressed', 'Lullaby', 'Cinnamon', 'Homesick', 'Stay', 'Linger'],
  },
  pop: {
    first: ['Neon', 'Sugar', 'Electric', 'Paper', 'Cherry', 'Disco', 'Runaway', 'Plastic', 'Glitter', 'Golden', 'Bubblegum', 'Polaroid', 'Summer', 'Tiny', 'Rocket', 'Perfect'],
    second: ['Skyline', 'Heartbeat', 'Arcade', 'Planes', 'Crush', 'Carousel', 'Weekend', 'Fireworks', 'Lemonade', 'Holiday', 'Balloon', 'Postcard', 'Satellite', 'Stranger', 'Confetti', 'Boulevard'],
    alone: ['Daydream', 'Sunburn', 'Kaleidoscope', 'Popcorn', 'Butterflies', 'Supernova', 'Sparkler', 'Weekender', 'Flashback', 'Jellybean', 'Rollercoaster', 'Encore'],
  },
};
/** Any genre: a place, a clock time or a joke, like producers do at 4 AM. */
const ANYTIME = ['Eastside', 'Bayport', 'Apartment 4C', 'Rent Is Due', 'One More Take', 'Landlord Knocking', 'Cold Noodles', 'Bus Stop', 'Laptop Fan', 'Broken Headphones'];
const HOURS = ['1 AM', '2:47 AM', '3 AM', '4:20 AM', '5 AM', '11:59 PM'];

/** A name you haven't used yet (compared without upper and lower case). `roll` returns floats in [0, 1). */
export function randomBeatName(settings: Pick<BeatSettings, 'genre' | 'bpm'>, used: readonly string[], roll: () => number = Math.random): string {
  const any = <T>(list: readonly T[]) => list[Math.floor(roll() * list.length)]!;
  const taken = new Set(used.map((t) => t.trim().toLowerCase()));
  const w = WORDS[settings.genre];
  const make = () => {
    const r = roll();
    if (r < 0.62) return `${any(w.first)} ${any(w.second)}`;
    if (r < 0.84) return any(w.alone);
    if (r < 0.92) return any(ANYTIME);
    return r < 0.97 ? `${any(w.second)} at ${any(HOURS)}` : `${any(w.alone)} ${settings.bpm}`;
  };
  let name = make();
  for (let i = 0; i < 60 && taken.has(name.toLowerCase()); i++) name = make();
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${name.replace(/ \d+$/, '')} ${n}`;
  return name;
}
