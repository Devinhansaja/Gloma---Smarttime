type P = { className?: string; size?: number };

const S = ({ size = 16, className, children, vb = 24, sw = 1.7 }: P & { children: React.ReactNode; vb?: number; sw?: number }) => (
  <svg className={className} width={size} height={size} viewBox={`0 0 ${vb} ${vb}`} fill="none" stroke="currentColor"
    strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export const ArrowRight = (p: P) => <S {...p}><path d="M4 12h15M13 6l6 6-6 6" /></S>;
export const ArrowUpRight = (p: P) => <S {...p}><path d="M7 17 17 7M8 7h9v9" /></S>;
export const Plus = (p: P) => <S {...p}><path d="M12 5v14M5 12h14" /></S>;
export const Check = (p: P) => <S {...p}><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.6 2.6L16.5 9" /></S>;
export const Menu = (p: P) => <S {...p}><path d="M4 7h16M4 12h16M4 17h10" /></S>;
export const Close = (p: P) => <S {...p}><path d="M6 6l12 12M18 6 6 18" /></S>;

export function PlayPause({ playing, size = 14 }: { playing: boolean; size?: number }) {
  return playing ? (
    <svg width={size} height={size} viewBox="0 0 14 14" aria-hidden="true"><path d="M3 2h3v10H3zM8 2h3v10H8z" fill="currentColor" /></svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1.5v11L12 7z" fill="currentColor" /></svg>
  );
}

export function WhatsApp({ size = 26 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M12 2a10 10 0 0 0-8.7 14.9L2 22l5.2-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3.1.8.8-3-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.6 2.6 0 0 0 1.7-1.2 2.1 2.1 0 0 0 .2-1.2c-.1-.1-.3-.2-.5-.3Z" />
    </svg>
  );
}

/** Line icons for features and categories. */
const ICONS: Record<string, React.ReactNode> = {
  store: <><path d="M4 10v10h16V10" /><path d="M3 10 5 4h14l2 6" /><path d="M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" /><path d="M10 20v-5h4v5" /></>,
  cartPlus: <><path d="M3 4h2.2l2.1 10.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 7H6.1" /><circle cx="9.5" cy="19.5" r="1.4" /><circle cx="17" cy="19.5" r="1.4" /><path d="M13.5 8.5v4M11.5 10.5h4" /></>,
  bag: <><path d="M5 8h14l-1.2 12.2a1 1 0 0 1-1 .8H7.2a1 1 0 0 1-1-.8z" /><path d="M9 10V6.5a3 3 0 0 1 6 0V10" /></>,
  minus: <path d="M5 12h14" />,
  close: <><path d="M6 6l12 12" /><path d="M18 6 6 18" /></>,
  expand: <><path d="M15 3h6v6" /><path d="M9 21H3v-6" /><path d="M21 3l-7 7" /><path d="M3 21l7-7" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  trash: <><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13M9 7V4h6v3" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></>,
  facebook: <path d="M14 8h3V4h-3a4 4 0 0 0-4 4v2H7v4h3v7h4v-7h3l1-4h-4V8.5a.5.5 0 0 1 .5-.5z" />,
  printer: <><path d="M7 9V3h10v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M7 14h10v7H7z" /></>,
  wallet: <><path d="M4 7a2 2 0 0 1 2-2h12v4" /><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M16 13.5h2" /></>,
  dash: <><rect x="3" y="3" width="8" height="10" rx="1.5" /><rect x="13" y="3" width="8" height="6" rx="1.5" /><rect x="13" y="11" width="8" height="10" rx="1.5" /><rect x="3" y="15" width="8" height="6" rx="1.5" /></>,
  chevron: <path d="m6 9 6 6 6-6" />,
  arrowLeft: <path d="M20 12H5M11 6l-6 6 6 6" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  logout: <><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 17l-5-5 5-5M5 12h11" /></>,
  sliders: <><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></>,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  undo: <><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></>,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  shield: <><path d="M12 3 4.5 6v6c0 4.5 3.2 8 7.5 9 4.3-1 7.5-4.5 7.5-9V6z" /><path d="m9 12 2.2 2.2L15.5 10" /></>,
  coins: <><ellipse cx="9" cy="7" rx="6" ry="3" /><path d="M3 7v4c0 1.7 2.7 3 6 3s6-1.3 6-3V7" /><path d="M3 11v4c0 1.7 2.7 3 6 3 1.1 0 2.1-.1 3-.4" /><circle cx="17.5" cy="16.5" r="4" /><path d="M17.5 14.8v3.4M16 16.5h3" /></>,
  share: <><circle cx="18" cy="5" r="2.6" /><circle cx="6" cy="12" r="2.6" /><circle cx="18" cy="19" r="2.6" /><path d="m8.3 10.8 7.4-4.4M8.3 13.2l7.4 4.4" /></>,
  truck: <><path d="M2 6h11v10H2z" /><path d="M13 9h4.5L21 12.5V16h-8" /><circle cx="6" cy="17.5" r="1.9" /><circle cx="17" cy="17.5" r="1.9" /></>,
  receipt: <><path d="M5 3h14v18l-2.3-1.5L14.3 21 12 19.5 9.7 21l-2.4-1.5L5 21z" /><path d="M8.5 8h7M8.5 11.5h7M8.5 15h4" /></>,
  box: <><path d="m3 7.5 9-4.5 9 4.5-9 4.5z" /><path d="M3 7.5V17l9 4.5 9-4.5V7.5" /><path d="M12 12v9.5" /><path d="m7.5 5.2 9 4.6" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
  tag: <><path d="M3 12V4h8l10 10-8 8z" /><circle cx="7.5" cy="8.5" r="1.4" /></>,
  grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.9-3.9" /></>,
  plane: <><path d="M10.5 13.5 3 11l1.5-1.5 8 .5L17 5.5a2.1 2.1 0 0 1 3 3L15.5 13l.5 8-1.5 1.5-2.5-7.5" /><path d="m6 18 2.5-2.5" /></>,
  leaf: <><path d="M5 19c0-8 5-13 15-14-1 10-6 15-14 15" /><path d="M5 19 13 11" /></>,
  badge: <><circle cx="12" cy="9" r="6" /><path d="m8.5 13.8-1.5 7.2 5-2.5 5 2.5-1.5-7.2" /></>,
  home: <><path d="M3 11 12 4l9 7" /><path d="M5.5 9.5V20h13V9.5" /><path d="M10 20v-6h4v6" /></>,
  kettle: <><path d="M6 20h12l-1.5-10h-9z" /><path d="M8 10a4 4 0 0 1 8 0" /><path d="M16.5 12.5h2a2 2 0 0 1 0 4h-1.4" /><path d="M10 6V4.5h4V6" /></>,
  car: <><path d="M4 16v-4l2-5h12l2 5v4" /><path d="M3 16h18v3H3z" /><circle cx="7.5" cy="19" r="1.5" /><circle cx="16.5" cy="19" r="1.5" /><path d="M4 12h16" /></>,
  phone: <><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M11 18.5h2" /></>,
  watch: <><rect x="6" y="6" width="12" height="12" rx="3" /><path d="M9 6 9.5 2.5h5L15 6M9 18l.5 3.5h5L15 18M12 9.5V12l1.8 1.2" /></>,
  camera: <><path d="M3 8h4l1.5-2.5h7L17 8h4v11H3z" /><circle cx="12" cy="13" r="3.5" /></>,
  shirt: <><path d="M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0Z" /></>,
  sparkle: <><path d="M12 3c.7 4.3 2 5.7 6 6.5-4 .8-5.3 2.2-6 6.5-.7-4.3-2-5.7-6-6.5 4-.8 5.3-2.2 6-6.5Z" /><path d="M19 15.5c.3 1.8.9 2.4 2.5 2.7-1.6.3-2.2.9-2.5 2.8-.3-1.9-.9-2.5-2.5-2.8 1.6-.3 2.2-.9 2.5-2.7Z" /></>,
  toy: <><circle cx="12" cy="13" r="6.5" /><circle cx="6.5" cy="6" r="2.5" /><circle cx="17.5" cy="6" r="2.5" /><circle cx="10" cy="12" r=".6" fill="currentColor" /><circle cx="14" cy="12" r=".6" fill="currentColor" /><path d="M10.5 15.5c1 .8 2 .8 3 0" /></>,
};

export function Icon({ id, size = 24, className }: { id: string; size?: number; className?: string }) {
  return <S size={size} className={className} sw={1.6}>{ICONS[id] ?? ICONS.box}</S>;
}
