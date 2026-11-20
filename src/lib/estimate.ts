import pricing from '../data/prices.json';

type Rule = {
  mode: string;
  rate: number | null;
  minArea: number | null;
  perUnitFixed: number | null;
  perOrderFixed: number | null;
  minimumOrder: number | null;
  installation: string;
  tax: string;
  taxPercent: number | null;
};
type PriceRow = {
  demo: Rule;
  confirmed: Rule;
  demoOverrides: Record<string, Partial<Rule>>;
  confirmedOverrides: Record<string, Partial<Rule>>;
};
export const demoPricing = import.meta.env.PUBLIC_PRICE_MODE !== 'confirmed';
export const formatMoney = (value: number) =>
  pricing.displayCurrency + ' ' + value.toLocaleString('en-KE');
export function estimate(
  slug: string,
  width: number,
  height: number,
  quantity: number,
  variants: string[],
  outsideRange = false,
  demo = demoPricing,
) {
  const row = (pricing.products as Record<string, PriceRow>)[slug];
  const base = row[demo ? 'demo' : 'confirmed'];
  const overrides = row[demo ? 'demoOverrides' : 'confirmedOverrides'];
  const rule = Object.assign(
    {},
    base,
    ...variants.map((v) => overrides[v] || {}),
  );
  const area = (Math.round(width * 100) * Math.round(height * 100)) / 10000;
  const basis = 'Installation: ' + rule.installation + ' · Tax: ' + rule.tax;
  const fallback = {
    amount: null,
    area,
    basis,
    rule,
    status: 'Exact estimate on WhatsApp',
  };
  if (
    !Number.isFinite(area) ||
    width <= 0 ||
    height <= 0 ||
    !Number.isSafeInteger(quantity) ||
    quantity <= 0 ||
    outsideRange ||
    rule.mode === 'quoteOnly' ||
    rule.rate === null ||
    rule.perUnitFixed === null ||
    rule.perOrderFixed === null
  )
    return fallback;
  const cm2 =
    rule.mode === 'unit'
      ? 10000
      : Math.max(
          Math.round(area * 10000),
          Math.round((rule.minArea || 0) * 10000),
        );
  const rateCents = Math.round(rule.rate * 100);
  const unitScaled =
    cm2 * rateCents + Math.round(rule.perUnitFixed * 100) * 10000;
  const orderScaled = Math.max(
    unitScaled * quantity + Math.round(rule.perOrderFixed * 100) * 10000,
    Math.round((rule.minimumOrder || 0) * 100) * 10000,
  );
  if (rule.tax === 'excluded' && rule.taxPercent === null) return fallback;
  const taxBp =
    rule.tax === 'excluded' ? Math.round(rule.taxPercent! * 100) : 0;
  const amount =
    Math.round(
      ((orderScaled / 1000000) * (10000 + taxBp)) / 10000 / pricing.roundTo,
    ) * pricing.roundTo;
  if (!Number.isSafeInteger(amount)) return fallback;
  const complete = rule.tax !== 'unknown' && rule.installation === 'included';
  return {
    amount,
    area,
    basis,
    rule,
    status: demo
      ? 'Illustrative ' + (complete ? 'estimate' : 'subtotal')
      : complete
        ? 'Estimated total'
        : 'Estimated subtotal',
  };
}
