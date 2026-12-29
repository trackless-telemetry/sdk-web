/**
 * TracklessDetail — the detail-format builders (docs/requirements/sdks.md §8.4).
 *
 * The range, HTTP and hour tables below are the same rows the Swift and Kotlin
 * suites carry (TracklessDetailTests.swift, TracklessDetailTest.kt). In the
 * monorepo this file also holds them against the TypeScript reference builders
 * in shared-config and checks that the native copies have not drifted; in the
 * standalone repo, where neither exists, those blocks are skipped.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Trackless, TracklessDetail } from "../src/Trackless.js";
import type { TracklessPermission, TracklessSource } from "../src/Trackless.js";
import { resetDetailWarningsForTesting } from "../src/detail.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const MONOREPO_PACKAGES = join(HERE, "../..");
const REFERENCE = join(MONOREPO_PACKAGES, "shared-config/src/detailFormats.ts");
const SWIFT_TESTS = join(
  MONOREPO_PACKAGES,
  "sdk-swift/Tests/TracklessTelemetryTests/TracklessDetailTests.swift",
);
const KOTLIN_TESTS = join(
  MONOREPO_PACKAGES,
  "sdk-android/src/test/kotlin/com/tracklesstelemetry/sdk/TracklessDetailTest.kt",
);

/** Value, edges, then the value written, or null when the helper refuses. */
const RANGE_TABLE: readonly [value: number, edges: number[], expected: string | null][] = [
  [-1, [0, 1, 2, 6, 11], "range.under0"],
  [0, [0, 1, 2, 6, 11], "range.0"],
  [1, [0, 1, 2, 6, 11], "range.1"],
  [2, [0, 1, 2, 6, 11], "range.2to5"],
  [5, [0, 1, 2, 6, 11], "range.2to5"],
  [6, [0, 1, 2, 6, 11], "range.6to10"],
  [10, [0, 1, 2, 6, 11], "range.6to10"],
  [11, [0, 1, 2, 6, 11], "range.11plus"],
  [1000000000000, [0, 1, 2, 6, 11], "range.11plus"],
  [9, [10, 100, 1000], "range.under10"],
  [-5, [10, 100, 1000], "range.under10"],
  [10, [10, 100, 1000], "range.10to99"],
  [999, [10, 100, 1000], "range.100to999"],
  [1000, [10, 100, 1000], "range.1000plus"],
  [4, [5], "range.under5"],
  [5, [5], "range.5plus"],
  [5, [999999999], "range.under999999999"],
  [999999999, [999999999], "range.999999999plus"],
  [999999999, [0, 999999999], "range.999999999plus"],
  [5, [0, 999999999], "range.0to999999998"],
  [100000000, [100000000, 500000001], "range.100000000to500000000"],
  [500000001, [100000000, 500000001], "range.500000001plus"],
  [99999999, [99999999, 100000000], "range.99999999"],
  [100000000, [99999999, 100000000], "range.100000000plus"],
  [3, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], "range.3"],
  [15, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], "range.15plus"],
  // Invalid edges: none, 17, out of order, repeated, negative, a billion, and an
  // edge above 99,999,999 followed by the next integer (a nine-digit one-number bucket).
  [5, [], null],
  [5, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], null],
  [5, [0, 5, 3], null],
  [5, [0, 5, 5], null],
  [5, [-1, 5], null],
  [5, [0, 1000000000], null],
  [100000000, [100000000, 100000001], null],
];

/** HTTP status, then the value written, or null outside 100–599. */
const HTTP_TABLE: readonly [code: number, expected: string | null][] = [
  [100, "http.100"],
  [200, "http.200"],
  [404, "http.404"],
  [599, "http.599"],
  [99, null],
  [600, null],
  [0, null],
  [-404, null],
];

/** Local hour, then `hourOfDay` and `partOfDay` for it. */
const HOUR_TABLE: readonly [hour: number, hourValue: string, partValue: string][] = [
  [0, "hour.00", "part.night"],
  [5, "hour.05", "part.night"],
  [6, "hour.06", "part.morning"],
  [11, "hour.11", "part.morning"],
  [12, "hour.12", "part.afternoon"],
  [17, "hour.17", "part.afternoon"],
  [18, "hour.18", "part.evening"],
  [23, "hour.23", "part.evening"],
];

