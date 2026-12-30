import type { ComponentChildren } from 'preact';

/** A text field on the phone. Typing in it never moves you or triggers a shortcut in the game behind it. */
export function PhoneInput({ label, value, placeholder, maxLength, onChange, children }: {
  label: string; value: string; placeholder?: string; maxLength: number; onChange: (value: string) => void; children?: ComponentChildren;
}) {
  return (
    <div class="phone-field">
      <input class="phone-input" aria-label={label} value={value} placeholder={placeholder} maxLength={maxLength} autocomplete="off"
        onInput={(e) => onChange(e.currentTarget.value)}
        onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation(); }} />
      {children}
    </div>
  );
}
