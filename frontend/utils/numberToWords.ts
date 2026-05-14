/**
 * Convertit un montant numérique en lettres (français / anglais).
 * Gère les devises courantes : CDF, USD, EUR, XOF, XAF.
 *
 * Exemple :
 *   numberToWords(1234.56, 'USD', 'fr')
 *     => "mille deux cent trente-quatre dollars américains et cinquante-six cents"
 */

type Locale = 'fr' | 'en';

const FR_UNITS = [
  'zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf',
  'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize',
  'dix-sept', 'dix-huit', 'dix-neuf',
];
const FR_TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];

const EN_UNITS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen',
  'seventeen', 'eighteen', 'nineteen',
];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function frBelow100(n: number): string {
  if (n < 20) return FR_UNITS[n];
  const t = Math.floor(n / 10);
  const u = n % 10;
  if (t === 7 || t === 9) {
    const base = FR_TENS[t];
    return base + '-' + FR_UNITS[10 + u];
  }
  if (u === 0) return FR_TENS[t] + (t === 8 ? 's' : '');
  if (u === 1 && t < 8) return FR_TENS[t] + ' et un';
  return FR_TENS[t] + '-' + FR_UNITS[u];
}

function frBelow1000(n: number): string {
  if (n < 100) return frBelow100(n);
  const h = Math.floor(n / 100);
  const r = n % 100;
  let hs: string;
  if (h === 1) hs = 'cent';
  else hs = FR_UNITS[h] + ' cent' + (r === 0 ? 's' : '');
  return r === 0 ? hs : hs + ' ' + frBelow100(r);
}

function frInteger(n: number): string {
  if (n === 0) return 'zéro';
  const parts: string[] = [];
  const billions = Math.floor(n / 1_000_000_000);
  n = n % 1_000_000_000;
  const millions = Math.floor(n / 1_000_000);
  n = n % 1_000_000;
  const thousands = Math.floor(n / 1000);
  const rest = n % 1000;

  if (billions > 0) parts.push((billions === 1 ? 'un' : frBelow1000(billions)) + ' milliard' + (billions > 1 ? 's' : ''));
  if (millions > 0) parts.push((millions === 1 ? 'un' : frBelow1000(millions)) + ' million' + (millions > 1 ? 's' : ''));
  if (thousands > 0) parts.push(thousands === 1 ? 'mille' : frBelow1000(thousands) + ' mille');
  if (rest > 0) parts.push(frBelow1000(rest));
  return parts.join(' ');
}

function enBelow100(n: number): string {
  if (n < 20) return EN_UNITS[n];
  const t = Math.floor(n / 10);
  const u = n % 10;
  return u === 0 ? EN_TENS[t] : EN_TENS[t] + '-' + EN_UNITS[u];
}

function enBelow1000(n: number): string {
  if (n < 100) return enBelow100(n);
  const h = Math.floor(n / 100);
  const r = n % 100;
  const hs = EN_UNITS[h] + ' hundred';
  return r === 0 ? hs : hs + ' ' + enBelow100(r);
}

function enInteger(n: number): string {
  if (n === 0) return 'zero';
  const parts: string[] = [];
  const billions = Math.floor(n / 1_000_000_000);
  n = n % 1_000_000_000;
  const millions = Math.floor(n / 1_000_000);
  n = n % 1_000_000;
  const thousands = Math.floor(n / 1000);
  const rest = n % 1000;
  if (billions > 0) parts.push(enBelow1000(billions) + ' billion');
  if (millions > 0) parts.push(enBelow1000(millions) + ' million');
  if (thousands > 0) parts.push(enBelow1000(thousands) + ' thousand');
  if (rest > 0) parts.push(enBelow1000(rest));
  return parts.join(' ');
}

interface CurrencyLabels {
  fr: { major: string; majorPlural: string; minor: string; minorPlural: string };
  en: { major: string; majorPlural: string; minor: string; minorPlural: string };
}

const CURRENCIES: Record<string, CurrencyLabels> = {
  USD: {
    fr: { major: 'dollar américain', majorPlural: 'dollars américains', minor: 'cent', minorPlural: 'cents' },
    en: { major: 'US dollar', majorPlural: 'US dollars', minor: 'cent', minorPlural: 'cents' },
  },
  EUR: {
    fr: { major: 'euro', majorPlural: 'euros', minor: 'centime', minorPlural: 'centimes' },
    en: { major: 'euro', majorPlural: 'euros', minor: 'cent', minorPlural: 'cents' },
  },
  CDF: {
    fr: { major: 'franc congolais', majorPlural: 'francs congolais', minor: 'centime', minorPlural: 'centimes' },
    en: { major: 'Congolese franc', majorPlural: 'Congolese francs', minor: 'centime', minorPlural: 'centimes' },
  },
  XOF: {
    fr: { major: 'franc CFA', majorPlural: 'francs CFA', minor: 'centime', minorPlural: 'centimes' },
    en: { major: 'CFA franc', majorPlural: 'CFA francs', minor: 'centime', minorPlural: 'centimes' },
  },
  XAF: {
    fr: { major: 'franc CFA', majorPlural: 'francs CFA', minor: 'centime', minorPlural: 'centimes' },
    en: { major: 'CFA franc', majorPlural: 'CFA francs', minor: 'centime', minorPlural: 'centimes' },
  },
};

function getLabels(currency: string, locale: Locale) {
  const entry = CURRENCIES[currency?.toUpperCase()] || {
    fr: { major: currency, majorPlural: currency, minor: 'centime', minorPlural: 'centimes' },
    en: { major: currency, majorPlural: currency, minor: 'cent', minorPlural: 'cents' },
  };
  return entry[locale];
}

export function numberToWords(amount: number, currency: string, locale: Locale = 'fr'): string {
  if (!Number.isFinite(amount)) return '';
  const isNegative = amount < 0;
  const abs = Math.abs(amount);
  const rounded = Math.round(abs * 100) / 100;
  const major = Math.floor(rounded);
  const minor = Math.round((rounded - major) * 100);

  const toInt = locale === 'fr' ? frInteger : enInteger;
  const labels = getLabels(currency, locale);

  const majorWords = toInt(major);
  const majorLabel = major === 1 ? labels.major : labels.majorPlural;

  let result = `${majorWords} ${majorLabel}`;
  if (minor > 0) {
    const minorWords = toInt(minor);
    const minorLabel = minor === 1 ? labels.minor : labels.minorPlural;
    const connector = locale === 'fr' ? ' et ' : ' and ';
    result += `${connector}${minorWords} ${minorLabel}`;
  }

  if (isNegative) {
    result = (locale === 'fr' ? 'moins ' : 'minus ') + result;
  }

  // Capitalize first letter.
  return result.charAt(0).toUpperCase() + result.slice(1);
}
