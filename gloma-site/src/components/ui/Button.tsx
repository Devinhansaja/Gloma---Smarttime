import { ArrowRight } from "./Icons";

type Props = {
  href: string;
  children: React.ReactNode;
  variant?: "primary" | "ghost";
  external?: boolean;
  className?: string;
};

/** Magnetic call-to-action link. Magnetism is attached globally by MotionProvider via [data-magnetic]. */
export function Button({ href, children, variant = "primary", external, className }: Props) {
  return (
    <a
      href={href}
      className={`btn btn--${variant} ${className ?? ""}`}
      data-magnetic
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      <span className="btn__label">{children}</span>
      <span className="btn__icon" aria-hidden="true"><ArrowRight /></span>
      {external && <span className="visually-hidden"> (opens in a new tab)</span>}
    </a>
  );
}
