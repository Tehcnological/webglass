# Contributing

Issues and pull requests are welcome.

## Before you start

- Bugs and feature requests: open an issue with the template. Check [Not ported](README.md#not-ported) first; anything listed there is known.
- Security problems: see [SECURITY.md](SECURITY.md). Do not open a public issue.
- Larger changes: open an issue first, so we can agree on the approach before you write it.

## Copyright and the contributor agreement

glass-cockpit-web is published under GPL-2.0-or-later, as FlightGear is. By opening a pull request you agree that your change is licensed under GPL-2.0-or-later. Only submit code you wrote or have the right to license that way.

Outside pull requests also need the [Contributor License Agreement](CLA.md). You keep the copyright in your contribution and grant Christopher DeFoe, and any later holder of the agreement, a license to it, including the right to relicense it under open source or proprietary terms; it also stays available under GPL-2.0-or-later. On your first pull request, CLA assistant comments with a link. Read the agreement, sign in with GitHub there and agree, and the `license/cla` check passes. One acceptance covers all of Christopher DeFoe's projects that use the agreement. You must be 18 or older to sign; anyone can open issues. Without that, please open an issue describing the change instead of a pull request.

The agreement covers only what you contribute. This project is a port of FlightGear's FG1000 (Copyright 2018 Stuart Buchanan, see [NOTICE.md](NOTICE.md)), which stays GPL-2.0-or-later and is not Christopher DeFoe's to relicense.

## Making a change

Needs Node 22 or newer.

```sh
npm install
npm test        # tsc, then the unit tests in test/
npm run build   # regenerates src/svg/ and dist/
```

- Commit `dist/` and `src/svg/` with every source change. Sites install this package straight from GitHub without building, and CI fails if they are stale. Do not add a `prepare` script.
- Do not edit `src/svg/`; it is generated from `src/fg1000/` by `scripts/build-svg.mjs`.
- No runtime dependencies. `vue` stays an optional peer.
- Follow FG1000. When you port behaviour from its Nasal code, name the Nasal file in the header comment of the file you change, as the existing files do. Where this port does something FG1000 does not, say so in a comment and in the README.
- Add or update a test in `test/` for logic that can run outside a browser (bezel input, radio tuning, navigation math).
- If you change the public API (`PfdState`, `MfdState`, options, callbacks or exports), update the README.
- Keep `vue/` working for instrumentready.com. CI only checks those files are present, so say in the PR how you checked them.

## Pull requests

One change per pull request, against `main`. CI (`build-and-test`) and the CLA check (`license/cla`) must pass. The PR template lists the checks.
