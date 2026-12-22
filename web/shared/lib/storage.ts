/**
 * Storage migration helper for Simpluxe CRM.
 *
 * Reads the new `simpluxe_*` key first; if missing and a legacy key is present,
 * migrates the value to the new key and removes the legacy key automatically.
 */

export function readStorageWithFallback(
  storage: Storage,
  newKey: string,
  legacyKey: string
): string | null {
  try {
    const current = storage.getItem(newKey);
    if (current !== null) return current;

    const legacy = storage.getItem(legacyKey);
    if (legacy !== null) {
      storage.setItem(newKey, legacy);
      storage.removeItem(legacyKey);
      return legacy;
    }
    return null;
  } catch {
    return null;
  }
}

export function readLocalStorageWithFallback(
  newKey: string,
  legacyKey: string
): string | null {
  if (typeof window === "undefined") return null;
  return readStorageWithFallback(window.localStorage, newKey, legacyKey);
}

export function readSessionStorageWithFallback(
  newKey: string,
  legacyKey: string
): string | null {
  if (typeof window === "undefined") return null;
  return readStorageWithFallback(window.sessionStorage, newKey, legacyKey);
}

export function removeStorageKeys(storage: Storage, ...keys: string[]): void {
  for (const key of keys) {
    try {
      storage.removeItem(key);
    } catch {
      // Ignore storage removal errors
    }
  }
}

export const STORAGE_KEYS = {
  rememberMe: "simpluxe_remember_me",
  legacyRememberMe: "clixpro_remember_me",
  sessionActive: "simpluxe_session_active",
  legacySessionActive: "clixpro_session_active",
  sessionRedirected: "simpluxe_session_redirected",
  legacySessionRedirected: "clixpro_session_redirected",
  activeTenant: "simpluxe_active_tenant",
  legacyActiveTenant: "clixpro_active_tenant",
  currency: "simpluxe_currency",
  legacyCurrency: "orbit_currency",
  token: "simpluxe_token",
  legacyToken: "orbit_token",
  user: "simpluxe_user",
  legacyUser: "orbit_user",
  contactSettings: "simpluxe_contacts_settings_v1",
  legacyContactSettings: "clixpro_contacts_settings_v1",
  notificationPrefs: "simpluxe_notification_prefs",
  legacyNotificationPrefs: "clixpro_notification_prefs",
} as const;
