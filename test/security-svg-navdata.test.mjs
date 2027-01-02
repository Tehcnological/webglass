// Security regression tests for SVG text/attribute escaping across NXi renderers and pages,
// navdata prototype-key filtering, and static dev server path containment.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { join } from "node:path";
import { tmpdir } from "node:os";

function rawGet(baseUrl, rawPath) {
  const u = new URL(baseUrl);
  return new Promise((resolve, reject) => {
    const req = httpRequest({ hostname: u.hostname, port: u.port, path: rawPath, method: "GET" }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (c) => { body += c; });
      res.on("end", () => resolve({ status: res.statusCode, body }));
    });
    req.on("error", reject);
    req.end();
  });
}

function fakeLayer() {
  const L = {
    children: [],
    get childElementCount() { return this.children.length; },
    set innerHTML(v) {
      L.children = (v.match(/<g><\/g>/g) ?? []).map(() => ({
        markup: "",
        set innerHTML(m) { this.markup = m; },
        querySelectorAll: () => [],
      }));
    },
    querySelectorAll: () => [],
  };
  return L;
}

function fakeEl() {
  return {
    children: [],
    style: { setProperty() {} },
    classList: { add() {} },
    attrs: {},
    innerHTML: "",
    appendChild(c) { this.children.push(c); return c; },
    setAttribute(k, v) { this.attrs[k] = v; },
    querySelector() { return fakeEl(); },
    querySelectorAll: () => [],
    insertAdjacentHTML() {},
    lastElementChild: fakeLayer(),
  };
}

globalThis.document = { createElementNS: () => fakeEl() };

const kit = await import("../dist/nxi/kit.js");
const { drawPfd } = await import("../dist/nxi/pfd-draw.js");
const { NxiPfd } = await import("../dist/nxi/pfd.js");
const { dial, bar, dataBar, drawMfd, GAUGES_172S } = await import("../dist/nxi/mfd-draw.js");
const { runwaysBox } = await import("../dist/nxi/mfd-pages/page.js");
const { importOpenFlightNavProcedures } = await import("../dist/navdata.js");
const { serve } = await import("../scripts/serve.mjs");

const XSS_TAG = "<image href=x onerror=alert(1)>";
const XSS_ATTR_DQ = '" onload="alert(1)';
const XSS_ATTR_SQ = "' onmouseover='alert(1)";
const XSS_MIXED = `<image href="x" onerror='alert(1)'> & "test"`;

const BASE_PFD = {
  pitch: 0, roll: 0, slip: 0, fd: null, ias: 100, iasTrend: 0, refIas: null, tas: 105, vspeeds: [],
  bands: [], alt: 3500, selAlt: 4000, baro: "29.92", baroUnit: "IN", mins: null,
  vs: 0, selVs: null, hdg: 0, selHdg: 0, trk: 0, turn: 0,
  cdi: { src: "GPS", mode: "ENR", crs: 0, dev: 0, toFrom: "TO" },
  brg1: null, brg2: null,
  nav: { stby: ["114.80", "116.60"], act: ["113.30", "110.60"] },
  com: { act: ["120.700", "121.500"], stby: ["118.400", "126.025"] },
  status: { from: null, to: null, dis: "12.4", brg: "126°", lat: "HDG", latArm: "", ap: "", vert: "PIT", vertArm: "" },
  oat: 15, xpdr: { code: "1200", mode: "ALT", fill: "#00ff00" }, tmr: "0:00:00", lcl: "14:32:07",
  softkeys: kit.keyRow("Map/HSI", "PFD Opt"), popups: [],
};

