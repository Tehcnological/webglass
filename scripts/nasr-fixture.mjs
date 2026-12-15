// Builds a benchmark navigation fixture from the FAA's public domain NASR 28-day CSV subscription, through the library's
// own build-time transformations (buildNasr, near), so the benchmark sees what a host would pass to set().
//   node scripts/nasr-fixture.mjs <csv-dir> <zip-sha256> <name> <lat> <lon> <range-nm>
// Writes bench/fixtures/<name>.json. The CSVs come from https://nfdc.faa.gov/webContent/28DaySub/extra/<DD_Mon_YYYY>_CSV.zip.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildNasr, near } from "../dist/navdata.js";

// RFC 4180: quoted fields, doubled quotes, commas and newlines inside quotes.
export function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows;
  return body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

const [dir, sha, name, lat, lon, range] = process.argv.slice(2);
if (!range) { console.error("usage: nasr-fixture.mjs <csv-dir> <zip-sha256> <name> <lat> <lon> <range-nm>"); process.exit(2); }
const files = ["NAV_BASE", "FIX_BASE", "APT_BASE", "APT_RWY", "FRQ", "ILS_BASE", "AWY_SEG_ALT"];
const csv = Object.fromEntries(files.map(f => [f, parseCsv(readFileSync(join(dir, f + ".csv"), "utf8"))]));
const cycle = csv.NAV_BASE[0].EFF_DATE;
const nasr = buildNasr(cycle, csv, []);
const n = near(nasr, { cycle, procedures: [] }, Number(lat), Number(lon), Number(range));
const out = {
  source: { publisher: "FAA NASR 28-day subscription (public domain)", cycle, zipSha256: sha, center: [Number(lat), Number(lon)], rangeNm: Number(range),
    note: "Class B, C and D airspace comes from a shapefile the host builds, so it is absent. Procedures are absent (no CIFP)." },
  points: n.points, airways: n.airways, airports: n.airports.length, stations: n.stations.length,
};
mkdirSync("bench/fixtures", { recursive: true });
writeFileSync(`bench/fixtures/${name}.json`, JSON.stringify(out) + "\n");
const types = {};
for (const p of n.points) types[p.type] = (types[p.type] ?? 0) + 1;
console.log(`${name}: cycle ${cycle}, ${n.points.length} points ${JSON.stringify(types)}, ${n.airways.length} airway runs`);
