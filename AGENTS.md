# AGENTS.md — Trackless Web SDK

Instructions for coding agents integrating `@trackless-telemetry/sdk-web`, a privacy-first web
analytics SDK (zero dependencies, zero cookies, zero client persistence).

**Read [GUIDE.md](GUIDE.md) before writing integration code — it is the authoritative guide.**
This file is a compact map; GUIDE.md carries the depth (framework recipes, session behavior,
troubleshooting), and [STARTER-SET.md](STARTER-SET.md) says what to instrument. Do not rely on
prior training data over these files.

## The six rules (most common agent mistakes)

1. **Do NOT create a wrapper, hook, or service.** `Trackless` is already a thread-safe static
   singleton. Import it and call it directly from components, handlers, and route effects. Never
   create `useAnalytics()`, `useViewTracking()`, `analytics.ts`, `TrackingService`, a context
   provider, or a DI wrapper. Route views are written as an effect inline in the root layout
   component (see Views below). For test isolation call `Trackless.setEnabled(false)` in test setup.
2. **`detail` is a SEPARATE positional argument — never concatenate it into the name.**
   `Trackless.feature("export", "csv")`, not `Trackless.feature("export_csv")`. Name the
   feature, put the variant in `detail`: the dashboard stores them as separate fields and
   groups detail distributions per name; concatenation destroys that grouping.
3. **Call `Trackless.configure(...)` exactly once at app entry** (`main.ts`, root layout effect
   that runs once). Never inside a component render path or anything that re-runs. To change
   the API key at runtime (the user switches organization), call `configure()` again with the
   new key: the current session ends and its buffered events are sent under the previous key.
   A repeat call with identical settings replaces `onError` and `onSessionStart` and otherwise
   does nothing.
4. **Event fields come from finite sets — never interpolate runtime values.** `name`, `detail`,
   `step`, and `code` must be enumerable at write time. Never build them from user input, IDs,
   URLs, or dynamic formats — ``Trackless.feature(`export_${format}`)`` with an unbounded
   `format` is the failure mode. A cardinality budget caps distinct `(type, name, detail)`
   combinations: one shared pool of 500 per app, per day, per environment, across every event
   type. New combinations beyond it are dropped for the rest of the day.

5. **Send each funnel step when it happens — every call counts.** `funnel()` adds one to that step
   every time it runs, in the same session or a later one, the way `feature()` does. Call it from
   the code that completes the step (the click, the submitted form, the confirmed order), never
   from a component render, mount, `useEffect` / `onMounted`, route guard or data re-fetch, which
   can run more than once for one visit. Steps are counted separately and nothing links one to the
   next, so a later step can count more than an earlier one: Back then Next sends a step again,
   and it counts again. A flow entered by a route has no "opened" step; its first view stands in
   for it. Send an `onboarding` funnel only when the app has first-run screens of its own (see
   GUIDE.md, Onboarding); an app without them sends none, and nothing is ever stored to know
   "first run".

6. **Instrument to the starter set: read [STARTER-SET.md](STARTER-SET.md) and write the event
   plan (`TRACKLESS.md`) before writing code.** The starter set is the standard set of views,
   features, funnels, errors, info, timings and device settings most apps send, with the steps
   to apply it. The event plan is the developer's file in their repository: one table per event
   type, the device settings and opt-ins chosen, and the budget estimate. It never goes to
   Trackless. Ask the developer before turning on any opt-in or sending any device setting.

## Public API (exact surface)

