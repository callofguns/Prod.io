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
const faces = new Map<number, string>();

function face(id: number): string {
  let url = faces.get(id);
  if (!url) {
    const canvas = document.createElement('canvas');
    canvas.width = HEAD.w;
    canvas.height = HEAD.h;
    canvas.getContext('2d')?.drawImage(paintCharacterSheet(lookOf(id)), HEAD.x, 0, HEAD.w, HEAD.h, 0, 0, HEAD.w, HEAD.h);
    url = canvas.toDataURL();
    faces.set(id, url);
  }
  return url;
}

const hue = (id: number) => (id * 47) % 360;

/** A pixel portrait on the artist's own colour. */
export function Face({ person, size = 38 }: { person: Person; size?: number }) {
  return (
    <span class="ind-face" style={{ width: `${size}px`, height: `${size}px`, background: `hsl(${hue(person.id)} 32% 34%)` }} aria-hidden="true">
      <img src={face(person.id)} alt="" />
    </span>
  );
}

/** Cover art generated from the song's id: two colours and one bold shape. */
export function Cover({ song, size = 38 }: { song: Song; size?: number }) {
  const h = hue(song.id * 3 + song.artistId);
  const bg = `hsl(${h} 38% 30%)`;
  const ink = `hsl(${(h + 150 + (song.id % 5) * 20) % 360} 62% 64%)`;
  const shape = [
    <circle key="s" cx="20" cy="20" r="11" fill={ink} />,
    <path key="s" d="M8 32 20 8l12 24z" fill={ink} />,
    <path key="s" d="M0 26h40v6H0zM0 14h40v6H0z" fill={ink} />,
    <path key="s" d="M10 10h20v20H10zM16 16v8h8v-8z" fill={ink} fill-rule="evenodd" />,
    <path key="s" d="M0 40 40 0v18L18 40z" fill={ink} />,
    <path key="s" d="M20 6a14 14 0 1 0 14 14 10 10 0 0 1-14-14z" fill={ink} />,
  ][song.id % 6];
  return <svg class="ind-cover" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" fill={bg} />{shape}</svg>;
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
