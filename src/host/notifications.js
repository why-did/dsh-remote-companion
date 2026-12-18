import { readFileSync } from 'node:fs'
import { createHmac, ECDH, randomBytes, randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import {preferences,recentAlerts,settingsFor,shouldAlert} from './alerts.js'

const record = 'dsh-mobile-push/subscriptions-v1'
const providers = new Set(['web.push.apple.com', 'fcm.googleapis.com', 'updates.push.services.mozilla.com'])

export function subscription(value) {
  const {endpoint, keys} = value ?? {}
  if (typeof endpoint !== 'string' || endpoint.length > 2048) throw Error('endpoint')
  const url = new URL(endpoint)
  if (url.protocol !== 'https:' || !providers.has(url.hostname) || url.username || url.password || url.port || url.hash || url.pathname === '/') throw Error('provider')
  if (typeof keys?.auth !== 'string' || typeof keys.p256dh !== 'string' || !/^[\w-]{22}$/.test(keys.auth) || !/^[\w-]{87}$/.test(keys.p256dh)) throw Error('keys')
  const point = Buffer.from(keys.p256dh, 'base64url')
  if (point[0] !== 4) throw Error('point')
  ECDH.convertKey(point,'prime256v1')
  return {endpoint:url.href, keys:{auth:keys.auth, p256dh:keys.p256dh}}
}

// Observe committed events only. Ignore automatic decisions and quick cancellations.
export function observe(notify, delay=1500) {
  const pending = new Map()
  function cancel(id) {
    const item=pending.get(id)
    if (!item) return
    clearTimeout(item.timer)
    item.target.resolved=true
    pending.delete(id)
  }
  function wait(id, kind,sessionId,callId) {
    if (pending.has(id)) return
    const target={sessionId,callId,resolved:false}
    pending.set(id,{target,timer:setTimeout(()=>notify(kind,target),delay)})
  }
  function event(session, {type, data}) {
    const sessionId=session.id
    const prefix = JSON.stringify(sessionId) + ':'
    if (type === 'approval/asked') wait(prefix+'a:'+data.id,'approval',sessionId,data.callId)
    if (type === 'approval/decided') cancel(prefix+'a:'+data.id)
    if (type === 'tool/call' && data.name === 'ask_user_question') wait(prefix+'q:'+data.callId,'question',sessionId,data.callId)
    if (type === 'tool/result') cancel(prefix+'q:'+data.message.toolCallId)
    if (type !== 'turn/end') return
    for (const key of pending.keys()) if (key.startsWith(prefix)) cancel(key)
    if (['subagent','side'].includes(session.header.origin) || session.header.delegationDepth > 0) return
    if (data.reason.kind === 'completed') notify('finished',{sessionId})
    if (['error','blocked','max-tokens'].includes(data.reason.kind)) notify('failed',{sessionId})
  }
  return {event, stop() { for (const key of pending.keys()) cancel(key) }}
}

async function body(req) {
  let text = ''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    text += chunk
    if (text.length > 8192) throw Error('size')
  }
  return JSON.parse(text)
}

function sameSubscription(a,b) {
  return !!b && a.endpoint===b.endpoint && isDeepStrictEqual(a.keys,b.keys)
}

