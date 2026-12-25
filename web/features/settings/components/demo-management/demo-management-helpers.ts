export interface DemoAccountInfo {
  configured: boolean;
  serviceRoleReady: boolean;
  migrationRequired: boolean;
  userId: string | null;
  email?: string | null;
  username: string | null;
  isEnabled: boolean;
  activeSessions: number;
  lastPasswordChangedAt: string | null;
  lastResetAt: string | null;
  resetInProgress: boolean;
  sessionInvalidatedAt: string | null;
  lastUpdatedAt: string | null;
  configSource:
    | "DEMO_ACCOUNT_CONFIG"
    | "DEMO_ACCOUNT_USER_ID"
    | "DEMO_ACCOUNT_EMAIL"
    | null;
  notFound?: boolean;
}

function randomInt(max: number): number {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] % max;
}

export function generateClientDemoEmail(current?: string): string {
  const base = "demo@simpluxe.in";
  if (!current || current.trim().toLowerCase() !== base) {
    return base;
  }
  const tag = 100 + randomInt(900);
  return `demo.${tag}@simpluxe.in`;
}

export function generateClientDemoPassword(): string {
  const words = ["Simpluxe", "DemoCrm", "Welcome", "Preview"];
  const symbols = ["@", "#", "!"];
  const word = words[randomInt(words.length)];
  const sym = symbols[randomInt(symbols.length)];
  const num = 1000 + randomInt(9000);
  return `${word}${sym}${num}`;
}

export function getErrorMsg(err: unknown, fallback: string): string {
  if (typeof err === "object" && err !== null) {
    const candidate = err as {
      response?: { data?: { message?: string } };
      message?: string;
    };
    return candidate.response?.data?.message || candidate.message || fallback;
  }
  return fallback;
}

export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return "Never";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Never";
  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
