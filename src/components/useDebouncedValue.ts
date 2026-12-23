import { useEffect, useState } from 'react';

/** Gibt den Wert nach `delay` ms verzögert zurück; Timer wird bei Wechsel/Unmount aufgeräumt. */
export function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
