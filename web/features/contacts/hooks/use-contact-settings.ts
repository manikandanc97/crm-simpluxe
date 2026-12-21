"use client";

import { useCallback, useSyncExternalStore } from "react";

export interface ContactSettingsConfig {
  // 1. Contact Fields
  showJobTitle: boolean;
  showDepartment: boolean;
  showPhone: boolean;
  showSecondaryEmail: boolean;
  showSocialProfiles: boolean;

  // 2. Required Fields
  requireEmail: boolean;
  requirePhone: boolean;
  requireJobTitle: boolean;

  // 3. Duplicate Rules
  matchEmail: boolean;
  matchPhone: boolean;
  normalizeEmail: boolean;
  duplicateResolution: "warn" | "block" | "merge";

  // 4. Default Values
  defaultContactType: "Lead" | "Customer" | "Partner" | "Vendor";
  defaultLifecycleStage: "NEW" | "CONTACTED" | "ACTIVE" | "ONBOARDING" | "PROSPECT";
}

export const DEFAULT_CONTACT_SETTINGS: ContactSettingsConfig = {
  showJobTitle: true,
  showDepartment: true,
  showPhone: true,
  showSecondaryEmail: false,
  showSocialProfiles: true,

  requireEmail: true,
  requirePhone: false,
  requireJobTitle: false,

  matchEmail: true,
  matchPhone: true,
  normalizeEmail: true,
  duplicateResolution: "warn",

  defaultContactType: "Lead",
  defaultLifecycleStage: "NEW",
};

import { readLocalStorageWithFallback, STORAGE_KEYS } from "@/shared/lib/storage";

export const CONTACT_SETTINGS_STORAGE_KEY = STORAGE_KEYS.contactSettings;
const LEGACY_CONTACT_SETTINGS_STORAGE_KEY = STORAGE_KEYS.legacyContactSettings;
const CONTACT_SETTINGS_UPDATED_EVENT = "simpluxe:contact-settings-updated";

/**
 * Normalizes raw/legacy stored data into current ContactSettingsConfig
 */
export function parseContactSettings(raw: unknown): ContactSettingsConfig {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_CONTACT_SETTINGS };
  const r = raw as Record<string, unknown>;

  return {
    showJobTitle: typeof r.showJobTitle === "boolean" ? r.showJobTitle : DEFAULT_CONTACT_SETTINGS.showJobTitle,
    showDepartment: typeof r.showDepartment === "boolean" ? r.showDepartment : DEFAULT_CONTACT_SETTINGS.showDepartment,
    showPhone: typeof r.showPhone === "boolean" ? r.showPhone : (typeof r.showPhoneDirectly === "boolean" ? r.showPhoneDirectly : DEFAULT_CONTACT_SETTINGS.showPhone),
    showSecondaryEmail: typeof r.showSecondaryEmail === "boolean" ? r.showSecondaryEmail : DEFAULT_CONTACT_SETTINGS.showSecondaryEmail,
    showSocialProfiles: typeof r.showSocialProfiles === "boolean" ? r.showSocialProfiles : DEFAULT_CONTACT_SETTINGS.showSocialProfiles,

    requireEmail: true, // Always mandatory
    requirePhone: typeof r.requirePhone === "boolean" ? r.requirePhone : DEFAULT_CONTACT_SETTINGS.requirePhone,
    requireJobTitle: typeof r.requireJobTitle === "boolean" ? r.requireJobTitle : DEFAULT_CONTACT_SETTINGS.requireJobTitle,

    matchEmail: typeof r.matchEmail === "boolean" ? r.matchEmail : (typeof r.preventEmailDupes === "boolean" ? r.preventEmailDupes : DEFAULT_CONTACT_SETTINGS.matchEmail),
    matchPhone: typeof r.matchPhone === "boolean" ? r.matchPhone : (typeof r.preventPhoneDupes === "boolean" ? r.preventPhoneDupes : DEFAULT_CONTACT_SETTINGS.matchPhone),
    normalizeEmail: typeof r.normalizeEmail === "boolean" ? r.normalizeEmail : (typeof r.caseInsensitiveEmail === "boolean" ? r.caseInsensitiveEmail : DEFAULT_CONTACT_SETTINGS.normalizeEmail),
    duplicateResolution: (["warn", "block", "merge"] as const).includes(
      (r.duplicateResolution || r.duplicatePolicy) as "warn" | "block" | "merge"
    )
      ? ((r.duplicateResolution || r.duplicatePolicy) as "warn" | "block" | "merge")
      : DEFAULT_CONTACT_SETTINGS.duplicateResolution,

    defaultContactType: (["Lead", "Customer", "Partner", "Vendor"] as const).includes(
      r.defaultContactType as "Lead" | "Customer" | "Partner" | "Vendor"
    )
      ? (r.defaultContactType as "Lead" | "Customer" | "Partner" | "Vendor")
      : DEFAULT_CONTACT_SETTINGS.defaultContactType,
    defaultLifecycleStage: (["NEW", "CONTACTED", "ACTIVE", "ONBOARDING", "PROSPECT"] as const).includes(
      r.defaultLifecycleStage as "NEW" | "CONTACTED" | "ACTIVE" | "ONBOARDING" | "PROSPECT"
    )
      ? (r.defaultLifecycleStage as "NEW" | "CONTACTED" | "ACTIVE" | "ONBOARDING" | "PROSPECT")
      : DEFAULT_CONTACT_SETTINGS.defaultLifecycleStage,
  };
}

