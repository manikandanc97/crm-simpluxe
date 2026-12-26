import * as dns from 'dns'
try {
  dns.setDefaultResultOrder('ipv4first')
} catch {}

import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { isApprovedAuthOrigin, sanitizeRedirectPath } from '@/shared/lib/auth/redirect'
import prisma from '@/lib/server/prisma'
import { invalidateAuthContextCache } from '@/lib/server/auth-context'
import { getSupabasePublicConfig } from '@/lib/supabase/config'
import {
  isAuthorizedOwnerUser,
  isOwnerConfigured,
} from '@/lib/server/auth/owner'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const revalidate = 0

function authDiagnostic(stage: string, category?: string) {
  if (process.env.NODE_ENV === 'development') {
    console.info('[oauth callback]', stage, category || '')
  }
}

function exchangeErrorCategory(message: string): string {
  const lower = message.toLowerCase()
  if (lower.includes('code verifier')) return 'pkce_verifier'
  if (lower.includes('invalid api key') || lower.includes('invalid jwt')) return 'project_key'
  if (lower.includes('expired') || lower.includes('already used')) return 'expired_or_reused_code'
  if (lower.includes('fetch failed')) return 'network'
  if (lower.includes('invalid')) return 'invalid_code_or_config'
  return 'other'
}

function getSafeOrigin(request: NextRequest): string {
  const requestUrl = new URL(request.url)
  const forwardedHost = request.headers.get('x-forwarded-host')
  const forwardedProto = request.headers.get('x-forwarded-proto') || 'https'

  if (forwardedHost && /^[a-zA-Z0-9.-]+(:\d+)?$/.test(forwardedHost)) {
    const proto = forwardedProto.split(',')[0].trim() === 'http' ? 'http' : 'https'
    const candidate = `${proto}://${forwardedHost}`
    if (isApprovedAuthOrigin(candidate)) {
      return candidate
    }
  }

  return requestUrl.origin
}

function redirectToLoginWithError(origin: string, message: string): NextResponse {
  const loginUrl = new URL('/login', origin)
  loginUrl.searchParams.set('error', message)
  const response = NextResponse.redirect(loginUrl)
  response.headers.set('Cache-Control', 'no-store')
  return response
}

function mapOAuthError(errorParam: string | null, errorDescription: string | null): string {
  const normalized = `${errorParam || ''} ${errorDescription || ''}`.toLowerCase()

  if (normalized.includes('access_denied') || normalized.includes('cancel')) {
    return 'Google sign-in was cancelled. Please try again.'
  }

  if (errorDescription) {
    return errorDescription.slice(0, 200)
  }

  if (errorParam) {
    return `Google authentication failed (${errorParam}). Please try again.`
  }

  return 'Google authentication failed. Please try again.'
}

function mapExchangeError(message: string): string {
  const lower = message.toLowerCase()
  if (lower.includes('invalid api key') || lower.includes('invalid jwt')) {
    return 'Authentication service configuration is invalid. Please contact support.'
  }
  if (lower.includes('fetch failed')) {
    return 'Unable to communicate with authentication service. Please try again.'
  }
  if (
    lower.includes('code verifier') ||
    lower.includes('invalid') ||
    lower.includes('expired') ||
    lower.includes('already used')
  ) {
    return 'Your sign-in session expired or was invalid. Please try signing in again.'
  }
  return message.slice(0, 200) || 'Authentication failed. Please try again.'
}

