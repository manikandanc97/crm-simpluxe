import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { DB_MODE_COOKIE, getSupabasePublicConfig } from './config'

export const PUBLIC_AUTH_PATHS = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
] as const

export const PUBLIC_PATHS = [
  ...PUBLIC_AUTH_PATHS,
  '/account-deleted',
  '/unauthorized',
  '/verify',
] as const

export const PUBLIC_API_PATHS = [
  '/api/auth/callback',
  '/api/auth/demo-info',
  '/api/auth/login',
  '/api/health',
  '/api/verify',
] as const

function hasSupabaseAuthCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith('sb-') && cookie.name.includes('auth-token') && cookie.value.length > 0)
}

function hasBearerAuthHeader(request: NextRequest): boolean {
  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization')
  return Boolean(authHeader && /^Bearer\s+.+$/i.test(authHeader))
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request: {
      headers: request.headers,
    },
  })

  const { pathname, searchParams } = request.nextUrl

  const isPublicAuthRoute = PUBLIC_AUTH_PATHS.some((p) => pathname.startsWith(p))
  const isPublicApiRoute = PUBLIC_API_PATHS.some((p) => pathname.startsWith(p))
  const isPublicRoute =
    isPublicApiRoute || PUBLIC_PATHS.some((p) => pathname.startsWith(p))

  const hasAuthCookie = hasSupabaseAuthCookie(request)

  // Safety net: if an OAuth authorization code or error lands on `/` or `/login`
  // (for example, if Supabase fell back to Site URL), forward it to `/api/auth/callback`.
  const isOAuthFallback =
    (searchParams.has('code') ||
      (pathname === '/' &&
        (searchParams.has('error') || searchParams.has('error_description')))) &&
    (pathname === '/' || pathname === '/login')

  if (isOAuthFallback && !hasAuthCookie) {
    const callbackUrl = request.nextUrl.clone()
    callbackUrl.pathname = '/api/auth/callback'
    return NextResponse.redirect(callbackUrl)
  }

  // Skip remote getUser() for public API routes
  if (isPublicApiRoute) {
    return supabaseResponse
  }

  // Skip redundant proxy getUser() for /api/* requests carrying Authorization: Bearer
  // (each Route Handler independently verifies the Bearer token)
  if (pathname.startsWith('/api/') && hasBearerAuthHeader(request)) {
    return supabaseResponse
  }

  // Skip remote getUser() for anonymous hits to public auth pages without Supabase auth cookies
  if (isPublicAuthRoute && !hasAuthCookie) {
    return supabaseResponse
  }

  const dbMode =
    request.cookies.get(DB_MODE_COOKIE)?.value === 'demo' ? 'demo' : 'prod'
  let authConfig: ReturnType<typeof getSupabasePublicConfig> | undefined
  try {
    authConfig = getSupabasePublicConfig(dbMode)
  } catch {
    // A stale demo session on a deployment without demo Auth remains isolated.
  }
  const { url: supabaseUrl, anonKey: supabaseAnonKey } = authConfig ?? {}

  if (!supabaseUrl || !supabaseAnonKey) {
    // Fail closed if Supabase auth configuration is missing
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { success: false, error: 'Authentication service is not configured.' },
        { status: 503 }
      )
    }
    if (!isPublicRoute) {
      return NextResponse.redirect(new URL('/login', request.url))
    }
    return supabaseResponse
  }

  const supabase = createServerClient(
    supabaseUrl,
    supabaseAnonKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request: {
              headers: request.headers,
            },
          })
          const isRememberCookie =
            request.cookies.get('simpluxe_remember_me')?.value === '1' ||
            request.cookies.get('clixpro_remember_me')?.value === '1'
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
            supabaseResponse.cookies.set(name, value, cookieOpts)
          })
        },
      },
    }
  )

  // Verify JWT claims locally via JWKS when asymmetric signing keys are enabled.
  // getClaims() calls getSession() first to refresh expiring tokens via cookies
  // and automatically falls back to getUser() on symmetric HS256 tokens.
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims()
  let user: { id: string } | null = claimsData?.claims?.sub
    ? { id: String(claimsData.claims.sub) }
    : null

  // If auth cookies exist but claims verification returned an error (e.g. expired
  // token race or transient JWKS issue), fall back to live getUser() so SSR
  // session refresh can complete without false /login redirects.
  if (!user && hasAuthCookie && claimsError) {
    const {
      data: { user: liveUser },
    } = await supabase.auth.getUser()
    user = liveUser
  }

  // Safety net (when cookies exist but user is invalid/null)
  if (!user && isOAuthFallback) {
    const callbackUrl = request.nextUrl.clone()
    callbackUrl.pathname = '/api/auth/callback'
    return NextResponse.redirect(callbackUrl)
  }

  // If already authenticated and trying to access login/register, redirect to dashboard
  if (user && isPublicAuthRoute) {
    const url = new URL('/', request.url)
    const redirectResponse = NextResponse.redirect(url)
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie)
    })
    return redirectResponse
  }

  if (!user && !isPublicRoute) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }
    // no user, redirect the unauthenticated user to the login page
    const url = new URL('/login', request.url)
    const redirectResponse = NextResponse.redirect(url)
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie)
    })
    return redirectResponse
  }

  return supabaseResponse
}
