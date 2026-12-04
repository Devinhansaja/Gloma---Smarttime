/** Money is integer cents (LKR × 100). Parsing works on the string, never through floating point. */

const MAX_CENTS = 100_000_000_00; // LKR 100 million: far above any single product price

/** "1,250.5" → 125050. Returns null for anything that is not a plain positive amount with at most 2 decimals. */
export function parseLkr(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const s = String(input).trim().replace(/^(rs\.?|lkr)\s*/i, "").replace(/,/g, "");
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return cents > MAX_CENTS ? null : cents;
}

/** 125050 → "Rs 1,250.50" (decimals only when needed). */
export function formatLkr(cents: number): string {
  const neg = cents < 0, abs = Math.abs(cents);
  const rupees = Math.floor(abs / 100), c = abs % 100;
  const whole = rupees.toLocaleString("en-US");
  return `${neg ? "−" : ""}Rs ${whole}${c ? "." + String(c).padStart(2, "0") : ""}`;
}

/** 125050 → "1250.50" for form inputs. */
export const centsToInput = (cents: number) => `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
