/**
 * `TracklessDetail` — builders for detail formats.
 *
 * A detail format is a documented shape of an ordinary `detail` (or `error()`
 * `code`) value, `<tag>.<value>`, that the dashboard and the Agent pack
 * recognize and show in a form suited to it. Each helper returns a plain
 * string to pass to `feature()`, `view()`, `info()` or `error()`; nothing on
 * the wire changes. The grammar and every limit are in
 * docs/requirements/sdks.md §8.4, and these builders mirror the reference ones
 * in `@trackless/shared-config` (`detailFormats.ts`) exactly. The SDK has no
 * dependencies, so the rules live here a second time on purpose.
 *
 * Every helper is a pure function of its arguments and, for `hourOfDay` and
 * `partOfDay`, the device clock: no state beyond the one-time warning flags,
 * no storage, nothing read from the page. Values are built from integers, so
 * no locale ever reaches one.
 */

/** The three values `TracklessDetail.outcome()` accepts. */
export type TracklessOutcome = "succeeded" | "failed" | "cancelled";

/**
 * A permission's state, the five values `TracklessDetail.permission()` writes
 * as `perm.<state>`. A web page can send `granted`, `denied` and
 * `undetermined` (the Permissions API's `prompt`); `limited` and
 * `provisional` exist for parity with the native SDKs.
 */
export type TracklessPermission = "granted" | "limited" | "provisional" | "denied" | "undetermined";

/**
 * How an app was opened from outside, the seven values
 * `TracklessDetail.source()` writes as `source.<value>`. The web starter set
 * sends no `opened_from`: on the web the only signals are the referrer and the
 * URL, which are never sent. The type exists for parity with the native SDKs.
 */
export type TracklessSource =
  | "widget"
  | "notification"
  | "deep_link"
  | "shortcut"
  | "spotlight"
  | "app_clip"
  | "other";

/** The most edges a `range` can have, so a range name has at most 17 values. */
export const RANGE_MAX_EDGES = 16;

/** Every `range` edge is below this: nine digits at most, short of the phone pattern's ten. */
export const RANGE_EDGE_LIMIT = 1_000_000_000;

/**
 * The largest one-number bucket (`range.<n>`): nine digits standing alone are
 * removed as an SSN, so edges that would write one are invalid.
 */
export const RANGE_SINGLE_MAX = 99_999_999;

const PARTS = ["night", "morning", "afternoon", "evening"] as const;
const OUTCOMES: readonly string[] = ["succeeded", "failed", "cancelled"];
const PERMISSIONS: readonly string[] = [
  "granted",
  "limited",
  "provisional",
  "denied",
  "undetermined",
];
const SOURCES: readonly string[] = [
  "widget",
  "notification",
  "deep_link",
  "shortcut",
  "spotlight",
  "app_clip",
  "other",
];

/** Each helper's misuse is reported once per page load. */
const warned = new Set<string>();
let warningsSuppressed = false;

/** Set by `Trackless.configure()`, so `suppressWarnings` silences these too. */
export function setDetailWarningsSuppressed(suppressed: boolean): void {
  warningsSuppressed = suppressed;
}

/** Test-only: forget which warnings were logged and turn warnings back on. */
export function resetDetailWarningsForTesting(): void {
  warned.clear();
  warningsSuppressed = false;
}

/**
 * Log `message` once per page load for `helper`, through the SDK's usual
 * channel. The message never quotes the caller's value.
 */
function warnOnce(helper: string, message: string): null {
  if (!warned.has(helper)) {
    warned.add(helper);
    if (!warningsSuppressed) {
      console.warn(
        `[Trackless] TracklessDetail.${helper} — ${message}; returned null, so the event is sent with no detail (logged once)`,
      );
    }
  }
  return null;
}

/** The local hour of a valid `Date`, or null. `getHours()` is the runtime's local time zone. */
function localHour(date: Date): number | null {
  if (date === null || typeof date !== "object" || typeof date.getHours !== "function") {
    return null;
  }
  const hour = date.getHours();
  return Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : null;
}

/** True when `edges` can write `range` values (docs/requirements/sdks.md §8.4.2). */
function isValidRangeEdges(edges: readonly number[]): boolean {
  if (!Array.isArray(edges) || edges.length === 0 || edges.length > RANGE_MAX_EDGES) return false;
  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i];
    if (!Number.isInteger(edge) || edge < 0 || edge >= RANGE_EDGE_LIMIT) return false;
    if (i > 0) {
      const previous = edges[i - 1];
      if (edge <= previous) return false;
      if (edge === previous + 1 && previous > RANGE_SINGLE_MAX) return false;
    }
  }
  return true;
}

const RANGE_EDGES_RULE =
  "edges must be 1 to 16 strictly ascending integers from 0 to 999,999,999, " +
  "with no edge above 99,999,999 followed directly by the next integer";

/**
 * Builders for detail formats: documented values the dashboard and the Agent
 * pack show in a form suited to them. Pass the result as a `detail` or an
 * `error()` code:
 *
 * ```typescript
 * Trackless.feature("brew_started", TracklessDetail.hourOfDay());
 * Trackless.error("api", TracklessDetail.httpStatus(404));
 * Trackless.feature("export", TracklessDetail.outcome("failed"));
 * Trackless.info("notifications_permission", TracklessDetail.permission(status.state));
 * ```
 *
 * A helper given input it cannot write returns `null` and logs one warning
 * per page load (silenced by `suppressWarnings`); the event is then sent with
 * no detail. Nothing throws.
 */
