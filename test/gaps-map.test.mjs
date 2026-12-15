// Closing tests for seeded-defect gaps B07, B31 and B32 (verification/defects/GAPS.md): the track vector away from the
// equator, the MFD RANGE knob's direction, and which map layers each declutter level keeps.
import { test } from "node:test";
import assert from "node:assert/strict";
import { symbolPoints, trackVectorEnd, RANGES } from "../dist/map.js";
import { MfdController } from "../dist/mfd-controller.js";
import { NXI_MFD } from "../dist/nxi/mfd-profile.js";

const close = (a, b, eps, msg) => assert.ok(Math.abs(a - b) < eps, `${msg}: ${a} vs ${b}`);
const rad = (d) => (d * Math.PI) / 180;

// Simple math: on a sphere a degree of longitude spans 60 * cos(lat) nm, a degree of latitude 60 nm.
test("track vector at 45 N and 33.4 S: the east-west part scales with cos(latitude), not 1 or cos(lat in radians)", () => {
  // 120 kt for 60 s is 2 nm.
  for (const lat of [45, -33.4, 60]) {
    const east = trackVectorEnd({ lat, lon: -112, track: 90, groundspeed: 120 }, 60);
    close(east.lat, lat, 1e-9, `due east keeps the latitude at ${lat}`);
    close(east.lon - -112, 2 / (60 * Math.cos(rad(lat))), 1e-9, `2 nm east at ${lat}`);
    const west = trackVectorEnd({ lat, lon: -112, track: 270, groundspeed: 120 }, 60);
    close(west.lon - -112, -2 / (60 * Math.cos(rad(lat))), 1e-9, `2 nm west at ${lat}`);
  }
  // A diagonal track at 45 N: 3 nm on 030 is 1.5 nm east and 2.598 nm north.
  const ne = trackVectorEnd({ lat: 45, lon: 10, track: 30, groundspeed: 180 }, 60);
  close(ne.lat - 45, (3 * Math.cos(rad(30))) / 60, 1e-9, "north part");
  close(ne.lon - 10, (3 * Math.sin(rad(30))) / (60 * Math.cos(rad(45))), 1e-9, "east part");
});

// Pilot's Guide (Nav III 190-00498-08 p.137 and p.142): "turn the Joystick counter-clockwise to zoom in (-, decreasing),
// or clockwise to zoom out (+, increasing)". README, Bezel controls: RANGE's + is clockwise (value 1).
test("MFD RANGE: clockwise steps the map range out and counterclockwise in, on the Classic and NXi MFD", () => {
  for (const profile of [undefined, NXI_MFD]) {
    const changes = [];
    const mfd = new MfdController({ onChange: (p) => changes.push(p) }, profile);
    try {
      const start = mfd.state.range;
      const i = RANGES.indexOf(start);
      assert.ok(i > 0 && i < RANGES.length - 1, "starts inside the range list");
      mfd.input({ control: "RANGE", value: 1 });
      assert.equal(mfd.state.range, RANGES[i + 1], "clockwise zooms out");
      assert.deepEqual(changes.at(-1), { range: RANGES[i + 1] });
      mfd.input({ control: "RANGE", value: -1 });
      mfd.input({ control: "RANGE", value: -1 });
      assert.equal(mfd.state.range, RANGES[i - 1], "counterclockwise zooms in");
      assert.deepEqual(changes.at(-1), { range: RANGES[i - 1] });
    } finally {
      mfd.destroy();
    }
  }
});

// FG1000 ConfigStore.nas layerRanges, which map.ts ports: "declutter - the maximum declutter level (0-3) that this layer
// is visible in": VOR_FG1000, NDB and FIX 1, APT 2, WPT 3. The Pilot's Guide (Nav III p.157, Table 5-3) agrees that
// NAVAIDs and intersections stay at DCLTR-1 and go at DCLTR-2; it removes airports at DCLTR-1 (see GAPS.md).
test("declutter: each layer stays through its own level and goes at the next; the flight plan always shows", () => {
  const at = (type, i) => ({ id: type + i, type, lat: 45.1 + i * 0.01, lon: -93.2 - i * 0.01 });
  const points = ["APT", "VOR", "NDB", "FIX", "WPT"].map(at);
  const leg = { id: "PLAN", type: "FIX", lat: 45.2, lon: -93.3 };
  // 10 nm: inside every layer's range (NDB and FIX show to 15 nm), so only the declutter level decides.
  const s = { lat: 45, lon: -93, heading: 0, range: 10, orientation: "NORTH UP", airspaces: [], points: [...points, leg], route: ["PLAN"], activeLeg: 0 };
  const kept = (level) => symbolPoints(s, level).map((p) => p.id).sort();
  assert.deepEqual(kept(0), ["APT0", "FIX3", "NDB2", "PLAN", "VOR1", "WPT4"]);
  assert.deepEqual(kept(1), ["APT0", "FIX3", "NDB2", "PLAN", "VOR1", "WPT4"], "DCLTR-1 keeps NAVAIDs and intersections");
  assert.deepEqual(kept(2), ["APT0", "PLAN", "WPT4"], "DCLTR-2 removes VOR, NDB and FIX");
  assert.deepEqual(kept(3), ["PLAN", "WPT4"], "DCLTR-3 removes airports");
});
