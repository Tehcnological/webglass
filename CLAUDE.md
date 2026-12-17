# CLAUDE.md (WebGlass)

Standing instructions for Claude Code in this repo. The local folder is `glass-pfd`; the repo is `Tehcnological/webglass` (renamed from `glass-cockpit-web` on 2026-12-15; GitHub redirects the old URLs). Product name WebGlass (that capitalization), package `webglass`, parent brand skycake (always lowercase).

## Project

A browser glass cockpit (PFD, MFD, bezel) ported to TypeScript from FlightGear's FG1000, plus the Vue components instrumentready.com uses (`vue/`). Consumer: `Tehcnological/instrumentready.com`, which installs it as `github:Tehcnological/glass-cockpit-web#<commit>` (pinned in its package.json; the old URL redirects). A pin past the rename gets the package name `webglass`, so its imports change from `glass-cockpit-web/...` to `webglass/...`. Never change instrumentready.com from this repo. Read README.md for the API and NOTICE.md for what came from FlightGear.

WebGlass owns the FAA NASR/CIFP transformations (`src/navdata.ts`, the separate `webglass/navdata` export, never imported by the displays). instrumentready.com owns the downloads, the cycle and the Phoenix cut.

## Hard constraints

- TypeScript. GPL-2.0-or-later, as FlightGear is. Contributions come in under the same license; no copyright assignment. Outside contributors also accept `CLA.md` through CLA assistant (`license/cla`); it covers their contribution only, never the FlightGear-derived code.
- Follow FG1000. Ported code names its Nasal source in the file header. Where the port departs from FG1000, say so in a comment and in the README.
- No runtime dependencies. `vue` stays an optional peer.
- Don't break the install path: `dist/` and `src/svg/` stay committed and current, no `prepare` script. Never edit `src/svg/` by hand.
- Not affiliated with Garmin. Not for navigation or flight use.
- No secrets in the repo. Nothing that bills without Chris's say.

## How Chris works

- Concise and direct. Never use em dashes, in chat or in files.
- Get a visual direction from Chris before building new design.

## Commands

```sh
npm install
npm test          # tsc, then node --test test/
npm run build     # src/fg1000 -> src/svg, then dist/; commit both with the change
npx serve .       # demo at index.html
```

GitHub Actions runs on every PR and every push to main, on standard hosted runners, free because this repo is public. It fails if `dist/` or `src/svg/` is stale. See "CI" in README.md.

When public API, controls or the "Not ported" list change, update README.md and CHANGELOG.md in the same PR.

Commit as `git -c user.name="Christopher DeFoe" -c user.email="243516562+Tehcnological@users.noreply.github.com"`.