export function startNotifications(ctx, hostname, sender) {
  const worker = readFileSync(new URL('../worker/worker.js', import.meta.url))
  const activeOrigin='https://'+hostname
  const store = ctx.credentials
  const history=recentAlerts()
  // Early enrollments lack an ID. Derive a host-lifetime key across store
  // reads without migrating credentials or exposing a stable fingerprint.
  const localKey=randomBytes(32)
  function enrollmentId({id,origin,sub}) {
    if (id) return id
    return createHmac('sha256',localKey)
      .update(JSON.stringify([origin,sub.endpoint,sub.keys.auth,sub.keys.p256dh]))
      .digest('base64url')
  }
  const read = async () => (await store.readRecord(record))?.payload
  const modify = async fn => (await store.modifyRecord(record, async old => {
    const state = old?.payload ?? {keys:(await import('web-push')).generateVAPIDKeys(), devices:[]}
    if (closed) return undefined
    return {kind:'grant', payload:{keys:state.keys, devices:fn(state.devices)}}
  }))?.payload
  async function remove(device) {
    await modify(rows => rows.filter(r =>
      r.origin!==activeOrigin || r.id!==device.id || !sameSubscription(r.sub,device.sub)))
    history.clear(enrollmentId(device))
  }
  let closed = false
  async function deliver(state, device, kind, target) {
    if (closed || device.origin!==activeOrigin) return false
    try {
      const silent=target && !shouldAlert(settingsFor(device),kind,Date.now())
      const ref=target ? history.add(enrollmentId(device),kind,target,silent) : undefined
      if (silent) return false
      const sendNotification=sender??(await import('web-push')).sendNotification
      if (closed || target?.resolved) return false
      await sendNotification(subscription(device.sub), JSON.stringify({kind,ref}), {
        vapidDetails:{...state.keys, subject:device.origin}, TTL:300, urgency:'high', timeout:10000
      })
      return true
    } catch (err) {
      if (!closed && [404,410].includes(err.statusCode)) await remove(device)
      return false
    }
  }
  async function broadcast(kind,target) {
    const state = await read()
    if (!closed && state && !target.resolved) await Promise.allSettled(state.devices.filter(d=>d.origin===activeOrigin).map(d => deliver(state,d,kind,target)))
  }
  const events = observe((kind,target) => { void broadcast(kind,target).catch(()=>console.warn('Mobile push: storage unavailable')) })
  ctx.on('session/event',events.event,{global:true})
  ctx.effect(()=>{
    const timer=setInterval(history.prune,60*60*1000)
    timer.unref()
    return ()=>{closed=true;clearInterval(timer);events.stop();history.reset()}
  },'Stop mobile alerts')
  const route = (path, handler) => ctx.effect(()=>ctx.webServer.register({kind:'exact',path,auth:'required',handler}),path)
  route('/dsh-push/worker.js',(req,res,peer)=>{
    if (closed || req.headers.host!==hostname || req.method !== 'GET' || peer?.principal?.kind !== 'owner') return res.writeHead(403).end()
    res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}).end(worker)
  })
  route('/dsh-push/manage',async (req,res,peer)=>{
    const send = (code, data={}) => res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(data))
    const origin = req.headers.origin
    if (closed || peer?.principal?.kind !== 'owner' || req.method !== 'POST' || req.headers['x-dsh-mobile'] !== '1' ||
        req.headers['content-type'] !== 'application/json' || origin !== 'https://'+req.headers.host ||
        origin !== activeOrigin) return send(403)
    let input, sub
    try {
      input = await body(req)
      if (!['key','status','enable','disable','test','clear','feed','preferences','open','read','dismiss'].includes(input.action)) return send(400)
      if (!['key','status','clear'].includes(input.action) || input.subscription) sub = subscription(input.subscription)
      if (input.action==='preferences') {
        if (typeof input.revision!=='string' || !input.revision) return send(400)
        input.preferences=preferences(input.preferences)
      }
      if (input.action==='open' && typeof input.ref!=='string') return send(400)
      if (['read','dismiss'].includes(input.action) && (!Array.isArray(input.refs) || input.refs.length>50 ||
          !input.refs.every(ref=>typeof ref==='string'))) return send(400)
    } catch { return send(400) }
    try {
      if (closed) return send(503)
      if (input.action === 'key') return send(200,{key:(await modify(rows=>rows)).keys.publicKey})
      if (input.action === 'clear') { await modify(()=>[]); history.reset(); return send(200) }
      if (input.action === 'disable') {
        let removed
        await modify(rows=>rows.filter(d=>{
          if (d.origin!==origin || !sameSubscription(d.sub,sub)) return true
          removed=enrollmentId(d)
          return false
        }))
        history.clear(removed)
        return send(200)
      }
      if (input.action === 'enable') {
        let previous
        const state = await modify(rows=>{
          previous=rows.find(d=>d.origin===origin && d.sub.endpoint===sub.endpoint)
          const other = rows.filter(d=>d.origin!==origin || d.sub.endpoint!==sub.endpoint)
          const device={id:randomUUID(),sub,origin}
          if (previous?.preferences && sameSubscription(previous.sub,sub)) device.preferences=previous.preferences
          return other.length >= 16 ? rows : [...other,device]
        })
        if (previous) history.clear(enrollmentId(previous))
        return send(state.devices.some(d=>d.origin===origin && d.sub.endpoint===sub.endpoint)?200:409)
      }
      const matches=d=>d.origin===origin && sameSubscription(d.sub,sub)
      if (input.action==='preferences') {
        const revision=randomUUID()
        const next=await modify(rows=>rows.map(d=>matches(d) && (d.revision??enrollmentId(d))===input.revision
          ? {...d,preferences:input.preferences,revision} : d))
        return send(next.devices.some(d=>d.revision===revision)?200:409)
      }
      const state=await read()
      if (closed) return send(503)
      const device=state?.devices.find(matches)
      if (input.action === 'status') return send(200,{enabled:!!device,count:state?.devices.length ?? 0})
      if (!device) return send(404)
      if (input.action==='test') return send(await deliver(state,device,'test')?200:502)
      const id=enrollmentId(device)
      if (input.action==='open') {
        const item=history.find(id,input.ref)
        if (!item) return send(404)
        const {sessionId,callId,resolved}=item.target
        return send(200,{sessionId,kind:item.kind,resolved:!!resolved,callId:resolved?undefined:callId})
      }
      if (input.action==='read') history.mark(id,input.refs)
      if (input.action==='dismiss') history.clear(id,input.refs)
      return send(200,{preferences:settingsFor(device),revision:device.revision??id,items:history.list(id)})
    } catch { return send(503) }
  })
}
