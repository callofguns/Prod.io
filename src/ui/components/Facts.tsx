import type { ComponentChildren } from 'preact';

/** Several short facts on one line, told apart by space instead of dots. Empty ones are skipped. */
export function Facts({ items, class: cls = '' }: { items: (ComponentChildren | false | null | undefined)[]; class?: string }) {
  return <span class={`facts ${cls}`}>{items.filter((x) => x !== false && x !== null && x !== undefined && x !== '').map((x, i) => <span key={i}>{x}</span>)}</span>;
}
