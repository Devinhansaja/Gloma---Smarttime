/**
 * Provisional Gloma mark (original): a "G" drawn as an orbit with a single
 * connected node — the Gloma Core. Replace with the official logo when the
 * brand kit is available (see docs/DESIGN_SYSTEM.md).
 */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path d="M29.9 10.1A14 14 0 1 0 34 20H21" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square" />
      <circle cx="29.9" cy="10.1" r="2.7" fill="var(--c-cyan)" />
      <circle cx="20" cy="20" r="1.6" fill="currentColor" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={`logo ${className ?? ""}`}>
      <LogoMark size={30} />
      <span className="logo__word">GLOMA</span>
      <span className="visually-hidden">Gloma International</span>
    </span>
  );
}
