// One small icon set, one stroke. Decorative only: every icon sits next to words.
const PATHS = {
  check: 'M4 12.5l5 5L20 6.5',
  cross: 'M6 6l12 12M18 6L6 18',
  minus: 'M6 12h12',
  question: 'M9 9.2a3 3 0 1 1 4.6 2.5c-1 .7-1.6 1.2-1.6 2.5M12 18h.01',
  alert: 'M12 4l9 16H3zM12 10v4M12 17h.01',
  dots: 'M6 12h.01M12 12h.01M18 12h.01',
  right: 'M5 12h14M13 6l6 6-6 6',
  left: 'M19 12H5M11 6l-6 6 6 6',
  play: 'M8 5l11 7-11 7z',
  pause: 'M9 5v14M15 5v14',
  restart: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5',
  laptop: 'M5 5h14v10H5zM2.5 19h19',
  phone: 'M8 3h8v18H8zM11.5 18h1',
  keyboard: 'M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8',
  mouse: 'M12 3a5 5 0 0 1 5 5v8a5 5 0 0 1-10 0V8a5 5 0 0 1 5-5zM12 7v3',
  slip: 'M6 18L17 7M17 7h-6M17 7v6M4 20h.01',
  zoom: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM16.2 16.2L21 21M8 11h6M11 8v6',
  twice: 'M8 4v7M8 11l-3-3M8 11l3-3M16 4v7M16 11l-3-3M16 11l3-3M5 19h14',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  code: 'M9 7l-5 5 5 5M15 7l5 5-5 5',
  person: 'M12 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM5 20c.6-4 3.4-6 7-6s6.400 2 7 6',
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}