/** Permission input, then the value written: the five states and the Permissions API's three. */
const PERMISSION_TABLE: readonly [state: string, expected: string][] = [
  ["granted", "perm.granted"],
  ["limited", "perm.limited"],
  ["provisional", "perm.provisional"],
  ["denied", "perm.denied"],
  ["undetermined", "perm.undetermined"],
  ["prompt", "perm.undetermined"],
];

/** Every source, then the value written. */
const SOURCE_TABLE: readonly [source: string, expected: string][] = [
  ["widget", "source.widget"],
  ["notification", "source.notification"],
  ["deep_link", "source.deep_link"],
  ["shortcut", "source.shortcut"],
  ["spotlight", "source.spotlight"],
  ["app_clip", "source.app_clip"],
  ["other", "source.other"],
];

/** The SDK's own normalization, the one every detail passes through. */
const normalize = (value: string): string | null =>
  (
    Trackless as unknown as { normalizeField(value: string, maxLength: number): string | null }
  ).normalizeField(value, 100);

/** Every value the helpers can write, plus the §8.4.2 boundary rows. */
function everyOutput(): string[] {
  const values = new Set<string>();
  for (let h = 0; h < 24; h++) {
    const date = new Date(2026, 0, 15, h, 30);
    values.add(TracklessDetail.hourOfDay(date)!).add(TracklessDetail.partOfDay(date)!);
  }
  for (const o of ["succeeded", "failed", "cancelled"] as const) {
    values.add(TracklessDetail.outcome(o)!);
  }
  values.add(TracklessDetail.flag(true)).add(TracklessDetail.flag(false));
  for (const [state] of PERMISSION_TABLE) {
    values.add(TracklessDetail.permission(state as TracklessPermission)!);
  }
  for (const [source] of SOURCE_TABLE)
    values.add(TracklessDetail.source(source as TracklessSource)!);
  for (let c = 100; c <= 599; c++) values.add(TracklessDetail.httpStatus(c)!);
  for (const [value, edges, expected] of RANGE_TABLE) {
    if (expected !== null) values.add(TracklessDetail.range(value, edges)!);
  }
  for (const boundary of [
    "range.under999999999",
    "range.100000000to500000000",
    "range.999999999plus",
    "urlerror.-99999999",
  ]) {
    values.add(boundary);
  }
  return [...values];
}

let warnSpy: ReturnType<typeof vi.spyOn>;
const ORIGINAL_TZ = process.env.TZ;

