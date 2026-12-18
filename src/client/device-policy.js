// Device Hub identifies a browser profile, which can represent several logins.
function presence(states) {
  if (states.some(s=>s.source==='dsh/admission' && s.status==='pending')) return 'pairing'
  if (states.some(s=>s.source==='dsh/gateway' && s.status==='live')) return 'online'
  if (states.some(s=>s.source==='dsh/admission' && s.status==='preparing')) return 'waiting'
  if (states.length && states.every(s=>s.source==='dsh/gateway' && s.status==='disconnected')) return 'offline'
  return 'unknown'
}

function validId(value) {
  return typeof value==='string' && value.length>0
}

export function deviceRows(list) {
  if (!validId(list?.hostId) || !Array.isArray(list.devices)) return null
  const {hostId,currentDeviceId}=list
  const rows=[]
  const seen=new Set()
  for (const device of list.devices) {
    if (!validId(device?.id) || seen.has(device.id) || !Array.isArray(device.states)) return null
    seen.add(device.id)
    const {id,kind,model,platform,browser,lastLoginAt}=device
    const status=presence(device.states)
    const current=id===currentDeviceId || id===hostId
    const canRevoke=validId(currentDeviceId) && !current && status!=='pairing'
    // Presence may change while the user reads the confirmation. A change in
    // host, caller, target, displayed identity or login requires a fresh choice.
    const key=JSON.stringify([hostId,currentDeviceId,id,kind,model,platform,browser?.name,lastLoginAt])
    rows.push({key,id,kind,model,platform,browser:browser?.name,lastLoginAt,status,current,canRevoke})
  }
  return rows.sort((a,b)=>Number(b.current)-Number(a.current) || (b.lastLoginAt??0)-(a.lastLoginAt??0))
}

// Never retry logout on an ambiguous response. The Host enforces access and
// returns issuer outcomes, including partial revocation and unsupported devices.
export async function revokeDevice(hub, confirmedKey, signal) {
  try {
    signal.throwIfAborted()
    const fresh=await hub.list(signal)
    if (!fresh?.ok) return 'readFailed'
    const target=deviceRows(fresh.value)?.find(row=>row.key===confirmedKey && row.canRevoke)
    if (!target) return 'changed'
    signal.throwIfAborted()
    const result=await hub.requestLogout(target.id,signal)
    if (!result?.ok) return 'unconfirmed'
    const {status,deviceId,issuers,reason}=result.value
    if (status==='rejected') {
      if (reason==='not-found') return 'changed'
      if (reason==='no-known-issuer') return 'unmanaged'
      if (reason==='unsupported') return 'unsupported'
      return 'rejected'
    }
    if (deviceId!==target.id) return 'unconfirmed'
    if (status==='completed') return 'revoked'
    if (status==='failed') return issuers?.some(i=>['partial','revoked'].includes(i.state))?'partial':'failed'
    return 'unconfirmed'
  } catch {
    return 'unconfirmed'
  }
}
