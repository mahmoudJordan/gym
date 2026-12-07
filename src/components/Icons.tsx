import type { SVGProps } from 'react'

type P = SVGProps<SVGSVGElement> & { size?: number }
const base = (size: number, p: P) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  ...p,
})

export const IconToday = ({ size = 24, ...p }: P) => (
  <svg {...base(size, p)}><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
)
export const IconProgress = ({ size = 24, ...p }: P) => (
  <svg {...base(size, p)}><path d="M4 19V5M4 19h16" /><path d="M7 15l4-5 3 3 5-7" /></svg>
)
export const IconSettings = ({ size = 24, ...p }: P) => (
  <svg {...base(size, p)}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
)
export const IconCheck = ({ size = 24, ...p }: P) => (
  <svg {...base(size, p)}><path d="M5 12.5l4.5 4.5L19 7" /></svg>
)
export const IconClose = ({ size = 24, ...p }: P) => (
  <svg {...base(size, p)}><path d="M6 6l12 12M18 6L6 18" /></svg>
)
export const IconChevronLeft = ({ size = 24, ...p }: P) => (
  <svg {...base(size, p)}><path d="M15 5l-7 7 7 7" /></svg>
)
export const IconChevronRight = ({ size = 24, ...p }: P) => (
  <svg {...base(size, p)}><path d="M9 5l7 7-7 7" /></svg>
)
export const IconList = ({ size = 24, ...p }: P) => (
  <svg {...base(size, p)}><path d="M4 7h16M4 12h16M4 17h16" /></svg>
)
export const IconInfo = ({ size = 24, ...p }: P) => (
  <svg {...base(size, p)}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>
)
export const IconPlus = ({ size = 24, ...p }: P) => (
  <svg {...base(size, p)}><path d="M12 5v14M5 12h14" /></svg>
)
export const IconMinus = ({ size = 24, ...p }: P) => (
  <svg {...base(size, p)}><path d="M5 12h14" /></svg>
)
export const IconUndo = ({ size = 24, ...p }: P) => (
  <svg {...base(size, p)}><path d="M9 14L4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" /></svg>
)
export const IconFlame = ({ size = 24, ...p }: P) => (
  <svg {...base(size, p)}><path d="M12 3c1 3 4 5 4 9a4 4 0 0 1-8 0c0-1.5.5-2.5 1-3 .3 1.2 1 2 2 2 0-3-1-5 1-8z" /></svg>
)
export const IconTrophy = ({ size = 24, ...p }: P) => (
  <svg {...base(size, p)}><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6" /></svg>
)
export const IconSwap = ({ size = 24, ...p }: P) => (
  <svg {...base(size, p)}><path d="M4 8h13l-3-3M20 16H7l3 3" /></svg>
)
export const IconLater = ({ size = 24, ...p }: P) => (
  <svg {...base(size, p)}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
)
export const IconUp =({ size = 24, ...p }: P) => (
  <svg {...base(size, p)}><path d="M12 19V5M5 12l7-7 7 7" /></svg>
)
export const IconDown = ({ size = 24, ...p }: P) => (
  <svg {...base(size, p)}><path d="M12 5v14M5 12l7 7 7-7" /></svg>
)
export const IconPlay = ({ size = 24, ...p }: P) => (
  <svg {...base(size, p)} fill="currentColor" stroke="none"><path d="M7 5v14l12-7z" /></svg>
)
