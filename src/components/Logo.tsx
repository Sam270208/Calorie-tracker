export function Logo({ size = 40 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-xl bg-gradient-to-br from-amber-300 to-orange-500 shadow-[0_0_24px_-4px_rgb(245_165_36/0.7)]"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 24 24" width={size * 0.58} height={size * 0.58} fill="#1a1204">
        <path d="M12.4 2c.8 3.6-3.6 5.2-3.6 10a4 4 0 0 0 1.6 3.2c-.4-2.4.8-3.6 2-4.8.4 2 2.4 2.8 2.4 5.2a3.6 3.6 0 0 0 2-3.2c0-4.4-3.6-6-4.4-10.4z" />
        <rect x="6" y="19.5" width="12" height="2" rx="1" />
      </svg>
    </span>
  );
}
