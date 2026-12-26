import { createBrowserClient } from '@supabase/ssr';
import { DB_MODE_COOKIE, getEffectiveTargetMode, getSupabasePublicConfig, type SupabaseTargetMode } from './config';

function parseCookies(cookieHeader: string): Array<{ name: string; value: string }> {
  if (!cookieHeader) return [];
  return cookieHeader
    .split(';')
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => {
      const idx = c.indexOf('=');
      if (idx === -1) return { name: c, value: '' };
      return {
        name: c.slice(0, idx).trim(),
        value: c.slice(idx + 1).trim(),
      };
    });
}

interface CookieSerializeOptions {
  path?: string;
  sameSite?: boolean | string;
  secure?: boolean;
  maxAge?: number;
  domain?: string;
  expires?: Date | string;
  httpOnly?: boolean;
  partitioned?: boolean;
}

function serializeCookie(name: string, value: string, options: CookieSerializeOptions = {}): string {
  let cookieStr = `${name}=${value}; Path=${options.path || '/'}; SameSite=${options.sameSite || 'Lax'}`;
  if (options.secure || (typeof window !== 'undefined' && window.location.protocol === 'https:')) {
    cookieStr += '; Secure';
  }
  if (typeof options.maxAge === 'number') {
    cookieStr += `; Max-Age=${options.maxAge}`;
  }
  if (options.domain) {
    cookieStr += `; Domain=${options.domain}`;
  }
  return cookieStr;
}

function getBrowserDbMode(): SupabaseTargetMode {
  if (typeof document === 'undefined') return 'prod';
  const cookies = parseCookies(document.cookie);
  const modeCookie = cookies.find((c) => c.name === DB_MODE_COOKIE);
  return modeCookie?.value === 'demo' ? 'demo' : 'prod';
}

function initBrowserClient(mode: SupabaseTargetMode) {
  const { url, anonKey } = getSupabasePublicConfig(mode);
  return createBrowserClient(
    url!,
    anonKey!,
    {
      isSingleton: false,
      cookies: {
        getAll() {
          if (typeof document === 'undefined') return [];
          return parseCookies(document.cookie);
        },
        setAll(cookiesToSet) {
          if (typeof document === 'undefined') return;
          const isRemembered =
            typeof window !== 'undefined' &&
            (localStorage.getItem('simpluxe_remember_me') === '1' ||
              localStorage.getItem('clixpro_remember_me') === '1');

          if (isRemembered) {
            document.cookie = serializeCookie('simpluxe_remember_me', '1', {
              maxAge: 30 * 24 * 60 * 60,
              path: '/',
              sameSite: 'Lax',
            });
          } else {
            document.cookie = serializeCookie('simpluxe_remember_me', '', {
              maxAge: 0,
              path: '/',
              sameSite: 'Lax',
            });
          }
          document.cookie = serializeCookie('clixpro_remember_me', '', {
            maxAge: 0,
            path: '/',
            sameSite: 'Lax',
          });

          cookiesToSet.forEach(({ name, value, options }) => {
            const cookieOpts = { ...options };
            const isDeleting =
              cookieOpts.maxAge === 0 ||
              value === '' ||
              (cookieOpts.expires && new Date(cookieOpts.expires).getTime() <= Date.now());

            if (isDeleting) {
              // Explicit cookie removal
              cookieOpts.maxAge = 0;
            } else if (isRemembered) {
              // 30 days persistent cookie
              cookieOpts.maxAge = 30 * 24 * 60 * 60;
            } else {
              // Session cookie (cleared when browser session ends)
              delete cookieOpts.maxAge;
              delete cookieOpts.expires;
            }
            document.cookie = serializeCookie(name, value, cookieOpts);
          });
        },
      },
    }
  );
}

let prodClientInstance: ReturnType<typeof initBrowserClient> | null = null;
let demoClientInstance: ReturnType<typeof initBrowserClient> | null = null;

export function createClient(modeOverride?: SupabaseTargetMode) {
  const mode = getEffectiveTargetMode(modeOverride ?? getBrowserDbMode());

  if (typeof window !== 'undefined') {
    if (mode === 'demo' && demoClientInstance) return demoClientInstance;
    if (mode === 'prod' && prodClientInstance) return prodClientInstance;
  }

  const client = initBrowserClient(mode);

  if (typeof window !== 'undefined') {
    if (mode === 'demo') {
      demoClientInstance = client;
    } else {
      prodClientInstance = client;
    }
  }

  return client;
}
