type P = { className?: string; size?: number };

export function ArrowRight({ className, size = 16 }: P) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M2 8h11M9 3.5 13.5 8 9 12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
    </svg>
  );
}

export function ArrowUpRight({ className, size = 16 }: P) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M4 12 12 4M5.5 4H12v6.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
    </svg>
  );
}

export function Plus({ className, size = 16 }: P) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function PlayPause({ playing, size = 14 }: { playing: boolean; size?: number }) {
  return playing ? (
    <svg width={size} height={size} viewBox="0 0 14 14" aria-hidden="true"><path d="M3 2h3v10H3zM8 2h3v10H8z" fill="currentColor" /></svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1.5v11L12 7z" fill="currentColor" /></svg>
  );
}

/** Solution / ecosystem glyphs — original line icons on a 24px grid. */
export function Glyph({ id, size = 22 }: { id: string; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.3, "aria-hidden": true } as const;
  switch (id) {
    case "ai":
      return (<svg {...common}><circle cx="12" cy="12" r="3" /><circle cx="4" cy="6" r="1.5" /><circle cx="20" cy="6" r="1.5" /><circle cx="4" cy="18" r="1.5" /><circle cx="20" cy="18" r="1.5" /><path d="M5.3 6.8 9.4 10.4M18.7 6.8l-4.1 3.6M5.3 17.2l4.1-3.6M18.7 17.2l-4.1-3.6" /></svg>);
    case "commerce":
      return (<svg {...common}><path d="M3 8h18l-1.6 11H4.6z" /><path d="M8 8a4 4 0 0 1 8 0" /><path d="M9 13h6" /></svg>);
    case "automation":
      return (<svg {...common}><circle cx="12" cy="12" r="7.5" /><path d="M12 4.5V2M12 22v-2.5M4.5 12H2M22 12h-2.5" /><path d="m9.5 12 2 2 3.5-4" /></svg>);
    case "marketing":
      return (<svg {...common}><circle cx="12" cy="12" r="2" /><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14" /></svg>);
    case "technology":
      return (<svg {...common}><path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.5 4l-3 16" /></svg>);
    case "education":
      return (<svg {...common}><path d="m2 9 10-5 10 5-10 5z" /><path d="M6 11v5c3 2.5 9 2.5 12 0v-5M22 9v6" /></svg>);
    default:
      return null;
  }
}
