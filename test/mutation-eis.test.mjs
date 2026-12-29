// Mutation survivors in src/eis.ts's drawEis. Source: FG1000 Nasal/EIS/EIS.nas, which eis.ts ports: each pointer is
// PFD.PointerElement(name, min, max, travel 135 px) and the RPM needle PFD.RotatingElement over 260 degrees for 0 to 3000
// RPM. Values outside a gauge's range stop at its ends.
import { test } from "node:test";
import assert from "node:assert/strict";
import { drawEis } from "../dist/eis.js";

const capture = (e) => {
  const text = {}, tf = {};
  drawEis({ text: (id, v) => (text[id] = v), tf: (id, o) => (tf[id] = o), el: () => ({ style: {} }) }, e);
  return { text, tf };
};
const E = { rpm: 2400, volts: 28.04, engineHours: 1234.56, fuelFlow: 10, oilPressure: 57.5, oilTemp: 122.5, egt: 0.5, vacuum: 5, fuelLeft: 15, fuelRight: 7.5 };

test("EIS pointers travel 135 px over each gauge's range (FG1000 EIS.nas)", () => {
  const { tf } = capture(E);
  assert.equal(tf.FuelFlowPointer.tx, 67.5, "10 of 0-20 gph");
  assert.equal(tf.OilPressurePointer.tx, 67.5, "57.5 of 0-115 psi");
  assert.equal(tf.OilTempPointer.tx, 67.5, "122.5 of 0-245 F");
  assert.equal(tf.EGTPointer.tx, 67.5);
  assert.equal(tf.EGTCylinder.tx, 67.5);
  assert.equal(tf.VacPointer.tx, 67.5, "5 of 3-7 inHg");
  assert.equal(tf.LeftFuelPointer.tx, 67.5, "15 of 0-30 gal");
  assert.equal(tf.RightFuelPointer.tx, 33.75);
  assert.equal(tf.RPMPointer.rot, 208, "2400 of 3000 RPM over 260 degrees");
});

test("EIS pointers stop at the gauge ends (FG1000 EIS.nas PointerElement clamps)", () => {
  const lo = capture({ ...E, fuelFlow: -3, oilPressure: -1, vacuum: 1, fuelLeft: -2, rpm: -100 }).tf;
  assert.equal(lo.FuelFlowPointer.tx, 0);
  assert.equal(lo.OilPressurePointer.tx, 0);
  assert.equal(lo.VacPointer.tx, 0, "vacuum below 3");
  assert.equal(lo.LeftFuelPointer.tx, 0);
  assert.equal(lo.RPMPointer.rot, 0);
  const hi = capture({ ...E, fuelFlow: 30, oilTemp: 300, vacuum: 9, fuelRight: 40, egt: 2, rpm: 3500 }).tf;
  assert.equal(hi.FuelFlowPointer.tx, 135);
  assert.equal(hi.OilTempPointer.tx, 135);
  assert.equal(hi.VacPointer.tx, 135);
  assert.equal(hi.RightFuelPointer.tx, 135);
  assert.equal(hi.EGTPointer.tx, 135);
  assert.equal(hi.RPMPointer.rot, 260);
});

test("EIS readouts: whole RPM, volts and engine hours to a tenth, the main bus on both (FG1000 EIS.nas updateData)", () => {
  const { text } = capture(E);
  assert.equal(text.RPMDisplay, "2400");
  assert.equal(capture({ ...E, rpm: 2399.6 }).text.RPMDisplay, "2400");
  assert.equal(text.MBusVolts, "28.0");
  assert.equal(text.EBusVolts, "28.0");
  assert.equal(text.EngineHours, "1234.6");
});
