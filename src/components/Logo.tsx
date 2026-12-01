export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="logo-svg"
    >
      <defs>
        <linearGradient id="tempo-logo-gradient" x1="4" y1="3" x2="28" y2="30">
          <stop stopColor="#a7a7ff" />
          <stop offset="1" stopColor="#7774e8" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#tempo-logo-gradient)" />
      <path
        d="M9.5 11.2h13M9.5 16h8.7M9.5 20.8h13"
        stroke="#0e0f14"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="23.1" cy="16" r="1.7" fill="#0e0f14" />
    </svg>
  )
}

export function BrandWordmark() {
  return (
    <div className="brand">
      <Logo />
      <span className="brand-name">Tempo</span>
      <span className="brand-tag">BETA</span>
    </div>
  )
}
