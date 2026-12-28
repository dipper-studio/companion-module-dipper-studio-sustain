# companion-module-dipper-studio-sustain

Bitfocus Companion module for [sustain](https://sustainapp.music) (Dipper Studio).

Requires **Companion 5.1+** (layered presets, gauges, rotary/LCD).

Talks to the desktop app over **OSC remote control** — TCP + SLIP, PIN auth,
status subscribe. Contract: sustain’s `docs/osc-api.md` (apiVersion 1).

This repo is the Dipper Studio module for sustain. It is **not** listed in the
Companion connection catalog yet.

### Bitfocus listing checklist

Listing is not done. A maintainer still has to:

1. Live-test the module on Companion 5.1+ against a running sustain (TCP, PIN, reconnect, presets).
2. Request a Bitfocus repository for manufacturer-product `dipper-studio-sustain` (Developer Portal + Slack `#module-development`).
3. Push this module to that Bitfocus repo, keeping id, HELP, MIT licence, and workflows.
4. Publish a tagged GitHub release with the packaged `.tgz` on the Bitfocus repo.
5. Submit that version in the Developer Portal and wait for volunteer review.

Do not treat a GitHub release on `dipper-studio/companion-module-dipper-studio-sustain` as a catalog listing.

**Before changing actions / feedbacks / variables / presets or connection
behaviour, read [`docs/handoff.md`](docs/handoff.md)** — definitions here own
`catalog.json` for sustain’s Settings → Companion layouts
(`pnpm companion:catalog` on the sustain side).

## Develop

Requires **Node 26+** and **Yarn 4** (Corepack):

```bash
corepack enable
yarn install
yarn build
```

Point Companion’s **Developer modules path** at the parent folder that contains
this repo (e.g. `~/companion-module-dev/`), then `yarn dev` while iterating.

```bash
yarn lint
yarn package   # dist + companion-module-build zip
yarn release   # bump → commit → tag → push → GitHub release (see below)
```

## Release

Same git version strategy as sustain. From a clean `main` that is not behind
`origin/main`:

```bash
yarn release          # patch (default)
yarn release minor
yarn release major
```

That runs `scripts/release.sh`: bumps `package.json`, commits with the bare
version as the subject, creates annotated tag `v*`, pushes `HEAD` then **only**
that tag (never `--tags`), then `gh release create` so
`.github/workflows/release.yaml` packages the module and attaches the `.tgz`.
`companion/manifest.json` stays at `0.0.0` in git — the pack step copies the
package version into the artifact.

Project conventions for agents live in [`CLAUDE.md`](CLAUDE.md).

## Layout

```
companion/     HELP.md + manifest.json
src/
  main.ts      connection lifecycle
  client.ts    TCP/SLIP + connect/subscribe
  osc.ts       OSC 1.0 + SLIP codec
  actions.ts   buttons
  feedbacks.ts boolean feedbacks
  variables.ts status variables
  presets.ts   Stream Deck starters
  config.ts    host / port / PIN (PIN is a secret)
```
