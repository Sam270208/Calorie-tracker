// Original body diagram, front and back. Every shape is generated from a short
// list of points (smooth closed splines), drawn for one side and mirrored, so
// the figure stays symmetrical and easy to adjust.
import { MUSCLE_KEYS, MUSCLE_LABEL, type MuscleKey } from "@/lib/muscles";

type Pt = [dx: number, y: number]; // dx = distance from the body's centre line

const BODY = "#1a1b20";
const REST = "#23252b";
// Heat ramp: resting grey, then a clean blue that brightens with training volume.
// (Orange at low intensity turns muddy brown on a dark surface; blue stays clear.)
const RAMP: [number, [number, number, number]][] = [
  [0, [35, 37, 43]], // #23252b rest
  [0.12, [30, 58, 82]], // first sets register clearly
  [0.5, [40, 126, 178]],
  [1, [100, 210, 255]], // #64d2ff fully trained
];

/** Closed Catmull-Rom spline through the points, as an SVG path. */
function blob(pts: [number, number][], tension = 0.5): string {
  const n = pts.length;
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1 = [p1[0] + ((p2[0] - p0[0]) * tension) / 3, p1[1] + ((p2[1] - p0[1]) * tension) / 3];
    const c2 = [p2[0] - ((p3[0] - p1[0]) * tension) / 3, p2[1] - ((p3[1] - p1[1]) * tension) / 3];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d + "Z";
}

const side = (pts: Pt[], cx: number, s: 1 | -1) => blob(pts.map(([dx, y]) => [cx + s * dx, y] as [number, number]));
/** A shape that straddles the centre line: right-hand points, mirrored to close the loop. */
const centred = (pts: Pt[], cx: number) =>
  blob([...pts.map(([dx, y]) => [cx + dx, y] as [number, number]), ...[...pts].reverse().map(([dx, y]) => [cx - dx, y] as [number, number])]);

// ── Neutral body parts (drawn once per side) ──
const UPPER_ARM: Pt[] = [[44, 82], [54, 77], [63, 81], [68, 96], [69, 130], [68, 164], [60, 169], [52, 166], [47, 140], [44, 110]];
const FOREARM: Pt[] = [[51, 160], [60, 157], [69, 160], [74, 186], [76, 210], [75, 226], [63, 227], [59, 208], [55, 186]];
const HAND: Pt[] = [[63, 223], [76, 222], [80, 236], [79, 250], [73, 259], [66, 256], [63, 242]];
const THIGH: Pt[] = [[1, 230], [12, 220], [28, 213], [43, 216], [46, 250], [44, 290], [37, 322], [24, 327], [11, 323], [7, 290], [4, 258]];
const SHIN: Pt[] = [[9, 316], [23, 313], [36, 317], [40, 350], [36, 380], [29, 408], [20, 410], [12, 406], [9, 372], [8, 344]];
const FOOT: Pt[] = [[11, 402], [20, 400], [29, 403], [34, 418], [31, 427], [20, 429], [11, 427], [8, 417]];
const TORSO: Pt[] = [[0, 64], [14, 67], [38, 75], [55, 84], [50, 110], [44, 140], [38, 168], [35, 190], [40, 212], [44, 232], [22, 240], [0, 242]];
const NECK: Pt[] = [[0, 40], [10, 44], [11, 60], [13, 70], [0, 74]];

// ── Muscles, front ──
const FRONT: { key: MuscleKey; pts: Pt[] }[] = [
  { key: "back", pts: [[12.5, 61], [14.5, 67.5], [26, 72], [36, 76], [24, 77.5], [13.5, 75]] }, // traps, seen from the front
  { key: "shoulders", pts: [[43, 82], [48, 77.5], [55, 76.5], [62, 81], [67, 92], [67, 108], [61, 120], [53, 112], [47, 98]] },
  { key: "chest", pts: [[3, 87], [14, 82], [30, 81.5], [42, 89], [45.5, 102], [41, 114], [28, 122], [12, 123], [3, 118]] },
  { key: "biceps", pts: [[50, 117], [57, 125], [65, 120], [67.5, 138], [65.5, 157], [58, 163], [51.5, 151], [49, 133]] },
  { key: "forearms", pts: [[54, 169], [61, 166], [68, 167], [72.5, 186], [74, 206], [73, 221], [65, 222.5], [61, 206], [56.5, 188]] },
  // Abdominals: four rows either side of the midline
  { key: "core", pts: [[3, 128.5], [11, 127], [19, 129.5], [20, 138], [18, 145.5], [3, 146.5]] },
  { key: "core", pts: [[3, 150.5], [18.5, 149.5], [20.5, 158], [19, 166.5], [3, 167.5]] },
  { key: "core", pts: [[3, 171.5], [19, 170.5], [20, 179], [18, 187.5], [3, 188.5]] },
  { key: "core", pts: [[3, 192.5], [17.5, 191.5], [17, 203], [12, 214], [3, 224]] },
  // Obliques
  { key: "core", pts: [[24, 131], [33, 126], [41, 124], [42.5, 140], [39, 160], [36, 180], [37, 200], [30, 207], [23.5, 206], [24.5, 180], [24.5, 152]] },
  { key: "quads", pts: [[8, 246], [15, 232], [29, 223], [41, 226], [44.5, 250], [42.5, 285], [36.5, 311], [26, 318], [15.5, 314], [9.5, 290], [6.5, 266]] },
  { key: "calves", pts: [[12.5, 333], [22, 328.5], [32, 332], [36.5, 352], [33.5, 376], [27, 394], [19, 395], [13, 374], [11, 351]] },
];

