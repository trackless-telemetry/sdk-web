/**
 * onSessionStart — the session-start hook (docs/requirements/sdks.md §8.0,
 * "Session start hook"). Called once at the start of every session, after the
 * session has started, never while disabled, and never able to break the SDK.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Trackless, TracklessDetail } from "../src/Trackless.js";
import type { TracklessConfig } from "../src/types.js";

const TEST_API_KEY = "tl_0123456789abcdef0123456789abcdef";
const OTHER_API_KEY = "tl_fedcba9876543210fedcba9876543210";
const TEST_ENDPOINT = "https://api.test.com";

function configure(overrides: Partial<TracklessConfig> = {}): void {
  Trackless.configure({
    apiKey: TEST_API_KEY,
    endpoint: TEST_ENDPOINT,
    flushIntervalSeconds: 999_999,
    ...overrides,
  });
}

function setVisibility(state: "visible" | "hidden"): void {
  Object.defineProperty(document, "visibilityState", {
    value: state,
    writable: true,
    configurable: true,
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

/** One event as it went over the wire. */
interface SentEvent {
  type: string;
  name: string;
  code?: string;
  detail?: string;
  severity?: string;
  stepIndex?: number;
  firstUses?: number;
  firstOccurrences?: number;
}

/** Every event sent so far, in order. */
function sentEvents(): SentEvent[] {
  return fetchSpy.mock.calls.flatMap((call) => JSON.parse(call[1].body).events);
}

let fetchSpy: ReturnType<typeof vi.fn>;
let warnSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers();
  fetchSpy = vi.fn().mockResolvedValue({
    status: 200,
    json: () => Promise.resolve({ accepted: 1, rejected: 0 }),
  });
  vi.stubGlobal("fetch", fetchSpy);
  warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  Object.defineProperty(document, "visibilityState", {
    value: "visible",
    writable: true,
    configurable: true,
  });
});

