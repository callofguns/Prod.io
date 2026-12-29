/**
 * The one icon set: small bitmaps drawn pixel by pixel, in the current text
 * colour. `#` is a lit pixel. Shown at whole multiples so edges stay sharp.
 */
const BITMAPS = {
  play: ['#....', '##...', '###..', '####.', '###..', '##...', '#....'],
  stop: ['#####', '#####', '#####', '#####', '#####'],
  pause: ['##.##', '##.##', '##.##', '##.##', '##.##', '##.##', '##.##'],
  up: ['..#..', '.###.', '#####'],
  down: ['#####', '.###.', '..#..'],
  flat: ['#####'],
  heart: ['.#.#.', '#####', '#####', '.###.', '..#..'],
  close: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  back: ['...#', '..#.', '.#..', '#...', '.#..', '..#.', '...#'],
  right: ['#...', '.#..', '..#.', '...#', '..#.', '.#..', '#...'],
  left: ['....#', '...##', '..###', '.####', '..###', '...##', '....#'],
  minus: ['.....', '.....', '#####', '.....', '.....'],
  plus: ['..#..', '..#..', '#####', '..#..', '..#..'],
  move: ['.#.....', '######.', '.#.....', '.......', '.....#.', '.######', '.....#.'],
  expand: ['..#..', '.#.#.', '#...#'],
  collapse: ['#...#', '.#.#.', '..#..'],
  menu: ['#######', '.......', '#######', '.......', '#######'],
  phone: ['######', '#....#', '#....#', '#....#', '#....#', '######', '##..##', '######'],
  slide: ['.####', '...##', '..#.#', '.#..#', '#....'],
  check: ['......#', '.....#.', '#...#..', '.#.#...', '..#....'],
  dice: ['#########', '#.......#', '#.##.##.#', '#.##.##.#', '#.......#', '#.##.##.#', '#.##.##.#', '#.......#', '#########'],
  on: ['.###.', '#...#', '#.#.#', '#...#', '.###.'],
  off: ['.###.', '#...#', '#...#', '#...#', '.###.'],
} as const;

export type IconName = keyof typeof BITMAPS;

export function Icon({ name, scale = 2 }: { name: IconName; scale?: number }) {
  const rows = BITMAPS[name];
  const w = rows[0].length;
  const h = rows.length;
  let d = '';
  rows.forEach((row, y) => {
    for (const run of row.matchAll(/#+/g)) d += `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`;
  });
  return (
    <svg class="icon" width={w * scale} height={h * scale} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d={d} shape-rendering="crispEdges" />
    </svg>
  );
}
