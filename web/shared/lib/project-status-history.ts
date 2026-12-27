import type {
  ProjectActivityEvent,
  ProjectStatus,
} from "@/shared/types/project";

const VALID_PROJECT_STATUSES: ReadonlySet<ProjectStatus> = new Set([
  "NOT_STARTED",
  "IN_PROGRESS",
  "CLIENT_REVIEW",
  "ON_HOLD",
  "COMPLETED",
  "CLOSED",
  "CANCELLED",
]);

function asProjectStatus(value: unknown): ProjectStatus | null {
  if (typeof value !== "string") return null;
  return VALID_PROJECT_STATUSES.has(value as ProjectStatus)
    ? (value as ProjectStatus)
    : null;
}

const STATUS_HISTORY_ACTIONS = new Set([
  "PROJECT_CREATED",
  "PROJECT_AUTO_CREATED",
  "PROJECT_STATUS_CHANGED",
  "PROJECT_CLOSED",
  "PROJECT_REOPENED",
]);

export interface ProjectStatusHistoryEntry {
  id: string;
  status: ProjectStatus;
  fromStatus: ProjectStatus | null;
  enteredAt: string;
  exitedAt: string | null;
  durationMs: number;
  isCurrent: boolean;
  isEditable: boolean;
  reason: string | null;
}

export interface ProjectStatusStageSummary {
  status: ProjectStatus;
  totalDurationMs: number;
  visitCount: number;
  firstEnteredAt: string | null;
  lastEnteredAt: string | null;
  lastExitedAt: string | null;
  isCurrent: boolean;
}

export interface ProjectStatusHistoryResult {
  /** Most recent transition first (ready for display). */
  entries: ProjectStatusHistoryEntry[];
  /** Aggregated duration and entry timestamps per status. */
  byStatus: Partial<Record<ProjectStatus, ProjectStatusStageSummary>>;
  /** Total elapsed time tracked from the first known entry to now. */
  totalTrackedMs: number;
}

function getTransitionFromEvent(event: ProjectActivityEvent): {
  fromStatus: ProjectStatus | null;
  toStatus: ProjectStatus | null;
  reason: string | null;
} {
  const meta =
    event.metadata && typeof event.metadata === "object"
      ? (event.metadata as Record<string, unknown>)
      : null;

  const reason =
    typeof meta?.reason === "string" && meta.reason.trim().length > 0
      ? meta.reason.trim()
      : null;

  if (event.action === "PROJECT_CREATED" || event.action === "PROJECT_AUTO_CREATED") {
    return {
      fromStatus: null,
      toStatus: "NOT_STARTED",
      reason,
    };
  }

  if (event.action === "PROJECT_CLOSED") {
    return {
      fromStatus: asProjectStatus(meta?.fromStatus) ?? "COMPLETED",
      toStatus: "CLOSED",
      reason,
    };
  }

  if (event.action === "PROJECT_STATUS_CHANGED" || event.action === "PROJECT_REOPENED") {
    const metaFrom = asProjectStatus(meta?.fromStatus);
    const metaTo = asProjectStatus(meta?.toStatus);
    if (metaTo) {
      return { fromStatus: metaFrom, toStatus: metaTo, reason };
    }

    // Fallback parse from event description if metadata was redacted or absent
    if (event.description) {
      const changedMatch = event.description.match(
        /from\s+([A-Z_]+)\s+to\s+([A-Z_]+)/i
      );
      if (changedMatch) {
        return {
          fromStatus: asProjectStatus(changedMatch[1].toUpperCase()),
          toStatus: asProjectStatus(changedMatch[2].toUpperCase()),
          reason,
        };
      }
      const reopenedMatch = event.description.match(
        /reopened\s+to\s+([A-Z_]+)/i
      );
      if (reopenedMatch) {
        return {
          fromStatus: "CLOSED",
          toStatus: asProjectStatus(reopenedMatch[1].toUpperCase()),
          reason,
        };
      }
    }
  }

  return { fromStatus: null, toStatus: null, reason };
}

