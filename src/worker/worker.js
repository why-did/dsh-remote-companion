import {pendingClick,validRef} from '../alert-click.js'

// No fetch handler. The worker never intercepts the DSH interface.
self.addEventListener('push',event=>{
  let payload
  try {payload=event.data.json()} catch {}
  const kind=payload?.kind
  const zh=self.navigator.language.startsWith('zh')
  const labels=zh ? {
    finished:'任务已完成', failed:'任务失败或受阻', approval:'需要批准', question:'需要你的回复', test:'测试通知已送达'
  } : {
    finished:'Task finished', failed:'Task failed or was blocked', approval:'Approval needed', question:'Your input is needed', test:'Test notification received'
  }
  const known=typeof kind==='string' && Object.hasOwn(labels,kind)
  const ref=known && kind!=='test' && validRef(payload.ref) ? payload.ref : null
  const title=known ? labels[kind] : 'DeepSeek Harness'
  event.waitUntil(self.registration.showNotification(title,{
    body:zh?'轻触打开 DeepSeek Harness':'Tap to open DeepSeek Harness',
    ...(ref ? {data:{ref},tag:'companion-'+ref} : {})
  }))
})

self.addEventListener('notificationclick',event=>{
  const ref=event.notification.data?.ref
  event.notification.close()
  event.waitUntil((async()=>{
    const link=validRef(ref)
    const saved=link && await pendingClick(ref).then(()=>true,()=>false)
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
    const app=windows.find(client=>{
      const url=new URL(client.url)
      return url.origin===self.location.origin && url.pathname==='/'
    })
    if (app) {
      try {
        await app.focus()
        if (link) app.postMessage({type:'companion:open',ref,saved})
        return
      } catch { /* A background window may have closed during focus. */ }
    }
    // Never accept a URL or command from a notification.
    await self.clients.openWindow('/')
  })())
})
