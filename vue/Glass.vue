<script setup lang="ts">
// Glass PFD or MFD from glass-cockpit-web (a port of FlightGear's FG1000, GPL-2.0-or-later, github.com/Tehcnological/glass-cockpit-web),
// loaded as its own script and driven by the kit's FlightState. `mfd` passes map, flight plan and engine data through
// (the PFD uses its position, map and airports for the inset map and NRST window); `vspeeds` sets the PFD's speed references.
// `reversionary` puts a PFD in reversionary mode, with `mfd.engine` in its engine strip; for the MFD's place in
// reversionary mode, the host shows a second `unit="pfd"` with it set.
// For both units laid out for the device, with DISPLAY BACKUP, see Cockpit.vue.
// The bezel's knobs work with the mouse and touch; changes to FlightState values come back as a `change` event.
// Autopilot: the MFD's GFC 700 keys come out as a `key` event for the host's `Afcs`; its `update` gives `afcs` (the
// annunciations) and `fd` (the command bars) to pass back to the PFD. `afcsKeys` on the PFD in the MFD's place draws them there.
// The preflight test (PFT) and its `pft` and `onPreflightPass` options are the host's `Afcs`'s; `afcs` carries its alert.
// `startup` is the PFD's AHRS alignment at power-up, seconds (the package's default when not given; 0 skips it). The PFD
// emits `aligned` once when it ends (on mount with `startup: 0`); until then the host passes `failed.attitude` to `Afcs.update`, so the autopilot stays off.
// A host imports `Afcs` from `glass-cockpit-web/afcs`, which does not load the displays.
import { onMounted, onUnmounted, ref, watch } from "vue";
import type { AfcsDisplay, AfcsKey, GlassMfd, GlassPfd, MfdState, PfdOptions, PfdState } from "glass-cockpit-web";
import type { FlightState } from "./state";
import { courseReadout } from "glass-cockpit-web/navigation";
import { tuneNav } from "glass-cockpit-web/radio";

const props = withDefaults(defineProps<{
  state: FlightState; unit?: "pfd" | "mfd"; bezel?: boolean;
  mfd?: Partial<MfdState>; vspeeds?: PfdOptions["vspeeds"]; reversionary?: boolean;
  afcs?: AfcsDisplay | null; fd?: PfdState["fd"]; afcsKeys?: boolean; startup?: PfdOptions["startup"];
}>(), {
  unit: "pfd",
  bezel: true,
  reversionary: false,
  afcs: null,
  fd: null,
  afcsKeys: undefined,
  startup: undefined,
});
const emit = defineEmits<{ change: [patch: Partial<FlightState>]; mfd: [patch: Partial<MfdState>]; key: [key: AfcsKey]; aligned: [] }>();
const box = ref<HTMLDivElement>();
let pfd: GlassPfd | undefined;
let mfd: GlassMfd | undefined;

function draw(s: FlightState) {
  const m = props.mfd ?? {};
  // `mfd.radios`, when given, tunes NAV1 and NAV2 to VORs in `mfd.points`.
  const nav = m.radios && tuneNav(m.radios, m.points ?? [], m.lat ?? 0, m.lon ?? 0);
  const groundspeed = m.groundspeed ?? s.ias;
  const { leg, dtk, ete, course, cdiValid } = courseReadout({ ...m, groundspeed, course: s.course, obs: s.obs });
  pfd?.set({
    pitch: s.pitch, roll: s.roll, slip: s.slip, ias: s.ias, tas: s.ias, alt: s.alt, vsi: s.vsi, baro: s.baro,
    heading: s.heading, turnRate: s.turnRate * 3, headingBug: s.headingBug, course, from: s.from, gs: s.gs,
    leg, cdiValid, groundspeed, track: m.track ?? s.heading, altTrend: s.vsi / 10,
    cdiDots: s.cdi * 2, // the PFD's CDI is two dots each side
    bearings: { ...nav?.bearings, ...(leg && { GPS: { id: leg.to, bearing: leg.brg, distance: leg.dis } }), ...(s.adf !== null && { ADF: { id: "", bearing: s.heading + s.adf } }) },
    ...pickKeys(m, ["lat", "lon", "points", "airspaces", "route", "activeLeg", "directFrom", "vtf", "susp", "airports", "procedures", "magVar", "selectedAlt", "minimums"]),
    ...pickKeys(m, ["radios", "comMic", "cdiSource", "navIdent", "navVolume", "comVolume", "failed"]),
    ...pickKeys(s, pfdOnly),
    ...nav && { radios: nav.radios },
    reversionary: props.reversionary, ...m.engine && { engine: m.engine },
    afcs: props.afcs, fd: props.fd,
  });
  mfd?.set({ heading: s.heading, headingBug: s.headingBug, baro: s.baro, alt: s.alt, track: s.heading, ...m, ...nav, course, groundspeed, dtk, ete });
}

onMounted(async () => {
  const lib = await import("glass-cockpit-web");
  if (!box.value) return; // removed while the display bundle was loading
  // Report shared controls even when a host starts with the library defaults.
  const pick = (patch: object, from: object, shared: string[]) =>
    Object.fromEntries(Object.entries(patch).filter(([k]) => k in from || shared.includes(k)));
  const onChange = (patch: object) => {
    if ("aligning" in patch) emit("aligned");
    const back = pick(patch, props.state, pfdOnly);
    if ("course" in back && props.mfd?.cdiSource === "GPS" && props.mfd.route && !props.state.obs) {
      delete back.course;
      draw(props.state); // restore automatic DTK immediately, even if this input changes no host value
    }
    if (Object.keys(back).length) emit("change", back);
    const map = pick(patch, props.mfd ?? {}, [
      "route", "activeLeg", "directFrom", "vtf", "susp", "points", "minimums", "selectedAlt",
      "cdiSource", "radios", "navVolume", "comVolume", "navIdent",
    ]);
    if (Object.keys(map).length) emit("mfd", map);
  };
  const onInput = ({ control }: { control: string }) => (lib.AFCS_KEYS as readonly string[]).includes(control) && emit("key", control as AfcsKey);
  if (props.unit === "mfd") mfd = new lib.GlassMfd(box.value!, { bezel: props.bezel, onChange, onInput, afcsKeys: props.afcsKeys });
  else pfd = new lib.GlassPfd(box.value!, { bezel: props.bezel, onChange, vspeeds: props.vspeeds, onInput, afcsKeys: props.afcsKeys, startup: props.startup });
  if (pfd && !pfd.aligning) emit("aligned"); // `startup: 0`: the PFD has nothing to report, so say it here
  draw(props.state);
});
onUnmounted(() => (pfd?.destroy(), mfd?.destroy()));

const pfdOnly = ["xpdr", "obs", "brg1", "brg2", "vspeedsOn"];
const pickKeys = (o: object, keys: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => keys.includes(k)));
watch(() => [{ ...props.state }, props.mfd, props.reversionary, props.afcs, props.fd], () => draw(props.state), { deep: true });
</script>

<template>
  <div ref="box" class="glass" :class="{ bezel }"></div>
</template>

<style scoped>
  .glass { aspect-ratio: 4 / 3; background: #000; }
  .glass.bezel { aspect-ratio: 1407 / 918; background: none; }
  .glass :deep(svg) { display: block; width: 100%; height: auto; }
</style>