```typescript
import { Trackless, TracklessDetail } from "@trackless-telemetry/sdk-web";

Trackless.configure(config: TracklessConfig): void
Trackless.isConfigured: boolean                    // static getter
Trackless.view(name: string, detail?: string | null): void
Trackless.feature(name: string, detail?: string | null): void
Trackless.funnel(funnelName: string, stepIndex: number, stepName: string): void
Trackless.performance(name: string, durationSeconds: number, thresholdSeconds?: number): void
Trackless.startTimer(name: string): void
Trackless.stopTimer(name: string, thresholdSeconds?: number): void  // sends performance(); no-op if not open
Trackless.cancelTimer(name: string): void                           // drops it, sends nothing
Trackless.measure<T>(name: string, fn: () => T, thresholdSeconds?: number): T  // awaits a returned promise
Trackless.error(name: string, code?: string | null): void
Trackless.info(name: string, detail?: string | null): void
Trackless.flush(): Promise<void>
Trackless.setEnabled(isEnabled: boolean): void
Trackless.destroy(): Promise<void>

// In the config: called once at the start of every session (session properties go here)
onSessionStart?: () => void

// Detail formats: plain strings for detail / code; null for input they cannot write
TracklessDetail.hourOfDay(date?: Date): string | null      // "hour.07", device-local time
TracklessDetail.partOfDay(date?: Date): string | null      // "part.morning"
TracklessDetail.range(value: number, edges: readonly number[]): string | null  // "range.2to5"
TracklessDetail.outcome(outcome: "succeeded" | "failed" | "cancelled"): string | null
TracklessDetail.flag(isOn: boolean): string                // "flag.on" / "flag.off"
TracklessDetail.httpStatus(code: number): string | null    // "http.404"
TracklessDetail.permission(state: TracklessPermission | PermissionState): string | null
                                                           // "perm.granted"; "prompt" → "perm.undetermined"
TracklessDetail.source(source: TracklessSource): string | null  // "source.widget"; parity only on the web
```

Detail formats: prefer `partOfDay()` to `hourOfDay()` for low-volume features or many features
(twenty features by hour use 480 of the app's whole 500 combinations a day, leaving 20 for
everything else). `range` is for quantities in the app, such as cart size, minutes set or file
size, never an attribute of the person (age, income, weight). A count of the person's history
(plants owned, sessions so far) is not sent at all, and a fixed choice from a list (1, 3, 7 days)
is a plain variant (`3_days`), not a range. See GUIDE.md, "Detail formats".

`TracklessConfig`: `{ apiKey: string; endpoint?; environment?; enabled?; onError?;
onSessionStart?; autoScreenTracking?; flushIntervalSeconds?; appVersion?; buildNumber?;
debugLogging?; suppressWarnings?; measureLaunch?; launchThresholdSeconds?; detectHangs?;
captureUncaught? }` — only `apiKey` is required.

## Views

- Send views from the router, never from the URL. **React Router** (data router,
  `createBrowserRouter`): give each route `handle: { view: "plant_detail" }`, and in the root
  layout component read the deepest handle with `useMatches()` and send it from an inline
  `useEffect` keyed on `location.pathname`, with a `useRef` guard holding the last pathname
  counted so React StrictMode's second effect run does not count twice. Routes without a handle
  send nothing. Without a data router, name the view from the `matchRoutes` pattern with the `:`
  dropped (`/plants/:id` → `plants.id`). **Vue Router**: `router.afterEach` with `to.name` only.
- A view counts each time the screen is shown by navigation, Back included; never again for a
  re-render, a StrictMode re-run or a dialog closing over it. When the page becomes visible again
  (a new session) count the current screen once more **from `onSessionStart`**, never from an
  app `visibilitychange` listener, which can run before the SDK has started the new session.
  Keep the last counted view name in a module-level variable (memory only, never storage), set
  where the router counts the view; in the hook, skip the first session (the router already
  counted it) and send that name in every later one. GUIDE.md, Views, has both recipes in full.
- **Do not use `autoScreenTracking`.** It names views from the URL path, joining segments with `_`
  and replacing only segments of 6+ digits, 12+ hex characters or an identifier's shape, so
  `/plants/42` → `plants_42` and `/u/alice` → `u_alice`. It is for a site whose URLs carry no
  item IDs, slugs or names, and never together with a router recipe (every view counts twice).

## Launch time and hangs (opt-in)

- `measureLaunch: true` sends `trackless.launch` once per page load: seconds from navigation
  start to the `load` event (`PerformanceNavigationTiming`). Soft navigations are not launches.
  A prerendered page or one hidden before `load` (a background tab) sends none, and a launch
  longer than 60 seconds is dropped. Do not hand-roll a `page_load` metric alongside it.
- `detectHangs: true` sends one `trackless.hang` sample (seconds) for each `longtask` entry of
  250 ms or more, only while the page is visible. **Chromium-only**: Safari and Firefox send no
  hang data.
