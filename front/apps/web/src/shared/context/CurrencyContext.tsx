'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { CurrencyCode, CurrencyRate } from '@toursales/types';
import { axiosClient } from '../api/axiosClient';
import { API_ENDPOINTS } from '../api/apiEndpoints';
import { formatCurrency as formatHelper } from '../utils/formatters';

interface CurrencyContextType {
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  setCurrency: (currency: CurrencyCode) => void;
  format: (amountInAzn: number) => string;
  formatPrice: (amountInAzn: number, targetCurrency?: CurrencyCode) => string;
}

const DEFAULT_RATES: Record<CurrencyCode, number> = {
  AZN: 1,
  USD: 1.7,
  EUR: 1.85,
  TRY: 0.05,
  RUB: 0.018,
};

const CurrencyContext = createContext<CurrencyContextType | undefined>(undefined);

export const CurrencyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currency, setCurrencyState] = useState<CurrencyCode>('AZN');
  const [rates, setRates] = useState<Record<CurrencyCode, number>>(DEFAULT_RATES);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem('toursales_currency') as CurrencyCode | null;
      if (saved && saved in DEFAULT_RATES) {
        setCurrencyState(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    const fetchRates = async () => {
      try {
        const res = await axiosClient.get(API_ENDPOINTS.COMMON.CURRENCIES);
        const payload = res.data?.data ?? res.data;
        const parsedMap: Record<string, number> = { AZN: 1 };

        if (Array.isArray(payload)) {
          payload.forEach((r: CurrencyRate) => {
            if (r?.code && typeof r.rateToAZN === 'number' && r.rateToAZN > 0) {
              parsedMap[r.code.toUpperCase()] = r.rateToAZN;
            }
          });
        } else if (payload && typeof payload === 'object') {
          const ratesSource =
            payload.rates && typeof payload.rates === 'object' ? payload.rates : payload;

          if (Array.isArray(ratesSource)) {
            ratesSource.forEach((r: CurrencyRate) => {
              if (r?.code && typeof r.rateToAZN === 'number' && r.rateToAZN > 0) {
                parsedMap[r.code.toUpperCase()] = r.rateToAZN;
              }
            });
          } else if (ratesSource && typeof ratesSource === 'object') {
            Object.entries(ratesSource).forEach(([code, val]) => {
              const numericVal = Number(val);
              if (!Number.isNaN(numericVal) && numericVal > 0) {
                parsedMap[code.toUpperCase()] = numericVal;
              }
            });
          }
        }

        if (Object.keys(parsedMap).length > 1) {
          setRates((prev) => ({ ...prev, ...parsedMap }));
        }
      } catch {
        // Fallback to DEFAULT_RATES
      }
    };
    fetchRates();
  }, []);

  const setCurrency = (c: CurrencyCode) => {
    setCurrencyState(c);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('toursales_currency', c);
      } catch {
        // ignore storage errors
      }
    }
  };

  const formatPrice = (amountInAzn: number, targetCurrency?: CurrencyCode): string => {
    const activeCurr = targetCurrency || currency;
    const rate = rates[activeCurr] || DEFAULT_RATES[activeCurr] || 1;
    return formatHelper(amountInAzn, activeCurr, rate);
  };

  const format = (amountInAzn: number): string => {
    return formatPrice(amountInAzn);
  };

  return (
    <CurrencyContext.Provider value={{ currency, rates, setCurrency, format, formatPrice }}>
      {children}
    </CurrencyContext.Provider>
  );
};

export const useCurrency = (): CurrencyContextType => {
  const context = useContext(CurrencyContext);
  if (!context) {
    throw new Error('useCurrency must be used within a CurrencyProvider');
  }
  return context;
};
