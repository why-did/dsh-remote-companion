# DSH Remote Companion

Use a phone to check work running in DeepSeek Harness Desktop. This unofficial project combines browser pairing, optional private HTTPS access and Web Push in one DSH bundle. The Mac runs the agents; there is no separate conversation store.

**Development preview.** This bundle has not yet been validated in a clean DSH profile or on phones. Do not install it alongside earlier pairing, Serve or push plugins that share its routes or notification credentials.

## Build and test

Use Node.js 22+ and npm. The initial target is DSH Desktop for macOS, starting at `0.3.0-rc.3`. A matching version range is not proof of compatibility.

```sh
npm ci --ignore-scripts
npm run verify
```

The build produces one DSH package in `dist/`. This default build allows local pairing only. Its host imports without npm dependencies, adds no trusted hostname and starts no network service. The repository root is for development. No command above installs a plugin, signs in to a provider or edits a DSH profile.

Experimental remote builds need a separate [runtime dependency installation](docs/architecture.md#prepare-a-detached-directory) in their private output directory. Offline checks cover importing the packaged host through a directory link. Desktop activation and the visible pairing flow still need testing.

## How it fits together

| Component | Responsibility |
| --- | --- |
| Desktop settings | Match a browser's code to one pending DSH pairing request. |
| Host | Read the current DSH listener, manage the selected transport and observe session events. |
| Paired browser | Opt in to notifications, send a test and revoke subscriptions. |
| Service worker | Display generic alerts and open DSH on tap. |

**A paired browser has full owner access.** Review [security notes](SECURITY.md) before testing. See [architecture](docs/architecture.md) for build modes and [the roadmap](ROADMAP.md) for planned features. Runtime configuration and onboarding are still in development.

This project is not affiliated with DeepSeek or Tailscale. npm publishing is disabled pending release review.

## License

[MIT](LICENSE)