export const TracklessDetail = {
  /**
   * The hour of `date` in the device's local time zone: `hour.00` … `hour.23`.
   * The time zone itself is never sent. `null` for an invalid `Date`.
   *
   * On a rarely used feature, an hour splits a day's count into cells that
   * can each hold a single use; prefer `partOfDay()` there.
   */
  hourOfDay(date: Date = new Date()): string | null {
    try {
      const hour = localHour(date);
      if (hour === null) return warnOnce("hourOfDay", "the date is not a valid Date");
      return hour < 10 ? `hour.0${hour}` : `hour.${hour}`;
    } catch {
      return warnOnce("hourOfDay", "the date is not a valid Date");
    }
  },

  /**
   * The part of day of `date` in the device's local time zone:
   * `part.night` (00–05), `part.morning` (06–11), `part.afternoon` (12–17) or
   * `part.evening` (18–23). `null` for an invalid `Date`.
   */
  partOfDay(date: Date = new Date()): string | null {
    try {
      const hour = localHour(date);
      if (hour === null) return warnOnce("partOfDay", "the date is not a valid Date");
      return `part.${PARTS[Math.floor(hour / 6)]}`;
    } catch {
      return warnOnce("partOfDay", "the date is not a valid Date");
    }
  },

  /**
   * The bucket `value` falls in, given `edges`, the ascending lower bounds of
   * the buckets. With `[0, 1, 2, 6, 11]`: below 0 → `range.under0`, 0 →
   * `range.0`, 2…5 → `range.2to5`, 11 and up → `range.11plus`.
   *
   * `null` when `value` is not a safe integer or the edges are invalid: no
   * edges, more than 16, out of order or repeated, negative, a billion or
   * more, or an edge above 99,999,999 followed directly by the next integer
   * (that bucket would be nine digits alone, which is removed as an SSN).
   */
  range(value: number, edges: readonly number[]): string | null {
    try {
      if (!isValidRangeEdges(edges)) return warnOnce("range", RANGE_EDGES_RULE);
      if (!Number.isSafeInteger(value)) return warnOnce("range", "the value must be an integer");
      if (value < edges[0]) return `range.under${edges[0]}`;
      let i = edges.length - 1;
      while (edges[i] > value) i--;
      const lo = edges[i];
      if (i === edges.length - 1) return `range.${lo}plus`;
      const hi = edges[i + 1] - 1;
      return hi === lo ? `range.${lo}` : `range.${lo}to${hi}`;
    } catch {
      return warnOnce("range", RANGE_EDGES_RULE);
    }
  },

  /**
   * How an operation ended: `outcome.succeeded`, `outcome.failed` or
   * `outcome.cancelled`. `null` for any other value.
   */
  outcome(outcome: TracklessOutcome): string | null {
    return OUTCOMES.includes(outcome)
      ? `outcome.${outcome}`
      : warnOnce("outcome", 'the outcome must be "succeeded", "failed" or "cancelled"');
  },

  /** A setting's state: `flag.on` or `flag.off`. */
  flag(isOn: boolean): string {
    return isOn ? "flag.on" : "flag.off";
  },

  /**
   * An HTTP status code, for an `error()` code or a detail: `404` →
   * `http.404`. `null` outside 100–599 or for a non-integer.
   */
  httpStatus(code: number): string | null {
    return Number.isInteger(code) && code >= 100 && code <= 599
      ? `http.${code}`
      : warnOnce("httpStatus", "the code must be an integer from 100 to 599");
  },

  /**
   * A permission's state: `perm.granted`, `perm.limited`, `perm.provisional`,
   * `perm.denied` or `perm.undetermined`. Also takes the Permissions API's
   * `PermissionState` directly, so `"prompt"` (not asked yet) is
   * `perm.undetermined`. `null` for any other value.
   *
   * The SDK calls no permission API: the app reads the state itself, for
   * example with `navigator.permissions.query({ name: "notifications" })`,
   * and sends it as a session property from `onSessionStart`.
   */
  permission(state: TracklessPermission | "prompt"): string | null {
    if (state === "prompt") return "perm.undetermined";
    return PERMISSIONS.includes(state)
      ? `perm.${state}`
      : warnOnce(
          "permission",
          'the state must be "granted", "limited", "provisional", "denied", "undetermined" or "prompt"',
        );
  },

  /**
   * How the app was opened from outside: `source.widget`,
   * `source.notification`, `source.deep_link`, `source.shortcut`,
   * `source.spotlight`, `source.app_clip` or `source.other`. `null` for any
   * other value. Never the link itself.
   *
   * It exists for parity with the native SDKs: the web starter set sends no
   * `opened_from`, because on the web the only signals are the referrer and
   * the URL, which are never sent.
   */
  source(source: TracklessSource): string | null {
    return SOURCES.includes(source)
      ? `source.${source}`
      : warnOnce(
          "source",
          'the source must be "widget", "notification", "deep_link", "shortcut", "spotlight", "app_clip" or "other"',
        );
  },
} as const;
