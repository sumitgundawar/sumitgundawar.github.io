import { useState, type CSSProperties } from "react";
import type { Component, Kind } from "@/data/build";

const LANES: { name: string; holds: (c: Component) => boolean }[] = [
  { name: "People use", holds: (c) => c.kind === "client" },
  { name: "Arrives through", holds: (c) => c.kind === "edge" || c.id === "ingest" },
  { name: "Does the work", holds: (c) => c.kind === "service" || c.id === "jobs" },
  { name: "Remembers", holds: (c) => c.kind === "data" },
  { name: "Rented from others", holds: (c) => c.kind === "external" },
];

const tone = (k: Kind) =>
  ({ "--tone": `var(--n-${k})`, "--tone-fill": `var(--n-${k}-fill)`, "--tone-text": `var(--n-${k}-text)` }) as CSSProperties;

export function PlanMap({ components, swaps, onOpen }: { components: Component[]; swaps: Record<string, number>; onOpen: (id: string) => void }) {
  const [focus, setFocus] = useState<string | null>(null);
  const near = new Set<string>(focus ? [focus] : []);
  if (focus)
    for (const c of components) {
      const out = [...(c.to ?? []), ...(c.toAsync ?? [])];
      if (c.id === focus) out.forEach((x) => near.add(x));
      if (out.includes(focus)) near.add(c.id);
    }

  return (
    <div className="bp-map" onMouseLeave={() => setFocus(null)}>
      {LANES.map((lane) => {
        const inLane = components.filter(lane.holds);
        if (!inLane.length) return null;
        return (
          <div key={lane.name} className="bp-lane">
            <h3>{lane.name}</h3>
            <div className="bp-nodes">
              {inLane.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="bp-node"
                  style={tone(c.kind)}
                  data-dim={focus && !near.has(c.id) ? "" : undefined}
                  data-swapped={c.id in swaps ? "" : undefined}
                  onMouseEnter={() => setFocus(c.id)}
                  onFocus={() => setFocus(c.id)}
                  onBlur={() => setFocus(null)}
                  onClick={() => onOpen(c.id)}
                >
                  <strong>{c.name}</strong>
                  <span>{c.pickShort ?? c.pick}</span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
