/**
 * Exact money arithmetic for the Free Tools (no floating point anywhere).
 *
 * An amount is an integer number of minor units (cents, paise, öre) held as a
 * BigInt, in one currency. Every currency used here has two decimals. A rate
 * is an exact fraction (numerator/denominator BigInts) built from the decimal
 * text a source publishes ("105.5965"), so a conversion is one multiplication
 * and one division with a single, documented rounding step: half away from
 * zero, to the target currency's minor unit.
 */

export const CURRENCIES = ["EUR", "SEK", "DKK", "INR", "GBP", "USD", "CAD", "AUD", "CHF", "NOK", "PLN", "CZK"] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

export function isCurrencyCode(v: unknown): v is CurrencyCode {
  return typeof v === "string" && (CURRENCIES as readonly string[]).includes(v);
}

export type Money = { readonly currency: CurrencyCode; readonly minor: bigint };

export type Rate = { readonly num: bigint; readonly den: bigint };

const DECIMAL = /^\s*(-)?(\d{1,15})(?:\.(\d{1,8}))?\s*$/;

/** Parses user or source text such as "1,234.50", "1 234,50" is NOT accepted (ambiguous). Returns null when invalid. */
export function parseAmount(text: string, currency: CurrencyCode): Money | null {
  const cleaned = text.replace(/[,\u00a0\u202f_ ]/g, "");
  if (cleaned === "") return null;
  const m = DECIMAL.exec(cleaned);
  if (!m) return null;
  const [, neg, whole, frac = ""] = m;
  if (frac.length > 2) return null;
  const minor = BigInt(whole) * BigInt(100) + BigInt((frac + "00").slice(0, 2));
  return { currency, minor: neg ? -minor : minor };
}

/** Parses a non-negative amount; empty input counts as zero (an unfilled optional cost). */
export function parseCostOrZero(text: string | undefined, currency: CurrencyCode): Money | null {
  if (text === undefined || text.trim() === "") return { currency, minor: BigInt(0) };
  const m = parseAmount(text, currency);
  if (!m || m.minor < BigInt(0)) return null;
  return m;
}

/** Parses a published decimal rate ("105.5965") into an exact fraction. */
export function parseRate(text: string): Rate | null {
  const m = DECIMAL.exec(text.replace(/,/g, ""));
  if (!m || m[1]) return null;
  const frac = m[3] ?? "";
  const num = BigInt(m[2] + frac);
  const den = BigInt(10) ** BigInt(frac.length);
  if (num === BigInt(0)) return null;
  return { num, den };
}

export const money = (currency: CurrencyCode, minor: bigint): Money => ({ currency, minor });
export const zero = (currency: CurrencyCode): Money => ({ currency, minor: BigInt(0) });

function same(a: Money, b: Money): void {
  if (a.currency !== b.currency) throw new Error(`currency mismatch: ${a.currency} vs ${b.currency}`);
}

export function add(a: Money, b: Money): Money {
  same(a, b);
  return { currency: a.currency, minor: a.minor + b.minor };
}

export function sub(a: Money, b: Money): Money {
  same(a, b);
  return { currency: a.currency, minor: a.minor - b.minor };
}

export function sum(currency: CurrencyCode, items: readonly Money[]): Money {
  return items.reduce((acc, m) => add(acc, m), zero(currency));
}

/** Multiplies by a whole number (months, years). */
export function times(a: Money, n: number | bigint): Money {
  const k = typeof n === "bigint" ? n : BigInt(Math.trunc(n));
  return { currency: a.currency, minor: a.minor * k };
}

/** Divides with half-away-from-zero rounding. */
function divRound(n: bigint, d: bigint): bigint {
  if (d <= BigInt(0)) throw new Error("division by a non-positive number");
  const neg = n < BigInt(0);
  const abs = neg ? -n : n;
  const q = (abs * BigInt(2) + d) / (BigInt(2) * d);
  return neg ? -q : q;
}

/** a × (num/den), rounded once. Used for percentages (num=pct, den=100) and conversions. */
export function scale(a: Money, num: bigint, den: bigint, currency: CurrencyCode = a.currency): Money {
  return { currency, minor: divRound(a.minor * num, den) };
}

/** Converts with "1 unit of `from` = rate units of `to`". */
export function convert(a: Money, rate: Rate, to: CurrencyCode): Money {
  return scale(a, rate.num, rate.den, to);
}

/** Cross rate from two rates against the same base (e.g. ECB: EUR→INR and EUR→SEK give SEK→INR). */
export function crossRate(baseToTarget: Rate, baseToSource: Rate): Rate {
  return { num: baseToTarget.num * baseToSource.den, den: baseToTarget.den * baseToSource.num };
}

export function isNegative(a: Money): boolean {
  return a.minor < BigInt(0);
}

export function max0(a: Money): Money {
  return a.minor < BigInt(0) ? zero(a.currency) : a;
}

const LOCALE: Partial<Record<CurrencyCode, string>> = { INR: "en-IN" };

/** "EUR 12,345.00" — the code form used in exports (always readable in the PDF's Latin-1 font). */
export function formatCode(a: Money): string {
  const neg = a.minor < BigInt(0);
  const abs = neg ? -a.minor : a.minor;
  const whole = (abs / BigInt(100)).toLocaleString(LOCALE[a.currency] ?? "en-GB");
  const cents = (abs % BigInt(100)).toString().padStart(2, "0");
  return `${neg ? "-" : ""}${a.currency} ${whole}.${cents}`;
}

const SYMBOL: Partial<Record<CurrencyCode, string>> = { EUR: "€", INR: "₹", GBP: "£", USD: "$" };

/** "€12,345.00" on screen (symbol where unambiguous, otherwise the code). */
export function formatDisplay(a: Money): string {
  const symbol = SYMBOL[a.currency];
  if (!symbol) return formatCode(a);
  const neg = a.minor < BigInt(0);
  const abs = neg ? -a.minor : a.minor;
  const whole = (abs / BigInt(100)).toLocaleString(LOCALE[a.currency] ?? "en-GB");
  const cents = (abs % BigInt(100)).toString().padStart(2, "0");
  return `${neg ? "−" : ""}${symbol}${whole}.${cents}`;
}

/** Plain decimal text for inputs and saved drafts ("12345.00"). */
export function toDecimalString(a: Money): string {
  const neg = a.minor < BigInt(0);
  const abs = neg ? -a.minor : a.minor;
  return `${neg ? "-" : ""}${abs / BigInt(100)}.${(abs % BigInt(100)).toString().padStart(2, "0")}`;
}

/** Share of a in total, as a whole percentage for chart widths (display only, never used in totals). */
export function percentOf(a: Money, total: Money): number {
  same(a, total);
  if (total.minor <= BigInt(0)) return 0;
  return Number((a.minor * BigInt(10000)) / total.minor) / 100;
}
