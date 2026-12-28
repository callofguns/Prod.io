import { Icon } from './Icon';

/** Transport glyphs drawn on the rubber keys. */
export const PauseGlyph = () => <Icon name="pause" />;
export const MenuGlyph = () => <Icon name="menu" />;
export const PhoneGlyph = () => <Icon name="phone" />;

/** One to three play triangles: 1x, 2x, 4x speed. */
export function PlayGlyph({ count }: { count: number }) {
  return <span class="play-glyph">{Array.from({ length: count }, (_, i) => <Icon key={i} name="play" />)}</span>;
}
