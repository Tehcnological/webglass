// Mutation survivors in src/nxi/kit.ts's shared drawing helpers. Sources: the G1000 NXi Pilot's Guide (190-03296-00)
// for headings (three digits, north as 360) and the traffic symbols (relative altitude above the symbol for traffic
// above, below it for traffic below; the arrow for a climb or descent), and plain geometry for pol() (degrees clockwise
// from up, SVG y down).
import { test } from "node:test";
import assert from "node:assert/strict";
import { deg3, pol, ray, failX, trafficSym, YELLOW, RED } from "../dist/nxi/kit.js";

test("headings read three digits with a degree sign, north as 360 (NXi Pilot's Guide, heading and course readouts)", () => {
  assert.equal(deg3(0), "360°");
  assert.equal(deg3(360), "360°");
  assert.equal(deg3(5), "005°");
  assert.equal(deg3(45), "045°");
  assert.equal(deg3(359.6), "360°", "rounds to the degree");
  assert.equal(deg3(359.4), "359°");
  assert.equal(deg3(-10), "350°", "wraps below zero");
  assert.equal(deg3(725), "005°", "wraps past 360");
});

test("pol: a point r out at a bearing clockwise from up (geometry, SVG y down)", () => {
  assert.equal(pol(100, 100, 10, 0), "100 90");
  assert.equal(pol(100, 100, 10, 90), "110 100");
  assert.equal(pol(100, 100, 10, 180), "100 110");
  assert.equal(pol(100, 100, 10, 270), "90 100");
  assert.equal(pol(0, 0, 2, 30), "1 -1.73");
  assert.equal(ray(0, 0, 1, 2, 90), "M1 0L2 0");
});

test("failure flag: a red X corner to corner over the field, amber when asked (NXi Pilot's Guide, sensor failure flags)", () => {
  const m = failX(10, 20, 30, 40);
  assert.match(m, new RegExp(`<rect x="10" y="20" width="30" height="40" fill="${RED}"`));
  assert.match(m, /d="M10 20L40 60M10 60L40 20"/);
  assert.match(failX(0, 0, 1, 1, false), new RegExp(`fill="${YELLOW}"`));
});

test("traffic: relative altitude above the symbol for traffic above, below it for traffic below; the arrow up for a climb (NXi Pilot's Guide, traffic symbols)", () => {
  const above = trafficSym(100, 100, { rel: "+05" });
  assert.match(above, /<text x="100" y="87"[^>]*>\+05</);
  const below = trafficSym(100, 100, { rel: "-05" });
  assert.match(below, /<text x="100" y="126"[^>]*>-05</);
  assert.match(trafficSym(100, 100, { trend: 1 }), /M115 93V107M111 97L115 92L119 97/, "climbing: arrowhead at the top");
  assert.match(trafficSym(100, 100, { trend: -1 }), /M115 93V107M111 103L115 108L119 103/, "descending: arrowhead at the bottom");
  assert.doesNotMatch(trafficSym(100, 100, {}), /<text|M115/, "no altitude, no trend: the symbol alone");
  assert.match(trafficSym(100, 100, { kind: "ta" }), new RegExp(`<circle cx="100" cy="100" r="8" fill="${YELLOW}"`), "traffic advisory: yellow disc");
  const prox = trafficSym(100, 100, { kind: "prox" });
  assert.match(prox, /<path d="M100 89\.5L110\.5 100L100 110\.5L89\.5 100Z" fill="#ffffff"/, "proximate: white diamond");
  assert.doesNotMatch(prox, /fill="#000000"/, "solid");
  assert.match(trafficSym(100, 100, { kind: "other" }), /fill="#000000"/, "other: hollow");
  assert.match(trafficSym(100, 100, { kind: "prox", rel: "+05" }), /style="fill:#ffffff;/, "white text for non-TA");
});
