// Browser-only integration checks. Run against a build by opening test/browser/ over HTTP.
// Real SVG layout, input listeners, rendered styles and focus are intentionally part of these assertions.
import { GlassMfd, GlassPfd } from "../../dist/glass-pfd.js";
import { NxiMfd } from "../../dist/nxi/index.js";

export function check(value, message) {
  if (!value) throw new Error(message);
}

// A check that needs a platform feature this engine lacks reports UNSUPPORTED with the feature's name, never PASS.
// scripts/browser-check.mjs accepts that only where verification/policy.json lists the feature for that engine.
export class Unsupported extends Error {}
function requires(feature, present) {
  if (!present) throw new Unsupported(feature);
}

export function controls(svg) {
  const spot = i => svg.querySelector(`[data-spot="${i}"]`);
  const click = i => spot(i).dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));
  const key = (key, repeat = false) => svg.dispatchEvent(new KeyboardEvent("keydown", { key, repeat, bubbles: true, cancelable: true }));
  const turn = i => {
    for (const type of ["pointerdown", "pointerup"])
      spot(i).dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: "mouse", isPrimary: true, bubbles: true, button: 0 }));
  };
  return { spot, click, key, turn };
}

function mapClip(svg, name) {
  // Compare the painted map's clipping rectangle with the artwork, in CSS pixels including every ancestor transform.
  const bg = svg.querySelector(`[id="${name}Map-bg"]`).getBoundingClientRect();
  const frame = svg.querySelector(`[id="${name}Group"] g[clip-path]`);
  const clip = frame.querySelector("clipPath rect");
  const transform = frame.getScreenCTM();
  const x = clip.x.baseVal.value, y = clip.y.baseVal.value;
  const a = new DOMPoint(x, y).matrixTransform(transform);
  const b = new DOMPoint(x + clip.width.baseVal.value, y + clip.height.baseVal.value).matrixTransform(transform);
  const error = Math.max(Math.abs(a.x - bg.left), Math.abs(a.y - bg.top), Math.abs(b.x - bg.right), Math.abs(b.y - bg.bottom));
  check(bg.width > 0 && error < 0.1, name + " map exceeds window by " + error + " CSS px");
}

