// No fetch handler: this worker never intercepts the DSH interface or caches sessions.
self.addEventListener('push', event => {
  let kind
  try { kind = event.data.json().kind } catch {}
  const zh = self.navigator.language.startsWith('zh')
  const labels = zh ? {
    finished:'任务已完成', failed:'任务失败或受阻', approval:'需要批准', question:'需要你的回复', test:'测试通知已送达'
  } : {
    finished:'Task finished', failed:'Task failed or was blocked', approval:'Approval needed', question:'Your input is needed', test:'Test notification received'
  }
  const title = Object.hasOwn(labels,kind) ? labels[kind] : 'DeepSeek Harness'
  event.waitUntil(self.registration.showNotification(title,{body:zh?'轻触打开 DeepSeek Harness':'Tap to open DeepSeek Harness'}))
})
self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil((async()=>{
    const windows = await self.clients.matchAll({type:'window',includeUncontrolled:true})
    const app = windows.find(client=>new URL(client.url).origin===self.location.origin)
    if (app) return app.focus()
    return self.clients.openWindow('/')
  })())
})
