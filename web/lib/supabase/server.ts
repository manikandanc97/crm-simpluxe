import * as dns from 'dns';
try {
  dns.setDefaultResultOrder('ipv4first');
} catch {}

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { DB_MODE_COOKIE, getSupabasePublicConfig } from './config'

export async function createClient(forceMode?: 'prod' | 'demo') {
  const cookieStore = await cookies()
  const mode =
    forceMode ??
    (cookieStore.get(DB_MODE_COOKIE)?.value === 'demo' ? 'demo' : 'prod')
  const { url, anonKey } = getSupabasePublicConfig(mode)

  return createServerClient(
    url!,
    anonKey!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            const isRememberCookie =
              cookieStore.get('simpluxe_remember_me')?.value === '1' ||
              cookieStore.get('clixpro_remember_me')?.value === '1'
            cookiesToSet.forEach(({ name, value, options }) => {
              const cookieOpts = { ...options }
              if (cookieOpts.maxAge !== 0) {
                if (isRememberCookie) {
                  cookieOpts.maxAge = 30 * 24 * 60 * 60
                } else {
                  delete cookieOpts.maxAge
                  delete cookieOpts.expires
                }
              }
              cookieStore.set(name, value, cookieOpts)
            })
          } catch {
            // The `setAll` method was called from a Server Component.
            // This can be ignored if you have middleware refreshing
            // user sessions.
          }
        },
      },
    }
  )
}
