# DSH Remote Companion

Follow DeepSeek Harness (DSH) sessions, answer questions and review approval requests from your phone’s browser. Your agents keep running on your Mac.

Unofficial plugin for macOS. Tested with DSH Desktop `0.3.0-rc.4`.

## Features

- **Pair by QR code** over Tailscale or your own HTTPS proxy (experimental). You can also pair a browser on the same Mac.
- **Manage paired devices** from Desktop. Match short device IDs, rename browsers, check their status or revoke a pairing.
- **Get push notifications** for completed or failed tasks, approval requests and questions. Alerts hide chat content and session titles.
- **Customize alerts in alpha.6** with quiet hours and per-browser preferences. Tap an alert to open its conversation or catch up in **Recent activity**.

## Install in Desktop

The npm release is **alpha.5**. The alpha.6 preview is available in this repository.

1. Open **Plugins → Add plugin → Install a third-party plugin**.
2. Paste `dsh-remote-companion@0.1.0-alpha.5`, then install and enable it.
3. Restart DSH if prompted. Open **Settings → Remote Companion**.

Remote access is off by default. **Paired browsers get full owner access to your sessions and tools.** Only approve codes from your own devices.

## Connect a phone with Tailscale

1. Connect your Mac and phone to the same Tailscale network. Enable MagicDNS and HTTPS for that network. Keep your Mac awake.
2. In **Mobile access**, choose **Tailscale → Detect Tailscale**. Verify your Mac’s address, then select **Enable remote access → Pair a phone**.
3. Scan the QR code with your phone’s camera or open the displayed HTTPS address. Choose **Request to pair** and keep the page open.
4. Enter the phone’s code on your Mac and select **Approve browser**.

### Optional push notifications

On iPhone or iPad (iOS or iPadOS 16.4+), use Safari’s **Share → Add to Home Screen** first. Open DSH from that icon and pair again if prompted.

On your phone, open **Settings → Mobile notifications → Enable on this device**. Allow notifications and select **Send test** to check delivery.

To stop alerts on a phone, turn them off before revoking its pairing. Signing out leaves push notifications enabled.

## What's new

### 0.1.0-alpha.6 · GitHub preview

- **Open the right conversation.** Tap a task alert to review the session in DSH. Tapping never approves a request.
- **Choose what gets through.** In **Settings → Mobile notifications**, select alert types and quiet hours for this browser. You can let approvals and questions through during quiet hours.
- **Catch up in Recent activity.** Review up to 50 events from the last 24 hours, including muted alerts. Open a conversation, mark all as read or clear the list. Restarting Desktop or turning off remote access also clears it.

Already subscribed? Reopen DSH on your phone and refresh. Existing subscriptions work without signing up again. To test a conversation link, finish a task and tap its alert. **Send test** checks delivery only.

### 0.1.0-alpha.5 · Available on npm

Match your phone’s **Device ID** in **Mobile notifications** with **Paired devices** on your Mac. Choose **Rename** to save a name locally. The sign-out prompt shows both the name and ID.

### 0.1.0-alpha.4 · Included in alpha.5

Scan a QR code to open the private address. You still approve pairing on your Mac.

### 0.1.0-alpha.3

Corrected package metadata and clarified installation instructions. Features are unchanged from alpha.2.

### 0.1.0-alpha.2 · Withdrawn

Removed the separate Phone tab. **Pair a phone** stays under **Mobile access**.

### 0.1.0-alpha.1

Combined local pairing, Tailscale and custom HTTPS in one plugin configurable from Desktop.

### 0.1.0-alpha.0

Introduced browser pairing, device management, remote sign-out and push notifications.

[Security and privacy](https://github.com/why-did/dsh-remote-companion/blob/main/SECURITY.md) · [Configuration](https://github.com/why-did/dsh-remote-companion/blob/main/docs/architecture.md) · [Roadmap](https://github.com/why-did/dsh-remote-companion/blob/main/ROADMAP.md) · [Contributing](https://github.com/why-did/dsh-remote-companion/blob/main/CONTRIBUTING.md) · [MIT license](https://github.com/why-did/dsh-remote-companion/blob/main/LICENSE)