export async function GET(request: NextRequest) {
  authDiagnostic('reached')
  const origin = getSafeOrigin(request)
  const requestUrl = new URL(request.url)
  const code = requestUrl.searchParams.get('code')
  const errorParam = requestUrl.searchParams.get('error')
  const errorDescription = requestUrl.searchParams.get('error_description')
  const nextPath = sanitizeRedirectPath(requestUrl.searchParams.get('next'), '/')

  if (errorParam || errorDescription) {
    authDiagnostic('provider_error')
    return redirectToLoginWithError(origin, mapOAuthError(errorParam, errorDescription))
  }

  if (!code) {
    authDiagnostic('missing_code')
    return redirectToLoginWithError(
      origin,
      'No authentication code was received. Please try signing in again.'
    )
  }

  let supabaseUrl: string | undefined
  let supabaseAnonKey: string | undefined
  try {
    // Owner OAuth always uses the primary configuration; local development
    // resolves the primary config to the verified non-production demo project.
    const config = getSupabasePublicConfig('prod')
    supabaseUrl = config.url
    supabaseAnonKey = config.anonKey
  } catch {
    supabaseUrl = undefined
    supabaseAnonKey = undefined
  }

  if (!supabaseUrl || !supabaseAnonKey) {
    authDiagnostic('missing_config')
    return redirectToLoginWithError(
      origin,
      'Authentication service is not configured. Please contact support.'
    )
  }

  const cookiesToApply: Array<{
    name: string
    value: string
    options?: Record<string, unknown>
  }> = []

  const isRememberCookie =
    request.cookies.get('simpluxe_remember_me')?.value === '1' ||
    request.cookies.get('clixpro_remember_me')?.value === '1'

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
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
          cookiesToApply.push({ name, value, options: cookieOpts })
        })
      },
    },
  })

  try {
    authDiagnostic('exchange_started')
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)

    if (error) {
      authDiagnostic('exchange_failed', exchangeErrorCategory(error.message))
      return redirectToLoginWithError(origin, mapExchangeError(error.message))
    }

    authDiagnostic('exchange_succeeded')

    // Fail closed if owner configuration is missing or invalid
    if (!isOwnerConfigured()) {
      authDiagnostic('owner_config_missing')
      await supabase.auth.signOut().catch(() => {})
      return redirectToLoginWithError(
        origin,
        'Owner authentication is not configured. Please contact the administrator.'
      )
    }

    // Reject any Google account other than the verified, server-configured owner
    const oauthUser = data?.user
    if (!oauthUser || !isAuthorizedOwnerUser(oauthUser)) {
      authDiagnostic('owner_rejected')
      await supabase.auth.signOut().catch(() => {})
      const rejectResponse = redirectToLoginWithError(
        origin,
        'Access denied. Only the authorized owner Google account may sign in.'
      )
      cookiesToApply.forEach(({ name }) => {
        rejectResponse.cookies.set(name, '', { path: '/', maxAge: 0 })
      })
      return rejectResponse
    }

    // Sync Google/OAuth profile picture into User.avatar (or provision the authorized owner on a fresh DB)
    if (oauthUser?.id && oauthUser.email) {
      const meta = (oauthUser.user_metadata || {}) as Record<string, unknown>
      const rawAvatar =
        (typeof meta.avatar_url === 'string' && meta.avatar_url.trim()) ||
        (typeof meta.picture === 'string' && meta.picture.trim()) ||
        null
      const safeAvatar = rawAvatar && /^https:\/\//i.test(rawAvatar) ? rawAvatar : null
      const rawName =
        (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
        (typeof meta.name === 'string' && meta.name.trim()) ||
        oauthUser.email.split('@')[0] ||
        'Super Admin'
      try {
        const existing = await prisma.user.findUnique({
          where: { id: oauthUser.id },
          select: { id: true, avatar: true },
        })
        if (!existing) {
          await prisma.user.create({
            data: {
              id: oauthUser.id,
              email: oauthUser.email.trim().toLowerCase(),
              name: rawName,
              avatar: safeAvatar,
              isSuperAdmin: true,
              status: 'ACTIVE',
              securityStatus: 'ACTIVE',
            },
          })
          invalidateAuthContextCache(oauthUser.id)
        } else if (safeAvatar && !existing.avatar) {
          await prisma.user.update({
            where: { id: existing.id },
            data: { avatar: safeAvatar },
          })
          invalidateAuthContextCache(existing.id)
        }
      } catch (syncErr) {
        console.error('OAuth owner sync error:', syncErr)
      }
    }

    const redirectUrl = new URL(nextPath, origin)
    redirectUrl.searchParams.set('login', 'success')
    const response = NextResponse.redirect(redirectUrl)
    response.headers.set('Cache-Control', 'no-store')

    cookiesToApply.forEach(({ name, value, options }) => {
      response.cookies.set(name, value, options as Parameters<typeof response.cookies.set>[2])
    })
    response.cookies.set('simpluxe_db_mode', '', {
      path: '/',
      maxAge: 0,
      sameSite: 'lax',
    })

    authDiagnostic('session_redirect_ready')

    return response
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    authDiagnostic('callback_exception', exchangeErrorCategory(msg))
    return redirectToLoginWithError(origin, mapExchangeError(msg))
  }
}
