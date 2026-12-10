/** 20px line icons matching the Figma icon components. Decorative: pair them with visible text or an aria-label. */
type P = { className?: string };
const base = { width: 20, height: 20, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

export const IconConsole = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="3" y="3" width="6" height="6" rx="1.5" />
    <rect x="11" y="3" width="6" height="6" rx="1.5" />
    <rect x="3" y="11" width="6" height="6" rx="1.5" />
    <rect x="11" y="11" width="6" height="6" rx="1.5" />
  </svg>
);
export const IconTopology = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M5 5 15 6 10 15Z" />
    <circle cx="5" cy="5" r="2.5" fill="currentColor" stroke="none" />
    <circle cx="15" cy="6" r="2.5" fill="currentColor" stroke="none" />
    <circle cx="10" cy="15" r="2.5" fill="currentColor" stroke="none" />
  </svg>
);
export const IconReplay = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="10" cy="10" r="7.25" />
    <path d="M8.5 7 13.5 10 8.5 13Z" fill="currentColor" stroke="none" />
  </svg>
);
export const IconGlobe = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="10" cy="10" r="7.25" />
    <ellipse cx="10" cy="10" rx="3" ry="7.25" />
    <path d="M2.75 10h14.5" />
  </svg>
);
export const IconPlugins = ({ className }: P) => (
  <svg {...base} className={className}>
    <rect x="3" y="3" width="6" height="6" rx="1.5" />
    <rect x="3" y="11" width="6" height="6" rx="1.5" />
    <rect x="11" y="11" width="6" height="6" rx="1.5" />
    <rect x="11.5" y="2.5" width="5" height="5" rx="1.25" transform="rotate(45 14 5)" />
  </svg>
);
export const IconSettings = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="10" cy="10" r="3" />
    <circle cx="10" cy="10" r="7" strokeWidth="2" strokeDasharray="2.2 1.8" />
  </svg>
);
export const IconSearch = ({ className }: P) => (
  <svg {...base} className={className}>
    <circle cx="9" cy="9" r="5" />
    <path d="m12.8 12.8 4.2 4.2" />
  </svg>
);
export const IconPlus = ({ className }: P) => (
  <svg {...base} className={className} strokeWidth={1.75}>
    <path d="M10 4v12M4 10h12" />
  </svg>
);
export const IconMinus = ({ className }: P) => (
  <svg {...base} className={className} strokeWidth={1.75}>
    <path d="M4 10h12" />
  </svg>
);
export const IconFit = ({ className }: P) => (
  <svg {...base} className={className}>
    <path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" />
  </svg>
);
export const IconChevron = ({ className }: P) => (
  <svg {...base} className={className} strokeWidth={1.75}>
    <path d="m8 5 5 5-5 5" />
  </svg>
);
export const IconCheck = ({ className }: P) => (
  <svg {...base} className={className} strokeWidth={2}>
    <path d="m5 10.5 3.5 3.5L15 6.5" />
  </svg>
);
