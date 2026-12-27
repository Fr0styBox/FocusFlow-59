export function CircularProgress({ progress }: { progress: number }) {
  const value = Number.isFinite(progress) ? Math.min(100, Math.max(0, progress)) : 0;
  return (
    <svg viewBox="0 0 240 240" aria-hidden="true" fill="none" strokeWidth="6">
      <circle cx="120" cy="120" r="114" stroke="#39465e" />
      <circle cx="120" cy="120" r="114" stroke="currentColor" strokeLinecap="round"
        pathLength="100" strokeDasharray="100" strokeDashoffset={100 - value}
        transform="rotate(-90 120 120)" />
    </svg>
  );
}
