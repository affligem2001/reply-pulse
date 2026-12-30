# Compatibility and limits

This is the functional local adapter, not the SDK preview. It is not eligible for [catalog rule 8](https://github.com/NousResearch/hermes-agent/blob/main/plugin-catalog/README.md#admission-policy). No universal Desktop version range is claimed. Check Bot Mode, the redesigned Agents sidebar, plugin storage and settings registration on the actual client. Recheck after every Desktop update.

The [Desktop SDK](https://hermes-agent.nousresearch.com/docs/developer-guide/desktop-plugin-sdk) provides settings and storage. The profile group header slot sits below the heading. SessionStatusDot displays a status; it is not a public unread subscription. This implementation depends on:

- The bundled `hermes-bots` roster query cache keyed by active connection and its `canonical_session` mapping. It does not request chat history or issue a roster fetch.
- A hidden status dot, observed via MutationObserver using rendered class and role. Missing or ambiguous ownership suppresses the effect. Stale cached data or changed semantics can still produce misleading results.
- Scoped CSS `:has()`, `color-mix()`, the group body and header slot, heading, SearchHeldTip's `.portal-agent-collapse-hold` wrapper, expanded button, avatar and name, and the heading's `::after` layer. Layout changes may hide or misplace paint. Adding a header slot can make an otherwise empty group foldable.

A supported replacement needs a read-only canonical unread/read subscription qualified by connection, owning profile and canonical session, with initial state, changes and invalidation, plus a stable expanded heading/avatar decoration API. Neither a generic session slot nor a marker write API is sufficient.

The signal tracks observed transitions, not a message count. Existing unread attaches without replay. More replies while already unread do not restart the clock. Collapsed headings are not painted. Clear on open uses native read acknowledgement; if off, finite pulses can finish after read. Continuous clears on read. Reduced motion has static paint only. Local preferences include connection/profile identifiers for overrides. They do not sync live across windows. No message content is saved, and the plugin adds no telemetry or external service.

## Independent acceptance

The tests use React, selected Desktop source, synthetic owners and timers, and jsdom. They check selectors and parsed media rules, not pixels, focus behaviour or native delivery. In an isolated sandboxed Desktop build confirm a naturally arriving canonical unread on an expanded agent while another chat is active. Check seven cycles, steady state, read acknowledgement, collapse/reopen, same name on another connection, search, keyboard navigation, light/dark themes, OS reduced motion, settings persistence across restart and disable/rollback. Do not use a preview animation as evidence of live unread routing.

## Reproducing the 0.2.1 fixes

The tested Desktop snapshot reports package version 0.0.0 without a Git checkout. No tagged binary or upstream commit was proven. Match these SHA-256 pins relative to apps/desktop/src before comparing results (TypeScript 6.0.3, Node 26.15.1):

```
d35887d33a132d01f5cd7f58d0189daaab20d05382ad0b2682fb6d60bfc1407b  plugins/hermes-bots/data.ts
24a5422c07afedd85f01e220e0796a17181339da23d6217fe1afb9f33f5d2b8c  app/chat/sidebar/use-simplified-agents.ts
cd6298a15e9c2c46a96bbf52d03d2fe9deb41a878274cdc3bbe91d637c9c4986  app/chat/sidebar/portal/portal-agent-groups.tsx
634699cb0b29d9826a848f9aba7f03f055d35c522cd6131ac55918e177386dcd  app/chat/session-status-dot.tsx
```

Run the README tests with ENTRY pointing to the preserved 0.2.0 plugin.js, then repeat with the extracted 0.2.1 entry. The old probe settles early at 500 ms and misses a simultaneous unread. With the fix, only machine, backend profile and logical root determine probe identity. The stored ID follows resolved_id; the original timer survives to 9999 ms and settles at 10000 ms. A different root mounts fresh without replay.

The fixture executes the mapping in data.ts:968-985 and mounts the resulting owner with local and fleet heading variants (use-simplified-agents.ts:205,238; portal-agent-groups.tsx:415). A unique target cat with route kitten accepts only the cat owner marker on its machine. Both mounted headings together suppress paint. Duplicate claims, conflicting targets, source loss and cache invalidation must clear old paint. Recovery with existing unread is steady, not a new pulse. This does not detect silent staleness without a host change signal.
