import { createBrowserClient } from '@supabase/ssr';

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

function initBrowserClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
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

let clientInstance: ReturnType<typeof initBrowserClient> | null = null;

export function createClient() {
  if (typeof window !== 'undefined' && clientInstance) {
    return clientInstance;
  }

  const client = initBrowserClient();

  if (typeof window !== 'undefined') {
    clientInstance = client;
  }

  return client;
}
