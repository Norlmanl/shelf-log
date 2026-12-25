interface ProgressCircleProps {
  /** Progress ratio in [0, 1]. 0 = hollow, (0,1) = pie sector, 1 = solid */
  progress: number;
  size?: number;
  className?: string;
}

export function ProgressCircle({
  progress,
  size = 16,
  className = "",
}: ProgressCircleProps) {
  const r = 6;
  const cx = 8;
  const cy = 8;

  if (progress <= 0) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        />
      </svg>
    );
  }

  if (progress >= 1) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <circle cx={cx} cy={cy} r={r + 0.5} fill="currentColor" />
      </svg>
    );
  }

  const angle = progress * 2 * Math.PI;
  const x = cx + r * Math.sin(angle);
  const y = cy - r * Math.cos(angle);
  const largeArc = progress > 0.5 ? 1 : 0;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d={`M ${cx} ${cy} L ${cx} ${cy - r} A ${r} ${r} 0 ${largeArc} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`}
        fill="currentColor"
      />
    </svg>
  );
}
