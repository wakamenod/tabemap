import { useEffect, useState } from 'react';

/** value の変化が delayMs の間止まったら、その値を返すフック。最初の値も待ってから返し、それまでは null。 */
export function useDebouncedValue<T>(value: T, delayMs: number): T | null {
  const [debounced, setDebounced] = useState<T | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    // 待っている間に値が変わったら、前のタイマーは止める
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
