import {randomUUID} from 'node:crypto'

const types=['finished','failed','approval','question']
const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/
const day=24*60*60*1000

function clock(zone) {
  return new Intl.DateTimeFormat('en-GB',{timeZone:zone,hourCycle:'h23',hour:'2-digit',minute:'2-digit'})
}

// Keep the original zone with the schedule. Intl observes daylight saving
// transitions and the host never needs to know the phone's current offset.
export function preferences(input) {
  const {enabled,quiet}=input??{}
  if (!Array.isArray(enabled) || enabled.length>types.length ||
    new Set(enabled).size!==enabled.length || !enabled.every(kind=>types.includes(kind))) throw Error('categories')
  if (quiet===null) return {enabled,quiet:null}
  const {start,end,zone,allowRequests}=quiet??{}
  if (![start,end].every(t=>typeof t==='string' && time.test(t)) || start===end ||
    typeof zone!=='string' || !zone || zone.length>80 || typeof allowRequests!=='boolean') throw Error('schedule')
  return {enabled,quiet:{start,end,allowRequests,zone:clock(zone).resolvedOptions().timeZone}}
}

export function settingsFor(device) {
  return device.preferences??{enabled:types,quiet:null}
}

export function shouldAlert({enabled,quiet},kind,at) {
  if (!enabled.includes(kind)) return false
  if (!quiet || (quiet.allowRequests && ['approval','question'].includes(kind))) return true
  const local=clock(quiet.zone).format(at)
  const {start,end}=quiet
  return start<end ? local<start || local>=end : local<start && local>=end
}

// A link is only a lookup key, never a capability. Keep the recent list and
// destinations together in memory on this host, scoped to one enrollment.
// Session, workspace and request identifiers never enter the push payload.
export function recentAlerts(now=Date.now) {
  const rows=new Map()
  function prune() {
    const cutoff=now()-day
    for (const [id,items] of rows) {
      while (items.length && items.at(-1).at<=cutoff) items.pop()
      if (!items.length) rows.delete(id)
    }
  }
  function get(id) {
    prune()
    return rows.get(id)??[]
  }
  return {
    add(id,kind,target,silent) {
      const items=get(id)
      const ref=randomUUID()
      items.unshift({ref,kind,target,at:now(),read:false,silent})
      items.length=Math.min(items.length,50)
      rows.set(id,items)
      return ref
    },
    list(id) {
      return get(id).map(({ref,kind,target,at,read,silent})=>({
        ref,kind,at,read,silent,sessionId:target.sessionId,resolved:!!target.resolved
      }))
    },
    find(id,ref) {return get(id).find(item=>item.ref===ref)},
    mark(id,refs) {
      for (const item of get(id)) if (refs.includes(item.ref)) item.read=true
    },
    clear(id,refs) {
      if (!refs) rows.delete(id)
      else rows.set(id,get(id).filter(item=>!refs.includes(item.ref)))
    },
    reset() {rows.clear()},
    prune
  }
}
