// Mutation survivors in src/scheduler.ts. Source: the Pilot's Guide's AUX - UTILITY scheduler (as scheduler.ts cites
// it): ten messages, each a text, a type (One-time, Periodic, Event) and a time; the large FMS knob moves the cursor,
// the small knob changes the field; a message comes due when its time is reached.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Scheduler } from "../dist/scheduler.js";

test("the large knob steps text, type, time, then the next message, and stops at the first and last fields (Pilot's Guide scheduler)", () => {
  const s = new Scheduler();
  s.outer(-1);
  assert.deepEqual([s.i, s.f], [0, "text"], "stops at the first");
  s.outer(1);
  assert.deepEqual([s.i, s.f], [0, "type"]);
  s.outer(5); // one field per detent, whatever the size of the turn
  assert.deepEqual([s.i, s.f], [0, "time"]);
  s.outer(1);
  assert.deepEqual([s.i, s.f], [1, "text"]);
  for (let k = 0; k < 40; k++) s.outer(1);
  assert.deepEqual([s.i, s.f], [9, "time"], "stops at the last");
  s.outer(-1);
  assert.deepEqual([s.i, s.f], [9, "type"]);
});

test("the small knob steps the type, clamped to One-time and Event (Pilot's Guide scheduler)", () => {
  const s = new Scheduler();
  s.cursor(0, "type");
  s.inner(-1, 0);
  assert.equal(s.items[0].type, "One-time");
  s.inner(1, 0);
  assert.equal(s.items[0].type, "Periodic");
  s.inner(1, 0);
  assert.equal(s.items[0].type, "Event");
  s.inner(1, 0);
  assert.equal(s.items[0].type, "Event");
});

test("the timer steps a minute a detent, never below zero, and arms the message (Pilot's Guide scheduler)", () => {
  const s = new Scheduler();
  s.cursor(0, "time");
  s.inner(-1, 1000);
  assert.equal(s.items[0].timer, 0);
  assert.equal(s.items[0].due, null, "a zero timer is not set");
  s.inner(2, 1000);
  assert.equal(s.items[0].timer, 120);
  assert.equal(s.items[0].due, 121000);
});

test("an event's time starts at the next ten minutes and steps ten minutes (scheduler.ts STEP)", () => {
  const s = new Scheduler();
  s.cursor(0, "type");
  s.inner(2, 0);
  s.cursor(0, "time");
  const now = 25 * 60000 + 1;
  s.inner(1, now);
  assert.equal(s.items[0].at, 40 * 60000, "next 10 min step (30) plus one");
  assert.equal(s.items[0].due, 40 * 60000);
  s.inner(-2, now);
  assert.equal(s.items[0].at, 20 * 60000);
});

test("typing: the small knob cycles space, A to Z, 0 to 9; the large knob moves along 20 characters; ENT keeps it trimmed and moves on (Pilot's Guide scheduler)", () => {
  const s = new Scheduler();
  s.inner(1, 0);
  assert.equal(s.editing[0], "A");
  s.inner(-2, 0);
  assert.equal(s.editing[0], "9", "wraps back past space");
  s.outer(-1);
  assert.equal(s.pos, 0);
  for (let k = 0; k < 30; k++) s.outer(1);
  assert.equal(s.pos, 19, "20 characters");
  s.inner(1, 0);
  s.ent();
  assert.equal(s.items[0].text, "9" + " ".repeat(18) + "A");
  assert.equal(s.editing, null);
  assert.deepEqual([s.i, s.f], [0, "type"]);
});

test("ENT on a field moves on; ENT on a cleared text clears the message (Pilot's Guide scheduler)", () => {
  const s = new Scheduler();
  s.cursor(0, "type");
  s.ent();
  assert.deepEqual([s.i, s.f], [0, "time"]);
  const t = new Scheduler();
  t.items[0].text = "FUEL";
  t.items[0].timer = 60;
  t.items[0].due = 60000;
  t.clr();
  assert.equal(t.items[0].text, "");
  t.ent();
  assert.deepEqual(t.items[0], { text: "", type: "One-time", timer: 0, at: null, due: null });
  assert.deepEqual([t.i, t.f], [0, "text"]);
});
