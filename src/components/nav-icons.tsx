// Filled versions of the four tab icons, shown on the selected tab (the others stay outlined,
// from lucide-react). Same 24 × 24 grid as Lucide so they swap in place.

type P = { size?: number };

const svg = (size: number, children: React.ReactNode) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    {children}
  </svg>
);

export function HomeFilled({ size = 20 }: P) {
  return svg(size, <path d="M3 10.3 11.2 3.4a1.25 1.25 0 0 1 1.6 0L21 10.3V20a1 1 0 0 1-1 1h-5v-6.25a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1V21H4a1 1 0 0 1-1-1z" />);
}

export function WalletFilled({ size = 20 }: P) {
  return svg(
    size,
    <>
      <path d="M5.5 3.5h11a1.5 1.5 0 0 1 1.5 1.5v1.5H5.5a1.5 1.5 0 0 1 0-3z" />
      <path
        fillRule="evenodd"
        d="M3 7.3A2.6 2.6 0 0 0 5.5 8H19a2 2 0 0 1 2 2v1.5h-3.5a2.5 2.5 0 0 0 0 5H21V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM17.5 13h3.5v2h-3.5a1 1 0 0 1 0-2z"
      />
    </>,
  );
}

export function ChartFilled({ size = 20 }: P) {
  return svg(
    size,
    <>
      <rect x="4" y="12" width="4" height="9" rx="1.5" />
      <rect x="10" y="3" width="4" height="18" rx="1.5" />
      <rect x="16" y="8" width="4" height="13" rx="1.5" />
    </>,
  );
}

export function TargetFilled({ size = 20 }: P) {
  // Bullseye: outer disc, a gap, then a solid centre (even-odd rings).
  return svg(
    size,
    <path
      fillRule="evenodd"
      d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zm0 3.5a6 6 0 1 1 0 12 6 6 0 0 1 0-12zm0 2.25a3.75 3.75 0 1 0 0 7.5 3.75 3.75 0 0 0 0-7.5z"
    />,
  );
}
