import type { ComponentChildren } from 'preact';

/** Unlit segments: every glyph becomes "8" and punctuation stays dark, like a real segment display. */
const ghostOf = (text: string) => text.replace(/[A-Za-z0-9]/g, '8').replace(/[.,:]/g, '\u00a0');

const MARKS: Record<string, string> = { '.': 'stop', ',': 'comma', ':': 'colon' };

/** Dot-matrix text. The font draws . , and : as plus signs, so those are drawn as square dots (see `.lcd-mark`). */
export function LcdText({ text }: { text: string }) {
  return (
    <>
      {text.split(/([.,:])/).map((part, i) => (MARKS[part] ? <span key={i} class={`lcd-mark ${MARKS[part]}`}>{part}</span> : part))}
    </>
  );
}

interface LcdProps {
  text: string;
  class?: string;
  label?: string;
  children?: ComponentChildren;
}

export function Lcd({ text, class: cls = '', label, children }: LcdProps) {
  return (
    <div class={`lcd ${cls}`} role="status" aria-label={label ? `${label}: ${text}` : text}>
      <span class="ghost" aria-hidden="true">{ghostOf(text)}</span>
      <span class="lit" aria-hidden="true"><LcdText text={text} /></span>
      {children}
    </div>
  );
}
