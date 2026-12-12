import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TIMER_EXPIRED, alertLines, alertsKey, seenAlerts } from "../dist/alerts.js";

test("an alert can span several lines without losing a word or a long identifier", () => {
  assert.deepEqual(alertLines(["SCHEDULER 1 - OIL CHANGE", "ABCDEFGHIJK", "OIL"], s => s.length <= 10),
    ["SCHEDULER", "1 - OIL", "CHANGE", "ABCDEFGHIJ", "K", "OIL"]);
  assert.deepEqual(alertLines([], () => true), []);
});

test("unread messages turn the key into ADVISORY", () => {
  assert.deepEqual(alertsKey([], []), { label: "ALERTS", unread: false });
  assert.deepEqual(alertsKey(["A", "B"], []), { label: "ADVISORY", unread: true });
  assert.deepEqual(alertsKey(["A", "B"], ["A", "B"]), { label: "ALERTS", unread: false });
  assert.deepEqual(alertsKey(["A", "B", "C"], ["A", "B"]), { label: "ADVISORY", unread: true }); // a new one after reading
  assert.deepEqual(alertsKey(["A"], ["A", "B", "C"]), { label: "ALERTS", unread: false }); // messages removed
});

test("a message replaced by another in one update is unread", () => {
  assert.deepEqual(alertsKey(["B"], ["A"]), { label: "ADVISORY", unread: true });
});

test("the window reads every message; a removed message is forgotten, so it is unread if posted again", () => {
  assert.deepEqual(seenAlerts(["A", "B"], [], true), ["A", "B"]);
  assert.deepEqual(seenAlerts(["B"], ["A", "B"], false), ["B"]);
  const seen = seenAlerts([], seenAlerts(["A"], [], true), false);
  assert.deepEqual(alertsKey(["A"], seen), { label: "ADVISORY", unread: true });
});

test("the countdown timer reaching zero posts TIMER EXPIRD, which lights ADVISORY", () => {
  const src = ["pfd-controller.ts", "profiles/classic.ts"].map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8")).join("\n");
  assert.equal(TIMER_EXPIRED, "TIMER EXPIRD - Timer has expired.");
  assert.deepEqual(alertsKey(["A", TIMER_EXPIRED], ["A"]), { label: "ADVISORY", unread: true });
  assert.match(src, /redraw = u\.timerExpired = true/);
  assert.match(src, /up: t\.up \|\| t\.base === 0/, "a countdown started from zero counts up without TIMER EXPIRD");
  assert.match(src, /alertsKey\(c\.alertList\(\), u\.alertsSeen\)/);
});

test("a text posted again shows twice and is unread; one copy removed is forgotten", () => {
  assert.deepEqual(alertsKey(["A", "A"], ["A"]), { label: "ADVISORY", unread: true });
  assert.deepEqual(alertsKey(["A", "A"], ["A", "A"]), { label: "ALERTS", unread: false });
  assert.deepEqual(seenAlerts(["A"], ["A", "A"], false), ["A"]);
  assert.deepEqual(seenAlerts(["A", "B"], ["A", "B"], false), ["A", "B"]);
});
