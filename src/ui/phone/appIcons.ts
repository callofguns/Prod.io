import { paintCanvas, type Painter } from '../../game/art/painter';

/** App icons painted on a 16 × 16 grid, in the same code-drawn style as the city. */
const K = '#17151c';
const W = '#f4efe0';

const PAINT: Record<string, (p: Painter) => void> = {
  beathub: ({ r }) => { r(0, 0, 16, 16, '#e0822b'); r(0, 13, 16, 3, '#b9631a'); r(7, 3, 2, 8, K); r(7, 3, 6, 2, K); r(11, 3, 2, 7, K); r(4, 9, 5, 4, K); r(9, 8, 4, 4, K); r(5, 10, 1, 1, W); r(10, 9, 1, 1, W); },
  beemi: ({ r }) => { r(0, 0, 16, 16, '#4b3a5e'); r(0, 13, 16, 3, '#362845'); r(5, 2, 3, 4, '#cfe4ee'); r(8, 1, 3, 5, W); r(3, 6, 10, 5, '#f2bd3a'); r(4, 5, 8, 7, '#f2bd3a'); r(5, 5, 2, 7, K); r(9, 5, 2, 7, K); r(12, 7, 2, 3, '#f2bd3a'); r(13, 7, 1, 1, K); r(13, 5, 1, 1, W); r(2, 8, 1, 1, W); },
  instasnap: ({ r }) => { r(0, 0, 16, 16, '#c2468a'); r(0, 13, 16, 3, '#94306a'); r(2, 4, 12, 9, W); r(5, 2, 5, 2, W); r(5, 5, 6, 7, K); r(6, 6, 4, 5, '#5a7fb8'); r(6, 6, 2, 2, '#c4dcf4'); r(12, 5, 1, 1, '#d8432b'); },
  viewtube: ({ r }) => { r(0, 0, 16, 16, '#c23b2c'); r(0, 13, 16, 3, '#932619'); r(5, 1, 1, 2, W); r(10, 1, 1, 2, W); r(6, 3, 1, 1, W); r(9, 3, 1, 1, W); r(2, 4, 12, 9, W); r(3, 5, 10, 7, K); r(6, 6, 2, 5, W); r(8, 7, 1, 3, W); r(9, 8, 1, 1, W); },
  streamly: ({ r }) => { r(0, 0, 16, 16, '#1f8f7d'); r(0, 13, 16, 3, '#146a5c'); r(7, 1, 2, 2, W); r(6, 3, 4, 2, W); r(5, 5, 6, 2, W); r(4, 7, 8, 5, W); r(5, 12, 6, 1, W); r(6, 6, 2, 6, K); r(8, 7, 1, 4, K); r(9, 8, 1, 2, K); },
  chirp: ({ r }) => { r(0, 0, 16, 16, '#5b93c7'); r(0, 13, 16, 3, '#3f719f'); r(7, 3, 5, 4, '#ffd35c'); r(4, 6, 8, 5, '#ffd35c'); r(5, 11, 6, 1, '#e0a92e'); r(3, 7, 4, 3, '#e0a92e'); r(10, 4, 1, 1, K); r(12, 5, 2, 1, '#e0822b'); r(6, 12, 1, 2, K); r(9, 12, 1, 2, K); },
  loopvault: ({ r }) => { r(0, 0, 16, 16, '#6a4fa8'); r(0, 13, 16, 3, '#4c3681'); [[2, 6, 3], [4, 4, 7], [6, 7, 2], [8, 2, 11], [10, 5, 5], [12, 3, 9]].forEach(([x, y, h]) => r(x!, y!, 1, h!, W)); r(13, 6, 1, 3, W); },
  maps: ({ r }) => { r(0, 0, 16, 16, '#8fae6a'); r(0, 9, 16, 2, W); r(4, 0, 2, 16, W); r(11, 11, 5, 5, '#6f9cc4'); r(8, 2, 5, 5, '#d8432b'); r(9, 7, 3, 2, '#d8432b'); r(10, 9, 1, 2, '#a02818'); r(10, 4, 1, 1, W); },
  bank: ({ r }) => { r(0, 0, 16, 16, '#3c5a86'); r(0, 13, 16, 3, '#2a4166'); r(7, 2, 2, 1, W); r(5, 3, 6, 1, W); r(3, 4, 10, 2, W); [3, 6, 9, 12].forEach((x) => r(x, 7, 1, 4, W)); r(2, 11, 12, 1, W); },
  dashbite: ({ r }) => { r(0, 0, 16, 16, '#3f8a4f'); r(0, 13, 16, 3, '#2d6a3b'); r(3, 5, 10, 8, '#d9a55e'); r(3, 5, 10, 1, '#f0c98a'); r(5, 3, 1, 3, W); r(10, 3, 1, 3, W); r(5, 2, 6, 1, W); r(6, 8, 4, 3, '#d8432b'); r(7, 7, 2, 1, '#d8432b'); },
  messages: ({ r }) => { r(0, 0, 16, 16, '#d9a83a'); r(0, 13, 16, 3, '#ad8022'); r(2, 3, 12, 7, W); r(4, 10, 3, 1, W); r(4, 11, 2, 1, W); r(4, 5, 8, 1, K); r(4, 7, 5, 1, K); },
};

const cache = new Map<string, string>();

/** The icon as a data URL, or null for apps without one (Profile shows your face). */
export function appIcon(id: string): string | null {
  const paint = PAINT[id];
  if (!paint) return null;
  let url = cache.get(id);
  if (!url) cache.set(id, (url = paintCanvas(16, 16, paint).toDataURL()));
  return url;
}
