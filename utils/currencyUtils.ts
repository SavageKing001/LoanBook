export const CURRENCIES = [
  { code: 'INR', symbol: '₹',   name: 'Indian Rupee' },
  { code: 'USD', symbol: '$',   name: 'US Dollar' },
  { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham' },
  { code: 'SGD', symbol: 'S$',  name: 'Singapore Dollar' },
  { code: 'GBP', symbol: '£',   name: 'British Pound' },
  { code: 'EUR', symbol: '€',   name: 'Euro' },
  { code: 'SAR', symbol: '﷼',  name: 'Saudi Riyal' },
];

export function getCurrencySymbol(code: string): string {
  return CURRENCIES.find(c => c.code === code)?.symbol ?? '₹';
}

export function formatAmount(amount: number, currency: string = 'INR'): string {
  const n = Number(amount) || 0;
  const sym = getCurrencySymbol(currency);
  if (currency === 'INR') {
    if (n >= 10000000) return `${sym}${(n / 10000000).toFixed(1)}Cr`;
    if (n >= 100000)   return `${sym}${(n / 100000).toFixed(1)}L`;
    if (n >= 1000)     return `${sym}${(n / 1000).toFixed(1)}K`;
    return `${sym}${n.toLocaleString('en-IN')}`;
  }
  if (n >= 1000000) return `${sym}${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000)    return `${sym}${(n / 1000).toFixed(1)}K`;
  return `${sym}${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
