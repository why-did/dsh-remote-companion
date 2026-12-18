import {deviceRows} from './device-policy.js'
import {alertLocales,createAlertSettings} from './alert-settings.js'
import {connectAlerts} from './alert-navigation.js'

export function createPanel(require) {
    const React=require('react')
    const {createElement:h,useState,useEffect}=React
    const {Preferences,Activity}=createAlertSettings(React)
    const en={...alertLocales.en,title:'Mobile notifications', intro:'Get alerts for finished tasks, failures, approvals and questions across your sessions.',
      id:'Device ID',match:'Match this ID in Paired devices on your Mac.',waiting:'Waiting for DSH to recognize this browser…',
      noId:'Device ID unavailable. Check your connection and reopen settings.',
      privacy:'Alerts hide chat content. Tap to review in DSH. Turning off remote access pauses delivery. Signing out does not remove your subscription.',
      ios:'On iPhone, use Safari → Share → Add to Home Screen, then reopen DSH from its icon. Requires iOS 16.4 or later.',
      unsupported:'Web Push is unavailable in this browser. Try Chrome on Android or a Home Screen web app on iPhone.',
      blocked:'Allow notifications in your device or browser settings, then try again.', failed:'Could not update notifications. Check your connection and sign-in, then retry.',
      provider:'The push provider rejected the test. Try turning notifications off and on.',
      retry:'Refresh',sending:'Working…',enable:'Enable on this device',disable:'Turn off on this device',cleanup:'Remove old browser subscription',test:'Send test',sent:'Test accepted by the push service. Check your notifications.',
      on:'On for this browser',off:'Off for this browser', count:'Subscribed browsers:',clear:'Stop alerts on all devices',confirm:'Confirm stop for all devices',cancel:'Cancel',
      mismatch:'This subscription uses an older key. Turn it off and enable again.',full:'Device limit reached. Stop old subscriptions first.'}
    const zh={...alertLocales.zh,title:'移动通知',intro:'接收所有会话的完成、失败、审批和提问通知。',privacy:'通知不包含聊天内容，点击后在 DSH 中查看。关闭远程访问会暂停推送。退出登录不会取消订阅。',
      id:'设备 ID',match:'在 Mac 的“已配对设备”中核对此 ID。',waiting:'正在等待 DSH 识别此浏览器…',
      noId:'暂时无法获取设备 ID。请检查连接并重新打开设置。',
      ios:'iPhone 请在 Safari 中选择分享 → 添加到主屏幕，然后从图标重新打开。需要 iOS 16.4 或更高版本。',unsupported:'当前浏览器不支持推送。请使用安卓 Chrome 或 iPhone 主屏幕网页应用。',
      blocked:'请在系统或浏览器设置中允许通知后重试。',failed:'更新失败，请检查网络和登录状态后重试。',provider:'推送服务拒绝测试，请关闭后重新开启。',
      retry:'刷新',sending:'处理中…',enable:'在此设备上启用',disable:'关闭此设备通知',cleanup:'清除旧浏览器订阅',test:'发送测试',sent:'推送服务已接受测试，请查看通知。',on:'当前浏览器已开启',off:'当前浏览器未开启',count:'订阅浏览器数：',clear:'停止所有设备通知',confirm:'确认停止全部通知',cancel:'取消',mismatch:'订阅密钥已更换，请关闭后重新开启。',full:'已达到设备数量上限，请先取消旧订阅。'}
    const scope='/dsh-push/'
    async function api(action,subscription,details={}) {
      const res=await fetch(scope+'manage',{method:'POST',headers:{'Content-Type':'application/json','X-DSH-Mobile':'1'},
        credentials:'same-origin',redirect:'error',cache:'no-store',body:JSON.stringify({...details,action,subscription}),signal:AbortSignal.timeout(20000)})
      if (!res.ok) throw Error(res.status===502?'provider':res.status===409?(action==='preferences'?'changed':'full'):res.status===404?'expired':'failed')
      return res.json()
    }
    async function registration(create) {
      const existing=await navigator.serviceWorker.getRegistration(scope)
      if (existing && existing.scope===location.origin+scope && existing.active?.scriptURL===location.origin+scope+'worker.js') return existing
      if (!create) return null
      const reg=await navigator.serviceWorker.register(scope+'worker.js',{scope,updateViaCache:'none'})
      if (!reg.active) await new Promise((resolve,reject)=>{
        const sw=reg.installing||reg.waiting
        if (!sw) return reject(Error('failed'))
        const timer=setTimeout(()=>reject(Error('failed')),12000)
        function check() {
          if (!['activated','redundant'].includes(sw.state)) return
          clearTimeout(timer);sw.removeEventListener('statechange',check)
          if (sw.state==='activated') resolve(); else reject(Error('failed'))
        }
        sw.addEventListener('statechange',check);check()
      })
      return reg
    }
    function BrowserIdentity({useResource,t}) {
      const directory=useResource('dsh-resource://device-hub/devices')
      const list=directory.status==='live'?directory.value:null
      const id=deviceRows(list)?.find(row=>row.id===list.currentDeviceId)?.shortId
      const waiting=directory.status==='loading' || (list && !list.currentDeviceId)
      return h('div',{role:'status',style:{padding:'10px 12px',borderRadius:10,background:'color-mix(in srgb,currentColor 6%,transparent)'}},
        id ? h('div',null,t('id'),' · ',h('code',{dir:'ltr',style:{fontSize:'1.12em',fontWeight:600,
          letterSpacing:'0.06em',userSelect:'all',overflowWrap:'anywhere'}},id)) : t(waiting?'waiting':'noId'),
        id && h('small',null,t('match')))
    }
    function Panel({t,useResource,open,title,subscribe,close}) {
      const apple=/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1)
      const needsIcon=apple && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches
      const supported=!!(!needsIcon && window.isSecureContext && navigator.serviceWorker && window.PushManager && window.Notification)
      const [busy,setBusy]=useState(true),[message,setMessage]=useState(''),[state,setState]=useState(null),[confirm,setConfirm]=useState(false)
      const [feed,setFeed]=useState(null)
      const [refresh,bump]=useState(0)
      useEffect(()=>subscribe({close,setMessage}),[close,subscribe])
      async function run(action,details) {
        setBusy(true);setMessage('');setConfirm(false)
        try {
          // iOS requires the permission prompt directly inside the tap handler.
          if (action==='enable' && Notification.permission!=='granted' && await Notification.requestPermission()!=='granted') throw Error('blocked')
          const reg=supported?await registration(action==='enable'):null
          let sub=await reg?.pushManager.getSubscription()
          if (action==='enable') {
            const {key}=await api('key')
            const bytes=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0))
            if (sub && sub.options.applicationServerKey && !bytes.every((b,i)=>b===new Uint8Array(sub.options.applicationServerKey)[i])) throw Error('mismatch')
            sub=sub||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes})
            setState(previous=>({...previous,hasLocal:true}))
            await api('enable',sub)
          } else if (action==='disable' || action==='clear') {
            if (action==='clear' || sub) await api(action,sub)
            await sub?.unsubscribe();sub=null
          } else if (action==='test') {
            await api('test',sub);setMessage('sent')
          } else if (action==='preferences') {
            await api(action,sub,details)
            setMessage('saved')
          } else if (action==='read' || action==='dismiss') {
            setFeed(await api(action,sub,details))
            return
          }
          const status=await api('status',sub)
          setState({...status,hasLocal:!!sub})
          setFeed(status.enabled ? await api('feed',sub) : null)
          if (action==='status') bump(n=>n+1)
        } catch(e) { setMessage(['blocked','provider','full','mismatch','changed','expired'].includes(e.message)?e.message:e.name==='NotAllowedError'?'blocked':'failed') }
        finally {setBusy(false)}
      }
      useEffect(()=>{void run('status')},[])
      const button=(label,click,primary=false,disabled=false)=>h('button',{type:'button',disabled:busy||disabled,onClick:click,style:{font:'inherit',fontWeight:primary?600:400,color:'inherit',background:primary?'color-mix(in srgb,currentColor 9%,transparent)':'transparent',border:'1px solid currentColor',borderRadius:10,padding:'10px 14px',minHeight:44,cursor:'pointer',opacity:(busy||disabled) ? 0.6 : 1}},t(label))
      return h('section',{style:{display:'grid',gap:14,maxWidth:600,padding:'12px 8px',lineHeight:1.5,overflowY:'auto'}},
        h('strong',{style:{fontSize:'1.2em'}},t('title')),
        useResource && h(BrowserIdentity,{useResource,t}),t('intro'),
        needsIcon && h('div',null,t('ios')),
        !supported && !needsIcon && h('strong',null,t('unsupported')),
        state && h('div',null,h('strong',null,t(state.enabled?'on':'off')),' · ',t('count'),' ',state.count),
        h('div',{style:{display:'flex',flexWrap:'wrap',gap:10}},
          supported && !state?.enabled && button('enable',()=>run('enable'),true),
          state?.enabled && button('test',()=>run('test'),true),
          state?.hasLocal && button(state.enabled?'disable':'cleanup',()=>run('disable')),
          button('retry',()=>run('status'))),
        h('div',{role:'status'},busy?t('sending'):message?t(message):''),
        h('small',null,t('privacy')),
        state?.enabled && feed && h(Preferences,{key:feed.revision+'-'+refresh,t,feed,run,busy,button}),
        state?.enabled && feed && h(Activity,{t,items:feed.items,run,busy,button,open,title}),
        state?.count>0 && h('div',null,confirm?h('div',null,button('confirm',()=>run('clear')),button('cancel',()=>setConfirm(false))):button('clear',()=>setConfirm(true))))
    }
    return {inject:['slots','locale'],apply(ctx){
      if (location.protocol!=='https:' || location.port) return
      ctx.effect(()=>ctx.locale.register('mobilePush',{en,zh}),'Mobile notification translations')
      const t=ctx.locale.bind('mobilePush')
      ctx.effect(()=>{
        let closed=false,navigatorService,services,notify,latest,panel
        const subscribe=mounted=>{
          panel=mounted
          return ()=>{if (panel===mounted) panel=undefined}
        }
        const notice=key=>{
          latest=key
          if (key) panel?.setMessage(key)
          notify?.(key)
        }
        function AlertNotice() {
          const [message,setMessage]=useState(latest)
          useEffect(()=>{notify=setMessage;return ()=>{notify=undefined}},[])
          useEffect(()=>{
            if (!message) return
            const timeout=setTimeout(()=>notice(''),7000)
            return ()=>clearTimeout(timeout)
          },[message])
          return message ? h('div',{role:'status',style:{position:'fixed',insetInline:14,top:'max(14px, env(safe-area-inset-top))',
            zIndex:1000,margin:'auto',maxWidth:480,padding:'12px 16px',borderRadius:12,background:'CanvasText',
            color:'Canvas',boxShadow:'0 4px 20px #0003',pointerEvents:'none'}},t(message)) : null
        }
        function open(ref) {
          if (navigatorService) return navigatorService.open(ref)
          notice('openFailed')
        }
        function title(id) {
          return services?.get('sessions').list.getSnapshot().byId[id]?.displayTitle
        }
        // Only the active HTTPS origin has an authenticated management route.
        void api('status').then(result=>{
          if (closed || typeof result.enabled!=='boolean') return
          ctx.slots.inject('settings.section',()=>ctx.slots.register({name:'settings.section',id:'mobile-push',order:26,label:()=>t('title')},
            ({useResource,close})=>h(Panel,{t,useResource,open,title,subscribe,close})))
          if (!navigator.serviceWorker) return
          ctx.slots.inject('shell.overlay',()=>ctx.slots.register({name:'shell.overlay',id:'companion-alert-status',order:50},AlertNotice))
          ctx.inject(['sessions','workspaces','uiWorkspace','uiSession','layout'],active=>{
            active.effect(()=>{
              services=active
              const service=connectAlerts(active,registration,api,notice,()=>panel?.close?.())
              navigatorService=service
              return ()=>{
                service.stop()
                if (navigatorService===service) {navigatorService=undefined;services=undefined}
              }
            },'Follow mobile alerts')
          })
        }).catch(()=>{})
        return ()=>{closed=true}
      },'Check mobile notification availability')
    }}
}
