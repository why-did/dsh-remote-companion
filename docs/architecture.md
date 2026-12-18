# Architecture

One package and one Cordis entry, with separate host and browser entry points. The build generates the DSH manifest, configuration patch, browser module, server module and worker. React comes from DSH. TypeScript covers the entry points and configuration contract; the original feature modules are JavaScript during migration.

## Experimental transport selection

The build currently chooses a transport because DSH reads the trusted-host list at startup. These are development fixtures, not a one-click release. A configured build requires an absolute path to a **new directory outside the repository**. Treat that directory as private. It contains the exact hostname. Build commands do not install or run the result.

```sh
node scripts/build.mjs tailscale mac.example.ts.net "$HOME/companion-tailnet-test"
node scripts/build.mjs custom-https private.example.org "$HOME/companion-proxy-test"
```

- `off` (default): no extra trust, Serve process or push endpoints. This does not stop a different proxy already running on the computer.
- `tailscale`: attempts private foreground Serve on macOS for the configured machine only. The adapter expects the standard `DeepSeek Harness.app` bundle name and `/Applications/Tailscale.app` installation. It requires MagicDNS, HTTPS and no existing routes. No Funnel.
- `custom-https`: no proxy management. Requires a private TLS endpoint on port 443, same-machine IPv4 loopback forwarding, original Host and Origin preserved, and no path prefix. A hostname is not an access control. Enforce private access separately.

Configured builds add one DNS name while preserving startup trusted hosts. The main DSH listener remains on localhost. Before installation, check for other overrides of both `connection` and `remote-connection`. Cordis replaces each row's entire configuration. Preserve any custom settings. The mobile UI uses HTTPS and pairing checks the original host on DSH's inner HTTP connection. Browser login and revocation stay with DSH.

The configured host observes committed session events. Browser subscriptions use the DSH credential store. The worker receives encrypted event categories without prompt text. Notification enrollment and browser login are separate lifecycles. On iPhone use an iOS 16.4+ Home Screen web app. On Android use Chrome.

## Prepare a detached directory

DSH Desktop 0.3.0-rc.4 documents local bundle installation as a link to a directory. Keep that directory intact. A build inside the checkout can find dependencies in a parent directory, which hides missing packages when the build moves.

The default `dist/` includes a no-op host entry and needs no dependency install. The two private builds import `web-push` at host load time. Each contains an `npm-shrinkwrap.json` derived from the source lockfile. In a fresh configured directory, install the production dependencies before attempting to load it. For the examples above, use the command matching the chosen build.

```sh
npm --prefix "$HOME/companion-tailnet-test" ci --omit=dev --ignore-scripts --offline --no-audit --no-fund
npm --prefix "$HOME/companion-proxy-test" ci --omit=dev --ignore-scripts --offline --no-audit --no-fund
```

Offline installation requires the npm cache populated by the source checkout's `npm ci`. These commands replace the selected directory's `node_modules`. Never target a DSH profile. If testing an unpacked archive, run the same step in the extracted package directory. Keep `worker/worker.js` beside the `host/` directory because the configured host reads it relative to `host/index.js`. Never share a configured build or archive.

## Tailscale startup checks

The adapter requires a loopback listener, the configured machine identity, a running backend, an empty Serve configuration and a signed-out DSH pairing page. It rechecks routes and the listener after the login probe. Occupied or unrecognized route state stops startup. A foreground child exit schedules fresh checks after 30 seconds. Disposal cancels pending checks and signals only the child it started. These checks cannot reserve a route atomically or detect every change while the child remains running.

## Desktop device management

The Desktop settings panel subscribes to DSH's Device Hub directory while **Paired devices** is open. It displays the devices DSH currently knows about, which may include browser logins from other sign-in methods. It does not store a device registry or enumerate saved cookies. Last sign-in is the latest login time DSH supplies for a device.

DSH 0.3.0-rc.4 requires an identified caller for device logout. The configured host listens for an admitted Desktop owner during startup and WebSocket upgrades. It checks the server-side Cordis context that created the peer before binding an unbound Desktop peer to Device Hub. This depends on the installed Desktop provider's context layout. No request headers, client flags or submitted identifiers select the local owner. The default no-op host does not register a binding.

The client checks the sign-out grant, excludes the host, caller and pending applicants, and rereads the directory after confirmation. A changed host, caller, target identity or login cancels the action. DSH performs the actual revocation through its credential providers. The client reports partial or unconfirmed results without retrying. Device recognition and end-to-end revocation still require Desktop testing.

### Sign-out across Desktop restarts

DSH 0.3.0-rc.4 normally groups remote logins by listener protocol and port. When Desktop starts on a different port, a browser cookie can still work at the same HTTPS address while the new listener cannot revoke it.

Tailscale and custom HTTPS builds set Remote Connection's `logoutRealm` to `dsh-remote-companion:<hostname>` using the validated DNS name. New pairing and QR logins on this listener keep the same sign-out scope across port changes. Keep the hostname stable across updates. The local-only build leaves DSH's defaults in place.

Existing logins keep their original scope. A change of scope does not migrate credentials, sign anyone out or cancel push subscriptions. Revoke older logins before switching scopes and verify that the browser requires a new pairing.
