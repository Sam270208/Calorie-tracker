export function Logo({ size = 40 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center bg-gradient-to-b from-[#ffb340] to-[#ff8a00]"
      style={{ width: size, height: size, borderRadius: size * 0.3, boxShadow: "inset 0 1px 0 rgb(255 255 255 / 0.35), 0 6px 18px -6px rgb(255 159 10 / 0.6)" }}
    >
      <svg viewBox="0 0 24 24" width={size * 0.6} height={size * 0.6} fill="#1c1100">
        <path d="M12.6 2.4c.7 3.4-3.4 5-3.4 9.5a3.9 3.9 0 0 0 1.5 3c-.4-2.3.8-3.4 1.9-4.6.4 1.9 2.3 2.7 2.3 5a3.5 3.5 0 0 0 1.9-3.1c0-4.2-3.4-5.7-4.2-9.8z" />
        <rect x="6.5" y="19.3" width="11" height="1.9" rx="0.95" />
      </svg>
    </span>
  );
}
