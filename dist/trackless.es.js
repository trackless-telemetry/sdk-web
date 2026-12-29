class m {
  constructor(t = 1e3) {
    this.aggregated = /* @__PURE__ */ new Map(), this.individual = [], this.maxItems = t;
  }
  /** Add an event to the buffer. Returns true if accepted. */
  add(t) {
    return t.type === "funnel" || t.type === "session" && t.name !== "duration" ? this.totalSize >= this.maxItems ? !1 : (this.individual.push({ ...t }), !0) : t.type === "performance" ? this.addPerformance(t) : this.addCountable(t);
  }
  addCountable(t) {
    const r = this.rollupKey(t), n = this.aggregated.get(r);
    return n ? (n.count = (n.count ?? 1) + (t.count ?? 1), t.firstUses !== void 0 && (n.firstUses = (n.firstUses ?? 0) + t.firstUses), t.firstOccurrences !== void 0 && (n.firstOccurrences = (n.firstOccurrences ?? 0) + t.firstOccurrences), !0) : this.totalSize >= this.maxItems ? !1 : (this.aggregated.set(r, { ...t, count: t.count ?? 1 }), !0);
  }
  addPerformance(t) {
    const r = this.rollupKey(t), n = this.aggregated.get(r);
    if (n)
      return n.durations || (n.durations = []), t.duration !== void 0 ? n.durations.push(t.duration) : t.durations && n.durations.push(...t.durations), delete n.duration, !0;
    if (this.totalSize >= this.maxItems) return !1;
    const s = { ...t };
    return s.duration !== void 0 ? (s.durations = [s.duration], delete s.duration) : s.durations || (s.durations = []), this.aggregated.set(r, s), !0;
  }
  /** Drain the buffer into an EventPayload and clear it. */
  drain(t, r) {
    for (const a of this.aggregated.values())
      a.firstUses !== void 0 && !(a.firstUses >= 1) && delete a.firstUses, a.firstOccurrences !== void 0 && !(a.firstOccurrences >= 1) && delete a.firstOccurrences;
    const n = [...this.aggregated.values(), ...this.individual];
    if (this.aggregated.clear(), this.individual = [], n.length === 0) return [];
    const s = /* @__PURE__ */ new Date(), o = `${s.getFullYear()}-${String(s.getMonth() + 1).padStart(2, "0")}-${String(s.getDate()).padStart(2, "0")}`, u = [];
    for (let a = 0; a < n.length; a += 100)
      u.push({
        date: o,
        environment: t,
        context: r,
        events: n.slice(a, a + 100)
      });
    return u;
  }
  /** Clear the buffer without draining */
  clear() {
    this.aggregated.clear(), this.individual = [];
  }
  /** Total number of unique items in the buffer */
  get totalSize() {
    return this.aggregated.size + this.individual.length;
  }
  /** Check if the buffer is empty */
  get isEmpty() {
    return this.totalSize === 0;
  }
  /** Build the rollup key for count-aggregatable events */
  rollupKey(t) {
    switch (t.type) {
      case "feature":
      case "view":
        return `${t.type}|${t.name}|${t.detail ?? ""}`;
      case "error":
        return `${t.type}|${t.name}|${t.severity ?? ""}|${t.code ?? ""}`;
      case "performance":
        return `${t.type}|${t.name}|${t.threshold !== void 0 ? String(t.threshold) : ""}`;
      case "session":
        return `${t.type}|${t.name}`;
      default:
        return `${t.type}|${t.name}`;
    }
  }
}
const y = [3e4, 6e4, 3e5, 9e5, 36e5];
class E {
  constructor() {
    this.consecutiveFailures = 0, this.nextRetryAt = 0;
  }
  /** Can we attempt a flush right now? */
  canAttempt() {
    return this.consecutiveFailures === 0 ? !0 : Date.now() >= this.nextRetryAt;
  }
  /** Record a successful flush — resets backoff entirely */
  recordSuccess() {
    this.consecutiveFailures = 0, this.nextRetryAt = 0;
  }
  /** Record a flush failure — advances backoff schedule */
  recordFailure() {
    this.consecutiveFailures++;
    const t = Math.min(this.consecutiveFailures - 1, y.length - 1);
    this.nextRetryAt = Date.now() + y[t];
  }
  /** Current consecutive failure count (for testing) */
  get failures() {
    return this.consecutiveFailures;
  }
}
const U = "0.8.0", P = {
  version: U
};
function p() {
  return typeof navigator < "u" ? navigator : {};
}
function z(i, t, r) {
  const { context: n, omitted: s } = x({
    platform: "web",
    osVersion: X(),
    deviceClass: B(),
    region: j(),
    language: K(),
    browser: q(),
    os: Z(),
    appVersion: i,
    buildNumber: t,
    sdkVersion: `web/${P.version}`
    // No install-age or distribution-channel field: the SDKs read no install
    // metadata, and the page hostname is never sent.
  });
  return r && s.forEach(r), n;
}
const v = /^[a-zA-Z0-9._-]{1,50}$/, V = /^[0-9]+(\.[0-9]+){0,2}$/;
function x(i) {
  const t = { ...i }, r = [], n = (s, o) => {
    const u = t[s];
    u !== void 0 && (typeof u == "string" && o.test(u) || (delete t[s], r.push(s)));
  };
  return n("appVersion", v), n("buildNumber", v), n("osVersion", V), { context: t, omitted: r };
}
const k = /^127\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
function W(i) {
  if (typeof i != "string" || i === "") return !1;
  const t = i.toLowerCase().replace(/\.$/, "");
  if (t === "localhost" || t.endsWith(".localhost") || t === "[::1]" || t === "::1" || t === "0.0.0.0") return !0;
  const r = k.exec(t);
  return r !== null && r.slice(1).every((n) => Number(n) <= 255);
}
function G() {
  var i;
  try {
    return typeof window > "u" ? "production" : W((i = window.location) == null ? void 0 : i.hostname) ? "sandbox" : "production";
  } catch {
    return "production";
  }
}
function X() {
  try {
    const i = p().userAgentData;
    if (i != null && i.platformVersion) {
      const o = i.platformVersion.split(".")[0];
      if (o) return o;
    }
    const t = typeof navigator < "u" ? navigator.userAgent : "";
    if (!t) return;
    let r;
    const n = t.match(/Windows NT (\d+\.\d+)/);
    if (n && (r = n[1]), !r) {
      const o = t.match(/(?:iPhone|CPU) OS (\d+)[_.](\d+)/);
      o && (r = `${o[1]}.${o[2]}`);
    }
    if (!r) {
      const o = t.match(/Android (\d+(?:\.\d+)?)/);
      if (o) {
        const u = o[1];
        r = u.includes(".") ? u : `${u}.0`;
      }
    }
    if (!r) {
      const o = t.match(/CrOS \S+ (\d+\.\d+)/);
      o && (r = o[1]);
    }
    return (r == null ? void 0 : r.split(".")[0]) || void 0;
  } catch {
    return;
  }
}
function B() {
  try {
    if (typeof navigator > "u" || typeof window > "u")
      return;
    const i = navigator.maxTouchPoints > 0, t = window.innerWidth;
    return i && t < 768 ? "phone" : i && t < 1024 ? "tablet" : "desktop";
  } catch {
    return;
  }
}
function j() {
  var i, t;
  try {
    const r = ((i = navigator.languages) == null ? void 0 : i[0]) ?? navigator.language;
    if (r) {
      const o = r.split("-");
      if (o[1]) return o[1].toUpperCase();
    }
    return (t = new Intl.DateTimeFormat().resolvedOptions().locale.split("-")[1]) == null ? void 0 : t.toUpperCase();
  } catch {
    return;
  }
}
function K() {
  var i;
  try {
    const t = ((i = navigator.languages) == null ? void 0 : i[0]) ?? navigator.language;
    if (t) {
      const s = t.split("-")[0].toLowerCase();
      if (s) return s;
    }
    return new Intl.DateTimeFormat().resolvedOptions().locale.split("-")[0].toLowerCase() || void 0;
  } catch {
    return;
  }
}
function q() {
  try {
    const i = p();
    if (i.webdriver) return "bot";
    const t = i.userAgentData;
    if (t != null && t.brands) {
      const r = t.brands.map((n) => n.brand.toLowerCase());
      if (r.some((n) => n.includes("edge") || n.includes("edg"))) return "edge";
      if (r.some((n) => n.includes("firefox"))) return "firefox";
      if (r.some((n) => n.includes("chrome") || n.includes("chromium"))) return "chrome";
    }
    return navigator.vendor === "Apple Computer, Inc." ? "safari" : "other";
  } catch {
    return "other";
  }
}
function Z() {
  try {
    const i = p().userAgentData;
    if (i != null && i.platform) {
      const r = i.platform.toLowerCase();
      return r === "macos" || r === "mac os x" ? "macos" : r === "windows" ? "windows" : r === "linux" || r.includes("cros") ? "linux" : r === "android" ? "android" : r === "ios" ? "ios" : "other";
    }
    const t = navigator.userAgent;
    return /iPhone|iPad|iPod/.test(t) ? "ios" : /Mac OS X/.test(t) ? "macos" : /Windows/.test(t) ? "windows" : /Android/.test(t) ? "android" : /Linux|CrOS/.test(t) ? "linux" : "other";
  } catch {
    return "other";
  }
}
class w {
  constructor() {
    this.startTime = 0, this.depth = 0, this.active = !1;
  }
  /** Start a new session. Returns true if a new session was started. */
  start() {
    return this.active ? !1 : (this.startTime = Date.now(), this.depth = 0, this.active = !0, !0);
  }
  /** Record activity (non-session event). Increments depth. */
  recordActivity() {
    this.active && this.depth++;
  }
  /** End the current session. Returns session duration in seconds and depth, or null if no active session. */
  end() {
    if (!this.active) return null;
    this.active = !1;
    const t = Date.now() - this.startTime;
    return { duration: Math.round(t / 1e3), depth: this.depth };
  }
  /** Whether a session is currently active. */
  get isActive() {
    return this.active;
  }
  /** Current session depth. */
  get currentDepth() {
    return this.depth;
  }
  /** Clean up. */
  destroy() {
    this.active = !1;
  }
}
class S {
  constructor() {
    this.seen = /* @__PURE__ */ new Set();
  }
  /**
   * Check and record the first use of a feature name this session.
   *
   * @returns true if this is the first use of the name this session, false otherwise
   */
  firstUse(t) {
    return this.seen.has(t) ? !1 : (this.seen.add(t), !0);
  }
  /** Clear all first-use state (call on session end). */
  clear() {
    this.seen.clear();
  }
}
class b {
  constructor() {
    this.seen = /* @__PURE__ */ new Set();
  }
  /**
   * Check and record the first occurrence of an error name this session.
   *
   * @returns true if this is the first occurrence of the name this session, false otherwise
   */
  firstOccurrence(t) {
    return this.seen.has(t) ? !1 : (this.seen.add(t), !0);
  }
  /** Clear all first-occurrence state (call on session end). */
  clear() {
    this.seen.clear();
  }
}
const C = 50, l = 86400;
function Y() {
  return typeof performance < "u" && typeof performance.now == "function" ? performance.now() : Date.now();
}
class J {
  /** @param clock Millisecond clock — injectable for testing. */
  constructor(t = Y) {
    this.clock = t, this.open = /* @__PURE__ */ new Map(), this.sequence = 0, this.discardedThrough = 0, this.warnedCap = !1;
  }
  /** Start (or restart) the timer for an already-normalized name. */
  start(t) {
    const r = this.open.has(t);
    if (!r && this.open.size >= C) {
      const n = !this.warnedCap;
      return this.warnedCap = !0, { capReached: !0, shouldWarn: n };
    }
    return this.open.set(t, { atMs: this.clock(), sequence: ++this.sequence }), r ? "restarted" : "started";
  }
  /** Close the timer for an already-normalized name; its elapsed seconds, or null when none is open. */
  stop(t) {
    const r = this.open.get(t);
    return r ? (this.open.delete(t), (this.clock() - r.atMs) / 1e3) : null;
  }
  /** Drop the timer for an already-normalized name, if one is open. */
  cancel(t) {
    this.open.delete(t);
  }
  /** Start one `measure()` call. It does not enter the map or count toward the cap. */
  mark() {
    return { atMs: this.clock(), sequence: ++this.sequence };
  }
  /** Elapsed seconds since `start`, or null when a discard has happened since. */
  elapsedSince(t) {
    return t.sequence <= this.discardedThrough ? null : (this.clock() - t.atMs) / 1e3;
  }
  /** Discard every open timer and invalidate every `measure()` in progress. */
  discardAll() {
    this.discardedThrough = this.sequence, this.open.clear(), this.warnedCap = !1;
  }
  /** Number of open timers. */
  get size() {
    return this.open.size;
  }
}
const Q = 60;
function h() {
  if (typeof performance > "u" || typeof performance.getEntriesByType != "function")
    return null;
  const i = performance.getEntriesByType("navigation")[0];
  return i && typeof i.loadEventStart == "number" ? i : null;
}
function _() {
  return typeof document < "u" && document.prerendering === !0;
}
function R() {
  return typeof document < "u" && document.visibilityState === "hidden";
}
function ee() {
  try {
    const i = typeof PerformanceObserver < "u" ? PerformanceObserver.supportedEntryTypes : void 0;
    return Array.isArray(i) && i.includes("visibility-state");
  } catch {
    return !1;
  }
}
function te(i) {
  try {
    return performance.getEntriesByType(
      "visibility-state"
    ).some((r) => r.name === "hidden" && r.startTime <= i);
  } catch {
    return !1;
  }
}
function A() {
  const i = h();
  return !i || !(i.loadEventStart > 0) ? null : (i.loadEventStart - i.startTime) / 1e3;
}
function re(i) {
  return Number.isFinite(i) && i >= 0 && i <= Q;
}
class ne {
  constructor() {
    this.armed = !1, this.loadHandler = null, this.visibilityHandler = null;
  }
  /**
   * Measure the launch and hand it to `onMeasured`, now when `load` has
   * already fired, or when it fires. Does nothing after the first call,
   * where there is no navigation entry, or for a launch the rules above skip.
   */
  arm(t) {
    if (this.armed || (this.armed = !0, _())) return;
    const r = ee();
    if (!r && R()) return;
    const n = () => {
      const s = h();
      if (!s || !(s.loadEventStart > 0) || typeof s.activationStart == "number" && s.activationStart > 0 || r && te(s.loadEventStart)) return;
      const o = (s.loadEventStart - s.startTime) / 1e3;
      re(o) && t(o);
    };
    if (A() !== null) {
      n();
      return;
    }
    typeof window > "u" || !h() || (!r && typeof document < "u" && (this.visibilityHandler = () => {
      R() && this.stopListening();
    }, document.addEventListener("visibilitychange", this.visibilityHandler)), this.loadHandler = () => {
      if (this.stopListening(), A() !== null) {
        n();
        return;
      }
      setTimeout(n, 0);
    }, window.addEventListener("load", this.loadHandler, { once: !0 }));
  }
  /** Remove the `load` and `visibilitychange` listeners, if any. */
  stopListening() {
    this.loadHandler && typeof window < "u" && window.removeEventListener("load", this.loadHandler), this.visibilityHandler && typeof document < "u" && document.removeEventListener("visibilitychange", this.visibilityHandler), this.loadHandler = null, this.visibilityHandler = null;
  }
  /** Whether `arm()` has run. */
  get isArmed() {
    return this.armed;
  }
  /** Whether a `load` listener is waiting. */
  get isWaiting() {
    return this.loadHandler !== null;
  }
}
const ie = 250;
function se() {
  try {
    return typeof PerformanceObserver < "u" && Array.isArray(PerformanceObserver.supportedEntryTypes) && PerformanceObserver.supportedEntryTypes.includes("longtask");
  } catch {
    return !1;
  }
}
class oe {
  constructor() {
    this.observer = null;
  }
  /** Start observing, when supported and not already running. */
  start(t) {
    if (!(this.observer || !se()))
      try {
        const r = new PerformanceObserver((n) => {
          try {
            for (const s of n.getEntries())
              s.duration >= ie && t(s.duration / 1e3);
          } catch {
          }
        });
        r.observe({ type: "longtask", buffered: !1 }), this.observer = r;
      } catch {
        this.observer = null;
      }
  }
  /** Stop observing. */
  stop() {
    if (this.observer) {
      try {
        this.observer.disconnect();
      } catch {
      }
      this.observer = null;
    }
  }
  /** Whether the observer is running. */
  get isRunning() {
    return this.observer !== null;
  }
}
const ae = [
  "chrome-extension:",
  "moz-extension:",
  "safari-extension:",
  "safari-web-extension:"
], $ = "non_error";
function ue(i) {
  if (typeof i != "string" || i === "") return !1;
  const t = i.toLowerCase();
  return ae.some((r) => t.startsWith(r));
}
function ce(i) {
  return i instanceof Error ? !0 : Object.prototype.toString.call(i) === "[object Error]";
}
function D(i) {
  if (!ce(i)) return $;
  const t = i.name;
  return typeof t == "string" ? t : $;
}
function de(i) {
  return i.error === null || i.error === void 0 || ue(i.filename) ? null : D(i.error);
}
function le(i) {
  return D(i.reason);
}
class fe {
  constructor() {
    this.errorHandler = null, this.rejectionHandler = null;
  }
  /** Whether the listeners are attached. */
  get isListening() {
    return this.errorHandler !== null;
  }
  /** Attach both listeners, when not already attached. */
  start(t) {
    if (!(this.errorHandler || typeof window > "u"))
      try {
        this.errorHandler = (r) => {
          try {
            const n = de(r);
            n !== null && t(n);
          } catch {
          }
        }, this.rejectionHandler = (r) => {
          try {
            t(le(r));
          } catch {
          }
        }, window.addEventListener("error", this.errorHandler), window.addEventListener("unhandledrejection", this.rejectionHandler);
      } catch {
        this.stop();
      }
  }
  /** Detach both listeners. */
  stop() {
    try {
      typeof window < "u" && (this.errorHandler && window.removeEventListener("error", this.errorHandler), this.rejectionHandler && window.removeEventListener("unhandledrejection", this.rejectionHandler));
    } catch {
    }
    this.errorHandler = null, this.rejectionHandler = null;
  }
}
const he = 1e4;
async function pe(i, t, r, n = he, s = !1) {
  const o = new AbortController(), u = setTimeout(() => o.abort(), n);
  try {
    const a = await fetch(i, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Api-Key": t
      },
      body: JSON.stringify(r),
      signal: o.signal,
      keepalive: s
    });
    clearTimeout(u);
    let g;
    try {
      g = await a.json();
    } catch {
    }
    return { status: a.status, body: g };
  } catch (a) {
    throw clearTimeout(u), a;
  }
}
const ge = 16, me = 1e9, ye = 99999999, Ee = ["night", "morning", "afternoon", "evening"], ve = ["succeeded", "failed", "cancelled"], we = [
  "granted",
  "limited",
  "provisional",
  "denied",
  "undetermined"
], Se = [
  "widget",
  "notification",
  "deep_link",
  "shortcut",
  "spotlight",
  "app_clip",
  "other"
], H = /* @__PURE__ */ new Set();
let M = !1;
function be(i) {
  M = i;
}
function c(i, t) {
  return H.has(i) || (H.add(i), M || console.warn(
    `[Trackless] TracklessDetail.${i} — ${t}; returned null, so the event is sent with no detail (logged once)`
  )), null;
}
function F(i) {
  if (i === null || typeof i != "object" || typeof i.getHours != "function")
    return null;
  const t = i.getHours();
  return Number.isInteger(t) && t >= 0 && t <= 23 ? t : null;
}
function Re(i) {
  if (!Array.isArray(i) || i.length === 0 || i.length > ge) return !1;
  for (let t = 0; t < i.length; t++) {
    const r = i[t];
    if (!Number.isInteger(r) || r < 0 || r >= me) return !1;
    if (t > 0) {
      const n = i[t - 1];
      if (r <= n || r === n + 1 && n > ye) return !1;
    }
  }
  return !0;
}
const L = "edges must be 1 to 16 strictly ascending integers from 0 to 999,999,999, with no edge above 99,999,999 followed directly by the next integer", ze = {
  /**
   * The hour of `date` in the device's local time zone: `hour.00` … `hour.23`.
   * The time zone itself is never sent. `null` for an invalid `Date`.
   *
   * On a rarely used feature, an hour splits a day's count into cells that
   * can each hold a single use; prefer `partOfDay()` there.
   */
  hourOfDay(i = /* @__PURE__ */ new Date()) {
    try {
      const t = F(i);
      return t === null ? c("hourOfDay", "the date is not a valid Date") : t < 10 ? `hour.0${t}` : `hour.${t}`;
    } catch {
      return c("hourOfDay", "the date is not a valid Date");
    }
  },
  /**
   * The part of day of `date` in the device's local time zone:
   * `part.night` (00–05), `part.morning` (06–11), `part.afternoon` (12–17) or
   * `part.evening` (18–23). `null` for an invalid `Date`.
   */
  partOfDay(i = /* @__PURE__ */ new Date()) {
    try {
      const t = F(i);
      return t === null ? c("partOfDay", "the date is not a valid Date") : `part.${Ee[Math.floor(t / 6)]}`;
    } catch {
      return c("partOfDay", "the date is not a valid Date");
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
  range(i, t) {
    try {
      if (!Re(t)) return c("range", L);
      if (!Number.isSafeInteger(i)) return c("range", "the value must be an integer");
      if (i < t[0]) return `range.under${t[0]}`;
      let r = t.length - 1;
      for (; t[r] > i; ) r--;
      const n = t[r];
      if (r === t.length - 1) return `range.${n}plus`;
      const s = t[r + 1] - 1;
      return s === n ? `range.${n}` : `range.${n}to${s}`;
    } catch {
      return c("range", L);
    }
  },
  /**
   * How an operation ended: `outcome.succeeded`, `outcome.failed` or
   * `outcome.cancelled`. `null` for any other value.
   */
  outcome(i) {
    return ve.includes(i) ? `outcome.${i}` : c("outcome", 'the outcome must be "succeeded", "failed" or "cancelled"');
  },
  /** A setting's state: `flag.on` or `flag.off`. */
  flag(i) {
    return i ? "flag.on" : "flag.off";
  },
  /**
   * An HTTP status code, for an `error()` code or a detail: `404` →
   * `http.404`. `null` outside 100–599 or for a non-integer.
   */
  httpStatus(i) {
    return Number.isInteger(i) && i >= 100 && i <= 599 ? `http.${i}` : c("httpStatus", "the code must be an integer from 100 to 599");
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
  permission(i) {
    return i === "prompt" ? "perm.undetermined" : we.includes(i) ? `perm.${i}` : c(
      "permission",
      'the state must be "granted", "limited", "provisional", "denied", "undetermined" or "prompt"'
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
  source(i) {
    return Se.includes(i) ? `source.${i}` : c(
      "source",
      'the source must be "widget", "notification", "deep_link", "shortcut", "spotlight", "app_clip" or "other"'
    );
  }
}, Ae = /^[a-z0-9_-]+(\.[a-z0-9_-]+)*$/, d = 100, N = "it normalized to an empty or disallowed value (raw name omitted: it may contain PII)", T = 60, $e = 1e4, He = 6e4, Fe = 100, Le = "https://api.tracklesstelemetry.com", I = "trackless.", Ne = "trackless.launch", Te = "trackless.hang", Ie = "trackless.uncaught", Oe = "unknown", f = String.raw`\u00A1-\u167F\u1681-\u1FFF\u200B-\u2027\u202A-\u202E\u2030-\u205E\u2060-\u2FFF\u3001-\uFEFE\uFF00-\u{10FFFF}`, Ce = new RegExp(
  String.raw`[A-Za-z0-9._%+\-${f}]{1,64}@[A-Za-z0-9.\-${f}]{1,255}\.[A-Za-z${f}]{2,}`,
  "gu"
), De = 50 * 1024, Me = {
  /** @deprecated Nothing reads `debug` — it is sent as `info`. Call `Trackless.info(name, detail?)`. */
  DEBUG: "debug",
  /** @deprecated Call `Trackless.info(name, detail?)` instead of passing this to `error()`. */
  INFO: "info",
  /** @deprecated Nothing reads `warning` — it is sent as `error`. Call `Trackless.error(name, code?)`. */
  WARNING: "warning",
  /** The level `error()` sends. Passing it explicitly is redundant. */
  ERROR: "error",
  /** @deprecated Nothing reads `fatal` — it is sent as `error`. Call `Trackless.error(name, code?)`. */
  FATAL: "fatal"
}, Ue = new Set(Object.values(Me));
function Pe(i) {
  return i === "info" || i === "debug" ? "info" : "error";
}
const e = class e {
  /** Whether the SDK has been configured and is ready to record events. */
  static get isConfigured() {
    return e.configured && !e.destroyed;
  }
  /**
   * Configure the SDK and start a new session.
   *
   * Safe to call again at runtime, for example to switch API key when the user
   * changes organization. A repeat call whose settings all match the running
   * configuration keeps the current session and buffer and only replaces
   * `onError` and `onSessionStart` (without calling the new hook). A call that
   * changes any setting ends the current session, sends its buffered events
   * under the previous key, endpoint and environment, and then starts fresh
   * exactly as a first call does, `onSessionStart` included.
   */
  static configure(t) {
    try {
      const r = {
        apiKey: t.apiKey,
        endpoint: t.endpoint ?? Le,
        environment: t.environment ?? G(),
        enabled: t.enabled ?? !0,
        flushIntervalSeconds: t.flushIntervalSeconds ?? T,
        autoScreenTracking: t.autoScreenTracking ?? !1,
        debugLogging: t.debugLogging ?? !1,
        suppressWarnings: t.suppressWarnings ?? !1,
        appVersion: t.appVersion,
        buildNumber: t.buildNumber,
        measureLaunch: t.measureLaunch ?? !1,
        launchThresholdSeconds: e.validThreshold(t.launchThresholdSeconds),
        detectHangs: t.detectHangs ?? !1,
        captureUncaught: t.captureUncaught ?? !1
      };
      let n = !1;
      if (e.isConfigured) {
        if (e.matchesRunningSettings(r)) {
          e.onError = t.onError ?? (() => {
          }), e.onSessionStart = e.sessionStartHookFrom(t), e.debug("configure — settings unchanged, keeping the current session");
          return;
        }
        e.retireRunningConfiguration(), n = !0;
      }
      e.apiKey = r.apiKey, e.endpoint = r.endpoint, e.environment = r.environment, e.enabled = r.enabled, e.onError = t.onError ?? (() => {
      }), e.onSessionStart = e.sessionStartHookFrom(t), e.flushIntervalSeconds = r.flushIntervalSeconds, e.autoScreenTracking = r.autoScreenTracking, e.debugLogging = r.debugLogging, e.suppressWarnings = r.suppressWarnings, be(r.suppressWarnings), e.appVersion = r.appVersion, e.buildNumber = r.buildNumber, e.measureLaunch = r.measureLaunch, e.launchThresholdSeconds = r.launchThresholdSeconds, e.detectHangs = r.detectHangs, e.captureUncaught = r.captureUncaught, e.buffer = new m(), e.circuitBreaker = new E(), e.context = z(
        r.appVersion,
        r.buildNumber,
        (o) => e.warn(
          o === "osVersion" ? "osVersion could not be read as a version number — left out of every payload" : `${o} is not 1–50 letters, digits, ".", "_" or "-" — left out of every payload; pass a valid value, or omit the option`
        )
      ), e.session = new w(), e.featureReach = new S(), e.errorReach = new b(), e.screenViewCooldowns = /* @__PURE__ */ new Map(), e.bufferFullWarned = !1, e.preConfigureWarned = !1, e.destroyed = !1, e.configured = !0, n && e.debug(
        "reconfigured — previous session ended and flushed under the previous settings"
      ), e.debug(
        `configured — env=${e.environment} endpoint=${e.endpoint} flush=${e.flushIntervalSeconds}s`
      ), t.launchThresholdSeconds !== void 0 && r.launchThresholdSeconds === void 0 && e.warn(
        "launchThresholdSeconds is not a positive number — trackless.launch is sent without a threshold"
      );
      let s = !1;
      e.enabled && (s = e.startNewSession(), e.startPeriodicFlush(), e.addVisibilityListener(), e.autoScreenTracking && e.setupAutoScreenTracking(), e.startHangsIfVisible(), e.startUncaughtIfWanted()), r.measureLaunch && e.launch.arm((o) => e.deliverLaunch(o)), s && e.callSessionStartHook();
    } catch {
      e.enabled = !1;
    }
  }
  /**
   * Record a view event. `detail` may be `null` (a `TracklessDetail` helper's
   * answer to input it cannot write): the view is then sent with no detail.
   */
  static view(t, r) {
    try {
      if (!e.canRecord()) return;
      const n = e.normalizeName(t);
      if (!n) return;
      const s = r != null ? e.normalizeField(r, d) : void 0;
      e.session.recordActivity(), e.addEvent({
        type: "view",
        name: n,
        ...s ? { detail: s } : {}
      }), e.debug(
        `view — ${n}${s ? ` detail=${s}` : ""}`
      ), e.checkFlushThreshold();
    } catch {
    }
  }
  /**
   * Record a feature usage event. `detail` may be `null` (a `TracklessDetail`
   * helper's answer to input it cannot write): the feature is then sent with
   * no detail.
   */
  static feature(t, r) {
    try {
      if (!e.canRecord()) return;
      const n = e.normalizeName(t);
      if (!n) return;
      const s = r != null ? e.normalizeField(r, d) : void 0;
      e.session.recordActivity();
      const o = e.featureReach.firstUse(n);
      e.addEvent({
        type: "feature",
        name: n,
        ...s ? { detail: s } : {},
        ...o ? { firstUses: 1 } : {}
      }), e.debug(
        `feature — ${n}${s ? ` detail=${s}` : ""}${o ? " (first use)" : ""}`
      ), e.checkFlushThreshold();
    } catch {
    }
  }
  /** Record a funnel step. Every call is counted, including a step index already sent this session. */
  static funnel(t, r, n) {
    try {
      if (!e.canRecord() || typeof r != "number" || !Number.isInteger(r) || r < 0) return;
      const s = e.normalizeName(t), o = e.normalizeName(n);
      if (!s || !o) return;
      e.session.recordActivity(), e.addEvent({
        type: "funnel",
        name: s,
        step: o,
        stepIndex: r
      }), e.debug(`funnel — ${s}/${o} step=${r}`), e.checkFlushThreshold();
    } catch {
    }
  }
  /**
   * Record a performance measurement.
   *
   * Names starting with `trackless.` are reserved for the metrics the SDK
   * measures itself (`trackless.launch`, `trackless.hang`). Passing one logs a
   * warning once per page load; the measurement is still sent.
   */
  static performance(t, r, n) {
    try {
      if (!e.canRecord()) return;
      const s = e.normalizeName(t);
      if (!s || (e.warnIfReserved(s), typeof r != "number" || r < 0) || n !== void 0 && (typeof n != "number" || n <= 0))
        return;
      e.session.recordActivity(), e.addEvent({
        type: "performance",
        name: s,
        duration: r,
        ...n !== void 0 ? { threshold: n } : {}
      }), e.debug(
        `performance — ${s} duration=${r}s${n !== void 0 ? ` threshold=${n}s` : ""}`
      ), e.checkFlushThreshold();
    } catch {
    }
  }
  /**
   * Start a timer for a performance measurement.
   *
   * The name is normalized here, exactly as `performance()` normalizes its
   * name, so `stopTimer("Checkout")` closes `startTimer("checkout")`. A name
   * normalization rejects is ignored with the usual warning. Starting a name
   * that is already open restarts it. At most 50 timers are open at once; a
   * start past that is ignored, with one warning per session.
   *
   * Open timers live in memory only. **Session end discards every open
   * timer** — the session ends when the page is hidden — as do
   * `setEnabled(false)`, a `configure()` with changed settings and
   * `destroy()`, so a timer never measures time the page spent hidden.
   * Elapsed time comes from `performance.now()`.
   */
  static startTimer(t) {
    try {
      const r = e.normalizeName(t);
      if (!r) return;
      e.warnIfReserved(r);
      const n = e.timers.start(r);
      typeof n == "object" && n.shouldWarn && e.warn(
        `timer "${r}" not started — ${C} timers are already open (logged once per session)`
      );
    } catch {
    }
  }
  /**
   * Stop the timer `name` and send its elapsed time, in seconds, as
   * `performance(name, elapsed, thresholdSeconds)`.
   *
   * Does nothing when no timer of that name is open: never started, already
   * stopped or cancelled, or discarded when the session ended. An elapsed time
   * below zero or above a day is dropped.
   */
  static stopTimer(t, r) {
    try {
      const n = e.normalizeField(t, d);
      if (!n) return;
      const s = e.timers.stop(n);
      if (s === null) return;
      e.recordTimer(n, s, r);
    } catch {
    }
  }
  /**
   * Drop the timer `name` without sending anything — the operation was
   * abandoned, or failed in a way its duration should not describe.
   */
  static cancelTimer(t) {
    try {
      const r = e.normalizeField(t, d);
      r && e.timers.cancel(r);
    } catch {
    }
  }
  static measure(t, r, n) {
    let s = null;
    try {
      s = e.timers.mark();
    } catch {
    }
    const o = r();
    return e.isThenable(o) ? Promise.resolve(o).then((u) => (e.finishMeasure(t, s, n), u)) : (e.finishMeasure(t, s, n), o);
  }
  static error(t, r, n) {
    const s = r != null && Ue.has(r);
    e.recordErrorEvent(
      t,
      s ? Pe(r) : "error",
      s ? n : n ?? r ?? void 0
    );
  }
  /**
   * Record an info event — something worth counting that the user did not do
   * and that did not go wrong.
   *
   * Counted separately from errors: an info event never contributes to errors
   * per session and never triggers an alert. Report configuration many sessions
   * share (a tier, a unit preference, a fallback path that fired), never
   * anything about the person. Do not share a name between `error()` and
   * `info()`. `detail` may be `null` (a `TracklessDetail` helper's answer to
   * input it cannot write): the event is then sent with no detail.
   */
  static info(t, r) {
    e.recordErrorEvent(t, "info", r ?? void 0);
  }
  /**
   * Shared path behind `error()`, `info()` and `captureUncaught`: same
   * normalization, PII guard, session-reach marker and rollup key. `severity` is
   * already mapped to one of the two stored levels, so the buffer's rollup key
   * collapses one name reported at several legacy severities into a single
   * entry. A developer's call (`fromSdk` false) warns on a reserved name and
   * counts toward the session's depth; the SDK's own send does neither.
   */
  static recordErrorEvent(t, r, n, s = !1) {
    try {
      if (!e.canRecord()) return;
      const o = e.normalizeName(t);
      if (!o) return;
      const u = n !== void 0 ? e.normalizeField(n, d) : void 0;
      s || (e.warnIfReserved(o, r), e.session.recordActivity());
      const a = e.errorReach.firstOccurrence(o);
      e.addEvent({
        type: "error",
        name: o,
        severity: r,
        ...u ? { code: u } : {},
        ...a ? { firstOccurrences: 1 } : {}
      }), e.debug(
        `${r} — ${o}${u ? ` ${r === "info" ? "detail" : "code"}=${u}` : ""}${a ? " (first occurrence)" : ""}`
      ), e.checkFlushThreshold();
    } catch {
    }
  }
  static isThenable(t) {
    return t !== null && (typeof t == "object" || typeof t == "function") && typeof t.then == "function";
  }
  /** Send the measurement for one `measure()` call whose `fn` finished normally. */
  static finishMeasure(t, r, n) {
    try {
      if (!r) return;
      const s = e.timers.elapsedSince(r);
      if (s === null) return;
      const o = e.normalizeName(t);
      if (!o) return;
      e.warnIfReserved(o), e.recordTimer(o, s, n);
    } catch {
    }
  }
  /**
   * The send behind `stopTimer()` and `measure()`: `performance()` with an
   * elapsed time the SDK measured, under a name that is already normalized.
   */
  static recordTimer(t, r, n) {
    if (e.canRecord()) {
      if (!(r >= 0 && r <= l)) {
        e.warn(
          `dropped performance "${t}" — timer elapsed time ${r}s is outside 0–${l}s`
        );
        return;
      }
      n !== void 0 && (typeof n != "number" || n <= 0) || (e.session.recordActivity(), e.addEvent({
        type: "performance",
        name: t,
        duration: r,
        ...n !== void 0 ? { threshold: n } : {}
      }), e.debug(
        `performance — ${t} duration=${r}s${n !== void 0 ? ` threshold=${n}s` : ""} (timer)`
      ), e.checkFlushThreshold());
    }
  }
  /**
   * Warn once per page load when a developer's normalized name has the
   * reserved prefix. `kind` names the call in the message.
   */
  static warnIfReserved(t, r = "performance") {
    !t.startsWith(I) || e.reservedPrefixWarned || (e.reservedPrefixWarned = !0, e.warn(
      `${r} name "${t}" starts with "${I}", which is reserved for names the SDK sends itself — sent anyway (logged once)`
    ));
  }
  /** A positive, finite threshold, or undefined. */
  static validThreshold(t) {
    return typeof t == "number" && Number.isFinite(t) && t > 0 ? t : void 0;
  }
  /** Recording, without the pre-configure warning `canRecord()` logs. */
  static isRecording() {
    return e.enabled && !e.destroyed && e.configured;
  }
  /**
   * Send the launch time the probe measured — only while recording with
   * `measureLaunch` on. A launch measured while recording is disabled, or
   * after a reconfigure turned the option off, is dropped.
   */
  static deliverLaunch(t) {
    try {
      if (!e.isRecording() || !e.measureLaunch) return;
      e.recordSdkMetric(Ne, t, e.launchThresholdSeconds);
    } catch {
    }
  }
  /** Start the long-task observer when `detectHangs` is on and the page is visible. */
  static startHangsIfVisible() {
    e.detectHangs && (typeof document < "u" && document.visibilityState === "hidden" || e.hangs.start((t) => {
      e.isRecording() && e.detectHangs && e.recordSdkMetric(Te, t, void 0);
    }));
  }
  /**
   * Attach the `captureUncaught` listeners when the option is on. Each
   * uncaught error or rejection is recorded as `error("trackless.uncaught",
   * <name>)`; a name normalization rejects is sent as `unknown`.
   */
  static startUncaughtIfWanted() {
    e.captureUncaught && e.uncaught.start((t) => {
      if (!e.isRecording() || !e.captureUncaught) return;
      const r = e.normalizeField(t, d) ?? Oe;
      e.recordErrorEvent(Ie, "error", r, !0);
    });
  }
  /**
   * Buffer one metric the SDK measured itself. Same bounds as a timer; no
   * reserved-name warning, and no session activity — it describes the page,
   * not anything the user did.
   */
  static recordSdkMetric(t, r, n) {
    if (!(r >= 0 && r <= l)) {
      e.warn(
        `dropped performance "${t}" — measured ${r}s is outside 0–${l}s`
      );
      return;
    }
    e.addEvent({
      type: "performance",
      name: t,
      duration: r,
      ...n !== void 0 ? { threshold: n } : {}
    }), e.debug(
      `performance — ${t} duration=${r}s${n !== void 0 ? ` threshold=${n}s` : ""} (SDK)`
    ), e.checkFlushThreshold();
  }
  /** Force flush pending events to the ingest endpoint. */
  static async flush() {
    try {
      await e.performFlush(!1);
    } catch {
    }
  }
  /**
   * Toggle event recording. Disabling discards buffered data and drops the
   * session without sending its end; enabling again starts a new session.
   */
  static setEnabled(t) {
    try {
      if (e.debug(`setEnabled — ${t}`), e.enabled = t, !t)
        e.timers.discardAll(), e.buffer.clear(), e.session.destroy(), e.featureReach.clear(), e.errorReach.clear(), e.stopPeriodicFlush(), e.removeVisibilityListener(), e.teardownAutoScreenTracking(), e.hangs.stop(), e.uncaught.stop();
      else if (!e.destroyed && e.configured) {
        const r = e.startNewSession();
        e.startPeriodicFlush(), e.addVisibilityListener(), e.autoScreenTracking && e.setupAutoScreenTracking(), e.startHangsIfVisible(), e.startUncaughtIfWanted(), r && e.callSessionStartHook();
      }
    } catch {
    }
  }
  /** End the session, flush remaining events and clean up. Events are dropped until `configure()` is called again. */
  static async destroy() {
    try {
      if (e.destroyed) return;
      e.debug("destroying"), e.destroyed = !0, e.endCurrentSession(), await e.performFlush(!1), e.stopPeriodicFlush(), e.removeVisibilityListener(), e.teardownAutoScreenTracking(), e.hangs.stop(), e.uncaught.stop(), e.screenViewCooldowns.clear(), e.featureReach.clear(), e.errorReach.clear(), e.session.destroy(), e.configured = !1;
    } catch {
    }
  }
  // ── Private helpers ───────────────────────────────────────────────────
  /**
   * Whether `settings` match the running configuration. `enabled` is compared
   * with the live state, so a configure() after `setEnabled(false)` that asks
   * for recording is a change, not a no-op.
   */
  static matchesRunningSettings(t) {
    return t.apiKey === e.apiKey && t.endpoint === e.endpoint && t.environment === e.environment && t.enabled === e.enabled && t.flushIntervalSeconds === e.flushIntervalSeconds && t.autoScreenTracking === e.autoScreenTracking && t.debugLogging === e.debugLogging && t.suppressWarnings === e.suppressWarnings && t.appVersion === e.appVersion && t.buildNumber === e.buildNumber && t.measureLaunch === e.measureLaunch && t.launchThresholdSeconds === e.launchThresholdSeconds && t.detectHangs === e.detectHangs && t.captureUncaught === e.captureUncaught;
  }
  /**
   * Wind down the running configuration before a changed `configure()` applies.
   *
   * While recording is enabled, the current session's end goes into the
   * current buffer and that buffer is flushed under the current key, endpoint,
   * environment, context and circuit breaker. The flush is not awaited —
   * `configure()` stays synchronous — and it drains the buffer before its first
   * await, so nothing recorded under the new settings can join it. It runs
   * without `keepalive`: the page is still alive, and keepalive's 64 KB
   * in-flight quota is reserved for the page-hide flush. While recording is
   * disabled, nothing is sent: `setEnabled(false)` already discarded the
   * buffer and dropped the session.
   *
   * The flush timer, visibility listener and auto screen tracking are torn
   * down so the new configuration installs its own.
   */
  static retireRunningConfiguration() {
    e.timers.discardAll(), e.enabled && (e.endCurrentSession(), e.performFlush(!1, e.currentFlushTarget()).catch(() => {
    })), e.stopPeriodicFlush(), e.removeVisibilityListener(), e.teardownAutoScreenTracking(), e.hangs.stop(), e.uncaught.stop();
  }
  /** The running configuration's buffer and send settings, captured now. */
  static currentFlushTarget() {
    return {
      buffer: e.buffer,
      circuitBreaker: e.circuitBreaker,
      apiKey: e.apiKey,
      endpoint: e.endpoint,
      environment: e.environment,
      context: e.context
    };
  }
  static canRecord() {
    return !e.configured && !e.preConfigureWarned && (e.preConfigureWarned = !0, e.warn("event dropped — SDK is not configured (call Trackless.configure() first)")), e.enabled && !e.destroyed && e.configured;
  }
  /**
   * Normalize an event field (name, detail, step, code) into a valid format.
   * Strips PII, lowercases, replaces invalid chars with underscores, and validates.
   * Returns null if the result is empty or matches an abuse pattern.
   *
   * The abuse patterns run on the whole value before the PII strip as well as on
   * the result: the phone pattern eats runs of digits inside a UUID or hex ID, and
   * truncating can cut one short, either of which leaves a part no rule matches.
   */
  static normalizeField(t, r) {
    if (typeof t != "string" || e.isAbusePattern(e.sanitizeField(t))) return null;
    let n = e.sanitizeField(e.stripPII(t));
    return n ? (n.length > r && (n = n.slice(0, r).replace(/[_.]+$/, "")), e.isAbusePattern(n) ? null : n) : null;
  }
  /** Lowercases and reduces a value to the characters and shape a field allows. */
  static sanitizeField(t) {
    return t.toLowerCase().replace(/[^a-z0-9._-]+/g, "_").replace(/^[_.]+|[_.]+$/g, "").replace(/\.{2,}/g, ".");
  }
  /** True when a sanitized field looks like an identifier and must not be sent. */
  static isAbusePattern(t) {
    return e.UUID_REGEX.test(t) || e.LONG_HEX_REGEX.test(t) || e.LONG_NUMERIC_REGEX.test(t) || e.ALL_HEX_REGEX.test(t) || e.hasRedactedIdResidue(t);
  }
  /** The PII marker beside 8+ characters of hex-only tokens: what remains of an ID. */
  static hasRedactedIdResidue(t) {
    if (!t.includes("redacted")) return !1;
    let r = 0;
    for (const n of t.split(/redacted|[-_.]+/))
      /^[0-9a-f]+$/.test(n) && (r += n.length);
    return r >= 8;
  }
  static debug(t) {
    e.debugLogging && console.log(`[Trackless] ${t}`);
  }
  static warn(t) {
    e.suppressWarnings || console.warn(`[Trackless] ${t}`);
  }
  static addEvent(t) {
    !e.buffer.add(t) && !e.bufferFullWarned && (e.bufferFullWarned = !0, e.warn("event buffer full — new events are dropped until the next flush"));
  }
  /**
   * Strip PII patterns (emails, SSNs, phone numbers) from a string,
   * replacing matches with [REDACTED].
   *
   * Swift and Kotlin spell out what `\b` means in the SSN patterns, ASCII letters, digits and
   * `_`, because their regex engines do not agree with it. Those patterns stay without the `u`
   * flag, and nothing here uses lookbehind: it is a syntax error before Safari 16.4 and the SDK
   * would not load.
   */
  static stripPII(t) {
    let r = t.includes("@") ? t.replace(Ce, "[REDACTED]") : t;
    return r = r.replace(/\b[0-9]{3}-[0-9]{2}-[0-9]{4}\b/g, "[REDACTED]"), r = r.replace(/\b[0-9]{9}\b/g, "[REDACTED]"), r = r.replace(
      // eslint-disable-next-line no-control-regex -- \x0B: the one spelling all four engines read as a vertical tab
      /\+?[0-9][0-9\t\n\x0B\f\r \u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF\-.()]{8,}[0-9]/g,
      "[REDACTED]"
    ), r;
  }
  static normalizeName(t) {
    const r = e.normalizeField(t, d);
    return r || (e.warn(`event name rejected — ${N}`), e.onError(new Error(`Invalid event name — ${N}`)), null);
  }
  /** Start a session unless one is open. True when a new session started. */
  static startNewSession() {
    return e.session.start() ? (e.addEvent({ type: "session", name: "start" }), e.debug("session started"), !0) : !1;
  }
  /** The config's `onSessionStart` when it is a function, else none. */
  static sessionStartHookFrom(t) {
    return typeof t.onSessionStart == "function" ? t.onSessionStart : null;
  }
  /**
   * Call the app's `onSessionStart` for the session that just started. The
   * session is already open, so whatever the hook sends counts in it: its
   * depth, first uses and first occurrences. Never while recording is
   * disabled. A session the hook starts itself (a reconfigure, or a
   * `setEnabled` cycle inside it) does not call it again, so a hook can never
   * recurse. Anything it throws is caught, reported through the warning
   * channel and `onError`, and the session goes on.
   */
  static callSessionStartHook() {
    const t = e.onSessionStart;
    if (!(!t || e.inSessionStartHook || !e.isRecording())) {
      e.inSessionStartHook = !0;
      try {
        t();
      } catch {
        e.warn("onSessionStart threw — caught; the session goes on");
        try {
          e.onError(new Error("onSessionStart threw — caught; the session goes on"));
        } catch {
        }
      } finally {
        e.inSessionStartHook = !1;
      }
    }
  }
  static endCurrentSession() {
    e.timers.discardAll();
    const t = e.session.end();
    t && (e.featureReach.clear(), e.errorReach.clear(), e.addEvent({
      type: "session",
      name: "end",
      duration: t.duration,
      stepIndex: t.depth
    }), e.debug(`session ended — duration=${t.duration}s depth=${t.depth}`));
  }
  static checkFlushThreshold() {
    e.buffer.totalSize >= Fe && e.performFlush(!1).catch(() => {
    });
  }
  /**
   * Drain `target`'s buffer and send it. `target` defaults to the running
   * configuration, captured when the flush starts; every payload of this flush
   * goes out under that capture even if `configure()` changes the key while
   * an earlier payload is in flight. `keepalive` is set only by the page-hide
   * flush, so the request can outlive the page.
   */
  static async performFlush(t, r = e.currentFlushTarget()) {
    const { buffer: n, circuitBreaker: s } = r;
    if (n.isEmpty) return;
    if (!s.canAttempt()) {
      e.debug("flush skipped — circuit breaker open");
      return;
    }
    const o = n.drain(r.environment, r.context).flatMap((u) => e.splitToBodyLimit(u));
    if (o.length !== 0)
      for (const u of o) {
        e.debug(`flush — ${u.events.length} events`);
        try {
          const a = await pe(
            r.endpoint,
            r.apiKey,
            u,
            $e,
            t
          );
          a.status >= 500 ? (s.recordFailure(), e.warn(`flush failed — status=${a.status}`), e.onError(new Error(`Flush failed with status ${a.status}`))) : a.status >= 400 ? (e.warn(`flush rejected — status=${a.status}`), e.onError(new Error(`Flush rejected with status ${a.status}`))) : (s.recordSuccess(), e.debug(`flush success — status=${a.status}`));
        } catch (a) {
          s.recordFailure(), e.warn("flush failed — network error"), e.onError(a instanceof Error ? a : new Error("Flush failed"));
        }
      }
  }
  /**
   * Split a payload into payloads whose serialized size fits the ingest
   * request body limit. Oversized payloads have their events halved
   * recursively; a single-event payload that still exceeds the limit is
   * dropped with a warning. The wire format is unchanged — only the
   * batching boundaries move.
   */
  static splitToBodyLimit(t) {
    if (e.payloadByteSize(t) <= De) return [t];
    if (t.events.length <= 1)
      return e.warn("event dropped — serialized payload exceeds the request body size limit"), [];
    const r = Math.ceil(t.events.length / 2);
    return [
      ...e.splitToBodyLimit({ ...t, events: t.events.slice(0, r) }),
      ...e.splitToBodyLimit({ ...t, events: t.events.slice(r) })
    ];
  }
  /** UTF-8 byte length of the serialized payload — matches the server-side Content-Length check. */
  static payloadByteSize(t) {
    const r = JSON.stringify(t);
    return typeof TextEncoder > "u" ? r.length : new TextEncoder().encode(r).length;
  }
  static startPeriodicFlush() {
    e.flushTimer === null && (e.flushTimer = setInterval(() => {
      e.performFlush(!1).catch(() => {
      });
    }, e.flushIntervalSeconds * 1e3));
  }
  static stopPeriodicFlush() {
    e.flushTimer !== null && (clearInterval(e.flushTimer), e.flushTimer = null);
  }
  static addVisibilityListener() {
    e.visibilityHandler === null && (typeof document > "u" || (e.visibilityHandler = () => {
      if (document.visibilityState === "hidden")
        e.hangs.stop(), e.endCurrentSession(), e.performFlush(!0).catch(() => {
        });
      else if (document.visibilityState === "visible") {
        const t = e.startNewSession();
        e.startHangsIfVisible(), t && e.callSessionStartHook();
      }
    }, document.addEventListener("visibilitychange", e.visibilityHandler)));
  }
  static removeVisibilityListener() {
    e.visibilityHandler !== null && (typeof document > "u" || (document.removeEventListener("visibilitychange", e.visibilityHandler), e.visibilityHandler = null));
  }
  static setupAutoScreenTracking() {
    typeof window > "u" || typeof history > "u" || (e.recordScreenView(), e.originalPushState || (e.originalPushState = history.pushState.bind(history), history.pushState = function(...t) {
      e.originalPushState(...t), e.recordScreenView();
    }), e.popstateHandler || (e.popstateHandler = () => {
      e.recordScreenView();
    }, window.addEventListener("popstate", e.popstateHandler)), e.hashchangeHandler || (e.hashchangeHandler = () => {
      e.recordScreenView();
    }, window.addEventListener("hashchange", e.hashchangeHandler)));
  }
  static teardownAutoScreenTracking() {
    typeof window > "u" || (e.originalPushState && (history.pushState = e.originalPushState, e.originalPushState = null), e.popstateHandler && (window.removeEventListener("popstate", e.popstateHandler), e.popstateHandler = null), e.hashchangeHandler && (window.removeEventListener("hashchange", e.hashchangeHandler), e.hashchangeHandler = null));
  }
  static recordScreenView() {
    try {
      if (!e.canRecord()) return;
      const t = typeof window < "u" ? window.location.pathname : "/", r = e.pathToScreenName(t);
      if (!Ae.test(r)) return;
      const n = typeof window < "u" ? (window.location.hash ?? "").replace(/^#/, "") : "", s = e.isPlainAnchor(n) ? n : void 0, o = s ? `${r}|${s}` : r, u = Date.now(), a = e.screenViewCooldowns.get(o);
      if (a !== void 0 && u - a < He)
        return;
      e.screenViewCooldowns.set(o, u), e.view(r, s);
    } catch {
    }
  }
  /**
   * Whether a URL hash reads as a section anchor. Browsers never send a hash to a
   * server, so it is where sign-in tokens, share keys and recovery links go, and the
   * SDK must not be what sends one. The shape is an allowlist because a left-out hash
   * costs little: the view still counts on its bare name, under that name's cooldown.
   */
  static isPlainAnchor(t) {
    return t.length <= e.ANCHOR_MAX_LENGTH && e.ANCHOR_RE.test(t);
  }
  /**
   * Replace dynamic URL segments with `-id-`: anything the abuse patterns would
   * reject, so `/users/user-<uuid>/profile` is still counted as a view, plus the
   * shorter numeric and hex IDs below.
   */
  static stripDynamicSegments(t) {
    return t.map((r) => e.isAbusePattern(r.toLowerCase()) || e.LONG_NUMERIC_RE.test(r) || e.LONG_HEX_RE.test(r) ? "-id-" : r);
  }
  /** Convert a URL path to a screen name */
  static pathToScreenName(t) {
    const r = t.replace(/^\//, "");
    if (!r) return "home";
    const n = r.split("/").filter(Boolean);
    let o = e.stripDynamicSegments(n).join("_");
    return o = o.replace(/_+/g, "_"), o = o.replace(/_$/, ""), o || "home";
  }
};
e.apiKey = "", e.endpoint = "", e.environment = "production", e.onError = () => {
}, e.onSessionStart = null, e.inSessionStartHook = !1, e.flushIntervalSeconds = T, e.autoScreenTracking = !1, e.debugLogging = !1, e.suppressWarnings = !1, e.appVersion = void 0, e.buildNumber = void 0, e.measureLaunch = !1, e.launchThresholdSeconds = void 0, e.detectHangs = !1, e.captureUncaught = !1, e.enabled = !1, e.destroyed = !1, e.configured = !1, e.bufferFullWarned = !1, e.preConfigureWarned = !1, e.buffer = new m(), e.circuitBreaker = new E(), e.context = { platform: "web" }, e.session = new w(), e.featureReach = new S(), e.errorReach = new b(), e.timers = new J(), e.launch = new ne(), e.hangs = new oe(), e.uncaught = new fe(), e.reservedPrefixWarned = !1, e.flushTimer = null, e.visibilityHandler = null, e.popstateHandler = null, e.hashchangeHandler = null, e.originalPushState = null, e.screenViewCooldowns = /* @__PURE__ */ new Map(), e.UUID_REGEX = /[0-9a-f]{8}[-_.]+[0-9a-f]{4}[-_.]+[0-9a-f]{4}[-_.]+[0-9a-f]{4}/, e.LONG_HEX_REGEX = /[0-9a-f]{24,}/, e.LONG_NUMERIC_REGEX = /^[0-9]{13,}$/, e.ALL_HEX_REGEX = /^[0-9a-f]{17,}$/, e.LONG_NUMERIC_RE = /^\d{6,}$/, e.LONG_HEX_RE = /^[0-9a-f]{12,}$/i, e.ANCHOR_RE = /^[a-z]{1,20}[0-9]{0,3}(?:[-_](?:[a-z]{1,20}[0-9]{0,3}|[0-9]{1,4}))*$/, e.ANCHOR_MAX_LENGTH = 64;
let O = e;
export {
  Me as Severity,
  O as Trackless,
  ze as TracklessDetail
};
