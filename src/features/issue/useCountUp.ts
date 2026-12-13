import { useEffect, useRef, useState } from "react";

const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Counts from the previous value to `target` over `ms` (ease-out). Jumps straight there under reduced motion. */
export function useCountUp(target: number, ms = 900) {
  const [value, setValue] = useState(() => (reduced() ? target : 0));
  const from = useRef(value);
  useEffect(() => {
    if (reduced()) {
      from.current = target;
      const id = requestAnimationFrame(() => setValue(target));
      return () => cancelAnimationFrame(id);
    }
    const start = performance.now();
    const a = from.current;
    let id = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / ms);
      const v = a + (target - a) * (1 - (1 - k) ** 3);
      setValue(v);
      if (k < 1) id = requestAnimationFrame(tick);
      else from.current = target;
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [target, ms]);
  return value;
}