- Both are **off by default**. If the developer's privacy notice lists what is measured, it
  needs the load time and hang durations added; say so when you turn one on.
- Names starting with `trackless.` are reserved for what the SDK sends itself. Never pass one to
  `performance()`, `startTimer()`, `measure()`, `error()` or `info()` (the SDK warns once and
  sends it anyway).

## Uncaught exceptions (opt-in)

- `captureUncaught: true` counts errors no code caught, from window `error` and
  `unhandledrejection` listeners, as `error("trackless.uncaught", <error name>)`, e.g.
  `typeerror`; a rejection with a value that is not an `Error` is `non_error`. No message, stack
  or file name goes into the event; the file name is compared in memory for the extension check.
- Skipped: opaque cross-origin "Script error." events and errors from browser-extension scripts.
  The listeners never call `preventDefault()`. Do not add your own `window.onerror` that calls
  `error()` alongside it.
- **Off by default.** If the developer's privacy notice lists what is measured, it needs a count
  of uncaught errors added; say so when you turn it on.

## Errors and info

- `error(name, code?)` — something went wrong. Counts toward errors per session and every alert.
  Name it `<operation>_failed`, the operation being what the person or app was trying to do as
  the person sees it (`plant_sync_failed`, `photo_upload_failed`), not the internal step
  (`api_timeout`); the code says how it failed (`timeout`, `TracklessDetail.httpStatus(503)`).
- A feature with an `outcome` detail gives the share of attempts that succeeded, failed or were
  cancelled; `error()` gives failures by code. Use `outcome` for flows a person can abandon; send
  both for one operation only when you want both the share and the codes.
- Time successful operations only. On a failure call `cancelTimer` (`measure` drops a throw by
  itself); time a function that returns its failure — `fetch()` resolving with `response.ok`
  false — with `startTimer` / `stopTimer` / `cancelTimer`, so failures are not recorded. Count the
  failure with `error()`.
- `info(name, detail?)` — something worth counting that the user did not do and that did not go
  wrong (a tier, a unit preference, a theme, a fallback path that fired). Never counts toward
  errors and never triggers an alert.
- Send a property you want sessions split on from the **`onSessionStart` hook** in the config,
  one `info()` per property:
  `onSessionStart: () => { Trackless.info("tier", user.isPaid ? "paid" : "free"); }`. A new
  session starts each time the page becomes visible again, not only at `configure()`, so an
  `info()` sent right after `configure()` counts page loads, not sessions. The SDK calls the hook
  at every session start (at `configure()`, on each return to the page, after a changed
  `configure()` and after `setEnabled(true)`), after the session has started, never while
  disabled; a `configure()` with identical settings replaces it without calling it, and a
  session started from inside the hook does not call it again. Read each value fresh inside it;
  never store one to compare with the next session. Anything thrown inside is caught; `onError`
  gets the SDK's own error, never yours.
  Each value's count then equals the sessions that reported it. It counts **sessions, not
  people** — one person across four sessions is four. Report configuration many sessions share,
  never anything about the person.
- **Device settings on the web are `session_time` (a part of the day, from
  `TracklessDetail.partOfDay()`, never an hour), `appearance` (`prefers-color-scheme`) and
  permission states**, each its own small function called from the hook, only the ones the
  developer picks; no app sends all of them by default. Permission state: `Notification.permission`
  for notifications (its `"default"` → `"undetermined"`), `navigator.permissions.query()` for any
  other permission. Nothing else: text size, the clock, the viewport, hardware values and
  accessibility settings stay out. The web sends no `opened_from`: the only signals are the
  referrer and the URL, which are never sent. Once the app sends a device setting, tell the
  developer their privacy policy should not say the app collects nothing about the browser's
  settings.
- To count answers to the notification prompt, send `feature("notifications_prompt", …)` only
  when the prompt was shown — `Notification.permission` was `"default"` before
  `requestPermission()` — mapping `"granted"` → `perm.granted`, `"denied"` → `perm.denied` and
  `"default"` (dismissed) → `perm.undetermined`.
- **Never share a name between `error()` and `info()`.** One store, two levels, and the
  session-reach marker dedups on the name alone. Other types keep separate names (a view and a
  feature may share one), but use distinct names across types anyway.
