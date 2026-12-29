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
export type TracklessSource = "widget" | "notification" | "deep_link" | "shortcut" | "spotlight" | "app_clip" | "other";
/** The most edges a `range` can have, so a range name has at most 17 values. */
export declare const RANGE_MAX_EDGES = 16;
/** Every `range` edge is below this: nine digits at most, short of the phone pattern's ten. */
export declare const RANGE_EDGE_LIMIT = 1000000000;
/**
 * The largest one-number bucket (`range.<n>`): nine digits standing alone are
 * removed as an SSN, so edges that would write one are invalid.
 */
export declare const RANGE_SINGLE_MAX = 99999999;
/** Set by `Trackless.configure()`, so `suppressWarnings` silences these too. */
export declare function setDetailWarningsSuppressed(suppressed: boolean): void;
/** Test-only: forget which warnings were logged and turn warnings back on. */
export declare function resetDetailWarningsForTesting(): void;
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
export declare const TracklessDetail: {
    /**
     * The hour of `date` in the device's local time zone: `hour.00` … `hour.23`.
     * The time zone itself is never sent. `null` for an invalid `Date`.
     *
     * On a rarely used feature, an hour splits a day's count into cells that
     * can each hold a single use; prefer `partOfDay()` there.
     */
    readonly hourOfDay: (date?: Date) => string | null;
    /**
     * The part of day of `date` in the device's local time zone:
     * `part.night` (00–05), `part.morning` (06–11), `part.afternoon` (12–17) or
     * `part.evening` (18–23). `null` for an invalid `Date`.
     */
    readonly partOfDay: (date?: Date) => string | null;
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
    readonly range: (value: number, edges: readonly number[]) => string | null;
    /**
     * How an operation ended: `outcome.succeeded`, `outcome.failed` or
     * `outcome.cancelled`. `null` for any other value.
     */
    readonly outcome: (outcome: TracklessOutcome) => string | null;
    /** A setting's state: `flag.on` or `flag.off`. */
    readonly flag: (isOn: boolean) => string;
    /**
     * An HTTP status code, for an `error()` code or a detail: `404` →
     * `http.404`. `null` outside 100–599 or for a non-integer.
     */
    readonly httpStatus: (code: number) => string | null;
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
    readonly permission: (state: TracklessPermission | "prompt") => string | null;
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
    readonly source: (source: TracklessSource) => string | null;
};
