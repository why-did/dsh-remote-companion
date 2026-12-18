import {startCompanion} from './access.js'
import {settings,policy} from './settings.js'
import {refreshPolicy} from './refresh.js'

type Host = {
  provide(name: string, value: ReturnType<typeof policy>): unknown
  inject(deps: string[], setup: (scope: unknown) => void): unknown
}

export const name = 'dsh-remote-companion'

export function apply(ctx: Host, config?: {access?: unknown}) {
  const access=settings(config?.access)
  ctx.provide('remoteCompanionAccess',policy(access))
  const refresh=refreshPolicy(ctx,access)
  ctx.inject(['webStartup','webServer','connection','remoteConnection','credentials'],scope=>{
    refresh(scope)
    startCompanion(ctx,scope,access)
  })
}
