import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request: {
      headers: request.headers,
    },
  })

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    // If environment variables are missing during build/runtime, fail safely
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
          const isRememberCookie = request.cookies.get('clixpro_remember_me')?.value === '1'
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

  // refreshing the auth token
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const isPublicAuthRoute =
    request.nextUrl.pathname.startsWith('/login') ||
    request.nextUrl.pathname.startsWith('/register') ||
    request.nextUrl.pathname.startsWith('/forgot-password') ||
    request.nextUrl.pathname.startsWith('/reset-password')

  const isPublicApiRoute =
    request.nextUrl.pathname.startsWith('/api/auth/callback')

  const isPublicRoute =
    isPublicAuthRoute ||
    isPublicApiRoute ||
    request.nextUrl.pathname.startsWith('/onboarding') ||
    request.nextUrl.pathname.startsWith('/invite') ||
    request.nextUrl.pathname.startsWith('/account-deleted')

  // Safety net: if an OAuth authorization code or error lands on `/` or `/login`
  // (for example, if Supabase fell back to Site URL), forward it to `/api/auth/callback`.
  if (
    !user &&
    (request.nextUrl.searchParams.has('code') ||
      (request.nextUrl.pathname === '/' &&
        (request.nextUrl.searchParams.has('error') ||
          request.nextUrl.searchParams.has('error_description')))) &&
    (request.nextUrl.pathname === '/' || request.nextUrl.pathname === '/login')
  ) {
    const callbackUrl = request.nextUrl.clone()
    callbackUrl.pathname = '/api/auth/callback'
    return NextResponse.redirect(callbackUrl)
  }

  // If already authenticated and trying to access login/register, redirect to dashboard
  if (user && isPublicAuthRoute) {
    const url = new URL('/dashboard', request.url)
    const redirectResponse = NextResponse.redirect(url)
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie)
    })
    return redirectResponse
  }

  if (!user && !isPublicRoute) {
    if (request.nextUrl.pathname.startsWith('/api/')) {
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
