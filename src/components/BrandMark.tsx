interface BrandMarkProps {
  size?: number;
  className?: string;
}

export function BrandMark({ size = 32, className = "" }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-label="BootFlow"
    >
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="14"
        fill="#1B1D19"
        stroke="#E5A91A"
        strokeOpacity="0.5"
        strokeWidth="1.8"
      />
      <path
        d="M16 19.5H32.5L45 32L32.5 44.5H16L28.5 32L16 19.5Z"
        fill="#F2EFE9"
      />
      <circle cx="48" cy="19.5" r="4.5" fill="#E5A91A" />
    </svg>
  );
}
