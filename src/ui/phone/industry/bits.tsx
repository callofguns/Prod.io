import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Person, Song } from '../../../sim/industry';
import { CLOTHING_COLORS, HAIR_COLORS, HAIR_STYLES, SKIN_TONES, TOP_STYLES, type LookChoice } from '../../../content/looks';
import { paintCharacterSheet } from '../../../game/art/characterArt';

/** Everyone keeps the same face for the whole game: it comes from their id. */
export function lookOf(id: number): LookChoice {
  let s = Math.imul(id + 11, 0x9e3779b1) >>> 0;
  const any = <T,>(list: readonly T[]): T => {
    s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) >>> 0;
    s = (s ^ (s >>> 12)) >>> 0;
    return list[s % list.length]!;
  };
  return {
    skin: any(SKIN_TONES).id, hairStyle: any(HAIR_STYLES).id, hairColor: any(HAIR_COLORS).id,
    top: any(TOP_STYLES).id, topColor: any(CLOTHING_COLORS).id, pantsColor: 'black',
  };
}

const HEAD = { x: 1, w: 14, h: 14 };
const faces = new Map<string, string>();

function face(look: LookChoice): string {
  const key = Object.values(look).join();
  let url = faces.get(key);
  if (!url) {
    const canvas = document.createElement('canvas');
    canvas.width = HEAD.w;
    canvas.height = HEAD.h;
    canvas.getContext('2d')?.drawImage(paintCharacterSheet(look), HEAD.x, 0, HEAD.w, HEAD.h, 0, 0, HEAD.w, HEAD.h);
    url = canvas.toDataURL();
    faces.set(key, url);
  }
  return url;
}

const hue = (id: number) => (id * 47) % 360;

/** A pixel portrait on the artist's own colour. */
export function Face({ person, size = 38 }: { person: Person; size?: number }) {
  return (
    <span class="ind-face" style={{ width: `${size}px`, height: `${size}px`, background: `hsl(${hue(person.id)} 32% 34%)` }} aria-hidden="true">
      <img src={face(lookOf(person.id))} alt="" />
    </span>
  );
}

/** Your own face, from the look you chose. */
export function PlayerFace({ look, size = 38 }: { look: LookChoice; size?: number }) {
  return (
    <span class="ind-face" style={{ width: `${size}px`, height: `${size}px`, background: '#4c6a86' }} aria-hidden="true">
      <img src={face(look)} alt="" />
    </span>
  );
}

/** Shapes on a 10 × 10 grid: disc, peak, stripes, frame, slash, moon. */
const COVER_SHAPES = [
  'M4 2h2v1h1v1h1v2h-1v1h-1v1h-2v-1h-1v-1h-1v-2h1v-1h1z',
  'M4 2h2v2h1v2h1v2h-6v-2h1v-2h1z',
  'M0 2h10v2h-10zM0 6h10v2h-10z',
  'M2 2h6v6h-6zM4 4v2h2v-2z',
  'M7 0h3v3h-1v1h-1v1h-1v1h-1v1h-1v1h-1v1h-1v1h-3v-3h1v-1h1v-1h1v-1h1v-1h1v-1h1v-1h1z',
  'M4 1h2v1h-1v3h1v1h3v1h-1v1h-1v1h-3v-1h-1v-1h-1v-4h1v-1h1z',
];

/** Cover art generated from the song's id: two colours and one bold pixel shape. */
export function Cover({ song, size = 40 }: { song: Pick<Song, 'id' | 'artistId'>; size?: number }) {
  const h = hue(song.id * 3 + song.artistId);
  return (
    <svg class="ind-cover" width={size} height={size} viewBox="0 0 10 10" shape-rendering="crispEdges" aria-hidden="true">
      <rect width="10" height="10" fill={`hsl(${h} 38% 30%)`} />
      <path d={COVER_SHAPES[song.id % 6]} fill={`hsl(${(h + 150 + (song.id % 5) * 20) % 360} 62% 64%)`} fill-rule="evenodd" />
    </svg>
  );
}

/** Detail pages start at the top, and going back returns to where you were in the list. */
export function useDetailScroll() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const body = ref.current?.closest('.phone-body');
    if (!body) return;
    const before = body.scrollTop;
    body.scrollTop = 0;
    return () => void requestAnimationFrame(() => { body.scrollTop = before; });
  }, []);
  return ref;
}