beforeEach(() => {
  resetDetailWarningsForTesting();
  warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(async () => {
  await Trackless.destroy();
  process.env.TZ = ORIGINAL_TZ;
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("TracklessDetail.range", () => {
  it.each(RANGE_TABLE)("%s in %j → %s", (value, edges, expected) => {
    expect(TracklessDetail.range(value, edges)).toBe(expected);
  });

  it("refuses a value that is not a safe integer", () => {
    expect(TracklessDetail.range(2.5, [0, 10])).toBeNull();
    expect(TracklessDetail.range(Number.NaN, [0, 10])).toBeNull();
    expect(TracklessDetail.range(2 ** 53, [0, 10])).toBeNull();
  });

  it("refuses edges that are not integers or not an array", () => {
    expect(TracklessDetail.range(1, [0, 1.5])).toBeNull();
    expect(TracklessDetail.range(1, null as unknown as number[])).toBeNull();
    expect(TracklessDetail.range(1, [0, "5"] as unknown as number[])).toBeNull();
  });
});

describe("TracklessDetail.httpStatus", () => {
  it.each(HTTP_TABLE)("%s → %s", (code, expected) => {
    expect(TracklessDetail.httpStatus(code)).toBe(expected);
  });

  it("refuses a non-integer", () => {
    expect(TracklessDetail.httpStatus(404.5)).toBeNull();
  });
});

describe("TracklessDetail.outcome and flag", () => {
  it("writes each outcome", () => {
    expect(TracklessDetail.outcome("succeeded")).toBe("outcome.succeeded");
    expect(TracklessDetail.outcome("failed")).toBe("outcome.failed");
    expect(TracklessDetail.outcome("cancelled")).toBe("outcome.cancelled");
  });

  it("refuses any other outcome from an untyped caller", () => {
    expect(TracklessDetail.outcome("ok" as never)).toBeNull();
  });

  it("writes each flag", () => {
    expect(TracklessDetail.flag(true)).toBe("flag.on");
    expect(TracklessDetail.flag(false)).toBe("flag.off");
  });
});

describe("TracklessDetail.permission", () => {
  it.each(PERMISSION_TABLE)("%s → %s", (state, expected) => {
    expect(TracklessDetail.permission(state as TracklessPermission)).toBe(expected);
  });

  it("takes a Permissions API PermissionState as it comes", () => {
    const states: PermissionState[] = ["granted", "denied", "prompt"];
    expect(states.map((state) => TracklessDetail.permission(state))).toEqual([
      "perm.granted",
      "perm.denied",
      "perm.undetermined",
    ]);
  });

  it("refuses any other value from an untyped caller", () => {
    for (const bad of ["allowed", "Granted", "perm.granted", "", null, undefined, 1]) {
      expect(TracklessDetail.permission(bad as never)).toBeNull();
    }
  });
});

describe("TracklessDetail.source", () => {
  it.each(SOURCE_TABLE)("%s → %s", (source, expected) => {
    expect(TracklessDetail.source(source as TracklessSource)).toBe(expected);
  });

  it("refuses any other value from an untyped caller", () => {
    for (const bad of ["icon", "deeplink", "deep-link", "https://example.com/x", "", null, 7]) {
      expect(TracklessDetail.source(bad as never)).toBeNull();
    }
  });
});

describe("TracklessDetail.hourOfDay and partOfDay", () => {
  it.each(HOUR_TABLE)("local hour %s → %s, %s", (hour, hourValue, partValue) => {
    const date = new Date(2026, 5, 1, hour, 0);
    expect(TracklessDetail.hourOfDay(date)).toBe(hourValue);
    expect(TracklessDetail.partOfDay(date)).toBe(partValue);
  });

  it("reads 23:59 as hour 23 and midnight as hour 00", () => {
    expect(TracklessDetail.hourOfDay(new Date(2026, 11, 31, 23, 59, 59))).toBe("hour.23");
    expect(TracklessDetail.hourOfDay(new Date(2027, 0, 1, 0, 0, 0))).toBe("hour.00");
    expect(TracklessDetail.partOfDay(new Date(2026, 11, 31, 23, 59, 59))).toBe("part.evening");
    expect(TracklessDetail.partOfDay(new Date(2027, 0, 1, 0, 0, 0))).toBe("part.night");
  });

  it("reads each part boundary on the minute either side", () => {
    const at = (h: number, m: number) => TracklessDetail.partOfDay(new Date(2026, 5, 1, h, m));
    expect([at(5, 59), at(6, 0)]).toEqual(["part.night", "part.morning"]);
    expect([at(11, 59), at(12, 0)]).toEqual(["part.morning", "part.afternoon"]);
    expect([at(17, 59), at(18, 0)]).toEqual(["part.afternoon", "part.evening"]);
  });

  it("defaults to now", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 3, 10, 7, 15));
    expect(TracklessDetail.hourOfDay()).toBe("hour.07");
    expect(TracklessDetail.partOfDay()).toBe("part.morning");
  });

  it("uses the device's local time zone, across a DST change", () => {
    process.env.TZ = "America/New_York";
    // Spring forward, 2026-03-08: 01:59 EST is followed by 03:00 EDT.
    expect(TracklessDetail.hourOfDay(new Date("2026-03-08T06:59:00Z"))).toBe("hour.01");
    expect(TracklessDetail.hourOfDay(new Date("2026-03-08T07:00:00Z"))).toBe("hour.03");
    // Fall back, 2026-11-01: 01:30 happens twice, in EDT and then in EST.
    expect(TracklessDetail.hourOfDay(new Date("2026-11-01T05:30:00Z"))).toBe("hour.01");
    expect(TracklessDetail.hourOfDay(new Date("2026-11-01T06:30:00Z"))).toBe("hour.01");
    expect(TracklessDetail.hourOfDay(new Date("2026-11-01T07:30:00Z"))).toBe("hour.02");

    process.env.TZ = "Asia/Tokyo";
    expect(TracklessDetail.hourOfDay(new Date("2026-03-08T07:00:00Z"))).toBe("hour.16");
    expect(TracklessDetail.partOfDay(new Date("2026-03-08T07:00:00Z"))).toBe("part.afternoon");
  });

  it("refuses an invalid Date", () => {
    expect(TracklessDetail.hourOfDay(new Date(Number.NaN))).toBeNull();
    expect(TracklessDetail.partOfDay(new Date("not a date"))).toBeNull();
    expect(TracklessDetail.hourOfDay("07:00" as unknown as Date)).toBeNull();
  });
});

describe("no locale reaches a value", () => {
  it.each(["ar", "fa", "th", "th-TH-u-ca-buddhist", "ar-SA-u-ca-islamic"])(
    "writes ASCII digits with the page language %s and no locale API",
    (language) => {
      vi.stubGlobal("navigator", { ...navigator, language, languages: [language] });
      const refuse = () => {
        throw new Error("a locale-aware API was used");
      };
      vi.spyOn(Intl, "DateTimeFormat").mockImplementation(refuse as never);
      vi.spyOn(Intl, "NumberFormat").mockImplementation(refuse as never);
      vi.spyOn(Number.prototype, "toLocaleString").mockImplementation(refuse);
      vi.spyOn(Date.prototype, "toLocaleString").mockImplementation(refuse);
      vi.spyOn(Date.prototype, "toLocaleTimeString").mockImplementation(refuse);

      const date = new Date(2026, 5, 1, 7, 0);
      expect(TracklessDetail.hourOfDay(date)).toBe("hour.07");
      expect(TracklessDetail.partOfDay(date)).toBe("part.morning");
      expect(TracklessDetail.range(10000, [0, 10000, 50000])).toBe("range.10000to49999");
      expect(TracklessDetail.httpStatus(404)).toBe("http.404");
      for (const value of everyOutput()) expect(value).toMatch(/^[\x21-\x7E]+$/);
    },
  );
});

describe("every output passes the SDK's normalization unchanged", () => {
  it.each(everyOutput())("%s", (value) => {
    expect(normalize(value)).toBe(value);
  });
});

describe("one-time warnings", () => {
  it("warns once per helper, never quoting the value, and still returns null", () => {
    expect(TracklessDetail.range(5, [])).toBeNull();
    expect(TracklessDetail.range(123456, [3, 2])).toBeNull();
    expect(TracklessDetail.httpStatus(987654)).toBeNull();
    expect(TracklessDetail.httpStatus(42)).toBeNull();
    expect(TracklessDetail.hourOfDay(new Date(Number.NaN))).toBeNull();

    expect(warnSpy).toHaveBeenCalledTimes(3);
    const messages = warnSpy.mock.calls.map((c: unknown[]) => String(c[0]));
    expect(messages[0]).toContain("TracklessDetail.range");
    expect(messages[1]).toContain("TracklessDetail.httpStatus");
    expect(messages[2]).toContain("TracklessDetail.hourOfDay");
    for (const message of messages) {
      expect(message).toMatch(/^\[Trackless\] /);
      expect(message).toContain("logged once");
      expect(message).not.toContain("123456");
      expect(message).not.toContain("987654");
    }
  });

  it("warns once each for permission and source, never quoting the value", () => {
    expect(TracklessDetail.permission("allowed-secret" as never)).toBeNull();
    expect(TracklessDetail.permission("other-secret" as never)).toBeNull();
    expect(TracklessDetail.source("https://example.com/secret" as never)).toBeNull();
    expect(TracklessDetail.source("icon" as never)).toBeNull();

    expect(warnSpy).toHaveBeenCalledTimes(2);
    const messages = warnSpy.mock.calls.map((c: unknown[]) => String(c[0]));
    expect(messages[0]).toContain("TracklessDetail.permission");
    expect(messages[1]).toContain("TracklessDetail.source");
    for (const message of messages) {
      expect(message).toContain("logged once");
      expect(message).not.toContain("secret");
    }
  });

  it("logs nothing for valid input", () => {
    TracklessDetail.range(5, [0, 10]);
    TracklessDetail.httpStatus(200);
    TracklessDetail.hourOfDay();
    TracklessDetail.permission("prompt");
    TracklessDetail.source("widget");
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("is silenced by suppressWarnings", () => {
    Trackless.configure({
      apiKey: "tl_0123456789abcdef0123456789abcdef",
      endpoint: "https://api.test.com",
      flushIntervalSeconds: 999_999,
      suppressWarnings: true,
    });
    expect(TracklessDetail.range(5, [])).toBeNull();
    expect(warnSpy).not.toHaveBeenCalled();
  });
});

describe("a refused value sends the event with no detail", () => {
  it("feature, view, info and error each go out without the field", async () => {
    vi.useFakeTimers();
    const fetchSpy = vi.fn().mockResolvedValue({
      status: 200,
      json: () => Promise.resolve({ accepted: 1, rejected: 0 }),
    });
    vi.stubGlobal("fetch", fetchSpy);
    Trackless.configure({
      apiKey: "tl_0123456789abcdef0123456789abcdef",
      endpoint: "https://api.test.com",
      flushIntervalSeconds: 999_999,
    });
    await Trackless.flush();
    fetchSpy.mockClear();

    Trackless.feature("cart_size", TracklessDetail.range(5, []));
    Trackless.view("results", TracklessDetail.range(5, []));
    Trackless.info("bucket", TracklessDetail.range(5, []));
    Trackless.error("api", TracklessDetail.httpStatus(42));
    Trackless.info("location_permission", TracklessDetail.permission("allowed" as never));
    Trackless.info("notifications_permission", TracklessDetail.permission("prompt"));
    Trackless.feature("brew_started", TracklessDetail.range(5, [0, 1, 2, 6, 11]));
    await Trackless.flush();

    const body = JSON.parse(fetchSpy.mock.calls[0][1].body);
    const find = (type: string, name: string) =>
      body.events.find((e: { type: string; name: string }) => e.type === type && e.name === name);
    expect(find("feature", "cart_size")).toBeDefined();
    expect(find("feature", "cart_size").detail).toBeUndefined();
    expect(find("view", "results").detail).toBeUndefined();
    expect(find("error", "bucket").code).toBeUndefined();
    expect(find("error", "bucket").severity).toBe("info");
    expect(find("error", "api").code).toBeUndefined();
    expect(find("error", "api").severity).toBe("error");
    expect(find("feature", "brew_started").detail).toBe("range.2to5");
    expect(find("error", "location_permission").code).toBeUndefined();
    expect(find("error", "notifications_permission").code).toBe("perm.undetermined");
  });
});

describe.skipIf(!existsSync(REFERENCE))("parity with the shared-config reference builders", () => {
  type Reference = {
    formatRange(value: number, edges: readonly number[]): string | null;
    formatHttpStatus(code: number): string | null;
    formatHour(hour: number): string | null;
    formatPart(hour: number): string | null;
    formatOutcome(outcome: string): string;
    formatFlag(isOn: boolean): string;
    formatPermission(state: string): string;
    formatSource(source: string): string;
    detailFormatOf(value: string): string | null;
    DETAIL_PERMISSIONS: readonly string[];
    DETAIL_SOURCES: readonly string[];
    RANGE_MAX_EDGES: number;
    RANGE_EDGE_LIMIT: number;
    RANGE_SINGLE_MAX: number;
  };
  const load = async () => (await import(/* @vite-ignore */ REFERENCE)) as Reference;

  it("range table", async () => {
    const ref = await load();
    for (const [value, edges, expected] of RANGE_TABLE) {
      expect(ref.formatRange(value, edges)).toBe(expected);
    }
  });

  it("HTTP table", async () => {
    const ref = await load();
    for (const [code, expected] of HTTP_TABLE) expect(ref.formatHttpStatus(code)).toBe(expected);
    for (let c = 0; c <= 700; c++) {
      expect(TracklessDetail.httpStatus(c)).toBe(ref.formatHttpStatus(c));
    }
  });

  it("every hour, outcome and flag", async () => {
    const ref = await load();
    for (let h = 0; h < 24; h++) {
      const date = new Date(2026, 5, 1, h, 0);
      expect(TracklessDetail.hourOfDay(date)).toBe(ref.formatHour(h));
      expect(TracklessDetail.partOfDay(date)).toBe(ref.formatPart(h));
    }
    for (const o of ["succeeded", "failed", "cancelled"] as const) {
      expect(TracklessDetail.outcome(o)).toBe(ref.formatOutcome(o));
    }
    expect(TracklessDetail.flag(true)).toBe(ref.formatFlag(true));
    expect(TracklessDetail.flag(false)).toBe(ref.formatFlag(false));
  });

  it("every permission and source, and the same lists", async () => {
    const ref = await load();
    expect(PERMISSION_TABLE.filter(([s]) => s !== "prompt").map(([s]) => s)).toEqual([
      ...ref.DETAIL_PERMISSIONS,
    ]);
    expect(SOURCE_TABLE.map(([s]) => s)).toEqual([...ref.DETAIL_SOURCES]);
    for (const state of ref.DETAIL_PERMISSIONS) {
      expect(TracklessDetail.permission(state as TracklessPermission)).toBe(
        ref.formatPermission(state),
      );
    }
    expect(TracklessDetail.permission("prompt")).toBe(ref.formatPermission("undetermined"));
    for (const source of ref.DETAIL_SOURCES) {
      expect(TracklessDetail.source(source as TracklessSource)).toBe(ref.formatSource(source));
    }
    for (const [state] of PERMISSION_TABLE) {
      expect(ref.detailFormatOf(TracklessDetail.permission(state as TracklessPermission)!)).toBe(
        "perm",
      );
    }
    for (const [source] of SOURCE_TABLE) {
      expect(ref.detailFormatOf(TracklessDetail.source(source as TracklessSource)!)).toBe("source");
    }
  });

  it("the same limits", async () => {
    const ref = await load();
    const mine = await import("../src/detail.js");
    expect(mine.RANGE_MAX_EDGES).toBe(ref.RANGE_MAX_EDGES);
    expect(mine.RANGE_EDGE_LIMIT).toBe(ref.RANGE_EDGE_LIMIT);
    expect(mine.RANGE_SINGLE_MAX).toBe(ref.RANGE_SINGLE_MAX);
  });

  it("random edge sets and values agree", async () => {
    const ref = await load();
    let seed = 20261215;
    const next = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed % n;
    };
    for (let i = 0; i < 5000; i++) {
      const count = next(18);
      const edges: number[] = [];
      let edge = next(3) === 0 ? -1 : next(1000);
      for (let k = 0; k < count; k++) {
        edges.push(edge);
        edge += next(4) === 0 ? next(2) : 1 + next(next(2) === 0 ? 1000 : 200_000_000);
      }
      const value = next(2) === 0 ? next(2_000_000_000) - 1000 : (edges[next(count + 1)] ?? 0);
      expect(TracklessDetail.range(value, edges)).toBe(ref.formatRange(value, edges));
    }
  });
});

describe("the Swift and Kotlin suites carry the same tables", () => {
  const list = (body: string) =>
    body.trim() === "" ? [] : body.split(",").map((n) => Number(n.trim()));
  const expected = (literal: string) =>
    literal === "nil" || literal === "null" ? null : literal.slice(1, -1);

  it.skipIf(!existsSync(SWIFT_TESTS))("Swift", () => {
    const source = readFileSync(SWIFT_TESTS, "utf-8");
    const range = [...source.matchAll(/^\s*\((-?\d+), \[([-\d, ]*)\], (nil|"[^"]*")\),$/gm)].map(
      (m) => [Number(m[1]), list(m[2]), expected(m[3])],
    );
    expect(range).toEqual(RANGE_TABLE);
    const http = [...source.matchAll(/^\s*\(http: (-?\d+), (nil|"[^"]*")\),$/gm)].map((m) => [
      Number(m[1]),
      expected(m[2]),
    ]);
    expect(http).toEqual(HTTP_TABLE);
    const hours = [...source.matchAll(/^\s*\(hour: (\d+), "([^"]*)", "([^"]*)"\),$/gm)].map((m) => [
      Number(m[1]),
      m[2],
      m[3],
    ]);
    expect(hours).toEqual(HOUR_TABLE);
  });

  it.skipIf(!existsSync(KOTLIN_TESTS))("Kotlin", () => {
    const source = readFileSync(KOTLIN_TESTS, "utf-8");
    const range = [
      ...source.matchAll(/^\s*RangeRow\((-?\d+), listOf\(([-\d, ]*)\), (null|"[^"]*")\),$/gm),
    ].map((m) => [Number(m[1]), list(m[2]), expected(m[3])]);
    expect(range).toEqual(RANGE_TABLE);
    const http = [...source.matchAll(/^\s*HttpRow\((-?\d+), (null|"[^"]*")\),$/gm)].map((m) => [
      Number(m[1]),
      expected(m[2]),
    ]);
    expect(http).toEqual(HTTP_TABLE);
    const hours = [...source.matchAll(/^\s*HourRow\((\d+), "([^"]*)", "([^"]*)"\),$/gm)].map(
      (m) => [Number(m[1]), m[2], m[3]],
    );
    expect(hours).toEqual(HOUR_TABLE);
  });
});
