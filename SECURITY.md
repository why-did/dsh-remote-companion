# Security and privacy

- Pairing grants owner access to sessions and tools. Approve only codes shown on your own devices. Never post a login link or code.
- Keep DSH on loopback. Do not expose it with public port forwarding or Funnel. Restrict remote access to trusted devices. HTTPS certificates can disclose hostnames through certificate transparency logs.
- Signing out is not push revocation. Stop notifications separately before revoking access. Push providers can observe delivery metadata and the VAPID contact origin. Do not include chat excerpts in notifications.
- In alpha.6, alerts carry a category and a random reference. The browser may save the last tapped reference and time while DSH opens. The host checks owner access and the current subscription before returning a destination. Recent activity includes muted events and stays in Desktop memory for up to 24 hours. Clear it from **Mobile notifications** to invalidate the corresponding links.
- Do not run the prototype and consolidated bundle together. Before migration, verify the target DSH version and prepare a rollback. The new bundle has not been audited.
- Share only sanitized reproductions. Report vulnerabilities privately to the maintainer, not through a public issue. Never include credentials, live hostnames, personal logs or subscription endpoints.