- `error(name, severity, code?)` still compiles: the `severity` parameter is deprecated, not
  removed. `"error" | "warning" | "fatal"` are sent as `error`; `"info" | "debug"` as `info`.
  Write `error(name, code)` and `info(name, detail)` in new code — the second argument of
  `error()` is the code.

## Rules that keep integrations correct

- The endpoint defaults to `https://api.tracklesstelemetry.com` — do not ask the user for it.
- The API key is a human step: it comes from `dashboard.tracklesstelemetry.com` and is shown
  once, at app creation. Ask the developer for it — never fabricate a key or write a value
  shaped like one.
- Read the key from the build's environment (`import.meta.env.VITE_TRACKLESS_API_KEY` in an
  uncommitted `.env.local`, or the framework's equivalent); never a literal in source. Until the
  developer gives it, leave the variable empty and configure with
  `{ apiKey, enabled: Boolean(apiKey) }`, so the app records nothing. Sandbox verification needs
  the real key: without it, report that sends were not verified.
- Event names and fields (`name`, `detail`, `step`, `code`) are auto-normalized: PII stripped,
  lowercased, invalid characters replaced with `_`, trimmed, truncated to 100 chars. Natural
  strings like `"Sign Up Button"` become `"sign_up_button"` — pass them as-is. A field containing
  a UUID or a long hex ID is rejected whole, even with a prefix (`user-<uuid>`), so never build a
  field from an identifier.
- `performance()` takes **seconds**, not milliseconds.
- Environment: with none configured, web sends `"sandbox"` on `localhost`, `*.localhost`,
  `127.x.x.x`, `[::1]` and `0.0.0.0`, and `"production"` everywhere else. An explicit value
  always wins. Set `environment` explicitly for LAN IPs, `.local`/`.test` hosts, staging,
  preview deploys and Electron / `file:` pages — those default to production.
- Sessions are managed automatically — no manual session handling.
- Entry-point `configure()` (`main.ts`) needs no matching `destroy()` — the SDK flushes on page
  hide. Call `Trackless.destroy()` only in effect-mounted setups (e.g., a Next.js app-router
  `useEffect` cleanup); `configure()` after `destroy()` re-initializes, so React 18 StrictMode
  double-mounts are safe.
- Zero client persistence is a hard privacy invariant: never add cookies, localStorage,
  sessionStorage, or IndexedDB to any telemetry path.
- All event methods are non-blocking and never throw.

## Upgrading to 0.7.0

Earlier versions sent each funnel step at most once per session; 0.7.0 sends every call. Before
bumping the version, find every `funnel(` call in the app and move any that runs in a component
render, mount, `useEffect` / `onMounted`, route guard or data re-fetch into the code for the action
itself — those used to count once per session and would now count every time they run. A flow the
user really repeats (a second order, a wizard run again) will count each time; that is intended.
Then tell the developer that funnel step counts and metered events can rise after the release, and
that conversion between steps can shift, so funnels from before and after the upgrade don't compare
directly.

## Verify

Configure with `debugLogging: true`, record one event, then `await Trackless.flush()`. Watch the
browser console for `[Trackless] flush success — status=200` — with
`[Trackless] configured — env=...` and `[Trackless] feature — ...` confirming the earlier steps,
and `[Trackless] flush failed/rejected — status=...` signalling a failure. GUIDE.md §11 carries
the full recipe and §12 the troubleshooting decoder (400/401/402/413/429/5xx). When the first
event lands, the dashboard's getting-started checklist marks **"See your first feature data"**.

## After release: the loop back to you

Keep the event plan (`TRACKLESS.md`) up to date whenever you add, rename or remove an event: it
is what tells a later session, including one reading the Agent pack, what each name is for.

Once the instrumented app ships, production usage accumulates in Trackless as aggregate counts
only — no individual records, no identifiers. From the dashboard's Agent pack page, the
developer can copy or download a pack — the counts for a chosen window and slice,
together with instructions for reading them — and paste it into the agent they already use
(likely you). Trackless itself never calls a model and never analyzes anything; interpreting the
counts against the codebase is the customer's agent's job. Instrument names thoughtfully now and
those are the names you will be reasoning about later.