// ── Muscles, back ──
const BACK: { key: MuscleKey; pts: Pt[] }[] = [
  { key: "back", pts: [[2.5, 54], [9, 58], [13, 68], [24, 74], [37, 79], [41, 82.5], [37, 87], [28, 93], [18, 102], [10.5, 116], [5, 128], [2.5, 131]] }, // traps
  { key: "shoulders", pts: [[44, 85], [48, 78.5], [55, 76.5], [62, 81], [67, 92], [67, 108], [61, 120], [53, 112], [46, 98]] },
  { key: "back", pts: [[14.5, 110], [23, 99], [39, 100], [46, 112], [44.5, 134], [39, 158], [31, 178], [22.5, 190], [16, 184], [13.5, 165], [11.5, 142], [12, 124]] }, // lats
  { key: "back", pts: [[2.5, 146], [7.5, 149], [10, 164], [11.5, 181], [18, 194], [24, 203.5], [22, 210.5], [11, 212.5], [2.5, 212.5]] }, // lower back
  { key: "triceps", pts: [[50, 117], [57, 125], [65, 120], [67.5, 138], [65.5, 157], [58, 163], [51.5, 151], [49, 133]] },
  { key: "forearms", pts: [[54, 169], [61, 166], [68, 167], [72.5, 186], [74, 206], [73, 221], [65, 222.5], [61, 206], [56.5, 188]] },
  { key: "glutes", pts: [[3, 220], [14, 213.5], [28, 214], [40, 223], [44.5, 238], [41, 252], [29, 259.5], [13, 259], [3, 251]] },
  { key: "hamstrings", pts: [[9.5, 268], [20, 264], [32, 265], [42.5, 260], [43.5, 281], [41, 301], [35, 317], [25, 321.5], [15.5, 318], [10, 297]] },
  { key: "calves", pts: [[11.5, 331], [22, 327], [33, 330], [38.5, 348], [37, 366], [30, 386], [23, 400], [16.5, 398], [11.5, 377], [9.5, 353]] },
];

/**
 * Colour for a level. Normally anything trained at all starts at a clear blue;
 * with `smooth` the colour runs all the way down to grey, so a fading muscle
 * keeps getting fainter instead of stopping at a floor.
 */
function fillFor(level: number, smooth = false): string {
  if (level <= 0.001) return REST;
  const t = Math.max(smooth ? 0.004 : 0.12, Math.min(1, level));
  const hi = Math.max(1, RAMP.findIndex(([stop]) => stop >= t));
  const [t0, c0] = RAMP[hi - 1];
  const [t1, c1] = RAMP[hi];
  const k = (t - t0) / (t1 - t0);
  const c = c0.map((v, i) => Math.round(v + (c1[i] - v) * k));
  return `rgb(${c[0]} ${c[1]} ${c[2]})`;
}

function Figure({ cx, view, levels, title, smooth }: { cx: number; view: "front" | "back"; levels: Record<string, number>; title: (k: MuscleKey) => string; smooth?: boolean }) {
  const muscles = view === "front" ? FRONT : BACK;
  return (
    <g>
      {/* Body */}
      <g fill={BODY}>
        <ellipse cx={cx} cy={25} rx={18.5} ry={22.5} />
        <path d={centred(NECK, cx)} />
        <path d={centred(TORSO, cx)} />
        {([1, -1] as const).map((s) => (
          <g key={s}>
            <path d={side(UPPER_ARM, cx, s)} />
            <path d={side(FOREARM, cx, s)} />
            <path d={side(HAND, cx, s)} />
            <path d={side(THIGH, cx, s)} />
            <path d={side(SHIN, cx, s)} />
            <path d={side(FOOT, cx, s)} />
          </g>
        ))}
      </g>
      {/* Muscles */}
      {muscles.map((m, i) => {
        const level = levels[m.key] ?? 0;
        return (
          <g key={i} className="muscle" fill={fillFor(level, smooth)} filter={level >= 0.8 ? "url(#muscle-glow)" : undefined}>
            <title>{title(m.key)}</title>
            <path d={side(m.pts, cx, 1)} />
            <path d={side(m.pts, cx, -1)} />
          </g>
        );
      })}
    </g>
  );
}

export function MuscleMap({ levels, sets, className, smooth }: { levels: Record<string, number>; sets?: Record<string, number>; className?: string; smooth?: boolean }) {
  const title = (k: MuscleKey) => {
    const n = sets?.[k];
    if (n != null) return `${MUSCLE_LABEL[k]}: ${Math.round(n * 10) / 10} ${n === 1 ? "set" : "sets"}`;
    return `${MUSCLE_LABEL[k]}: ${Math.round((levels[k] ?? 0) * 100)}%`;
  };
  const top = [...MUSCLE_KEYS].filter((k) => (levels[k] ?? 0) > 0).sort((a, b) => (levels[b] ?? 0) - (levels[a] ?? 0)).slice(0, 3);
  const label = top.length ? `Body map. Most trained: ${top.map((k) => MUSCLE_LABEL[k]).join(", ")}.` : "Body map. No muscles trained in this period.";
  return (
    <svg viewBox="14 0 372 432" role="img" aria-label={label} className={className}>
      <defs>
        <filter id="muscle-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="5" result="b" />
          <feColorMatrix in="b" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.55 0" result="g" />
          <feMerge>
            <feMergeNode in="g" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <style>{`.muscle{transition:opacity .15s}.muscle:hover{opacity:.82}`}</style>
      <Figure cx={100} view="front" levels={levels} title={title} smooth={smooth} />
      <Figure cx={300} view="back" levels={levels} title={title} smooth={smooth} />
    </svg>
  );
}
