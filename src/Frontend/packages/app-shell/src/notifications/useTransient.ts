import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * State for a message that should not stay on screen: it clears itself after `ms`, and whenever
 * the person moves to another page or screen (back, forward, a link), so an old error or
 * "Saved" note never greets them again. Pass `initial` as the empty value ('' or undefined).
 */
export function useTransient<T>(initial: T, ms = 8000): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(initial);
  const timer = useRef<number | undefined>(undefined);
  const empty = useRef(initial);

  const stop = useCallback(() => {
    if (timer.current !== undefined) {
      window.clearTimeout(timer.current);
      timer.current = undefined;
    }
  }, []);

  const set = useCallback(
    (next: T) => {
      stop();
      setValue(next);
      if (next !== empty.current) {
        timer.current = window.setTimeout(() => setValue(empty.current), ms);
      }
    },
    [ms, stop],
  );

  useEffect(() => {
    const clear = () => {
      stop();
      setValue(empty.current);
    };
    window.addEventListener('hashchange', clear);
    window.addEventListener('popstate', clear);
    return () => {
      window.removeEventListener('hashchange', clear);
      window.removeEventListener('popstate', clear);
      stop();
    };
  }, [stop]);

  return [value, set];
}
