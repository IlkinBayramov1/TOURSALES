'use client';

import React, { useCallback, useEffect, useMemo } from 'react';
import NextLink, { LinkProps as NextLinkProps } from 'next/link';
import {
  useParams as useNextParams,
  usePathname,
  useRouter,
  useSearchParams as useNextSearchParams,
} from 'next/navigation';

const NAV_STATE_STORAGE_KEY = 'toursales_web_nav_state';

const readStoredNavState = (): any => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(NAV_STATE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const writeStoredNavState = (state: any): void => {
  if (typeof window === 'undefined') return;
  try {
    if (state === undefined || state === null) {
      sessionStorage.removeItem(NAV_STATE_STORAGE_KEY);
    } else {
      sessionStorage.setItem(NAV_STATE_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore storage errors
  }
};

export interface CompatLinkProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>,
    Partial<Pick<NextLinkProps, 'prefetch' | 'replace' | 'scroll' | 'shallow'>> {
  to?: string;
  href?: string;
  state?: any;
  children?: React.ReactNode;
}

export const Link: React.FC<CompatLinkProps> = ({
  to,
  href,
  state,
  onClick,
  children,
  ...rest
}) => {
  const resolvedHref = href ?? to ?? '/';
  return (
    <NextLink
      href={resolvedHref}
      onClick={(e) => {
        if (state !== undefined) {
          writeStoredNavState(state);
        }
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </NextLink>
  );
};

export interface CompatNavLinkProps extends Omit<CompatLinkProps, 'className'> {
  end?: boolean;
  className?: string | ((props: { isActive: boolean }) => string);
}

export const NavLink: React.FC<CompatNavLinkProps> = ({
  to,
  href,
  end = false,
  className,
  ...rest
}) => {
  const pathname = usePathname() || '/';
  const rawTarget = (href ?? to ?? '/').split('?')[0].split('#')[0] || '/';
  const isActive = end
    ? pathname === rawTarget
    : rawTarget === '/'
      ? pathname === '/'
      : pathname === rawTarget || pathname.startsWith(`${rawTarget}/`);

  const resolvedClassName =
    typeof className === 'function'
      ? className({ isActive })
      : [className, isActive ? 'active' : ''].filter(Boolean).join(' ');

  return <Link to={to} href={href} className={resolvedClassName} {...rest} />;
};

export interface CompatNavigateProps {
  to: string;
  replace?: boolean;
  state?: any;
}

export const Navigate: React.FC<CompatNavigateProps> = ({ to, replace = false, state }) => {
  const router = useRouter();
  useEffect(() => {
    if (state !== undefined) {
      writeStoredNavState(state);
    }
    if (replace) {
      router.replace(to);
    } else {
      router.push(to);
    }
  }, [router, to, replace, state]);

  return null;
};

export function useNavigate() {
  const router = useRouter();

  return useCallback(
    (to: string | number, options?: { replace?: boolean; state?: any; scroll?: boolean }) => {
      if (typeof to === 'number') {
        if (to < 0) {
          router.back();
        }
        return;
      }
      if (options?.state !== undefined) {
        writeStoredNavState(options.state);
      } else {
        writeStoredNavState(null);
      }
      if (options?.replace) {
        router.replace(to, { scroll: options?.scroll });
      } else {
        router.push(to, { scroll: options?.scroll });
      }
    },
    [router]
  );
}

export function useLocation() {
  const pathname = usePathname() || '/';
  const searchParams = useNextSearchParams();
  const searchString = searchParams?.toString() || '';
  const search = searchString ? `?${searchString}` : '';

  return useMemo(
    () => ({
      pathname,
      search,
      hash: typeof window !== 'undefined' ? window.location.hash : '',
      state: readStoredNavState(),
      key: `${pathname}${search}`,
    }),
    [pathname, search]
  );
}

export function useParams<T extends Record<string, string | undefined> = Record<string, string | undefined>>(): T {
  const raw = useNextParams();
  return useMemo(() => {
    const normalized: Record<string, string | undefined> = {};
    if (raw && typeof raw === 'object') {
      for (const [k, v] of Object.entries(raw)) {
        normalized[k] = Array.isArray(v) ? v[0] : v;
      }
    }
    return normalized as T;
  }, [raw]);
}

type SearchParamsInit =
  | URLSearchParams
  | string
  | Record<string, string | string[]>
  | ((prev: URLSearchParams) => URLSearchParams);

export function useSearchParams(): [
  URLSearchParams,
  (nextInit: SearchParamsInit, options?: { replace?: boolean; scroll?: boolean }) => void
] {
  const rawSearchParams = useNextSearchParams();
  const pathname = usePathname() || '/';
  const router = useRouter();

  const stableParams = useMemo(
    () => new URLSearchParams(rawSearchParams?.toString() || ''),
    [rawSearchParams]
  );

  const setSearchParams = useCallback(
    (nextInit: SearchParamsInit, options?: { replace?: boolean; scroll?: boolean }) => {
      const current = new URLSearchParams(rawSearchParams?.toString() || '');
      let nextParams: URLSearchParams;

      if (typeof nextInit === 'function') {
        nextParams = nextInit(current);
      } else if (nextInit instanceof URLSearchParams) {
        nextParams = nextInit;
      } else if (typeof nextInit === 'string') {
        nextParams = new URLSearchParams(nextInit);
      } else {
        nextParams = new URLSearchParams();
        for (const [k, v] of Object.entries(nextInit)) {
          if (Array.isArray(v)) {
            v.forEach((item) => nextParams.append(k, item));
          } else if (v !== undefined && v !== null) {
            nextParams.set(k, String(v));
          }
        }
      }

      const qs = nextParams.toString();
      const targetUrl = qs ? `${pathname}?${qs}` : pathname;
      const shouldReplace = options?.replace ?? false;
      const shouldScroll = options?.scroll ?? false;

      if (shouldReplace) {
        router.replace(targetUrl, { scroll: shouldScroll });
      } else {
        router.push(targetUrl, { scroll: shouldScroll });
      }
    },
    [rawSearchParams, pathname, router]
  );

  return [stableParams, setSearchParams];
}
