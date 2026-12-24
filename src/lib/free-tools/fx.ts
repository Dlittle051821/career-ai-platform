import "server-only";

/**
 * Optional reference exchange rates for the Study Cost Calculator.
 *
 * Off unless NEXTWISE_FX_PROVIDER=ecb. When on, the server reads the European
 * Central Bank's daily euro foreign exchange reference rates (an official,
 * free, published source; updated around 16:00 CET on working days), caches
 * them for 6 hours, and the calculator labels every converted figure with
 * "ECB euro reference rate, <date>". When off, unreachable or malformed, the
 * student enters a rate and its source themselves — nothing is ever made up
 * or called "live".
 *
 * ECB rates are quoted as 1 EUR = x <currency>. The calculator builds exact
 * cross rates from them (money.ts crossRate) for SEK and DKK budgets.
 */
export const FX_PROVIDER_ENV = "NEXTWISE_FX_PROVIDER";
export const ECB_DAILY_URL = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";
export const ECB_INFO_URL = "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html";

export type ReferenceRates = { provider: "ecb"; label: string; date: string; infoUrl: string; eurTo: Record<string, string> };

const RATE = /^\d{1,7}(\.\d{1,6})?$/;

export function parseEcbXml(xml: string): { date: string; eurTo: Record<string, string> } | null {
  const date = /<Cube\s+time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(xml)?.[1];
  if (!date) return null;
  const eurTo: Record<string, string> = {};
  for (const m of xml.matchAll(/<Cube\s+currency=['"]([A-Z]{3})['"]\s+rate=['"]([0-9.]+)['"]\s*\/>/g)) {
    if (RATE.test(m[2])) eurTo[m[1]] = m[2];
  }
  return eurTo.INR ? { date, eurTo } : null;
}

export async function getReferenceRates(env: Readonly<Record<string, string | undefined>> = process.env): Promise<ReferenceRates | null> {
  if (env[FX_PROVIDER_ENV]?.trim().toLowerCase() !== "ecb") return null;
  try {
    const res = await fetch(ECB_DAILY_URL, { next: { revalidate: 21600 }, signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const parsed = parseEcbXml(await res.text());
    if (!parsed) return null;
    return { provider: "ecb", label: "ECB euro foreign exchange reference rate", date: parsed.date, infoUrl: ECB_INFO_URL, eurTo: parsed.eurTo };
  } catch {
    return null;
  }
}
