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

// In DSH rc.4 a recognized browser gets a public UUIDv8. Provisional
// logins and Desktop use other IDs that can change on the next connection.
function profileCode(id) {
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-8[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)) return ''
  const alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  const bits=BigInt('0x'+id.replaceAll('-','')).toString(2).padStart(128,'0')
  let code=''
  for (let i=0;i<bits.length;i+=5) code+=alphabet[parseInt(bits.slice(i,i+5),2)]
  return code
}

// Both screens see the same owner directory. Extend colliding prefixes
// independently of row order. Never use a display code as a lookup key.
function displayIds(devices) {
  const codes=new Map()
  const counts=new Map()
  for (const {id} of devices) {
    const code=profileCode(id)
    if (!code) continue
    codes.set(id,code)
    for (let n=6;n<code.length;n+=2) {
      const prefix=code.slice(0,n)
      counts.set(prefix,(counts.get(prefix)??0)+1)
    }
  }
  for (const [id,code] of codes) {
    let n=6
    while (counts.get(code.slice(0,n))>1) n+=2
    codes.set(id,code.slice(0,n))
  }
  return codes
}

export function deviceRows(list) {
  if (!validId(list?.hostId) || !Array.isArray(list.devices)) return null
  const {hostId,currentDeviceId}=list
  const rows=[]
  const seen=new Set()
  for (const device of list.devices) {
    if (!validId(device?.id) || seen.has(device.id) || !Array.isArray(device.states)) return null
    seen.add(device.id)
  }
  const ids=displayIds(list.devices)
  for (const device of list.devices) {
    const {id,kind,model,platform,browser,lastLoginAt}=device
    const status=presence(device.states)
    const shortId=status==='pairing' || id===hostId ? undefined : ids.get(id)
    const current=id===currentDeviceId || id===hostId
    const canRevoke=validId(currentDeviceId) && !current && status!=='pairing'
    // Presence may change while the user reads the confirmation. A change in
    // host, caller, target, displayed identity or login requires a fresh choice.
    const key=JSON.stringify([hostId,currentDeviceId,id,kind,model,platform,browser?.name,lastLoginAt,shortId])
    rows.push({key,id,shortId,kind,model,platform,browser:browser?.name,lastLoginAt,status,current,canRevoke})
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
