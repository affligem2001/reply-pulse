# Reply Pulse 0.2.1

Standalone, opt-in Hermes Desktop plugin for the redesigned Agents sidebar. The default highlights the expanded agent heading in green for ten seconds (seven cycles), then stays steady until the canonical Bot Chat is read. It does not mark messages read. This build uses unsupported Desktop internals. See COMPATIBILITY.md before installing.

## Install the beta

[Download Reply Pulse 0.2.1](https://github.com/affligem2001/reply-pulse/releases/download/v0.2.1/reply-pulse-0.2.1-standalone.zip) | [MIT licence](LICENSE)

Extract the `agent-reply-ring` folder into `desktop-plugins` inside your local Hermes home (usually `~/.hermes` or `%LOCALAPPDATA%\hermes` on Windows). Enable Reply Pulse in Desktop under Plugins. Use Bot Mode with the redesigned Agents sidebar and expand an agent to see highlights. No backend changes are needed.

## Verification and upgrades

1. Verify the standalone ZIP against the separately reviewed SHA-256 in RELEASE.md. Extract to a staging directory and verify the `agent-reply-ring` folder contains only `plugin.js` and `LICENSE`. Do not install the source ZIP or run the separate settings-only preview alongside it.
2. Identify the intended client's app-level `desktop-plugins` directory, not a backend or remote profile. Record enablement and back up any existing `agent-reply-ring` folder outside the watched directory. Stop on unexpected local changes. For 0.2.0 verify the old entry SHA-256 `d3196f42eee87fd9be07dabfbc7c14120435cad267647bdbbf7a6cbd7108339d`. For an upgrade from 0.1.3 the expected old plugin.js SHA-256 is `677aab7154af0915cfcfb495d52eebfce3e14f0aff33cc3f793863c0042f6d3c`.
3. Place the `agent-reply-ring` folder under that directory, keeping the same ID. Reload local plugins if needed. Check inventory for Reply Pulse and errors. Enable explicitly for a new installation; preserve the previous switch on upgrade. No backend or permissions change is needed.
4. In Settings > Plugins > Reply Pulse try Preview, then Stop preview. Choose tile, border or avatar ring, preset or custom colour, brightness, speed, 5/10/15/30 seconds or continuous, then steady or stop. Previously identified agents can override colour and enablement. Use defaults clears an override; Reset restores global defaults and clears overrides.

Rollback: disable the plugin. Restore the exact backed-up entry and switch state, or move the newly added folder out of discovery. Reload and check inventory and native sidebar behaviour. Do not delete shared storage. Version 0.1.3 ignores the new preferences.

## Reproduce

From the extracted source directory, run `python -IB build.py` (Python 3, standard library only), then `(cd dist && sha256sum -c SHA256SUMS)`. The builder refuses to replace different artifacts. Use a fresh directory for changes. No dependency install is needed to build.

Tests require a trusted matching Hermes Desktop source checkout with TypeScript available, Node (tested on 26.15.1) and the locked development dependencies (for an isolated fresh test environment: `npm ci --ignore-scripts`). The harness evaluates selected Desktop source with synthetic stores and components. Do not point it at untrusted code.

```sh
export HERMES_DESKTOP_ROOT=/path/to/hermes/apps/desktop
node --check plugin.js
node --test tests/*.test.mjs
python -m zipfile -e dist/reply-pulse-0.2.1-standalone.zip .qa/extracted
ENTRY=.qa/extracted/agent-reply-ring/plugin.js node --test tests/*.test.mjs
```
