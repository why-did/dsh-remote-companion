# Contributing

Run `npm ci --ignore-scripts` and `npm run verify` before submitting a change. Include a regression test for changes to trust checks, pairing or event handling. Use synthetic addresses under `example.org` or `example.ts.net`. Do not include generated bundles, credentials, machine-specific configuration or personal research notes.

Keep transport handling separate from authentication. New transports must remain opt-in. Document any real-device testing separately from unit and build checks.
