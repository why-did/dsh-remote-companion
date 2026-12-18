import {isDeepStrictEqual} from 'node:util'
import {policy} from './settings.js'

// Cordis resolves the two !!js fields at activation. A changed companion row
// alone does not re-evaluate them. Refresh only a consumer of our expression,
// at most once per configuration. Never edit a DSH-owned configuration row.
function consumer(entry,field) {
  const expression=entry?.options.config?.[field]?.__jsExpr
  return typeof expression==='string' && expression.includes("ctx.get('remoteCompanionAccess')")
}

export function refreshPolicy(owner,access) {
  const entry=owner.fiber.entry
  const store=entry?.parent?.tree?.store
  const {hosts,logoutRealm}=policy(access)
  // A row can be switched off independently of the bundle. In that case its
  // expressions remain installed. Re-evaluate them with the provider absent.
  if (store && access.hostname) owner.effect(()=>()=>{
    setImmediate(async()=>{
      try {
        if (!entry.disabled || store[entry.options.id]!==entry || entry.ctx.get('remoteCompanionAccess')) return
        const connection=store.connection
        const remote=store['remote-connection']
        if (consumer(connection,'trustedHosts') && connection.fiber?.effectiveConfig?.trustedHosts?.includes(access.hostname)) {
          await connection.fiber.restart()
        } else if (consumer(remote,'logoutRealm') && remote.fiber?.effectiveConfig?.logoutRealm===logoutRealm) {
          await remote.fiber.restart()
        }
      } catch { console.warn('Remote Companion could not confirm policy removal. Restart Desktop.') }
    })
  },'Release Companion trust on a standalone row disable')
  let attempted=false
  return ctx=>{
    if (attempted || !store) return
    const connection=store.connection
    const remote=store['remote-connection']
    const expected=[...hosts,...ctx.webStartup.trustedHosts]
    const refreshHost=!isDeepStrictEqual(ctx.connection.trustedHosts,expected)
    const refreshRealm=ctx.remoteConnection.config?.logoutRealm!==logoutRealm
    if (!refreshHost && !refreshRealm) return
    if ((refreshHost && !consumer(connection,'trustedHosts')) ||
        (refreshRealm && !consumer(remote,'logoutRealm'))) return
    // The Remote provider also reloads when its Connection dependency changes.
    const target=refreshHost?connection:remote
    attempted=true
    ctx.effect(()=>{
      const task=setImmediate(async()=>{
        try {
          if (entry.fiber?.ctx.fiber!==owner.fiber || store[target.options.id]!==target) return
          await target.fiber?.restart()
        } catch { /* The settings page reports the actual active configuration. */ }
      })
      return ()=>clearImmediate(task)
    },'Re-evaluate the active DSH access policy')
  }
}
