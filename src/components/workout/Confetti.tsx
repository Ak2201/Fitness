"use client";

import { useEffect, useState } from "react";

const COLORS = ["#3987e5", "#d95926", "#199e70", "#f2b705", "#e66767", "#8b5cf6"];

/** A short burst of confetti (hidden for people who prefer reduced motion). */
export function Confetti({ pieces = 60 }: { pieces?: number }) {
  const [items, setItems] = useState<{ left: number; color: string; delay: number; dur: number; drift: number }[]>([]);
  useEffect(() => {
    // Random positions are created after mount so server and client markup match.
    const id = setTimeout(
      () =>
        setItems(
          Array.from({ length: pieces }, (_, i) => ({
            left: Math.random() * 100,
            color: COLORS[i % COLORS.length],
            delay: Math.random() * 0.6,
            dur: 2 + Math.random() * 1.5,
            drift: (Math.random() - 0.5) * 200,
          })),
        ),
      0,
    );
    const clear = setTimeout(() => setItems([]), 4500);
    return () => {
      clearTimeout(id);
      clearTimeout(clear);
    };
  }, [pieces]);
  return (
    <div aria-hidden>
      {items.map((p, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{ left: `${p.left}%`, background: p.color, ["--delay" as string]: `${p.delay}s`, ["--dur" as string]: `${p.dur}s`, ["--drift" as string]: `${p.drift}px` }}
        />
      ))}
    </div>
  );
}
