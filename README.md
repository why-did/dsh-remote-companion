# DSH Remote Companion

Use your phone’s browser to follow DeepSeek Harness (DSH) sessions, answer questions and review approval requests. Your agents keep running on your Mac.

Unofficial plugin for macOS. Tested with DSH Desktop `0.3.0-rc.4`.

## Features

- **Connect privately** over Tailscale or your own HTTPS proxy (experimental). You can also pair a browser on the same Mac.
- **Manage paired devices** from Desktop. Check connection status and last sign-in, or revoke a pairing.
- **Get push notifications** for completed or failed tasks, approval requests and questions. Alerts omit chat content.

## Install in Desktop

1. Open **Plugins → Add plugin → Install a third-party plugin**.
2. Paste `dsh-remote-companion@0.1.0-alpha.3`, then install and enable it.
3. Restart DSH if prompted. Open **Settings → Remote Companion**.

Remote access is off by default. **Paired browsers get full owner access to your sessions and tools.** Only approve codes from your own devices.

## Connect a phone with Tailscale

1. Connect your Mac and phone to the same Tailscale network. Enable MagicDNS and HTTPS for that network. Keep your Mac awake.
2. In **Mobile access**, choose **Tailscale → Detect Tailscale**. Verify your Mac’s address, then select **Enable remote access → Pair a phone**.
3. Open the displayed HTTPS address on your phone. Choose **Request to pair** and keep the page open.
4. Enter the phone’s code on your Mac and select **Approve browser**.

### Optional push notifications

On iPhone or iPad (iOS or iPadOS 16.4+), use Safari’s **Share → Add to Home Screen** first. Open DSH from that icon and pair again if prompted.

On your phone, open **Settings → Mobile notifications → Enable on this device**. Allow notifications and select **Send test**. Revoking a pairing leaves alerts on, so turn them off separately.

## What's new

### 0.1.0-alpha.5 · Preview

Match your phone’s **Device ID** in **Mobile notifications** with **Paired devices** on your Mac. Choose **Rename** to save a name locally. The sign-out prompt shows both the name and ID.

### 0.1.0-alpha.4 · Preview

Scan a QR code to open the private address. You still approve pairing on your Mac.

### 0.1.0-alpha.3 · Available on npm

Corrected package metadata and clarified installation instructions. Features are unchanged from alpha.2.

### 0.1.0-alpha.2 · Withdrawn

Removed the separate Phone tab. **Pair a phone** stays under **Mobile access**.

### 0.1.0-alpha.1

Combined local pairing, Tailscale and custom HTTPS in one plugin configurable from Desktop.

### 0.1.0-alpha.0

Introduced browser pairing, device management, remote sign-out and push notifications.

[Security and privacy](https://github.com/why-did/dsh-remote-companion/blob/main/SECURITY.md) · [Configuration](https://github.com/why-did/dsh-remote-companion/blob/main/docs/architecture.md) · [Contributing](https://github.com/why-did/dsh-remote-companion/blob/main/CONTRIBUTING.md) · [MIT license](https://github.com/why-did/dsh-remote-companion/blob/main/LICENSE)