export function getStoredContactSettings(): ContactSettingsConfig {
  if (typeof window === "undefined") return { ...DEFAULT_CONTACT_SETTINGS };
  try {
    const raw = readLocalStorageWithFallback(
      CONTACT_SETTINGS_STORAGE_KEY,
      LEGACY_CONTACT_SETTINGS_STORAGE_KEY
    );
    if (!raw) return { ...DEFAULT_CONTACT_SETTINGS };
    return parseContactSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_CONTACT_SETTINGS };
  }
}

export function saveStoredContactSettings(settings: ContactSettingsConfig): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CONTACT_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent(CONTACT_SETTINGS_UPDATED_EVENT, { detail: settings }));
  } catch {}
}

let cachedRaw: string | null = null;
let cachedSettings: ContactSettingsConfig = DEFAULT_CONTACT_SETTINGS;

function getContactSettingsSnapshot(): ContactSettingsConfig {
  if (typeof window === "undefined") return DEFAULT_CONTACT_SETTINGS;
  try {
    const raw = readLocalStorageWithFallback(
      CONTACT_SETTINGS_STORAGE_KEY,
      LEGACY_CONTACT_SETTINGS_STORAGE_KEY
    );
    if (raw === cachedRaw) {
      return cachedSettings;
    }
    cachedRaw = raw;
    cachedSettings = raw ? parseContactSettings(JSON.parse(raw)) : DEFAULT_CONTACT_SETTINGS;
    return cachedSettings;
  } catch {
    return DEFAULT_CONTACT_SETTINGS;
  }
}

function subscribeContactSettings(callback: () => void): () => void {
  const handleUpdate = () => {
    cachedRaw = null;
    callback();
  };
  window.addEventListener(CONTACT_SETTINGS_UPDATED_EVENT, handleUpdate);
  window.addEventListener("storage", handleUpdate);
  return () => {
    window.removeEventListener(CONTACT_SETTINGS_UPDATED_EVENT, handleUpdate);
    window.removeEventListener("storage", handleUpdate);
  };
}

export function useContactSettings() {
  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const settings = useSyncExternalStore(
    subscribeContactSettings,
    getContactSettingsSnapshot,
    () => DEFAULT_CONTACT_SETTINGS
  );

  const updateSettings = useCallback((newSettings: ContactSettingsConfig) => {
    saveStoredContactSettings(newSettings);
  }, []);

  return { settings, isLoaded: isClient, updateSettings };
}

/**
 * Enterprise duplicate detection helper against active contacts list
 */
export function findDuplicateContact(
  existingContacts: Array<{ id: string; email?: string; phone?: string; name?: string }>,
  target: { email?: string; phone?: string; currentId?: string },
  settings: ContactSettingsConfig
): { matchType: "email" | "phone"; contact: { id: string; name?: string; email?: string; phone?: string } } | null {
  if (!existingContacts || existingContacts.length === 0) return null;

  const targetEmail = target.email?.trim();
  const targetPhone = target.phone?.replace(/[^0-9]/g, "");

  for (const contact of existingContacts) {
    if (target.currentId && contact.id === target.currentId) continue;

    // 1. Email check
    if (settings.matchEmail && targetEmail && contact.email) {
      const emailA = settings.normalizeEmail ? targetEmail.toLowerCase() : targetEmail;
      const emailB = settings.normalizeEmail ? contact.email.trim().toLowerCase() : contact.email.trim();
      if (emailA && emailA === emailB) {
        return { matchType: "email", contact };
      }
    }

    // 2. Phone check
    if (settings.matchPhone && targetPhone && contact.phone) {
      const phoneB = contact.phone.replace(/[^0-9]/g, "");
      if (phoneB && phoneB.length >= 7 && (phoneB.endsWith(targetPhone) || targetPhone.endsWith(phoneB))) {
        return { matchType: "phone", contact };
      }
    }
  }

  return null;
}
