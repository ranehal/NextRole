// Salary parsing for free-text scraped salary fields.
//
// The source field is messy: currencies (BDT/Tk/৳, USD/$, AUD, PHP), periods
// (month/hour/year/project), "k" suffixes, Indian digit grouping (1,20,000),
// qualitative text ("Negotiable"), and sometimes a location the scraper put in
// the wrong column ("Dhaka", "Plot 9 Road No. 17, Dhaka 1212").
//
// parseSalary() turns one string into a structured value; the UI shows
// `label` and sorts by `monthlyBdt` (a rough, comparable monthly figure).

const FX_TO_BDT = { BDT: 1, USD: 120, AUD: 78, PHP: 2.1 };
const CURRENCY_SYMBOL = { BDT: '৳', USD: '$', AUD: 'A$', PHP: '₱' };
const PERIOD_TO_MONTHLY = { mo: 1, hr: 160, yr: 1 / 12, project: 1 };
const PERIOD_SUFFIX = { mo: '/mo', hr: '/hr', yr: '/yr', project: '/proj' };

// Something in the text says "this is money", so digits in it are a salary
// rather than a house number or postcode.
const MONEY_SIGNAL = /bdt|bgd|tk\b|tk\.|৳|\$|usd|aud|php|month|\bmo\b|per\s*hour|\/\s*hour|hourly|\/\s*hr\b|year|\byr\b|annum|salary|stipend|payout|\bper\b|\d\s*k\b|\/-|fixed|gross/i;
// Purely numeric ranges with no words at all ("20000–22000", "40,000-50,000").
const BARE_NUMERIC = /^[\d,.\s–—\-+/k]+$/i;

const TEXT_RULES = [
  [/unpaid|stipend:\s*none/i, 'Unpaid'],
  [/negotia|আলোচনা|discussion|fixed after/i, 'Negotiable'],
  [/competitive|attractive|market/i, 'Competitive'],
  [/policy/i, 'As per policy'],
  [/based on|depend|commensurate/i, 'Negotiable'],
  [/stipend|paid/i, 'Paid']
];

function detectCurrency(s) {
  if (/\baud\b/i.test(s)) return 'AUD';
  if (/\bphp\b/i.test(s)) return 'PHP';
  if (/usd|\$/i.test(s)) return 'USD';
  return 'BDT';
}

function detectPeriod(s) {
  if (/per\s*hour|\/\s*hour|hourly|\/\s*hr\b/i.test(s)) return 'hr';
  if (/year|\byr\b|annum|annual/i.test(s)) return 'yr';
  if (/project/i.test(s)) return 'project';
  if (/month|\bmo\b/i.test(s)) return 'mo';
  return null;
}

function extractNumbers(s, period) {
  const out = [];
  // Not preceded by a letter, so codes like "W2" or "Dhaka-1229" don't count.
  const re = /(?<![A-Za-z\d.,])(\d[\d,]*(?:\.\d+)?)\s*(k\b)?/gi;
  let m;
  while ((m = re.exec(s)) !== null) {
    const value = parseFloat(m[1].replace(/,/g, ''));
    if (!isFinite(value)) continue;
    out.push({ value, k: Boolean(m[2]) });
  }
  // A "k" on one end of a range applies to a small bare number at the other
  // ("20-30K" means 20k–30k).
  const anyK = out.some((n) => n.k);
  const nums = out.map((n) => (n.k || (anyK && n.value < 1000) ? n.value * 1000 : n.value));
  // Drop incidental small numbers ("3-month probation", "W2") unless hourly.
  return nums.filter((v) => v > 0 && (period === 'hr' || v >= 100));
}

function compact(v) {
  if (v >= 1000) {
    const k = v / 1000;
    const r = k >= 100 ? Math.round(k) : Math.round(k * 10) / 10;
    return `${r}k`;
  }
  return String(Math.round(v * 100) / 100);
}

/**
 * @returns {{ kind: 'amount'|'text'|'none', label: string, min: number|null,
 *   max: number|null, currency: string|null, period: string|null,
 *   monthlyBdt: number|null, raw: string }}
 */
export function parseSalary(input) {
  const raw = String(input ?? '').trim();
  const none = { kind: 'none', label: '—', min: null, max: null, currency: null, period: null, monthlyBdt: null, raw };
  if (!raw || /^(n\/a|not specified|undisclosed)$/i.test(raw)) return none;

  // Several bands separated by ';' (probation vs. confirmed, levels): use the first.
  const first = raw.split(';')[0];
  const hasDigits = /\d/.test(first);
  const isMoney = hasDigits && (MONEY_SIGNAL.test(first) || BARE_NUMERIC.test(first));

  if (isMoney) {
    const currency = detectCurrency(first);
    // Numbers inside parentheses are usually conditions ("up to 22,000 after
    // confirmation"); periods inside them ("(Monthly)") still count.
    const outside = first.replace(/\([^)]*\)/g, ' ');
    let period = detectPeriod(first);
    const nums = extractNumbers(outside, period).slice(0, 2);
    if (nums.length) {
      let [min, max = nums[0]] = nums;
      if (min > max) [min, max] = [max, min];
      // Large USD figures with no stated period are annual ("$45,000-65,000").
      if (!period) period = currency !== 'BDT' && max >= 20000 ? 'yr' : 'mo';

      const upTo = /up\s*to|upto/i.test(outside);
      const from = /^\s*from\b/i.test(first);
      const plus = /\d\s*\+/.test(outside);
      const sym = CURRENCY_SYMBOL[currency];
      const suffix = currency === 'BDT' && period === 'mo' ? '' : PERIOD_SUFFIX[period];

      let label;
      if (upTo) label = `≤${sym}${compact(max)}`;
      else if (compact(min) === compact(max)) label = `${sym}${compact(min)}${from || plus ? '+' : ''}`;
      else label = `${sym}${compact(min)}–${compact(max)}${plus ? '+' : ''}`;
      label += suffix;

      const basis = upTo ? max : from ? min : (min + max) / 2;
      const monthlyBdt = Math.round(basis * FX_TO_BDT[currency] * PERIOD_TO_MONTHLY[period]);
      return { kind: 'amount', label, min: upTo ? null : min, max, currency, period, monthlyBdt, raw };
    }
  }

  for (const [re, label] of TEXT_RULES) {
    if (re.test(raw)) return { ...none, kind: 'text', label };
  }
  // No salary information: usually a location placed in the wrong column.
  return none;
}

/** Comparator: amounts by monthly value, then qualitative text, then missing. */
export function compareSalary(a, b) {
  const rank = (p) => (p.kind === 'amount' ? 2 : p.kind === 'text' ? 1 : 0);
  const r = rank(a) - rank(b);
  if (r !== 0) return r;
  if (a.kind === 'amount') return a.monthlyBdt - b.monthlyBdt;
  return a.label.localeCompare(b.label);
}
