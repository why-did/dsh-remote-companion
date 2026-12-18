import { readFileSync } from 'node:fs'
import { ECDH, randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'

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
  function cancel(id) { clearTimeout(pending.get(id)); pending.delete(id) }
  function wait(id, kind) {
    cancel(id)
    pending.set(id, setTimeout(() => { pending.delete(id); notify(kind) }, delay))
  }
  function event(session, {type, data}) {
    const prefix = session.id + ':'
    if (type === 'approval/asked') wait(prefix+'a:'+data.id, 'approval')
    if (type === 'approval/decided') cancel(prefix+'a:'+data.id)
    if (type === 'tool/call' && data.name === 'ask_user_question') wait(prefix+'q:'+data.callId, 'question')
    if (type === 'tool/result') cancel(prefix+'q:'+data.message.toolCallId)
    if (type !== 'turn/end') return
    for (const key of pending.keys()) if (key.startsWith(prefix)) cancel(key)
    if (['subagent','side'].includes(session.header.origin) || session.header.delegationDepth > 0) return
    if (data.reason.kind === 'completed') notify('finished')
    if (['error','blocked','max-tokens'].includes(data.reason.kind)) notify('failed')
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
  const read = async () => (await store.readRecord(record))?.payload
  const modify = async fn => (await store.modifyRecord(record, async old => {
    const state = old?.payload ?? {keys:(await import('web-push')).generateVAPIDKeys(), devices:[]}
    if (closed) return undefined
    return {kind:'grant', payload:{keys:state.keys, devices:fn(state.devices)}}
  }))?.payload
  const remove = device => modify(rows => rows.filter(r =>
    r.origin!==activeOrigin || r.id!==device.id || !sameSubscription(r.sub,device.sub)))
  let closed = false
  async function deliver(state, device, kind) {
    if (closed || device.origin!==activeOrigin) return false
    try {
      const sendNotification=sender??(await import('web-push')).sendNotification
      if (closed) return false
      await sendNotification(subscription(device.sub), JSON.stringify({kind}), {
        vapidDetails:{...state.keys, subject:device.origin}, TTL:300, urgency:'high', timeout:10000
      })
      return true
    } catch (err) {
      if (!closed && [404,410].includes(err.statusCode)) await remove(device)
      return false
    }
  }
  async function broadcast(kind) {
    const state = await read()
    if (!closed && state) await Promise.allSettled(state.devices.filter(d=>d.origin===activeOrigin).map(d => deliver(state,d,kind)))
  }
  const events = observe(kind => { void broadcast(kind).catch(()=>console.warn('Mobile push: storage unavailable')) })
  ctx.on('session/event',events.event,{global:true})
  ctx.effect(()=>()=>{closed=true;events.stop()},'Stop mobile alerts')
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
      if (!['key','status','enable','disable','test','clear'].includes(input.action)) return send(400)
      if (['enable','disable','test'].includes(input.action) || input.subscription) sub = subscription(input.subscription)
    } catch { return send(400) }
    try {
      if (input.action === 'key') return send(200,{key:(await modify(rows=>rows)).keys.publicKey})
      if (input.action === 'clear') { await modify(()=>[]); return send(200) }
      if (input.action === 'disable') {
        await modify(rows=>rows.filter(d=>d.origin!==origin || !sameSubscription(d.sub,sub)))
        return send(200)
      }
      if (input.action === 'enable') {
        const state = await modify(rows=>{
          const other = rows.filter(d=>d.origin!==origin || d.sub.endpoint!==sub.endpoint)
          return other.length >= 16 ? rows : [...other,{id:randomUUID(),sub,origin}]
        })
        return send(state.devices.some(d=>d.origin===origin && d.sub.endpoint===sub.endpoint)?200:409)
      }
      const state = await read()
      const device = state?.devices.find(d=>d.origin===origin && sameSubscription(d.sub,sub))
      if (input.action === 'status') return send(200,{enabled:!!device,count:state?.devices.length ?? 0})
      if (!device) return send(404)
      return send(await deliver(state,device,'test')?200:502)
    } catch { return send(503) }
  })
}
