import { CurrencyCode } from '@toursales/types';

export const AZ_MONTHS_LONG = [
  'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'İyun',
  'İyul', 'Avqust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr'
];

export const AZ_MONTHS_SHORT = [
  'Yan', 'Fev', 'Mar', 'Apr', 'May', 'İyn',
  'İyl', 'Avq', 'Sen', 'Okt', 'Noy', 'Dek'
];

export const formatCurrency = (
  amount?: number | null,
  currency: CurrencyCode = 'AZN',
  rateToAzn: number = 1
): string => {
  const safeAmount = (typeof amount === 'number' && !isNaN(amount)) ? amount : 0;
  const safeRate = (typeof rateToAzn === 'number' && !isNaN(rateToAzn) && rateToAzn > 0) ? rateToAzn : 1;
  const converted = currency === 'AZN' ? safeAmount : safeAmount / safeRate;

  const formatted = converted.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  switch (currency) {
    case 'AZN':
      return `${formatted} ₼`;
    case 'USD':
      return `$${formatted}`;
    case 'EUR':
      return `€${formatted}`;
    case 'TRY':
      return `₺${formatted}`;
    case 'RUB':
      return `${formatted} ₽`;
    default:
      return `${formatted} ${currency}`;
  }
};

export const formatDate = (dateString?: string | Date | null): string => {
  if (!dateString) return '';
  const date = typeof dateString === 'string' ? new Date(dateString) : dateString;
  if (!date || isNaN(date.getTime())) return '';
  const day = date.getDate();
  const month = AZ_MONTHS_LONG[date.getMonth()];
  const year = date.getFullYear();
  return `${day} ${month} ${year}`;
};

export const formatDateTime = (dateString?: string | Date | null): string => {
  if (!dateString) return '';
  const date = typeof dateString === 'string' ? new Date(dateString) : dateString;
  if (!date || isNaN(date.getTime())) return '';
  const day = date.getDate();
  const month = AZ_MONTHS_SHORT[date.getMonth()];
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${year}, ${hours}:${minutes}`;
};

