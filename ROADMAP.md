# DSH Remote Companion roadmap

Make it easy to leave the Mac running, see which agents need attention, and respond from a phone. Keep the existing DSH Desktop sessions and permissions as the source of truth. The mobile interface should work well on iPhone and Android without requiring a native app.

The local alpha.6 preview combines notification links, per-browser alert preferences and recent activity. The next step is to verify these on real phones before building a mobile agent dashboard and unified approval inbox. The milestones below are proposals.

## Previously tested three-plugin prototype

- Private HTTPS access to the running Desktop instance through Tailscale Serve, with automatic detection of the local DSH port.
- Browser pairing through DSH. Paired browsers currently receive full owner access.
- Optional Web Push for completed turns, failures, approvals and questions. Alerts contain only the event type and open DSH rather than a particular session.
- Per-browser enable, disable and test controls, plus an option to stop notifications on all devices.

## v1.1 — Notifications that open the right conversation

**Goal:** Tap an alert and land where action is needed, even when the mobile app was closed.

- [x] Open the originating conversation from completion and failure alerts.
- [x] Check pending requests against DSH and flag resolved or unconfirmed requests.
- [x] Handle an existing app window and a cold launch. Check access after sign-in.
- [ ] Verify navigation and request visibility on real phones, including across workspaces.
- [ ] Keep generic lock-screen text as the default. Offer opt-in session title previews per device.
- [x] Let each browser choose event categories.
- [ ] Mute individual sessions.
- [x] Add quiet hours with a time zone and an optional exception for requests that need a response.
- [ ] Group repeated alerts and suppress duplicates, including requests resolved before delivery.
- [x] Add notification history with unread indicators, clear controls and a retention limit.

**Acceptance check:** With two sessions running, tap an alert from each while the app is open, backgrounded and closed. Verify that each opens the correct session on iOS and Android. Try an expired login, a deleted session and a request answered on another device. No tap should authorize an operation.

## v1.2 — Mobile dashboard and approval inbox

**Goal:** Know what is running, what finished and what needs a decision without opening every conversation.

### Home and navigation

- [ ] Show live counts for running, waiting, completed and failed sessions. Put requests needing attention first.
- [ ] Group and filter sessions by project, workspace and status. Open a conversation from its card.
- [ ] Show elapsed time, current activity and task progress when DSH supplies reliable data. Use an activity label instead of an invented percentage otherwise.
- [ ] Show connection state and when the dashboard last refreshed. Label stale data while offline.
- [ ] Add touch-friendly bottom navigation: **Home · Sessions · Inbox · More**.

### Unified inbox

- [ ] Gather outstanding approvals and questions across accessible sessions.
- [ ] Show the source workspace, session, requested operation and relevant command or file changes before a decision.
- [ ] Support review, approval, denial and structured answers using the existing DSH permission flow.
- [ ] Refresh when another device acts. Prevent duplicate submissions and distinguish a failed request from an unknown outcome.

### Chat and quick actions

- [ ] Improve typography, scrolling, touch targets, keyboard handling and collapsible tool output on small screens.
- [ ] Add a quick task launcher with saved templates and an explicit workspace selector.
- [ ] Support voice dictation with a chance to edit before sending.
- [ ] Attach photos and screenshots from the phone and preview them before upload.

**Acceptance check:** Start tasks in two workspaces, answer a question in one and review an approval in the other. Confirm the inbox updates on both devices and no action is applied to the wrong session.

## v1.3 — Reliability, onboarding and distribution

**Goal:** Make setup and recovery possible without editing configuration files or guessing why the phone disconnected.

- [ ] Add a Desktop **Mobile access** page showing Tailscale connectivity, HTTPS certificate status, DSH compatibility, route health, last heartbeat and push availability.
- [ ] Show the private address with **Copy URL**, **Show QR code**, **Run diagnostics** and **Restart service** controls. Keep login credentials out of ordinary address QR codes.
- [ ] Offer short-lived, one-use QR pairing with explicit owner confirmation. Show paired devices, connection state and last activity; support revocation and associated push cleanup.
- [ ] Recover from Mac sleep, network changes and Desktop restarts. Verify the current port and route ownership before reconnecting. Never overwrite unrelated Serve or Funnel routes.
- [ ] Detect skipped or incompatible plugins after DSH updates. Report the running version, affected component and safe recovery steps without bypassing compatibility checks.
- [x] Build one npm archive with runtime Tailscale detection, explicit opt-in and status controls. Keep local directory installation available.
- [ ] Verify a clean Desktop install, restart, upgrade and removal with real devices. Review the exact archive and permissions before publishing.

**Acceptance check:** Restart DSH with a different port, disconnect and reconnect Tailscale, and test an occupied route and incompatible plugin. The dashboard should either confirm recovery or identify the next corrective action.

## v2.0 — Multiple hosts and remote review

**Goal:** Manage more than one Mac and review results without unnecessarily granting control.

- [ ] Add a host switcher with separate identities, connection states and notification destinations. Keep credentials isolated by host.
- [ ] Browse permitted workspace files, preview generated outputs and review Git diffs in a mobile layout.
- [ ] Add token and cost reporting by session, project and day. Clearly distinguish measured usage from estimated cost.
- [ ] Introduce read-only monitoring and scoped permissions enforced on the host, not just by hiding buttons.
- [ ] Evaluate dedicated iOS and Android clients against the remaining limitations of the web app before committing to native development.

**Acceptance check:** Connect two hosts, open a notification from each and verify correct routing. Confirm a read-only device cannot send messages, approve tools or modify files, even through direct API requests.

## Privacy and security rules for every milestone

- Restrict remote access to trusted devices on a private network. Do not enable public forwarding or weaken DSH authentication or origin checks.
- Require authenticated, in-app review for sensitive actions. Never approve directly from a lock-screen notification.
- Keep credentials, subscriptions, real hostnames and personal session data out of the public repository and diagnostic exports.
- Make notification previews opt-in. Do not include raw prompts, tool output, commands or secrets in push payloads.
- Test on both iOS Home Screen web apps and Android Chrome, including over cellular with Wi-Fi off.
