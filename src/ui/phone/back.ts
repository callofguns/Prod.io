import { createContext } from 'preact';
import { useContext, useEffect, useRef } from 'preact/hooks';

/** What the phone's back button does right now. Null = go to the home screen. */
export interface PhoneBack {
  to: string;
  run: () => void;
}

export const PhoneBackContext = createContext<(back: PhoneBack | null) => void>(() => {});

/** While a detail page is open, the phone's own back button returns from it. */
export function usePhoneBack(to: string, run: () => void): void {
  const set = useContext(PhoneBackContext);
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    set({ to, run: () => latest.current() });
    return () => set(null);
  }, [to]);
}
