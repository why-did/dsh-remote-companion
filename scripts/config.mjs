// Startup works even when the companion is absent, disabled or still loading.
// Neither DSH provider takes a hard dependency on this optional bundle.
export const patch = `- insert:
    - id: remote-companion
      name: dsh-remote-companion
      config: {}
- id: connection
  name: '@deepseek-ai/dsh-client-connection'
  config:
    trustedHosts: !!js "[...(ctx.get('remoteCompanionAccess')?.hosts ?? []), ...ctx.webStartup.trustedHosts]"
- id: remote-connection
  name: '@deepseek-ai/dsh-client-remote-connection'
  config:
    logoutRealm: !!js ctx.get('remoteCompanionAccess')?.logoutRealm
`
