# DSH Remote Companion

Pair a browser with DeepSeek Harness Desktop, manage paired devices, and opt in to private phone access and Web Push. Your Mac runs the agents. The same package works for local pairing, Tailscale and an existing private HTTPS proxy.

**Development preview for macOS and DSH Desktop 0.3.0-rc.4.** Remote access starts off. Each paired browser has **full owner access** to your sessions and tools. Only approve requests from devices you control.

An iPhone paired with a clean Desktop profile and received a test notification using **Custom HTTPS** over Tailscale. Android and the built-in Tailscale setup still need end-to-end testing with this alpha.

## Install in Desktop

Use a trusted release archive or a verified npm version. A source checkout is a development project. It needs a build before DSH can load it.

1. Open **Plugins → Add plugin → Install a third-party plugin** in DSH Desktop.
2. Enter the absolute path to a verified package tarball, or, once published, the exact package name and version such as `dsh-remote-companion@0.1.0-alpha.2`. Check the source and version, then install and enable it.
3. Open **Settings → Remote Companion**. If Desktop requests a restart, reopen it before continuing.

**Before upgrading**, turn off unwanted push subscriptions and revoke old browser logins while the previous installation still manages them. Remove earlier companion plugins that share the same routes. Installing the bundle may reconnect Desktop. If you have customized the DSH `connection` or `remote-connection` rows, check the [configuration notes](https://github.com/why-did/dsh-remote-companion/blob/main/docs/architecture.md) first.

## Connect a phone

1. Install Tailscale on the Mac and phone, connect both to the same private network and enable MagicDNS and HTTPS for that network. Keep the Mac awake.
2. In **Remote Companion → Mobile access**, choose **Tailscale → Detect Tailscale**. Check that the address is your Mac's. Select **Enable remote access**. Desktop may reconnect while applying the change. Existing Serve routes are left alone.
3. Under **Mobile access**, choose **Pair a phone**. Open the displayed HTTPS address on the phone. Request pairing and keep that page open.
4. Enter the code from your phone in Desktop and choose **Approve browser**. Never share the code or use one sent to you.
5. On the phone, open **Settings → Mobile notifications**. Choose **Enable on this device**, allow notifications and use **Send test**. Check that the alert reaches the device.

**iPhone or iPad** — Web Push requires iOS or iPadOS 16.4 or newer. In Safari, use **Share → Add to Home Screen** and open DSH from that icon. Pair from the Home Screen app if it asks you to sign in again. On Android, use Chrome.

For local browser pairing, select **This Mac** and use the displayed loopback address. For an existing private proxy, choose **Custom HTTPS** and enter its DNS name. This experimental option requires your own private access controls, TLS on port 443, forwarding to DSH's IPv4 loopback listener and preservation of Host and Origin. Never expose DSH directly to the public internet.

## Manage access

- **Paired devices** shows known devices, connection state and last sign-in. After a restart you may need to reconnect a browser before it appears. If the list is read-only, check that Desktop recognizes this Mac and permits sign-out.
- Select **Revoke pairing → Confirm revocation** to request sign-out. Verify that the browser requires pairing again. A missing row or a failed request does not prove access was revoked. Stop alerts separately before signing out.
- **Turn off remote access** stops the plugin's foreground Serve process and pauses push delivery. It retains pairings, the last configured name and subscriptions. A separate proxy remains under your control. Confirm it can no longer reach DSH.
- Keep the private hostname stable. New remote logins use it to preserve sign-out across local port changes. Revoke old logins before switching names. If the connection fails, refresh the status, check Tailscale and HTTPS, and look for conflicting routes or DSH configuration overrides.

## Build and verify

Use Node.js 22+ and npm in the source checkout.

```sh
npm ci --ignore-scripts
npm run verify
```

Verification builds `dist/`, packs it offline, and checks the archive contents. To save a checked tarball in an existing output directory, use `node scripts/pack.mjs <output-directory>`. No build step installs into DSH, starts a network route or publishes anything. Keep the source manifest private and distribute only the reviewed archive.

Read the [security notes](https://github.com/why-did/dsh-remote-companion/blob/main/SECURITY.md) before sharing diagnostics. This unofficial project is independent of DeepSeek and Tailscale. Licensed under the MIT License.
