/** Smarttime.lk lockup: the official shield mark (from smarttime.lk) + wordmark set in Poppins. */
export default function Logo({ tone = "dark" }: { tone?: "dark" | "light" }) {
  return (
    <span className={`logo logo--${tone}`}>
      <img src="/brand/mark.png" alt="" width={36} height={32} />
      <span className="logo__word">
        <b>Smart</b> <span>time.lk</span>
      </span>
    </span>
  );
}
