/** The app mark: the same artwork as the home-screen icon. */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center overflow-hidden bg-gradient-to-b from-[#ffbe4d] via-[#ff9f0a] to-[#f47a00]"
      style={{ width: size, height: size, borderRadius: size * 0.26, boxShadow: "inset 0 1px 0 rgb(255 255 255 / 0.35), 0 6px 18px -6px rgb(255 159 10 / 0.6)" }}
    >
      <svg viewBox="0 0 512 512" width={size} height={size}>
        <path fill="#1f1100" d="M262 82c14 66 92 100 92 196 0 66-44 112-98 112s-98-46-98-112c0-50 26-84 52-110 4 30 18 48 34 52-10-52-6-98 18-138z" />
        <path fill="#ffa826" d="M256 362c-28 0-48-21-48-48 0-32 26-46 38-78 20 26 58 42 58 80 0 26-20 46-48 46z" />
        <rect x="181" y="414" width="150" height="24" rx="12" fill="#1f1100" />
      </svg>
    </span>
  );
}
