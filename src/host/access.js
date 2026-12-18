import {randomUUID} from 'node:crypto'
import {localOrigin} from '../local-origin.js'
import {desktopOwner,registerDesktopDevice} from './desktop-device.js'
import {settings,validHost,policy} from './settings.js'
import {detectTailscale,startTailscale} from './tailscale.js'
import {startNotifications} from './notifications.js'

function phaseFor(event) {
  switch(event) {
    case 'loaded': case 'starting': return 'starting'
    case 'started': return 'started'
    case 'route occupied or unknown': return 'occupied'
    case 'not signed in': return 'signedOut'
    case 'not Desktop': return 'platform'
    default: return 'retrying'
  }
}

// rc.4 exposes these values on the running providers. Refuse to launch if
// another patch won, or the runtime layout changed since this was tested.
export function effective(ctx,access) {
  const hosts=ctx.connection.trustedHosts
  return Array.isArray(hosts) && hosts.includes(access.hostname) &&
    ctx.remoteConnection.config?.logoutRealm===policy(access).logoutRealm
}

export function startCompanion(owner,ctx,access,io={}) {
  const entry=owner.fiber.entry
  const lifecycle=new AbortController()
  const revision=randomUUID()
  const detect=io.detect??detectTailscale
  const {enabled,transport,hostname}=access
  let phase='off',writing=false
  registerDesktopDevice(ctx)
  ctx.effect(()=>()=>lifecycle.abort(),'Stop access configuration')
  ctx.effect(()=>ctx.webServer.register({
    kind:'exact',path:'/dsh-remote-companion/access',auth:'required',
    handler:async(req,res,peer)=>{
      const send=(code,data)=>res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(data))
      const fail=(code,error)=>send(code,{error})
      try {
        const origin=localOrigin(ctx.webServer.getOrigin())
        // rc.4 validates the app origin, then strips it in forwardWebRequest.
        // Still require the server's Desktop peer and exact local authority.
        if (req.method!=='POST' || !desktopOwner(peer) || !origin ||
            (req.headers.origin!==undefined && req.headers.origin!==origin) ||
            req.headers.host!==new URL(origin).host ||
            req.headers['content-type']!=='application/json' || req.headers['x-dsh-companion']!=='1') {
          return fail(403,'denied')
        }
        let input
        try {
          let text=''
          req.setEncoding('utf8')
          for await (const chunk of req) {
            text+=chunk
            if (text.length>1024) return fail(413,'invalid')
          }
          input=JSON.parse(text)
        } catch { return fail(400,'invalid') }
        const editor=owner.get('configEditor')
        const editable=!!entry && typeof editor?.edit==='function'
        if (input?.action==='status') return send(200,{...access,editable,phase,revision})
        if (!editable) return fail(409,'readOnly')
        if (writing || lifecycle.signal.aborted || input?.revision!==revision) return fail(409,'changed')
        const signal=AbortSignal.any([lifecycle.signal,peer.signal,AbortSignal.timeout(15000)])
        if (input.action==='detect' && !enabled) {
          const result=await detect(signal)
          if (result.error) return fail(409,result.error)
          return send(200,{hostname:result.hostname})
        }
        let next
        if (input.action==='disable' && enabled) {
          next={...access,enabled:false}
        } else if (input.action==='enable' && !enabled) {
          if (!validHost(input.transport,input.hostname)) return fail(400,'invalid')
          next={enabled:true,transport:input.transport,hostname:input.hostname}
        } else return fail(409,'changed')
        writing=true
        try {
          if (next.enabled && next.transport==='tailscale') {
            const result=await detect(signal)
            if (result.error) return fail(409,result.error)
            if (result.hostname!==next.hostname) return fail(409,'changed')
          }
          signal.throwIfAborted()
          await editor.edit(entry,current=>{
            signal.throwIfAborted()
            const before=settings(current.access)
            if (before.enabled!==enabled || before.hostname!==hostname || before.transport!==transport) {
              throw Error('Settings changed')
            }
            return {...current,access:next}
          })
          // Recomposition can disconnect the caller. The UI reads fresh state.
          return send(200,{saved:true})
        } finally { writing=false }
      } catch { return fail(503,'saveFailed') }
    }
  }),'Desktop remote access settings')

  if (!enabled) {
    if (hostname && ctx.connection.trustedHosts?.includes(hostname)) phase='stillTrusted'
    return
  }
  let origin
  try { origin=localOrigin(ctx.webServer.getOrigin()) } catch { /* Listener unavailable. */ }
  if (!origin || !effective(ctx,access)) {
    phase='conflict'
    return
  }
  const notify=io.notify??startNotifications
  notify(ctx,hostname)
  if (transport==='custom-https') phase='custom'
  else {
    phase='starting'
    const serve=io.serve??startTailscale
    serve(ctx,hostname,event=>{phase=phaseFor(event)})
  }
}
