# Architecture

One npm package supplies the Cordis patch, Host and Client modules, icons, translations and a service worker. DSH supplies React, the active session store, peer authentication, browser pairing and credential persistence. No second application server runs.

## Runtime access policy

A fresh installation permits local pairing only. The host provides `remoteCompanionAccess` before waiting for web services. Its policy supplies an empty list of additional trusted hosts until an owner enables a validated DNS name. The patch uses optional service lookups. DSH can load its own connection providers if the companion is absent.

The Desktop settings panel sends same-origin POST requests to a required-authentication route. The handler verifies DSH's admitted Desktop owner peer, its live server-side provider context, the exact loopback Host, method, JSON type and request header. Desktop validates the app origin and strips it before forwarding. Any Origin header present at the host must match the loopback origin. Browser owners cannot configure the host through this route. A fresh revision protects against stale changes. The host rechecks Tailscale before saving and rejects overlapping edits. The client retries status reads only.

The DSH configuration editor writes the companion's own `access` setting. It stores the selected transport, validated DNS name and enabled flag in local DSH configuration. The package and source files never receive these values. DSH's credential service stores push keys and subscriptions separately. Keep profile configuration and backups private.

Cordis resolves the trusted-host and logout expressions during provider activation. When settings change, the host can refresh the affected consumer once through its existing Cordis fiber. This can briefly reconnect Desktop. The connection list preserves `ctx.webStartup.trustedHosts`. A missing active host or mismatched logout realm prevents the Serve and push modules from starting. Restoring the stock rows on bundle removal releases the policy.

**Compatibility** — The implementation targets the DSH 0.3.0-rc.4 Desktop provider layout, loader and settings editor. Cordis replaces the entire config of an overridden row. The stock `connection` row carries startup authorities and the stock `remote-connection` row has no custom settings. Check other overrides of both rows before installation. An authority independently trusted by DSH can remain trusted after the companion turns off. Stop separately managed proxies yourself.

## Transport lifecycle

- **Tailscale** uses the macOS app's CLI. Detection reads local device status without the peer list and checks for vacant Serve configuration. No command runs on a fresh install until detection or explicit setup. An enabled installation reuses its approved name on startup. A new machine name requires review.
- Before starting a foreground HTTPS route, the adapter checks a loopback listener, the selected machine, a running backend, an empty Serve configuration and a signed-out DSH pairing page. It rechecks routes and the listener after the login probe. The status indicates process startup. Verify reachability from the phone. These checks cannot reserve the route atomically.
- Unexpected exit schedules a fresh check. Disposal cancels outstanding probes and signals only the child the plugin started. The plugin never requests Funnel or resets existing routes.
- **Custom HTTPS** manages no proxy. Use a private TLS endpoint on port 443, same-machine IPv4 loopback forwarding, original Host and Origin, and no path prefix. The operator must secure the proxy and track listener changes.

## Desktop device management

The Desktop-only settings panel subscribes to DSH's Device Hub while **Paired devices** is open. The list reflects DSH's in-memory directory. It can include logins from other sign-in methods. The host can bind an unbound, admitted Desktop owner to Device Hub after checking its server-side Cordis provider. No request headers or submitted identifiers select that owner.

The client checks the sign-out grant and protects the host, current device and pending applicants. It rereads the device list after confirmation. A changed caller, target, identity or login cancels the operation. DSH performs revocation. Check the browser again on partial or unconfirmed outcomes.

### Sign-out across Desktop restarts

DSH normally groups logins by listener protocol and port. For a configured hostname, Remote Connection uses a stable `dsh-remote-companion:<hostname>` logout realm. Pausing access retains that scope without adding the name to trusted hosts. Existing logins keep their original scope. Switching names or upgrading a port-based installation cannot migrate old logins. Revoke them before changing scope.

## Notifications

Delivery uses the current HTTPS origin and only explicitly enrolled subscriptions. A replacement enrollment has a fresh identifier so a delayed provider rejection cannot delete it. Signing out leaves push enrollment intact. The explicit all-device cleanup applies across stored origins.

In alpha.6, each browser can choose categories and a quiet period in its saved time zone. By default all four categories are enabled and quiet hours are off. Approvals and questions can bypass quiet hours only when their categories are enabled. **Send test** bypasses these preferences and stays out of history. DSH stores preferences with the subscription. Use **Refresh** to reload recent events and settings.

The host keeps up to 50 recent events per enrollment in memory, including muted events. Entries expire after 24 hours. Clearing entries invalidates their links. Removing or replacing an enrollment clears its history. Disabling remote access or restarting Desktop clears all recent events.

A push contains a generic category and a random reference unique to that enrollment. The worker opens or focuses the root page. It stores the latest tapped reference and time in browser IndexedDB for use across startup and sign-in. The app consumes the record once and ignores it after five minutes. Without browser storage an open window can still handle the tap directly. A cold launch then opens DSH without a destination.

Resolving an alert requires a signed-in owner on the active origin and the matching push subscription. The client checks the session against DSH's current lists before opening it. Deleted and archived sessions have no fallback destination. DSH controls pending requests and all decisions. If the exact request cannot be confirmed, the client warns the user to check the conversation.

## Distribution

The source manifest stays private. The generated release manifest has an alpha distribution tag, a narrow files list and no lifecycle scripts. Its npm shrinkwrap pins runtime dependencies. The pack check inspects the exact tar members and compares each file to the build. No machine-specific build arguments are accepted.

A linked local directory needs its own production dependencies. For offline development, unpack a reviewed tarball outside the source tree, then run `npm ci --offline --omit=dev --ignore-scripts --no-audit --no-fund` inside its package directory with a populated cache. Never target an existing DSH profile. A local link must keep its source directory intact.

## Integration coverage

A clean Desktop profile loaded an earlier alpha with remote access off. With Custom HTTPS and a separately managed private Tailscale route, an iPhone paired and received a test push. The alpha.6 notification changes have automated coverage and still need real-device checks on iOS and Android.
