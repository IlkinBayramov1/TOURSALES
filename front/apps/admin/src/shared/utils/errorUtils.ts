export function getApiErrorMessage(err: unknown, fallback = 'Gözlənilməz xəta baş verdi.'): string {
  if (!err) return fallback;
  const anyErr = err as {
    response?: { data?: { msg?: string; message?: string; error?: string } };
    message?: string;
  };
  const backendMsg =
    anyErr?.response?.data?.msg ||
    anyErr?.response?.data?.message ||
    anyErr?.response?.data?.error;

  if (typeof backendMsg === 'string' && backendMsg.trim()) {
    return backendMsg.trim();
  }
  if (typeof anyErr?.message === 'string' && anyErr.message.trim()) {
    return anyErr.message.trim();
  }
  return fallback;
}

export function formatAzDate(value?: string | Date | null): string {
  if (!value) return '-';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('az-AZ', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

export function formatAzDateTime(value?: string | Date | null): string {
  if (!value) return '-';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('az-AZ', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatCurrency(value?: number | string | null, currency = 'AZN'): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return `0.00 ${currency}`;
  return `${num.toLocaleString('az-AZ', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}