test("kit.ts t(), boxTitle(), valUnit(), mapLabel(), mapBox(), trafficSym(), blanks() escape XML/HTML by default", () => {
  const outT = kit.t(10, 20, XSS_MIXED, 16);
  assert.doesNotMatch(outT, /<image\b/i);
  assert.match(outT, /&#60;image/);
  assert.match(outT, /&#34;/);
  assert.match(outT, /&#39;/);
  assert.match(outT, /&#38;/);

  const outBoxTitle = kit.boxTitle(10, 20, XSS_MIXED);
  assert.doesNotMatch(outBoxTitle, /<image\b/i);
  assert.match(outBoxTitle, /&#60;image/);
  assert.match(outBoxTitle, /&#39;/);

  const outVal = kit.valUnit(10, 20, XSS_TAG, 16, XSS_ATTR_SQ, 12);
  assert.doesNotMatch(outVal, /<image\b/i);
  assert.match(outVal, /&#60;image/);
  assert.match(outVal, /&#39;/);

  const outLabel = kit.mapLabel(10, 20, XSS_TAG);
  assert.doesNotMatch(outLabel, /<image\b/i);
  assert.match(outLabel, /&#60;image/);

  const outMapBox = kit.mapBox(10, 20, XSS_TAG, XSS_ATTR_SQ);
  assert.doesNotMatch(outMapBox, /<image\b/i);
  assert.match(outMapBox, /&#60;image/);

  const outTraffic = kit.trafficSym(10, 20, { kind: "ta", rel: XSS_TAG });
  assert.doesNotMatch(outTraffic, /<image\b/i);
  assert.match(outTraffic, /&#60;image/);

  // blanks() escapes untrusted payload while preserving trusted <tspan letter-spacing="3"> for underscores
  const outBlanks = kit.t(10, 20, kit.blanks(`___${XSS_TAG}`), 16);
  assert.doesNotMatch(outBlanks, /<image\b/i);
  assert.match(outBlanks, /<tspan letter-spacing="3">___<\/tspan>/);
  assert.match(outBlanks, /&#60;image/);

  // Attribute injection via fill / cls / anchor / softkey pill is rejected/sanitized
  const outAttrs = kit.t(10, 20, "SAFE", 16, `red" onload="alert(1)`, `start" onload="alert(1)`, `dg" onload="alert(1)`);
  assert.doesNotMatch(outAttrs, /onload=/i);

  const outKeys = kit.softkeyBar([{ label: XSS_TAG, pill: `on)" onload="alert(1)`, state: "constructor" }]);
  assert.doesNotMatch(outKeys, /<image\b/i);
  assert.doesNotMatch(outKeys, /onload=/i);
  assert.doesNotMatch(outKeys, /function Object/i);
});

test("pfd-draw.ts strictly allowlists s.marker and escapes gpsMode/xpdr/brg/attMsg", () => {
  // Malicious marker breaks out of class="nxi-mk...b" pre-fix
  const badMarker = drawPfd({ ...BASE_PFD, marker: `O" onload="alert(1)` });
  assert.doesNotMatch(badMarker, /onload=/i);
  assert.doesNotMatch(badMarker, /data-nxi="marker"/);

  const protoMarker = drawPfd({ ...BASE_PFD, marker: "constructor" });
  assert.doesNotMatch(protoMarker, /data-nxi="marker"/);

  // Valid markers still work
  assert.match(drawPfd({ ...BASE_PFD, marker: "O" }), /data-nxi="marker".*class="nxi-mkOb"/);
  assert.match(drawPfd({ ...BASE_PFD, marker: "M" }), /data-nxi="marker".*class="nxi-mkMb"/);
  assert.match(drawPfd({ ...BASE_PFD, marker: "I" }), /data-nxi="marker".*class="nxi-mkIb"/);

  // Unescaped gpsMode / xpdr / bearing / attMsg sinks in drawPfd
  const injected = drawPfd({
    ...BASE_PFD,
    cdi: { ...BASE_PFD.cdi, mode: XSS_TAG },
    xpdr: { code: XSS_TAG, mode: XSS_ATTR_DQ, fill: `green" onload="alert(1)` },
    brg1: { src: XSS_TAG, ident: XSS_ATTR_SQ, brg: 90, dis: "10.0" },
    att: "align",
    attMsg: XSS_TAG,
  });
  assert.doesNotMatch(injected, /<image\b/i);
  assert.doesNotMatch(injected, /<[^>]*\bonload\s*=/i);
  assert.doesNotMatch(injected, /"\s*onload="/i);
  assert.match(injected, /&#60;image/);
  assert.match(injected, /&#34; onload=&#34;/);
});

test("NxiPfd escapes TOOL popup title, gpsMode, and marker end-to-end", () => {
  const pfd = new NxiPfd(fakeEl(), { startup: 0 });
  try {
    pfd.set({
      time: 43200,
      cdiSource: "GPS",
      gpsMode: XSS_TAG,
      marker: `O" onload="alert(1)`,
      points: [{ id: XSS_TAG, type: "WPT", lat: 33.4, lon: -112 }],
      route: [XSS_TAG],
      activeLeg: 0,
    });
    // Render TOOL popup directly via NxiPfd's windowPopup with a malicious title row
    const popup = pfd.windowPopup({
      kind: "TOOL",
      rows: [
        { title: true, label: XSS_TAG },
        { label: "Item", value: XSS_ATTR_SQ, cur: true },
      ],
    });
    const full = drawPfd({ ...pfd.view(), popups: [popup] });
    assert.doesNotMatch(full, /<image\b/i);
    assert.doesNotMatch(full, /onload=/i);
    assert.match(full, /&#60;image/);
  } finally {
    pfd.destroy();
  }
});

test("mfd-draw.ts halo(), dial(), bar(), and dataBar() escape gauge titles, units, and data fields", () => {
  const evilGauge = { ...GAUGES_172S.egt, title: XSS_TAG, unit: XSS_ATTR_SQ };
  const d = dial(0, 0, evilGauge, 1400);
  assert.doesNotMatch(d, /<image\b/i);
  assert.match(d, /&#60;image/);
  assert.match(d, /&#39;/);

  const b = bar(0, 0, evilGauge, 1400);
  assert.doesNotMatch(b, /<image\b/i);
  assert.match(b, /&#60;image/);

  const db = dataBar([[XSS_TAG, XSS_ATTR_DQ, XSS_ATTR_SQ]], XSS_TAG);
  assert.doesNotMatch(db, /<image\b/i);
  assert.doesNotMatch(db, /<[^>]*\bonload\s*=/i);
  assert.doesNotMatch(db, /"\s*onload="/i);
  assert.match(db, /&#60;image/);
  assert.match(db, /&#34; onload=&#34;/);
  assert.match(db, /&#39; onmouseover=&#39;/);

  const mfd = drawMfd({
    nav: BASE_PFD.nav, com: BASE_PFD.com,
    fields: [[XSS_TAG, XSS_TAG, XSS_TAG]],
    title: XSS_TAG,
    engine: { rpm: 2400, egt: 1400, fuelFlow: 10, oilPsi: 60, oilF: 190, volts: 28, fuel: [20, 20] },
    eis: "normal", page: "", popups: [], softkeys: kit.keyRow(XSS_TAG),
  });
  assert.doesNotMatch(mfd, /<image\b/i);
});

test("mfd-pages/page.ts runwaysBox() coerces numeric runway dimensions safely", () => {
  const maliciousAirport = {
    id: "KAAA", name: "Test", lat: 33.4, lon: -112, elev: 1000, freqs: [], approaches: [],
    runways: [
      { id: XSS_TAG, length: `5000</tspan>${XSS_TAG}<tspan>`, width: `100" onload="alert(1)`, surface: "ASPHALT" },
    ],
  };
  const out = runwaysBox(215, maliciousAirport, 0, false);
  assert.doesNotMatch(out, /<image\b/i);
  assert.doesNotMatch(out, /onload=/i);
  assert.match(out, />0<\/tspan><tspan font-size="14">FT<\/tspan><tspan font-size="20"> x 0<\/tspan>/);

  const validAirport = {
    id: "KAAA", name: "Test", lat: 33.4, lon: -112, elev: 1000, freqs: [], approaches: [],
    runways: [{ id: "08-26", length: 8208, width: 150, surface: "ASPHALT" }],
  };
  const validOut = runwaysBox(215, validAirport, 0, false);
  assert.match(validOut, />8208<\/tspan><tspan font-size="14">FT<\/tspan><tspan font-size="20"> x 150<\/tspan>/);
});

test("navdata.ts importOpenFlightNavProcedures blocks __proto__/constructor/prototype keys and uses null-prototype maps", () => {
  const legJson = JSON.stringify({
    leg_uid: "2613:KPHX:SID:TEST1:A:ZERLO:10",
    seq_no: 10, path_term: "IF", fix_ident: "ZERLO", lat: 33.59, lon: -111.53,
    role: null, is_flyover: false, turn_dir: null, course_deg: null, course_is_true: false,
    true_course_deg: null, dist_nm: null, hold_time_min: null, alt_desc: null,
    alt1_ft: null, alt2_ft: null, speed_kt: null, speed_desc: null, vpa_deg: null,
    rnp_nm: null, geom_status: "RESOLVED", geometry: null, parameters: {},
  });
  // Parse from JSON so "__proto__" is an own enumerable property just like untrusted JSON input
  const rawBundle = JSON.parse(`{
    "contract": "openflightnav.webglass_procedures.v1",
    "schema_version": "2.0.0",
    "airac_cycle": "2613",
    "airport_id": "KPHX",
    "procedures": [{
      "airport_id": "KPHX",
      "proc_type": "SID",
      "proc_id": "TEST1",
      "common": [${legJson}],
      "missed": [],
      "transitions": {
        "__proto__": [${legJson}],
        "constructor": [${legJson}],
        "prototype": [${legJson}],
        "ZERLO": [${legJson}]
      },
      "runways": {
        "__proto__": [${legJson}],
        "constructor": [${legJson}],
        "prototype": [${legJson}],
        "RW08": [${legJson}]
      }
    }]
  }`);

  const [proc] = importOpenFlightNavProcedures(rawBundle);
  assert.equal(Object.getPrototypeOf(proc.transitions), null, "transitions must be null-prototype");
  assert.equal(Object.getPrototypeOf(proc.runways), null, "runways must be null-prototype");
  assert.deepEqual(Object.keys(proc.transitions), ["ZERLO"]);
  assert.deepEqual(Object.keys(proc.runways), ["RW08"]);
  assert.equal("__proto__" in proc.transitions, false);
  assert.equal("constructor" in proc.transitions, false);
  assert.equal("prototype" in proc.transitions, false);
  assert.equal("__proto__" in proc.runways, false);
  assert.equal("constructor" in proc.runways, false);
  assert.equal("prototype" in proc.runways, false);
});

test("scripts/serve.mjs blocks sibling-prefix path traversal and handles malformed URI encoding", async () => {
  const base = mkdtempSync(join(tmpdir(), "webglass-serve-"));
  const rootDir = join(base, "app");
  const siblingDir = join(base, "app-secret");
  mkdirSync(rootDir, { recursive: true });
  mkdirSync(siblingDir, { recursive: true });
  writeFileSync(join(rootDir, "index.html"), "<h1>ok</h1>");
  writeFileSync(join(siblingDir, "secret.txt"), "TOP_SECRET_MARKER");

  const srv = await serve(rootDir);
  try {
    const ok = await rawGet(srv.url, "/");
    assert.equal(ok.status, 200);
    assert.equal(ok.body, "<h1>ok</h1>");

    // Sibling prefix traversal (percent-encoded slash/backslash bypasses URL normalization before decodeURIComponent)
    for (const badPath of [
      "/%2e%2e%2fapp-secret%2fsecret.txt",
      "/%2e%2e%5capp-secret%5csecret.txt",
      "/..%2fapp-secret/secret.txt",
    ]) {
      const r = await rawGet(srv.url, badPath);
      assert.equal(r.status, 403, `expected 403 for ${badPath}, got ${r.status} (${r.body})`);
      assert.doesNotMatch(r.body, /TOP_SECRET_MARKER/);
    }

    // Malformed percent encoding must return 400 without crashing the server
    const malformed = await rawGet(srv.url, "/%E0%A4%A");
    assert.equal(malformed.status, 400);
  } finally {
    srv.close();
    rmSync(base, { recursive: true, force: true });
  }
});