afterEach(async () => {
  await Trackless.destroy();
  Object.defineProperty(document, "visibilityState", {
    value: "visible",
    writable: true,
    configurable: true,
  });
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("onSessionStart — when it is called", () => {
  it("is called once at configure()", () => {
    const hook = vi.fn();
    configure({ onSessionStart: hook });
    expect(hook).toHaveBeenCalledTimes(1);
  });

  it("is called again each time the page becomes visible after it was hidden", async () => {
    const hook = vi.fn();
    configure({ onSessionStart: hook });

    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(0);
    expect(hook).toHaveBeenCalledTimes(1);
    setVisibility("visible");
    expect(hook).toHaveBeenCalledTimes(2);

    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(0);
    setVisibility("visible");
    expect(hook).toHaveBeenCalledTimes(3);
  });

  it("is never called twice for one session", () => {
    const hook = vi.fn();
    configure({ onSessionStart: hook });
    // A visibilitychange to visible while the session is still open starts nothing.
    setVisibility("visible");
    setVisibility("visible");
    // setEnabled(true) while already recording starts no session either.
    Trackless.setEnabled(true);
    expect(hook).toHaveBeenCalledTimes(1);
  });

  it("is called after a configure() with changed settings", () => {
    const first = vi.fn();
    const second = vi.fn();
    configure({ onSessionStart: first });
    configure({ apiKey: OTHER_API_KEY, onSessionStart: second });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("is replaced, not called, by a configure() with identical settings", async () => {
    const first = vi.fn();
    const second = vi.fn();
    configure({ onSessionStart: first });
    configure({ onSessionStart: second });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();

    // The replacement is the one the next session calls.
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(0);
    setVisibility("visible");
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("is cleared by an identical configure() that leaves it out", async () => {
    const hook = vi.fn();
    configure({ onSessionStart: hook });
    configure();
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(0);
    setVisibility("visible");
    expect(hook).toHaveBeenCalledTimes(1);
  });

  it("is called when setEnabled(true) resumes recording in a new session", () => {
    const hook = vi.fn();
    configure({ onSessionStart: hook });
    Trackless.setEnabled(false);
    Trackless.setEnabled(true);
    expect(hook).toHaveBeenCalledTimes(2);
  });

  it("is called after a configure() that follows destroy()", async () => {
    const hook = vi.fn();
    configure({ onSessionStart: hook });
    await Trackless.destroy();
    configure({ onSessionStart: hook });
    expect(hook).toHaveBeenCalledTimes(2);
  });
});

describe("onSessionStart — never while disabled", () => {
  it("is not called by configure({ enabled: false })", () => {
    const hook = vi.fn();
    configure({ enabled: false, onSessionStart: hook });
    expect(hook).not.toHaveBeenCalled();
  });

  it("is not called by a page that becomes visible while disabled, nor caught up later", async () => {
    const hook = vi.fn();
    configure({ onSessionStart: hook });
    Trackless.setEnabled(false);
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(0);
    setVisibility("visible");
    expect(hook).toHaveBeenCalledTimes(1);

    // Re-enabling starts one new session and calls the hook once for it.
    Trackless.setEnabled(true);
    expect(hook).toHaveBeenCalledTimes(2);
  });

  it("is not called after destroy()", async () => {
    const hook = vi.fn();
    configure({ onSessionStart: hook });
    await Trackless.destroy();
    setVisibility("hidden");
    setVisibility("visible");
    Trackless.setEnabled(true);
    expect(hook).toHaveBeenCalledTimes(1);
  });

  it("is not called when the configure() in a disabled SDK keeps recording off", () => {
    const hook = vi.fn();
    configure({ enabled: false, onSessionStart: hook });
    configure({ enabled: false, apiKey: OTHER_API_KEY, onSessionStart: hook });
    expect(hook).not.toHaveBeenCalled();
  });
});

describe("onSessionStart — events sent inside count in the new session", () => {
  it("records the session start before the hook runs", async () => {
    const internals = Trackless as unknown as {
      session: { isActive: boolean; currentDepth: number };
    };
    const seen: { active: boolean; depth: number }[] = [];
    configure({
      onSessionStart: () => {
        seen.push({ active: internals.session.isActive, depth: internals.session.currentDepth });
        Trackless.info("plan", "paid");
      },
    });
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(0);
    setVisibility("visible");
    Trackless.setEnabled(false);
    Trackless.setEnabled(true);
    expect(seen).toEqual([
      { active: true, depth: 0 },
      { active: true, depth: 0 },
      { active: true, depth: 0 },
    ]);
    await Trackless.flush();
    expect(sentEvents().some((e) => e.type === "session" && e.name === "start")).toBe(true);
  });

  it("counts the hook's events in the new session's depth and reach", async () => {
    configure({
      onSessionStart: () => {
        Trackless.info("session_time", TracklessDetail.partOfDay());
        Trackless.feature("resumed");
      },
    });
    Trackless.feature("resumed");
    await Trackless.flush();
    fetchSpy.mockClear();

    // End session 1, start session 2: the hook runs again in session 2.
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(0);
    const session1End = sentEvents().find((e) => e.type === "session" && e.name === "end");
    // Session 1: info + feature from the hook, one feature after it.
    expect(session1End.stepIndex).toBe(3);
    fetchSpy.mockClear();

    setVisibility("visible");
    await Trackless.flush();
    const session2 = sentEvents();
    const info = session2.find((e) => e.type === "error" && e.name === "session_time");
    const feature = session2.find((e) => e.type === "feature" && e.name === "resumed");
    expect(info.severity).toBe("info");
    expect(info.code).toMatch(/^part\.(night|morning|afternoon|evening)$/);
    // First occurrence and first use again: the hook's events are in the new session.
    expect(info.firstOccurrences).toBe(1);
    expect(feature.firstUses).toBe(1);
    fetchSpy.mockClear();

    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(0);
    const session2End = sentEvents().find((e) => e.type === "session" && e.name === "end");
    expect(session2End.stepIndex).toBe(2);
  });

  it("counts the router recipe's current view once in each later session, not the first", async () => {
    // The GUIDE's recipe: the router keeps the last view name in memory, and the
    // hook skips the first session (the router counted it) and resends it after.
    let lastView: string | null = null;
    let firstSession = true;
    configure({
      onSessionStart: () => {
        if (firstSession) firstSession = false;
        else if (lastView) Trackless.view(lastView);
      },
    });
    lastView = "plant_detail";
    Trackless.view(lastView); // the router's count on navigation

    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(0);
    const session1End = sentEvents().find((e) => e.type === "session" && e.name === "end");
    expect(session1End?.stepIndex).toBe(1); // the router's view only
    fetchSpy.mockClear();

    setVisibility("visible");
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(0);
    const session2 = sentEvents();
    const views = session2.filter((e) => e.type === "view" && e.name === "plant_detail");
    expect(views).toHaveLength(1);
    const session2End = session2.find((e) => e.type === "session" && e.name === "end");
    expect(session2End?.stepIndex).toBe(1); // the hook's view, inside session 2
  });

  it("puts the hook's events after setEnabled(true) in the resumed session", async () => {
    configure({
      onSessionStart: () => Trackless.info("plan", "free"),
    });
    await Trackless.flush();
    fetchSpy.mockClear();

    Trackless.setEnabled(false);
    Trackless.setEnabled(true);
    await Trackless.flush();
    const events = sentEvents();
    expect(events.filter((e) => e.type === "session").map((e) => e.name)).toEqual(["start"]);
    const plan = events.find((e) => e.name === "plan");
    expect(plan.code).toBe("free");
    expect(plan.firstOccurrences).toBe(1);
  });

  it("sends a reconfigure's hook events under the new key, not the old one", async () => {
    configure({ onSessionStart: () => Trackless.info("plan", "a") });
    configure({ apiKey: OTHER_API_KEY, onSessionStart: () => Trackless.info("plan", "b") });
    await Trackless.flush();
    await vi.advanceTimersByTimeAsync(0);

    const byKey = (key: string) =>
      fetchSpy.mock.calls
        .filter((call) => call[1].headers["X-Api-Key"] === key)
        .flatMap((call) => JSON.parse(call[1].body).events)
        .filter((e: SentEvent) => e.name === "plan")
        .map((e: SentEvent) => e.code);
    expect(byKey(TEST_API_KEY)).toEqual(["a"]);
    expect(byKey(OTHER_API_KEY)).toEqual(["b"]);
  });
});

describe("onSessionStart — never breaks the SDK", () => {
  it("catches anything thrown, warns without quoting it, reports through onError and goes on", async () => {
    const onError = vi.fn();
    configure({
      onError,
      onSessionStart: () => {
        Trackless.info("before_throw", "x");
        throw new Error("secret-value-from-the-app");
      },
    });
    expect(Trackless.isConfigured).toBe(true);

    const messages = warnSpy.mock.calls.map((c: unknown[]) => String(c[0]));
    const hookWarning = messages.find((m) => m.includes("onSessionStart"));
    expect(hookWarning).toBeDefined();
    expect(hookWarning).not.toContain("secret-value-from-the-app");
    expect(onError).toHaveBeenCalledTimes(1);
    expect(String(onError.mock.calls[0][0].message)).not.toContain("secret-value-from-the-app");

    Trackless.feature("after_throw");
    await Trackless.flush();
    const names = sentEvents().map((e) => e.name);
    expect(names).toContain("start");
    expect(names).toContain("before_throw");
    expect(names).toContain("after_throw");
  });

  it("survives a thrown non-Error value and an onError that throws", async () => {
    configure({
      onError: () => {
        throw new Error("onError failed too");
      },
      onSessionStart: () => {
        throw "a string";
      },
    });
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(0);
    setVisibility("visible");
    Trackless.feature("still_works");
    await Trackless.flush();
    expect(sentEvents().some((e) => e.name === "still_works")).toBe(true);
  });

  it("respects suppressWarnings", () => {
    configure({
      suppressWarnings: true,
      onSessionStart: () => {
        throw new Error("boom");
      },
    });
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("keeps the session going when the visibility return's hook throws", async () => {
    let calls = 0;
    configure({
      onSessionStart: () => {
        calls++;
        if (calls === 2) throw new Error("boom");
      },
    });
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(0);
    fetchSpy.mockClear();
    setVisibility("visible");
    Trackless.feature("after");
    await Trackless.flush();
    expect(calls).toBe(2);
    const events = sentEvents();
    expect(events.some((e) => e.type === "session" && e.name === "start")).toBe(true);
    expect(events.some((e) => e.name === "after")).toBe(true);
  });

  it("does not call itself again when it starts a session of its own", () => {
    let calls = 0;
    configure({
      onSessionStart: () => {
        calls++;
        Trackless.setEnabled(false);
        Trackless.setEnabled(true);
      },
    });
    expect(calls).toBe(1);
    expect(Trackless.isConfigured).toBe(true);
  });

  it("leaves the SDK fully set up when the hook reconfigures it", async () => {
    const inner = vi.fn();
    configure({
      onSessionStart: () => {
        configure({ apiKey: OTHER_API_KEY, onSessionStart: inner });
      },
    });
    // The reconfigure inside the hook started a session; the hook in progress
    // does not recurse, so the new hook waits for the next session.
    expect(inner).not.toHaveBeenCalled();
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(0);
    setVisibility("visible");
    expect(inner).toHaveBeenCalledTimes(1);
  });
});

describe("onSessionStart — holds the function only", () => {
  it("reads current values at each call, never a copy from an earlier session", async () => {
    let plan = "free";
    configure({ onSessionStart: () => Trackless.info("plan", plan) });
    plan = "paid";
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(0);
    fetchSpy.mockClear();
    setVisibility("visible");
    await Trackless.flush();
    const codes = sentEvents()
      .filter((e) => e.name === "plan")
      .map((e) => e.code);
    expect(codes).toEqual(["paid"]);
  });

  it("writes nothing to any web storage", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const cookie = vi.spyOn(document, "cookie", "set");
    configure({ onSessionStart: () => Trackless.info("plan", "paid") });
    setVisibility("hidden");
    setVisibility("visible");
    expect(setItem).not.toHaveBeenCalled();
    expect(cookie).not.toHaveBeenCalled();
  });

  it("ignores a value that is not a function", () => {
    expect(() =>
      configure({ onSessionStart: "not a function" as unknown as () => void }),
    ).not.toThrow();
    expect(Trackless.isConfigured).toBe(true);
  });
});