function getEventEffectiveTimestamp(event: ProjectActivityEvent): string {
  const meta =
    event.metadata && typeof event.metadata === "object"
      ? (event.metadata as Record<string, unknown>)
      : null;
  if (typeof meta?.effectiveDate === "string" && meta.effectiveDate.trim()) {
    const parsed = new Date(meta.effectiveDate);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return event.createdAt;
}

/**
 * Computes chronological status intervals and per-status total durations
 * from existing project TimelineEvent activity records.
 *
 * Handles repeated visits to the same status (e.g., IN_PROGRESS -> CLIENT_REVIEW -> IN_PROGRESS)
 * by summing every interval spent in that status.
 */
export function computeProjectStatusHistory(
  events: ProjectActivityEvent[],
  project: {
    status: ProjectStatus;
    createdAt: string;
  },
  now: Date = new Date()
): ProjectStatusHistoryResult {
  const nowMs = now.getTime();

  // Filter to status-changing events in ascending chronological order
  const chronological = events
    .filter((ev) => STATUS_HISTORY_ACTIONS.has(ev.action))
    .map((ev) => {
      const effectiveAt = getEventEffectiveTimestamp(ev);
      return {
        event: ev,
        parsed: getTransitionFromEvent(ev),
        effectiveAt,
        timeMs: new Date(effectiveAt).getTime(),
        createdMs: new Date(ev.createdAt).getTime(),
      };
    })
    .filter((item) => !Number.isNaN(item.timeMs) && item.parsed.toStatus !== null)
    .sort((a, b) => a.timeMs - b.timeMs || a.createdMs - b.createdMs);

  const rawEntries: ProjectStatusHistoryEntry[] = [];

  if (chronological.length === 0) {
    // No status events found — create a single fallback entry from project.createdAt
    const createdMs = new Date(project.createdAt).getTime();
    const startMs = Number.isNaN(createdMs) ? nowMs : Math.min(createdMs, nowMs);
    rawEntries.push({
      id: "fallback-initial",
      status: project.status,
      fromStatus: null,
      enteredAt: new Date(startMs).toISOString(),
      exitedAt: null,
      durationMs: Math.max(0, nowMs - startMs),
      isCurrent: true,
      isEditable: false,
      reason: null,
    });
  } else {
    // If the earliest event is a transition (not creation) and we know its fromStatus,
    // prepend the initial interval from project.createdAt up to the first transition.
    const first = chronological[0];
    const createdMs = new Date(project.createdAt).getTime();
    if (
      first.event.action !== "PROJECT_CREATED" &&
      first.event.action !== "PROJECT_AUTO_CREATED" &&
      first.parsed.fromStatus &&
      !Number.isNaN(createdMs) &&
      createdMs <= first.timeMs
    ) {
      rawEntries.push({
        id: "inferred-initial",
        status: first.parsed.fromStatus,
        fromStatus: null,
        enteredAt: new Date(createdMs).toISOString(),
        exitedAt: first.effectiveAt,
        durationMs: Math.max(0, first.timeMs - createdMs),
        isCurrent: false,
        isEditable: false,
        reason: null,
      });
    }

    for (let i = 0; i < chronological.length; i += 1) {
      const current = chronological[i];
      const next = chronological[i + 1];
      const status = current.parsed.toStatus!;

      // Collapse duplicate consecutive entries for the exact same status
      const prev = rawEntries[rawEntries.length - 1];
      if (prev && prev.status === status && i > 0) {
        continue;
      }

      const enteredMs = current.timeMs;
      const exitedMs = next ? next.timeMs : null;
      const endMs = exitedMs ?? Math.max(nowMs, enteredMs);

      rawEntries.push({
        id: current.event.id,
        status,
        fromStatus: current.parsed.fromStatus ?? (prev?.status ?? null),
        enteredAt: current.effectiveAt,
        exitedAt: next ? next.effectiveAt : null,
        durationMs: Math.max(0, endMs - enteredMs),
        isCurrent: !next,
        isEditable: true,
        reason: current.parsed.reason,
      });
    }

    // Keep Active stage strictly aligned with the current project status
    const latestEntry = rawEntries[rawEntries.length - 1];
    if (latestEntry && latestEntry.status !== project.status) {
      const lastEnteredMs = new Date(latestEntry.enteredAt).getTime();
      const syncMs = Math.max(Number.isNaN(lastEnteredMs) ? nowMs : lastEnteredMs, nowMs);
      rawEntries.push({
        id: `status-sync-${project.status}`,
        status: project.status,
        fromStatus: latestEntry.status,
        enteredAt: new Date(syncMs).toISOString(),
        exitedAt: null,
        durationMs: 0,
        isCurrent: true,
        isEditable: false,
        reason: null,
      });
    }

    // Recompute exitedAt/durationMs accurately in case duplicates were collapsed or synced
    for (let i = 0; i < rawEntries.length; i += 1) {
      const entry = rawEntries[i];
      const next = rawEntries[i + 1];
      const enteredMs = new Date(entry.enteredAt).getTime();
      if (next) {
        const nextMs = new Date(next.enteredAt).getTime();
        entry.exitedAt = next.enteredAt;
        entry.durationMs = Math.max(0, nextMs - enteredMs);
        entry.isCurrent = false;
      } else {
        entry.exitedAt = null;
        entry.durationMs = Math.max(0, nowMs - enteredMs);
        entry.isCurrent = true;
      }
    }
  }

  // Exclude NOT_STARTED from history counts, summaries, timeline rows, and total time.
  const trackedEntries = rawEntries.filter((entry) => entry.status !== "NOT_STARTED");

  // Aggregate totals per status
  const byStatus: Partial<Record<ProjectStatus, ProjectStatusStageSummary>> = {};
  for (const entry of trackedEntries) {
    const existing = byStatus[entry.status];
    if (!existing) {
      byStatus[entry.status] = {
        status: entry.status,
        totalDurationMs: entry.durationMs,
        visitCount: 1,
        firstEnteredAt: entry.enteredAt,
        lastEnteredAt: entry.enteredAt,
        lastExitedAt: entry.exitedAt,
        isCurrent: entry.isCurrent,
      };
    } else {
      existing.totalDurationMs += entry.durationMs;
      existing.visitCount += 1;
      existing.lastEnteredAt = entry.enteredAt;
      existing.lastExitedAt = entry.exitedAt;
      existing.isCurrent = existing.isCurrent || entry.isCurrent;
    }
  }

  // Exact sum of stage intervals so Total time ALWAYS matches summary & timeline rows
  const totalTrackedMs = trackedEntries.reduce((sum, entry) => sum + entry.durationMs, 0);

  return {
    entries: [...trackedEntries].reverse(),
    byStatus,
    totalTrackedMs,
  };
}

const HOUR_MS = 3_600_000;

/**
 * Formats a duration in milliseconds as a concise, human-readable string.
 * Examples: "< 1h", "5h", "1 day", "3d 6h", "14 days".
 */
export function formatStatusDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "0h";
  if (ms < HOUR_MS) return "< 1h";

  const totalHours = Math.floor(ms / HOUR_MS);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;

  if (days === 0) {
    return `${hours}h`;
  }
  if (hours === 0 || days >= 14) {
    return days === 1 ? "1 day" : `${days} days`;
  }
  return `${days}d ${hours}h`;
}
