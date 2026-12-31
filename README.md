# Reply Pulse

When a bot replies while you're in another chat, its row in the Hermes Desktop sidebar pulses green for ten seconds. If you miss the pulse, the row stays green until you open the chat.

If you'd rather keep it subtle, you can put a ring around the bot's avatar instead of lighting up the whole row. You can also give each bot its own colour or turn the effect off for the chatty ones.

[Download Reply Pulse 0.2.1 beta](https://github.com/affligem2001/reply-pulse/releases/download/v0.2.1/reply-pulse-0.2.1-standalone.zip)

## Install the beta

1. Unzip the download. You'll see a folder called `agent-reply-ring`.
2. Copy that folder into `desktop-plugins` on the computer where you run Hermes Desktop. That's usually `~/.hermes/desktop-plugins` or `%LOCALAPPDATA%\hermes\desktop-plugins` on Windows.
3. Open **Plugins** in Hermes Desktop and switch on **Reply Pulse**. If it isn't listed, run **Reload desktop plugins** from the command palette.

Open **Reply Pulse** settings and click **Preview** to try the colours, border and avatar ring without waiting for a reply.

Reply Pulse works in Bot Mode with the redesigned Agents sidebar. Leave the bots you want to watch expanded. Collapsed bots won't light up.

This is an unofficial plugin. A Hermes update could change the sidebar and break it. [Compatibility notes](COMPATIBILITY.md)

## Updating or removing it

Before updating, move the old `agent-reply-ring` folder somewhere outside `desktop-plugins`. Keep it so you can put it back if you need to. Then follow the steps above.

To stop using Reply Pulse, switch it off under **Plugins**. To remove it, move its folder out of `desktop-plugins` and reload desktop plugins.

<details>
<summary>Build and test from source</summary>

Run `python -IB build.py` with Python 3 to create the ZIPs in `dist`. The build uses the standard library and won't overwrite a different ZIP. Start with a fresh output directory if you've made changes.

To check the downloads, save both ZIPs and `SHA256SUMS` from the [same release](https://github.com/affligem2001/reply-pulse/releases/tag/v0.2.1) in one directory and run `sha256sum -c SHA256SUMS` there.

The tests run parts of Hermes Desktop against simulated chats. Use a trusted [matching Desktop checkout](COMPATIBILITY.md#reproducing-the-021-fixes) with TypeScript installed. The commands below were tested with Node 26.15.1.

```sh
npm ci --ignore-scripts
export HERMES_DESKTOP_ROOT=/path/to/hermes/apps/desktop
node --check plugin.js
node --test tests/*.test.mjs
python -m zipfile -e dist/reply-pulse-0.2.1-standalone.zip .qa/extracted
ENTRY=.qa/extracted/agent-reply-ring/plugin.js node --test tests/*.test.mjs
```

</details>

[MIT licence](LICENSE)
