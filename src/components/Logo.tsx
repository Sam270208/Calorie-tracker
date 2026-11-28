import { useId } from "react";

/** The app mark: the same ember as the home-screen icon, on a quiet dark tile. */
export function Logo({ size = 40 }: { size?: number }) {
  const id = useId();
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center bg-[#0f1014]"
      style={{ width: size, height: size, borderRadius: size * 0.26, boxShadow: "inset 0 0 0 1px rgb(255 255 255 / 0.09), 0 4px 18px -6px rgb(255 122 18 / 0.55)" }}
    >
      <svg viewBox="0 0 512 512" width={size} height={size}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffd68a" />
            <stop offset="0.5" stopColor="#ff9f0a" />
            <stop offset="1" stopColor="#ff5216" />
          </linearGradient>
        </defs>
        <path fill={`url(#${id})`} d="M256 92 C 262 150, 372 212, 372 304 A 116 116 0 0 1 140 304 C 140 212, 250 150, 256 92 Z" />
        <path fill="#0f1014" d="M256 236 C 259 262, 312 290, 312 330 A 56 56 0 0 1 200 330 C 200 290, 253 262, 256 236 Z" />
      </svg>
    </span>
  );
}
