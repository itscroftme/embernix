// Contract for public.admin_analytics_report(date, date).
// The browser never receives individual visitor identifiers.
export type AnalyticsTotals = {
  events: number;
  visitors: number;
  page_views: number;
  product_viewers: number;
  checkout_browsers: number;
  converted_browsers: number;
  conversion_percent: number | null;
  paid_orders: number;
  revenue_cents: number;
};

export type AnalyticsDay = {
  day: string;
  visitors: number;
  page_views: number;
  paid_orders: number;
  revenue_cents: number;
};

type AnalyticsRank = { path: string; views: number };

export type AnalyticsReport = {
  start: string;
  end: string;
  totals: AnalyticsTotals;
  daily: AnalyticsDay[];
  categories: AnalyticsRank[];
  products: AnalyticsRank[];
};

type ReportPeriod = { start: string; end: string; days: string[] };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function rank(value: unknown): value is AnalyticsRank {
  return record(value) && typeof value.path === 'string' && count(value.views);
}

/** Reject malformed, partial or mismatched responses rather than displaying false zeros. */
export function parseAnalyticsReport(value: unknown, period: ReportPeriod): AnalyticsReport | null {
  if (!record(value) || value.start !== period.start || value.end !== period.end) return null;

  const totals = value.totals;
  if (!record(totals) ||
      !count(totals.events) || !count(totals.visitors) ||
      !count(totals.page_views) || !count(totals.product_viewers) ||
      !count(totals.checkout_browsers) || !count(totals.converted_browsers) ||
      !count(totals.paid_orders) || !count(totals.revenue_cents)) return null;

  const conversion = totals.conversion_percent;
  if (totals.converted_browsers > totals.checkout_browsers ||
      (totals.checkout_browsers === 0 ? conversion !== null :
        typeof conversion !== 'number' || !Number.isFinite(conversion) ||
        conversion < 0 || conversion > 100)) return null;

  const daily = value.daily;
  if (!Array.isArray(daily) || daily.length !== period.days.length ||
      !daily.every((d, i) => record(d) && d.day === period.days[i] &&
        count(d.visitors) && count(d.page_views) &&
        count(d.paid_orders) && count(d.revenue_cents))) return null;

  if (!Array.isArray(value.categories) || !value.categories.every(rank) ||
      !Array.isArray(value.products) || !value.products.every(rank) ||
      value.products.length > 30) return null;

  return value as AnalyticsReport;
}