const cases = {
  async "Classic map batches label measurements and leaves unchanged layers intact"(mount) {
    const m = new GlassMfd(mount, { bezel: true });
    const proto = SVGGraphicsElement.prototype, read = proto.getBBox;
    const obs = new MutationObserver(() => {});
    try {
      const points = Array.from({ length: 24 }, (_, i) => ({ id: "S" + i, lat: 33 + (i % 4) * .012, lon: -112 + (i % 6) * .012, type: "FIX" }));
      m.set({ points, lat: 33, lon: -112, range: 10, heading: 10 });
      await document.fonts.ready;
      m.set({});
      const labels = () => [...m.svg.querySelectorAll("text[data-box]")];
      const g = labels()[0].parentNode.parentNode;
      const first = labels()[0];
      check(labels().length === points.length, "fixture incomplete");
      obs.observe(g, { childList: true, subtree: true });
      let reads = 0, interleaved = 0;
      proto.getBBox = function (...args) {
        if (this.hasAttribute("data-box")) {
          if (obs.takeRecords().length && reads > 0) interleaved++;
          reads++;
        }
        return read.apply(this, args);
      };
      for (let i = 0; i < 10; i++) m.set({ groundspeed: i + 1 });
      check(!reads && !obs.takeRecords().length, "rebuilt a stationary map for a speed-only update");
      const old = g.innerHTML;
      m.set({ lat: 33.01, heading: 25 });
      check(g.innerHTML !== old && reads === 0 && first === labels()[0], "movement rebuilt or failed to move symbols");
      for (const t of labels()) {
        const b = read.call(t), rect = t.previousElementSibling;
        check(b.width > 0 && Math.abs(rect.width.baseVal.value - b.width - 4) < .01, "label background no longer fits");
      }
      m.set({ lat: 33, heading: 10 });
      check(g.innerHTML === old, "return to original position did not restore map");
      // A host may mutate the points array in place between updates.
      obs.takeRecords();
      points[1].id = "NEW";
      m.set({ points });
      check(labels().some(t => t.textContent === "NEW"), "in-place data update missed");
      check(reads === points.length && !interleaved, "label reads interleaved with writes");
      mount.style.display = "none";
      points[2].id = "HIDE";
      m.set({ range: 8 });
      mount.style.display = "";
      m.set({});
      check(labels().every(t => t.previousElementSibling.width.baseVal.value > 4), "cached hidden text measurements");
    } finally {
      obs.disconnect();
      mount.style.display = "";
      proto.getBBox = read;
      m.destroy();
    }
  },
  "Long waypoint names fit the Classic PFD entry frame without covering its border"(mount) {
    const p = new GlassPfd(mount, { startup: 0, bezel: true });
    try {
      const { svg } = p, { click, turn, key } = controls(svg);
      p.set({ points: [{ id: "WIDE", type: "FIX", name: "W".repeat(42), city: "M".repeat(40), lat: 40, lon: -122 }], route: [] });
      click(15); turn(64);
      for (const ch of "WIDE") key(ch);
      const title = [...svg.querySelectorAll("text")].find(t => t.textContent === "WAYPOINT INFORMATION");
      const frame = title.parentElement.querySelector("rect").getBoundingClientRect();
      const fields = [...title.parentElement.querySelectorAll("text")].filter(t => t.textContent.length);
      check(fields.some(t => t.textContent.startsWith("WWWW")) && fields.some(t => t.textContent.startsWith("MMMM")), "identity missing");
      for (const t of fields) {
        const box = t.getBoundingClientRect();
        check(box.left > frame.left && box.right < frame.right, "overflow " + t.textContent + " by " + (box.right - frame.right));
      }
    } finally {
      p.destroy();
    }
  },
  "Classic PFD FPL creates and edits a plan from the blank row"(mount) {
    const reports = [];
    const p = new GlassPfd(mount, { bezel: true, startup: 0, onChange: patch => reports.push(patch) });
    try {
      const { svg } = p, { click, turn, key } = controls(svg);
      const points = ["AAA", "ABCD1", "USER01", "END"].map((id, i) => ({ id, type: i === 2 ? "WPT" : "FIX", lat: 33 + i / 20, lon: -112 }));
      p.set({ points, route: [], activeLeg: 0, lat: 33, lon: -112 });
      click(15);
      const blank = svg.querySelector("#PFDInstrumentsFlightPlanID0");
      check(blank.textContent === "______" && blank.getBoundingClientRect().width > 0, "missing initial row");
      for (const id of ["AAA", "END"]) {
        turn(64);
        check(svg.textContent.includes("WAYPOINT INFORMATION"), "missing entry window");
        for (const letter of id) key(letter);
        check(blank.getBoundingClientRect().width === 0, "plan leaked through entry dialog");
        click(19);
      }
      check(reports.at(-1)?.route.join(",") === "AAA,END", "append failed");
      turn(61); turn(63); // before END, open the lists
      turn(64); turn(64); turn(64); turn(62);
      check(svg.textContent.includes("USER01"), "user waypoint absent from shortcut");
      click(19);
      check(reports.at(-1).route.join(",") === "AAA,USER01,END" && reports.at(-1).activeLeg === 2, "insertion displaced target");
      turn(64); key("Z"); key("Escape"); key("Escape");
      check(reports.length === 3, "cancel wrote a change");
    } finally {
      p.destroy();
    }
  },
  async "a muted and immediately restored continuous warning can still be silenced"() {
    requires("OfflineAudioContext.suspend", typeof OfflineAudioContext === "function" && "suspend" in OfflineAudioContext.prototype);
    const { AfcsAudio } = await import("../../dist/afcs-audio.js");
    const ctx = new OfflineAudioContext(1, 48000, 48000);
    const player = new AfcsAudio(ctx);
    const warning = { kind: "automatic", start: 0, end: null };
    player.update(warning, 0);
    const pause = ctx.suspend(.15), ack = ctx.suspend(.5);
    const rendering = ctx.startRendering();
    await pause;
    player.update(null, 150);
    player.update(warning, 150);
    await ctx.resume();
    await ack;
    await new Promise(done => setTimeout(done, 0)); // the first source has ended
    player.update(null, 500);
    await ctx.resume();
    const samples = (await rendering).getChannelData(0);
    check(samples.slice(10000, 20000).some(x => x > .05), "mute carried into restored warning");
    check(samples.slice(25000).every(x => x === 0), "old source prevented cancellation of restored warning");
  },
  async "AFCS sound fades at a deadline and a manual acknowledgement without a waveform step"() {
    requires("OfflineAudioContext.suspend", typeof OfflineAudioContext === "function" && "suspend" in OfflineAudioContext.prototype);
    const { AfcsAudio } = await import("../../dist/afcs-audio.js");
    const rate = 48000;
    const endsCleanly = samples => {
      // A 350 Hz sine at level .12 moves at most .0055 per sample at 48 kHz. Leave room for the 3 ms taper.
      check(samples.every((v, i) => !i || Math.abs(v - samples[i - 1]) < .007), "audio click at a tone edge");
    };
    const ctx = new OfflineAudioContext(1, rate * 3, rate);
    const player = new AfcsAudio(ctx);
    player.update({ kind: "manual", start: 0, end: 2000 }, 0);
    const suspended = ctx.suspend(.315);
    const rendering = ctx.startRendering();
    await suspended;
    const release = ctx.currentTime;
    player.update(null, release * 1000);
    await ctx.resume();
    const data = (await rendering).getChannelData(0);
    endsCleanly(data);
    check(data.some(a => a > .05) && data.slice(Math.ceil((release + .004) * rate)).every(x => x === 0), "acknowledgement did not silence");
    const timed = new OfflineAudioContext(1, rate * 3, rate);
    new AfcsAudio(timed).update({ kind: "manual", start: 0, end: 2000 }, 513);
    const manual = (await timed.startRendering()).getChannelData(0);
    endsCleanly(manual);
    check(manual.slice(71376).every(x => x === 0), "fade extended the 2 s sound");
  },
  async "AFCS sound uses the two measured pitches, with a fixed deadline and late entry into the cycle"() {
    requires("OfflineAudioContext", typeof OfflineAudioContext === "function");
    const { AfcsAudio } = await import("../../dist/afcs-audio.js");
    const render = async (tone, now, rate = 24000) => {
      const ctx = new OfflineAudioContext(1, rate * 3, rate);
      const player = new AfcsAudio(ctx);
      player.update(tone, now);
      player.update(tone, now + 10);
      const samples = (await ctx.startRendering()).getChannelData(0);
      player.destroy();
      return (a, b) => samples.slice(Math.round(a * rate), Math.round(b * rate));
    };
    const hz = clip => clip.reduce((n, x, i) => n + (x > 0 && clip[i - 1] <= 0 ? 1 : 0), 0) / .3;
    const pitch = (clip, expected) => {
      check(Math.abs(hz(clip) - expected) <= 1 / .3 + .01, "unexpected frequency " + hz(clip)); // one crossing
      const rms = Math.sqrt(clip.reduce((v, a) => v + a * a, 0) / clip.length);
      check(rms > .02 && rms < .18, "muted or overlaid tone");
    };
    const manual = { kind: "manual", start: 100, end: 2100 };
    const all = await render(manual, 100);
    pitch(all(.05, .35), 350);
    pitch(all(.46, .76), 250);
    pitch(all(.90, 1.20), 350);
    check(all(1.91, 1.99).some(x => x > .01) && all(2, 3).every(x => x === 0), "manual sound duration");
    const late = await render(manual, 600, 44100);
    pitch(late(.01, .31), 250);
    check(late(1.5, 3).every(x => x === 0), "late unmute restarted the sound");
    const auto = await render({ kind: "automatic", start: 0, end: null }, 0);
    pitch(auto(2.57, 2.87), 350);
  },
  "Classic PFD scrolls the cursor separately from the active arrow and targets the selected occurrence"(mount) {
    const changes = [];
    const unit = new GlassPfd(mount, { startup: 0, bezel: true, onChange: p => changes.push(p) });
    try {
      const { svg } = unit, { click, turn } = controls(svg);
      const points = ["KFFZ", "SALT", "PXR", "IWA", "CHD", "KCGZ"].map((id, i) => ({ id, type: "FIX", lat: 33.5 - .07 * i, lon: -112 }));
      unit.set({ points, route: ["KFFZ", "SALT", "PXR", "IWA", "PXR", "CHD", "KCGZ"], lat: 33.4, lon: -112, activeLeg: 1 });
      const row = (name, i) => svg.querySelector('[id="PFDInstrumentsFlightPlan' + name + i + '"]');
      const rows = [0, 1, 2, 3, 4];
      const selected = () => rows.filter(i => {
        const cell = row("ID", i);
        return getComputedStyle(cell.querySelector("tspan") ?? cell).fill === "rgb(0, 0, 0)"
          && cell.previousElementSibling?.tagName === "rect" && cell.previousElementSibling.getBoundingClientRect().width > 5;
      }).map(i => row("ID", i).textContent).join();
      const active = () => rows.filter(i => row("Arrow", i).getBoundingClientRect().width > 0).map(i => row("ID", i).textContent).join();
      click(15);
      check(selected() === "SALT" && active() === "SALT", "wrong initial highlight or arrow");
      turn(62); turn(62);
      check(selected() === "IWA" && active() === "SALT", "cursor moved the active leg");
      turn(62);
      check(selected() === "PXR" && row("ID", 0).textContent !== "KFFZ", "list failed to scroll to the second PXR");
      click(14);
      check(row("Group", "").getBoundingClientRect().height === 0, "flight plan title peeks out behind Direct-To");
      click(19);
      check(changes.at(-1)?.activeLeg === 4 && active() === "PXR", "Direct-To selected the wrong occurrence");
      turn(62); click(16);
      check(row("Group", "").getBoundingClientRect().height === 0, "overlapping flight plan and removal windows");
      click(16);
      check(!changes.some(p => p.route?.length < 7) && selected() === "CHD", "cancel lost the row");
      click(20);
      check(selected() === "" && active() === "PXR", "cursor off also erased the active arrow");
    } finally {
      unit.destroy();
    }
  },
  async "Classic radios: tuning and transmit selection are independent, receiver flags recover"(mount) {
    for (const Display of [GlassPfd, GlassMfd]) {
      const unit = new Display(mount, { startup: 0, bezel: true });
      try {
        const { click, turn } = controls(unit.svg);
        const item = name => unit.svg.querySelector('[id="Surround' + name + '"]');
        const active = n => getComputedStyle(item("Comm" + n + "SelectedFreq").querySelector("tspan")).fill;
        const green = "rgb(0, 255, 0)", white = "rgb(255, 255, 255)";
        click(7); turn(56);
        check(item("Comm2StandbyFreq").textContent === "132.475", "wrong COM tuned");
        check(active(1) === green && active(2) === white, "tuning moved the microphone");
        unit.set({ comMic: 2, failed: { nav2: true, com1: true } });
        check(active(1) === white && active(2) === green, "COM2 MIC not indicated");
        for (const name of ["Nav2", "Comm1"]) {
          const flag = item(name + "Failed").getBoundingClientRect();
          const f = item(name + "SelectedFreq").getBoundingClientRect();
          const cy = f.y + f.height / 2;
          check(flag.width > f.width && flag.top < cy && flag.bottom > cy, "missing or misplaced " + name + " flag");
        }
        unit.set({ comMic: null, failed: {} });
        check(active(1) === white && active(2) === white, "COM remained selected without MIC");
        for (const name of ["Nav2", "Comm1"]) check(!item(name + "Failed").getBoundingClientRect().width, "flag stayed on");
      } finally {
        unit.destroy();
      }
    }
  },

  async "Classic ALERTS: flash until acknowledged, wrap long text and scroll every row"(mount) {
    const closed = [];
    const unit = new GlassPfd(mount, { startup: 0, bezel: true, onAlertsClosed: a => closed.push(a) });
    try {
      const { svg } = unit;
      const { click, turn } = controls(svg);
      const key = svg.querySelector('[id="SoftKey11-bg"]');
      const alerts = ["SCHEDULER 1 - OIL CHANGE", "A LONG ADVISORY WITH TEXT THAT WILL NOT FIT ON ONE LINE", "W".repeat(61),
        ...Array.from({ length: 12 }, (_, i) => "REMINDER " + (i + 1))];
      unit.set({ alerts });
      const [blink] = key.getAnimations();
      check(blink, "missing ADVISORY flash");
      blink.pause();
      blink.currentTime = 100;
      const first = getComputedStyle(key).fill;
      unit.set({ ias: 117 });
      check(key.getAnimations()[0] === blink, "sensor update restarted advisory");
      blink.currentTime = 625;
      check(first !== getComputedStyle(key).fill, "advisory did not alternate");
      click(32);
      check(!key.getAnimations().length, "flash continued after acknowledgement");
      await document.fonts.ready;
      unit.set({});
      const title = [...svg.querySelectorAll("text")].find(e => e.textContent === "ALERTS" && e.id !== "SoftKey11");
      check(title, "missing alert heading");
      const win = title.parentElement;
      const rect = win.querySelector("rect").getBoundingClientRect();
      const visible = () => [...win.querySelectorAll("text")].slice(1).map(t => {
        const b = t.getBoundingClientRect();
        check(b.left >= rect.left && b.right <= rect.right && b.bottom <= rect.bottom + 1, "overflow: " + t.textContent);
        return t.textContent;
      });
      const start = visible();
      check(start[0] === alerts[0] && !start.includes(alerts.at(-1)), "alert list does not page");
      turn(64);
      check(visible()[0] === start[0], "inner knob scrolled");
      turn(62);
      check(visible()[0] !== start[0], "large knob did not scroll");
      for (let i = 0; i < 30; i++) turn(62);
      check(visible().at(-1) === alerts.at(-1), "last alert unreachable");
      unit.set({ alerts: [alerts[0]] });
      check(visible()[0] === alerts[0], "list failed to reclamp on withdrawal");
      click(32);
      check(closed.length === 1 && closed[0].join() === alerts[0], "wrong close notification");
      check(getComputedStyle(key).fill === "rgb(255, 255, 255)", "posted message did not keep inverse label");
      unit.set({ alerts: [] });
      check(getComputedStyle(key).fill === "rgb(0, 0, 0)", "inverse did not clear");
    } finally {
      unit.destroy();
    }
  },

  async "Classic final approach: CLR and ENT cannot remove the FAF or MAP"(mount) {
    const changes = [];
    const unit = new GlassMfd(mount, { bezel: true, onChange: p => changes.push(p) });
    try {
      const final = ["FAF", "MAP", "MISSED"].map((role, i) => ({
        approach: "RNAV (GPS) RWY 36", role, type: "WPT", id: ["TWOFA", "RW36", "THREE"][i], lat: 33.32 + 0.075 * i, lon: -112,
      }));
      unit.set({ lat: 33.38, lon: -112, route: [{ type: "VOR", id: "ABC", lat: 33.5, lon: -111.85 }, ...final], activeLeg: 2 });
      const { click, turn } = controls(unit.svg);
      click(15); click(20);
      // From ABC the large knob stops on the approach's header row first (Nav III PDF 231): CLR there removes the whole
      // approach, which is allowed. Step past it to the fixes.
      turn(62);
      check(unit.svg.textContent.includes("Approach - RNAV (GPS) RWY 36"), "no approach header row");
      for (const id of ["TWOFA", "RW36"]) {
        turn(62); click(16);
        const dialog = unit.svg.querySelector('[id="Page-FplTool"]');
        check(dialog.getBoundingClientRect().height && dialog.textContent.includes("Invalid flight plan"), "missing warning for " + id);
        click(19);
        check(!changes.some(p => p.route), "deleted " + id);
      }
    } finally {
      unit.destroy();
    }
  },

  async "Classic cockpit: Direct-To, diversion, cancellation, backup and source retention"(mount) {
    // Load the shipped host, which wires the displays to one another and to the AFCS.
    const frame = document.createElement("iframe");
    frame.width = 1280;
    frame.height = 800;
    frame.src = "/?skin=classic";
    const loaded = new Promise(resolve => { frame.onload = resolve; });
    mount.append(frame);
    try {
      await loaded;
      const doc = frame.contentDocument;
      const svg = id => doc.querySelector("#" + id + " > svg");
      const p = svg("pfd"), m = svg("mfd");
      const P = controls(p), M = controls(m);
      const value = (unit, id) => unit.querySelector('[id="' + id + '"]').textContent.trim();
      const src = unit => value(unit, "PFDInstrumentsCDI-SRC-text");
      const code = unit => [3, 2, 1, 0].map(n => value(unit, "PFDInstrumentsXPDR-DIGIT-" + n + "-text")).join("");
      const header = () => ["HeaderFrom", "HeaderTo", "LegDistance", "LegBRG"].map(id => value(p, "Surround" + id)).join("/");
      const dtk = () => value(m, "SurroundHeader2Value");
      const toggle = name => doc.querySelector('[name="' + name + '"]').click();
      check(header() === "ABC/WPONE/3.9nm/063°" && dtk() === "239°", "course and bearing should differ on the initial leg");
      P.click(26); P.click(26);
      toggle("alert");
      check(src(p) === "GPS", "host reset the CDI on an unrelated redraw");
      M.click(14); M.click(19);
      check(header() === "/WPONE/3.9nm/063°" && dtk() === "063°", "on-plan Direct-To");
      M.click(14); M.turn(61);
      for (const c of "FIXEE") M.key(c);
      M.click(19); M.click(19);
      check(header() === "/FIXEE/7.9nm/349°" && dtk() === "349°", "diversion did not reach both headers");
      check(value(p, "PFDInstrumentsSelectedCRS-text") === "349°", "wrong GPS course");
      P.click(28); P.click(28);
      for (const digit of [4, 5, 2, 1]) P.click(21 + digit);
      p.focus();
      toggle("pfdFail");
      const backup = svg("rev");
      check(doc.activeElement !== p && p.tabIndex < 0, "failed PFD kept keyboard input");
      check(src(backup) === "GPS" && code(backup) === "4521" && value(backup, "SurroundHeaderTo") === "FIXEE", "backup lost the diversion or code");
      controls(backup).click(26);
      toggle("pfdFail");
      check(src(p) === "LOC1" && p.tabIndex === 0 && code(p) === "4521", "restored primary is stale");
      M.click(14); M.click(17); M.click(19);
      check(header() === "WPONE/KAAA/1.6nm/140°" && dtk() === "220°", "cancel failed to resume nearest leg");
      const ias = doc.querySelector('[name="ias"]');
      ias.value = "0";
      ias.dispatchEvent(new Event("input", { bubbles: true }));
      check(value(m, "SurroundHeader4Value") === "--:--", "stopped with a running ETE");
    } finally {
      frame.remove();
    }
  },

  async "NXi cockpit: Direct-To, diversion, cancellation, backup and source retention"(mount) {
    // The same pilot sequence as the Classic cockpit case, read from the NXi art's visible text.
    const frame = document.createElement("iframe");
    frame.width = 1280;
    frame.height = 800;
    frame.src = "/?skin=nxi";
    const loaded = new Promise(resolve => { frame.onload = resolve; });
    mount.append(frame);
    try {
      await loaded;
      const doc = frame.contentDocument, win = frame.contentWindow;
      const svg = id => doc.querySelector("#" + id + " > svg");
      const p = svg("pfd"), m = svg("mfd");
      const P = controls(p), M = controls(m);
      const shown = el => {
        for (let e = el; e && e !== doc; e = e.parentNode) {
          const cs = win.getComputedStyle(e);
          if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") return false;
        }
        return true;
      };
      const text = unit => [...unit.querySelectorAll("text")].filter(t => t.textContent.trim() && shown(t)).map(t => t.textContent.trim()).join(" ");
      const leg = unit => text(unit).match(/(?:\S+ |D )?\S+ DIS \S+ BRG \S+/)?.[0];
      const src = unit => text(unit).match(/\b(GPS|LOC1|LOC2|VOR1|VOR2)\b/)?.[0];
      const code = unit => text(unit).match(/XPDR (\d{4})/)?.[1];
      const mfd = () => text(m).match(/DTK(\S+) TRK\S+ ETE(\S+)/)?.slice(1).join(" ");
      const toggle = name => doc.querySelector('[name="' + name + '"]').click();
      check(leg(p) === "ABC WPONE DIS 3.9NM BRG 063°" && mfd() === "239° 2:22", "initial leg: " + leg(p) + " / " + mfd());
      P.click(26); P.click(26);
      toggle("alert");
      check(src(p) === "GPS", "host reset the CDI on an unrelated redraw");
      M.click(14); M.click(19);
      check(leg(p) === "D WPONE DIS 3.9NM BRG 063°" && mfd().startsWith("063°"), "on-plan Direct-To: " + leg(p));
      M.click(14); M.turn(61);
      for (const c of "FIXEE") M.key(c);
      M.click(19); M.click(19);
      check(leg(p) === "D FIXEE DIS 7.9NM BRG 349°" && mfd() === "349° 4:46", "diversion did not reach both units: " + leg(p) + " / " + mfd());
      P.click(28); P.click(28);
      for (const digit of [4, 5, 2, 1]) P.click(21 + digit);
      check(code(p) === "4521", "code entry");
      p.focus();
      toggle("pfdFail");
      const backup = svg("rev");
      check(doc.activeElement !== p && p.tabIndex < 0, "failed PFD kept keyboard input");
      check(src(backup) === "GPS" && code(backup) === "4521" && leg(backup) === "D FIXEE DIS 7.9NM BRG 349°", "backup lost the diversion or code");
      controls(backup).click(26);
      toggle("pfdFail");
      check(src(p) === "LOC1" && p.tabIndex === 0 && code(p) === "4521", "restored primary is stale");
      M.click(14); M.click(17); M.click(19);
      check(leg(p) === "WPONE KAAA DIS 1.6NM BRG 140°" && mfd() === "220° 0:56", "cancel failed to resume nearest leg: " + leg(p) + " / " + mfd());
    } finally {
      frame.remove();
    }
  },
  async "Classic XPDR: standby, IDNT and a pilot mode change"(mount) {
    const changes = [];
    const pfd = new GlassPfd(mount, { startup: 0, bezel: true, onChange: p => changes.push(p) });
    try {
      const { click } = controls(pfd.svg);
      const read = () => pfd.svg.querySelector('[id="PFDInstrumentsXPDR-MODE-text"]').textContent;
      click(28); click(23); // XPDR, STBY
      const n = changes.length;
      click(29); // IDENT
      check(read() === "STBY" && changes.length === n, "standby sent an IDENT");
      click(25); click(29); // ALT, IDENT
      check(read() === "IDNT" && changes.at(-1)?.xpdr?.ident, "ALT did not ident");
      click(28); click(23);
      check(read() === "STBY" && changes.at(-1)?.xpdr?.ident === false, "IDNT survived STBY");
    } finally {
      pfd.destroy();
    }
  },

  async "Classic tapes: six-second trends, limits, rolling ink and negative altitude"(mount) {
    const pfd = new GlassPfd(mount, { startup: 0, speedRanges: { vso: 13, vs1: 18, vfe: 60, vno: 112, vne: 163 } });
    try {
      const el = id => pfd.svg.querySelector('[id="PFDInstruments' + id + '"]');
      const ink = id => getComputedStyle(el(id).querySelector("tspan") ?? el(id)).fill;
      const visible = id => el(id).getBoundingClientRect().height > 0;
      check(![...el("SpeedTape").querySelectorAll("rect")].some(r => Number(r.getAttribute("height")) < 0), "strip below IAS floor");
      // The element's own geometry through its screen CTM: Firefox rounds getBoundingClientRect outward to 1/60 px.
      const box = id => {
        const b = el(id).getBBox(), m = el(id).getScreenCTM();
        const p = new DOMPoint(b.x, b.y).matrixTransform(m), q = new DOMPoint(b.x + b.width, b.y + b.height).matrixTransform(m);
        return { top: Math.min(p.y, q.y), bottom: Math.max(p.y, q.y), height: Math.abs(q.y - p.y) };
      };
      const gap = (a, b) => Math.abs(box(a).top - box(b).top);
      for (const feet of [40, -40, 5, 100]) {
        pfd.set({ alt: 3010, altTrend: feet, ias: 158, iasTrend: 10 });
        const rect = box("Altitude-Trend-Indicator");
        const mark = gap("AltBigU1", "AltBigU2");
        check(mark > 0 && Math.abs(rect.height / mark - Math.abs(feet / 100)) < 0.001, "trend length disagrees with altitude ticks");
        const y = (box("IA-bg").top + box("IA-bg").bottom) / 2;
        check(Math.abs((feet > 0 ? rect.bottom : rect.top) - y) < 0.55, "trend does not start at the indicated altitude");
      }
      check(ink("Speed110") === "rgb(255, 255, 0)" && ink("SpeedLint1") === ink("Speed110"), "predicted overspeed ink");
      pfd.set({ ias: 163, altTrend: 0 });
      check(ink("IAS-bg") === "rgb(255, 0, 0)" && ink("SpeedLint1") === "rgb(255, 255, 255)", "VNE boundary");
      check(!visible("Altitude-Trend-Indicator"), "stationary trend");
      pfd.set({ ias: 19.9, alt: -50 });
      check(!visible("SpeedLint1") && el("Speed110").textContent === "---", "sub-threshold airspeed digits");
      check(el("Alt11100").textContent === "-", "negative tens have a stray zero");
      pfd.set({ ias: 20, alt: -1120 });
      check(visible("SpeedLint1") && el("Speed110").textContent.trim() === "2", "IAS failed to return");
      check(el("Alt11100").textContent === "-11" && el("AltBigU1").textContent === "-1000", "negative tape froze");
      pfd.set({ alt: -90 });
      check(el("AltSmallC").textContent === "0", "hole in the tape near zero");
      const obs = new MutationObserver(() => {});
      obs.observe(el("LintAlt"), { subtree: true, childList: true, attributes: true });
      for (let i = 0; i < 10; i++) pfd.set({ alt: -90 + i });
      const churn = obs.takeRecords().filter(r => r.target !== el("LintAlt"));
      obs.disconnect();
      check(churn.length === 0, "unchanged altitude labels were rewritten");
    } finally {
      pfd.destroy();
    }
  },
  async "Classic HSI: heading, signal and receiver failures have distinct indications"(mount) {
    const pfd = new GlassPfd(mount, { startup: 0 });
    try {
      const e = id => pfd.svg.querySelector('[id="PFDInstruments' + id + '"]');
      const shown = id => !!e(id).getBoundingClientRect().height;
      const rot = id => e(id).getAttribute("transform")?.match(/rotate\(([-.\d]+)/)?.[1] ?? "0";
      const nav1 = { active: 113.9, standby: 110.1, id: "ABC" };
      const radios = { ...pfd.state.radios, nav1 };
      const bearings = { NAV1: { id: "ABC", bearing: 254, distance: 9 } };
      pfd.set({ heading: 113, headingBug: 230, course: 194, cdiSource: "NAV1", cdiDots: 0.4, radios, brg1: "NAV1", bearings });
      check(rot("CDI") === "81" && shown("BRG1-pointer") && shown("Heading-bug"), "initial HSI");
      pfd.set({ failed: { heading: true }, heading: 270 });
      check(rot("CDI") === "0" && rot("Rose") === "0" && shown("NAV1-pointer"), "HSI follows invalid heading");
      check(!shown("BRG1-pointer") && !shown("Heading-bug"), "heading-dependent markers still visible");
      // IFH Figs. 7-73, 7-74: the course straight up, the dots kept, no deviation bar or TO/FROM.
      check(!shown("NAV1-CDI") && !shown("NAV1-TO") && !shown("NAV1-FROM"), "deviation drawn under a failed heading");
      pfd.set({ failed: {}, cdiValid: false, bearings: {} });
      check(rot("CDI") === "-76" && shown("NAV1-pointer"), "lost the selected course with signal");
      check(!shown("NAV1-CDI") && !shown("NAV1-TO") && !shown("NAV1-FROM") && !shown("CDI-GPS-ANN-text"), "invalid bar or flag");
      check(e("BRG1").textContent.includes("NO DATA") && e("BRG1").textContent.includes("113.90"), "missing station status");
      pfd.set({ cdiValid: true, bearings, failed: { nav1: true } });
      check(!shown("NAV1-CDI") && !shown("BRG1-pointer") && shown("CDI-failure"), "receiver failure still shows live data");
      pfd.set({ failed: {}, radios: { ...radios, nav1: { ...nav1, active: 110.1 } } });
      check(!shown("CDI-failure") && shown("NAV1-CDI") && !shown("BRG1") && !shown("BRG1-pointer"), "localizer supplies a bearing");
      pfd.set({ radios, cdiSource: "GPS", cdiDots: 2.4, xtk: 2.1, gpsMode: "TERM" });
      check(shown("CDI-GPS-XTK-text") && shown("BRG1-pointer"), "recovery did not restore pointers");
      pfd.set({ cdiSource: "OFF" });
      check(!shown("CDI-GPS-XTK-text") && !shown("CDI-GPS-ANN-text") && !shown("GPS-pointer"), "GPS leaked into OFF");
      pfd.set({ cdiSource: "NAV1", heading: NaN, course: NaN, cdiDots: NaN });
      check(shown("NoHDG") && !shown("NAV1-CDI") && !shown("NAV1-pointer"), "non-finite course is a live pointer");
      check(!pfd.svg.querySelector('[transform*="NaN"]'), "invalid SVG transform");
    } finally {
      pfd.destroy();
    }
  },
  async "Classic ADC: invalid tapes stay blank through updates and recover independently"(mount) {
    const pfd = new GlassPfd(mount, { startup: 0, vspeeds: { Vy: 100 } });
    try {
      const e = id => pfd.svg.querySelector('[id="PFDInstruments' + id + '"]');
      // WebKit gives an emptied <text> a line-box height, so empty text counts as blank.
      const visible = id => e(id).getBoundingClientRect().height > 0 && (e(id).tagName !== "text" || e(id).textContent.trim() !== "");
      const flags = { airspeed: "NoASI", altitude: "NoAlt", vsi: "NoVS" };
      const groups = {
        airspeed: ["SpeedTape", "SpeedLint1", "IAS-bg", "Speed110", "IAS-Vy", "Airspeed-Trend-Indicator", "TAS-text"],
        altitude: ["LintAlt", "AltLint00011", "IA-bg", "Alt11100", "Altitude-Trend-Indicator", "SelectedALT-bug"],
        vsi: ["VSI", "VSIText"],
      };
      const all = { airspeed: true, altitude: true, vsi: true };
      pfd.set({ ias: 100, tas: 110, alt: 3100, vsi: 500, iasTrend: 3, altTrend: 50,
        vspeedsOn: { Vy: true }, selectedAlt: 3220, minimums: 3000 });
      for (const failed of [{}, all, all, { altitude: true }, { airspeed: true }, { vsi: true }, {}]) {
        pfd.set({ failed, ias: 111, tas: 120, alt: 3120, vsi: -400 });
        for (const [name, ids] of Object.entries(groups)) {
          check(visible(flags[name]) === !!failed[name], "wrong flag for " + name);
          for (const id of ids) check(visible(id) === !failed[name], id + " disagrees with " + flags[name]);
        }
        check(visible("SelectedALT-text") && visible("BARO-text"), "selected altitude or baro disappeared");
      }
      check(e("VSIText").textContent === "-400" && e("TAS-text").textContent === "120KT", "stale data on recovery");
      pfd.set({ ias: NaN, alt: Infinity, vsi: NaN, pitch: NaN, fd: { pitch: 5, roll: 10 } });
      check(["NoASI", "NoAlt", "NoVS", "NoAttitude"].every(visible), "non-finite data missing flags");
      check(!visible("FlightDirector") && !visible("Horizon"), "invalid attitude still drives display");
      check(!pfd.svg.querySelector('[transform*="NaN"],[transform*="Infinity"]'), "non-finite SVG transform");
    } finally {
      pfd.destroy();
    }
  },
  async "Classic PFD: glide sources, dot calibration, loss and declutter"(mount) {
    const pfd = new GlassPfd(mount, { startup: 0 });
    try {
      const e = id => pfd.svg.querySelector('[id="PFDInstruments' + id + '"]');
      const dot = id => e("VDI-scale").querySelector('[id="' + id + '"]');
      const mid = el => {
        const r = el.getBoundingClientRect();
        check(r.height > 0, "hidden " + el.id);
        return (r.top + r.bottom) / 2;
      };
      const diamond = e("GS-ILS");
      const route = ["FAF", "MAP"].map(role => ({ id: role, role, approach: "RNAV 36", type: "FIX", lat: 33, lon: -112 }));
      pfd.set({ cdiSource: "GPS", gpsMode: "LPV", route, activeLeg: 1, gs: 1 });
      check(getComputedStyle(diamond).fill === "rgb(255, 0, 255)", "GPS diamond is not magenta");
      for (const [gs, id] of [[1, "path5251-2"], [0.5, "path5251"], [-0.5, "path5251-2-0"], [-2, "path5251-3"]]) {
        pfd.set({ gs });
        // The FG1000 circles and rotated square have independently rounded centers. Measure in artwork units.
        const error = Math.abs(mid(diamond) - mid(dot(id))) / e("VDI-scale").getScreenCTM().d;
        check(error < 0.5, "vertical diamond misses dot by " + error);
      }
      pfd.set({ gpsMode: "LNAV" });
      check(!diamond.getBoundingClientRect().width && e("VDI").textContent.includes("NOGP"), "missed glidepath downgrade");
      pfd.set({ cdiSource: "NAV2", radios: { ...pfd.state.radios, nav2: { active: 109.3, standby: 113.5 } }, gs: 0 });
      check(getComputedStyle(diamond).fill === "rgb(0, 255, 0)", "ILS diamond stayed magenta");
      pfd.set({ roll: 70 });
      check(!e("VDI").getBoundingClientRect().width, "glideslope present during declutter");
      pfd.set({ roll: 0, gs: null });
      check(e("VDI").getBoundingClientRect().width && e("VDI").textContent.includes("NOGS"), "no GS on recovery");
    } finally {
      pfd.destroy();
    }
  },
  async "Classic bezel: repeated confirmation, lost lift, blur and teardown"(mount) {
    const events = [], plans = [];
    let destroyOnInput = false;
    const mfd = new GlassMfd(mount, {
      bezel: true,
      onChange(p) { if (p.route) plans.push(p.route); },
      onInput(i) { events.push(i.control); if (destroyOnInput) mfd.destroy(); },
    });
    const { svg } = mfd, { click, key, turn, spot } = controls(svg);
    const pointer = (index, type, id, pointerType = "touch") => spot(index).dispatchEvent(
      new PointerEvent("pointer" + type, { pointerType, pointerId: id, button: 0, bubbles: true }));
    try {
      mfd.set({ route: ["ABC", "DEF"], activeLeg: 1 });
      click(15); click(17); turn(62); // FPL, MENU, Delete Flight Plan
      key("Enter"); key("Enter", true);
      check(events.filter(k => k === "ENT").length === 1 && !plans.length, "auto-repeat confirmed delete");
      key("Escape");
      svg.addEventListener("pointerup", e => e.stopPropagation(), { once: true });
      pointer(19, "down", 3); pointer(19, "up", 3);
      pointer(17, "down", 4); pointer(17, "up", 4);
      check(events.slice(-2).join(",") === "ENT,MENU", "lost lift blocked next finger");
      events.length = 0;
      pointer(46, "down", 1, "mouse");
      window.dispatchEvent(new Event("blur"));
      destroyOnInput = true;
      pointer(46, "down", 1, "mouse");
      await new Promise(done => setTimeout(done, 450)); // past the first repeat
      key("Enter");
      check(events.join(",") === "HEADING,HEADING", "repeat or keyboard input after teardown");
      check(!svg.querySelector("[data-spot]") && !svg.hasAttribute("tabindex"), "retained idle controls or focus stop");
    } finally {
      mfd.destroy();
    }
  },
  "Classic FPL identifier, map, cursor and insertion"(mount) {
    const changes = [];
    const mfd = new GlassMfd(mount, { bezel: true, onChange: p => changes.push(p) });
    try {
      const { svg } = mfd, { click, key, turn } = controls(svg);
      const points = ["ABC", "WPONE", "KAAA", "FIXEE"].map((id, i) => ({ id, type: "FIX", lat: 33 + i / 20, lon: -112 }));
      mfd.set({ route: ["ABC", "WPONE", "KAAA"], points, activeLeg: 1, lat: 33.12, lon: -112.02 });
      click(15); click(20); turn(62); turn(64); // FPL, CRSR, next row, clockwise inner
      for (const ch of "FIXEE") key(ch);
      const cells = Array.from({ length: 6 }, (_, i) => svg.querySelector("#WaypointEntryID" + i));
      check(cells.map(c => c.textContent).join("") === "FIXEE_", "identifier is incomplete");
      const ink = cells.map(c => getComputedStyle(c).fill);
      check(ink.slice(0, 5).every(c => c !== "rgb(0, 0, 0)") && ink[5] === "rgb(0, 0, 0)", "cursor left black letters on black");
      mapClip(svg, "WaypointEntry");
      key("Enter");
      check(changes.at(-1).route.join(",") === "ABC,FIXEE,WPONE,KAAA" && changes.at(-1).activeLeg === 2, "wrong insertion or active index");
      click(14); // Direct-To has its own map position
      mapClip(svg, "DirectTo");
    } finally {
      mfd.destroy();
    }
  },

  async "NXi MFD replaces only the layers a change touches, and shows the COM MIC radio in green"(mount) {
    const m = new NxiMfd(mount, { bezel: true });
    const obs = new MutationObserver(() => {});
    try {
      const points = Array.from({ length: 24 }, (_, i) => ({ id: "S" + i, lat: 33 + (i % 4) * .012, lon: -112 + (i % 6) * .012, type: "FIX" }));
      m.set({ points, lat: 33, lon: -112, range: 10, heading: 10, route: ["S1", "S5"], activeLeg: 1 });
      await document.fonts.ready;
      const label = [...m.svg.querySelectorAll("text")].find(t => t.textContent === "S5");
      check(label, "fixture incomplete");
      obs.observe(m.svg, { childList: true, subtree: true });
      for (let i = 0; i < 10; i++) m.set({ groundspeed: 100 + i });
      const records = obs.takeRecords();
      const added = records.reduce((n, r) => n + r.addedNodes.length, 0);
      check(records.length === 10 && added === 10 && label.isConnected, "a speed-only update rebuilt more than the data bar: " + added);
      m.set({ lat: 33.01 });
      check(!label.isConnected, "movement left the map unchanged");
      const ink = f => getComputedStyle([...m.svg.querySelectorAll('[data-nxi="com-bar"] text')].find(t => t.textContent === f)).fill;
      m.set({ radios: { nav1: { active: 110.6, standby: 113.8, id: "" }, nav2: { active: 110.6, standby: 113.8, id: "" }, com1: { active: 118.1, standby: 119.1 }, com2: { active: 121.5, standby: 122.0 } }, comMic: 2 });
      check(ink("121.500") === "rgb(0, 255, 0)" && ink("118.100") === "rgb(255, 255, 255)", "COM2 MIC is not the green active");
      m.set({ failed: { com2: true } });
      check(![...m.svg.querySelectorAll('[data-nxi="com-bar"] text')].some(t => t.textContent === "121.500"), "a failed COM2 still shows its frequency");
    } finally {
      obs.disconnect();
      m.destroy();
    }
  },

  async "NXi MFD Map Opt goes back to the page's softkeys after 45 s without input"(mount) {
    const m = new NxiMfd(mount, { bezel: true });
    const real = window.setTimeout;
    let fire = null;
    window.setTimeout = (fn, ms, ...rest) => ms === 45000 ? (fire = fn, 0) : real(fn, ms, ...rest);
    try {
      const labels = () => [...m.svg.querySelectorAll("text")].map(t => t.textContent);
      m.input({ control: "SOFTKEY", value: 3 }); // Map Opt
      check(labels().includes("Inset"), "Map Opt did not open");
      check(fire, "no 45 s timer after a softkey");
      fire();
      check(!labels().includes("Inset") && labels().includes("Map Opt"), "Map Opt did not time out to the page's keys");
    } finally {
      window.setTimeout = real;
      m.destroy();
    }
  },
  async "NXi PFD: failed sensors blank their data, invalid guidance hides, Message flashes"(mount) {
    const { NxiPfd } = await import("../../dist/nxi/pfd.js");
    const pfd = new NxiPfd(mount, { bezel: true, startup: 0 });
    try {
      const part = id => pfd.svg.querySelector(`[data-nxi="${id}"]`);
      const shown = id => { const e = part(id); return !!e && e.getBBox().width > 0; };
      const nav = { nav1: { active: 110.3, standby: 113.9, id: "IPHX" }, nav2: { active: 116.6, standby: 113.3, id: "" }, com1: { active: 120.7, standby: 118 }, com2: { active: 121.5, standby: 126 } };
      pfd.set({ pitch: 4, roll: 25, ias: 120, tas: 131, vsi: 800, heading: 90, course: 70, cdiSource: "NAV1", cdiDots: 1, gs: 0.3, radios: nav, alerts: ["GPS fail"] });
      check(shown("cdi") && shown("vdev") && part("tas-box").textContent.includes("131"), "valid data not drawn");
      check(part("vdev").innerHTML.includes("#00ff00"), "localizer glideslope not green");
      const flash = [...part("softkeys").querySelectorAll("text")].find(t => t.textContent === "Message");
      check(flash && getComputedStyle(flash).animationName === "nxi-flash", "Message does not flash");
      pfd.set({ failed: { attitude: true, airspeed: true, vsi: true, heading: true, nav1: true } });
      check(!part("roll-scale").innerHTML.includes("rotate"), "roll scale banked on a failed attitude");
      check(!part("tas-box").textContent.includes("131"), "TAS readable through the airspeed flag");
      check(!part("cdi") && !part("vdev") && !part("vsi-pointer"), "failed receiver or VSI still drawn");
      check(/rotate\(0 /.test(part("course-pointer").innerHTML), "course pointer turned by a failed heading");
      pfd.set({ ias: 140, tas: 150, failed: {} });
      check(part("tas-box").textContent.includes("150") && shown("cdi"), "data did not recover to the latest value");
    } finally {
      pfd.destroy();
    }
  },

  async "NXi PFD replaces only the layers a change touches; Message keeps flashing through it"(mount) {
    const { NxiPfd } = await import("../../dist/nxi/pfd.js");
    const pfd = new NxiPfd(mount, { startup: 0 });
    const obs = new MutationObserver(() => {});
    try {
      pfd.set({ time: 43200, ias: 100, alerts: ["GPS fail"] });
      const flash = [...pfd.svg.querySelectorAll('[data-nxi="softkeys"] text')].find(t => t.textContent === "Message");
      const anim = flash?.getAnimations()[0];
      check(anim, "Message does not flash");
      obs.observe(pfd.svg, { childList: true, subtree: true });
      for (let i = 1; i <= 10; i++) pfd.set({ ias: 100 + i });
      const records = obs.takeRecords();
      check(records.length === 10 && records.every(r => r.target.querySelector('[data-nxi="ias-tape"]')), "an airspeed-only update rebuilt more than the airspeed layer");
      check(flash.isConnected && flash.getAnimations()[0] === anim, "the Message flash restarted");
    } finally {
      obs.disconnect();
      pfd.destroy();
    }
  },
};

export async function verify(root) {
  const results = [];
  for (const [test, fn] of Object.entries(cases)) {
    const mount = document.createElement("div");
    root.replaceChildren(mount);
    try {
      await fn(mount);
      results.push({ test });
    } catch (error) {
      // Firefox and WebKit stacks omit the message, so name it first.
      if (error instanceof Unsupported) results.push({ test, unsupported: error.message });
      else results.push({ test, error: String(error) + "\n" + (error?.stack ?? "") });
    }
  }
  return results;
}
