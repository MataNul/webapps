/** Small line icons for the quick toggles (24×24, stroked in the current colour). */
const base = {
  width: 18,
  height: 18,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

export const QUICK_ICONS = {
  apparent: (
    <svg {...base}>
      <circle cx="12" cy="12" r="8" strokeDasharray="2.5 2.5" strokeOpacity={0.6} />
      <path d="M12 1.5v6.5" />
      <path d="M9.5 5.5 12 8.5l2.5-3" />
    </svg>
  ),
  lines: (
    <svg {...base}>
      <path d="M3 7c4-3 7 3 11 0s5-2 7-1" />
      <path d="M3 12c4-3 7 3 11 0s5-2 7-1" />
      <path d="M3 17c4-3 7 3 11 0s5-2 7-1" />
    </svg>
  ),
  windy: (
    <svg {...base}>
      <path d="M3 8c2-1 4-1 6 0" strokeOpacity={0.45} />
      <path d="M8 14c2.5-1 5-1 7.5 0" strokeOpacity={0.45} />
      <path d="M4 19.5c2-1 4-1 6 0" strokeOpacity={0.45} />
      <path d="M13 5c2-1 4-1 6 0" strokeOpacity={0.45} />
      <circle cx="10" cy="8.4" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="17" cy="14.4" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="11" cy="19.9" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="20" cy="5.4" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  ),
  cfd: (
    <svg {...base}>
      <path d="M3 4h18v16H3z" strokeOpacity={0.45} />
      <path d="M3 9.3h18M3 14.6h18M9 4v16M15 4v16" strokeOpacity={0.3} />
      <path d="M12 12a2 2 0 1 1 2 2 4 4 0 1 1-4-4" />
    </svg>
  ),
  off: (
    <svg {...base}>
      <circle cx="12" cy="12" r="8" />
      <path d="M6.3 6.3l11.4 11.4" />
    </svg>
  ),
  physics: (
    <svg {...base}>
      <circle cx="9" cy="14" r="1.6" fill="currentColor" />
      <path d="M9 14L19 6M19 6h-4.5M19 6v4.5" />
      <path d="M9 14l-5 5" strokeDasharray="2 2" />
    </svg>
  ),
  helm: (
    <svg {...base}>
      <path d="M12 3v11" />
      <path d="M12 14l-2.5 6h5z" />
      <path d="M5 9a7 7 0 0 1 4-4.4M5 9l-.3-3.2M5 9l3-.6" />
    </svg>
  ),
  chord: (
    <svg {...base}>
      <path d="M4 18C7 8 14 5 20 6" />
      <path d="M4 18L20 6" strokeDasharray="2.5 2" />
    </svg>
  ),
  learn: (
    <svg {...base}>
      <path d="M2 9l10-5 10 5-10 5z" />
      <path d="M6 11v5c3 2.5 9 2.5 12 0v-5" />
      <path d="M22 9v6" />
    </svg>
  ),
  compass: (
    <svg {...base}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 6l2.2 6L12 18l-2.2-6z" />
      <path d="M12 6l2.2 6H9.8z" fill="currentColor" />
    </svg>
  ),
}

export type QuickIcon = keyof typeof QUICK_ICONS
