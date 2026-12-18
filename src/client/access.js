import {phoneAddress} from './pairing-policy.js'

export const accessLocales={
  en:{
    access:'Mobile access', heading:'Connect a phone', off:'Remote access is off.',
    intro:'Keep this Mac awake. Sign in to Tailscale on both devices and enable HTTPS for your tailnet.',
    detect:'Detect Tailscale', preview:'Private address', enable:'Enable remote access', disable:'Turn off remote access',
    review:'Check the address before enabling. Desktop may reconnect. Pair only your own devices. A paired browser has full owner access.',
    tls:'Tailscale', proxy:'Custom HTTPS', domain:'Private DNS name',
    proxyInfo:'Experimental. Provide your own private HTTPS proxy on port 443. It must preserve Host and Origin and forward to the loopback listener. This plugin cannot secure or stop that proxy.',
    next:'Pair a phone', push:'After pairing, open Mobile notifications on the phone to opt in. On iPhone, add the site to your Home Screen first.',
    pause:'Turning access off pauses push delivery. It keeps pairings and subscriptions. Revoke old pairings before changing the address.',
    refresh:'Refresh status', busy:'Checking…', saving:'Applying settings… Desktop may reconnect.',
    starting:'Checking the listener and starting Tailscale Serve…',
    started:'Tailscale Serve started. Open the address on your phone to verify access.',
    custom:'Custom HTTPS is configured. Check your private proxy from your phone.',
    conflict:'DSH could not confirm the trusted host or sign-out settings. Remote services have not started. Check for other overrides and restart Desktop.',
    stillTrusted:'Companion is off. Another configuration still trusts this address. Check your proxy and restart Desktop.',
    platform:'Automatic setup requires DSH Desktop and Tailscale on macOS.',
    unavailable:'Cannot read Tailscale. Install the Mac app, sign in and retry.',
    signedOut:'Tailscale is disconnected or the device name changed. Check the Mac’s Tailscale settings.',
    occupied:'Tailscale Serve is already configured or its status is unclear. No route was replaced.',
    retrying:'Serve is unavailable. Check HTTPS, Tailscale and Desktop. The plugin will retry.',
    saveFailed:'Could not confirm the change. Refresh before retrying.',
    changed:'Settings or device identity changed. Refresh and check the address again.',
    denied:'Only the Desktop owner can manage remote access.', readOnly:'Configuration is read-only in this profile.',
    invalid:'Use a lower-case DNS name without a protocol, port or path.',
    offline:'Cannot reach the Desktop settings service. Refresh after Desktop reconnects.'
  },
  zh:{
    access:'移动访问', heading:'连接手机', off:'远程访问已关闭。',
    intro:'保持 Mac 唤醒。在两台设备上登录同一个 Tailscale 网络，并为该网络启用 HTTPS。',
    detect:'检测 Tailscale',preview:'私有地址',enable:'启用远程访问',disable:'关闭远程访问',
    review:'启用前请核对地址。桌面端可能会重新连接。请仅配对您自己的设备。配对的浏览器拥有完整的所有者权限。',
    tls:'Tailscale',proxy:'自定义 HTTPS',domain:'私有 DNS 名称',
    proxyInfo:'实验性功能。请自行提供仅限私网访问的 HTTPS 代理，使用端口 443，保留 Host 和 Origin 并转发到回环地址。插件无法保护或停止此代理。',
    next:'配对手机',push:'配对后在手机上打开“移动通知”并启用。iPhone 请先将网站添加到主屏幕。',
    pause:'关闭访问会暂停推送，保留配对和订阅。更换地址前请先撤销旧配对。',
    refresh:'刷新状态',busy:'检查中…',saving:'正在保存设置，桌面端可能会重新连接。',
    starting:'正在检查监听地址并启动 Tailscale Serve…',started:'已启动 Tailscale Serve，请用手机打开地址以验证。',
    custom:'已配置自定义 HTTPS，请用手机检查私有代理。',
    conflict:'无法确认受信任的主机或退出登录设置，远程服务未启动。请检查其他配置并重启桌面端。',
    stillTrusted:'远程助手已关闭。其他配置仍信任此地址，请检查代理并重启桌面端。',
    platform:'自动设置需要 macOS 版 DSH 桌面端和 Tailscale。',unavailable:'无法读取 Tailscale，请安装 Mac 版并登录后重试。',
    signedOut:'Tailscale 已断开或设备名称已更改，请检查 Mac 的设置。',occupied:'Tailscale Serve 已配置或状态不明，未替换任何路由。',
    retrying:'Serve 不可用。请检查 HTTPS、Tailscale 和桌面端，插件将重试。',saveFailed:'无法确认更改，请刷新后重试。',
    changed:'设置或设备标识已变化，请刷新并重新核对地址。',denied:'只有桌面端所有者可以管理远程访问。',readOnly:'此配置仅可读取。',
    invalid:'请输入小写 DNS 名称，不含协议、端口或路径。',offline:'无法连接桌面设置服务，请在桌面端重新连接后刷新。'
  }
}

export async function accessRequest(input,signal) {
  const response=await fetch('/dsh-remote-companion/access',{
    method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',
    headers:{'Content-Type':'application/json','X-DSH-Companion':'1'},
    body:JSON.stringify(input),signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])
  })
  const result=await response.json()
  if (!response.ok) throw Error(Object.hasOwn(accessLocales.en,result.error)?result.error:'offline')
  return result
}

// A configuration edit can briefly unmount the route. Only repeat reads.
export async function readBack(input,signal,request=accessRequest) {
  for (const delay of [0,300,600,1000,2000]) {
    if (delay) await new Promise(resolve=>setTimeout(resolve,delay))
    signal.throwIfAborted()
    try {
      const status=await request({action:'status'},signal)
      if (status.revision!==input.revision && status.enabled===(input.action==='enable') &&
          (!status.enabled || (status.transport===input.transport && status.hostname===input.hostname))) {
        if (!delay && ['conflict','stillTrusted'].includes(status.phase)) continue
        return status
      }
    } catch { /* Wait for the authenticated control route to reappear. */ }
  }
  throw Error('saveFailed')
}

export function createAccess(React,control) {
  const {createElement:h,useEffect,useRef,useState}=React
  return function Access({t,current,setCurrent,onPair,setSaving}) {
    const [transport,choose]=useState('tailscale')
    const [candidate,setCandidate]=useState('')
    const [busy,setBusy]=useState('')
    const [message,setMessage]=useState('')
    const pending=useRef(null)
    const custom=transport==='custom-https'
    const enabled=current?.enabled
    const canPair=!!phoneAddress(current)
    const name=enabled?current.hostname:candidate
    async function run(action) {
      if (pending.current) return
      const controller=new AbortController()
      const {signal}=controller
      pending.current=controller
      const writing=action==='enable'||action==='disable'
      if (writing) setSaving(true)
      setBusy(writing?'saving':'busy')
      setMessage('')
      try {
        const input={action,revision:current?.revision,...(action==='enable'?{hostname:candidate,transport}:{})}
        let result
        try { result=await accessRequest(input,signal) }
        catch(error) {
          if (!writing || Object.hasOwn(accessLocales.en,error.message)) throw error
        }
        if (signal.aborted) return
        if (action==='detect') setCandidate(result.hostname)
        else if (writing) {
          setCandidate('')
          const status=await readBack(input,signal)
          if (!signal.aborted) setCurrent(status)
        } else setCurrent(result)
      } catch(error) {
        if (signal.aborted) return
        const known=Object.hasOwn(accessLocales.en,error.message)
        setMessage(known?error.message:writing?'saveFailed':'offline')
        if (action==='detect' || error.message==='changed') setCandidate('')
        if (writing || action==='status') setCurrent(null)
      } finally {
        if (!signal.aborted) {
          pending.current=null
          setBusy('')
          if (writing) setSaving(false)
        }
      }
    }
    useEffect(()=>{
      void run('status')
      return ()=>{pending.current?.abort();pending.current=null}
    },[])
    useEffect(()=>{
      if (!current?.enabled || !['starting','started','retrying'].includes(current.phase)) return
      const timer=setInterval(()=>void run('status'),current.phase==='starting'?2000:10000)
      return ()=>clearInterval(timer)
    },[current?.phase])
    const button=(key,click,primary=false,selected)=>h('button',{
      type:'button',disabled:!!busy,'aria-pressed':selected,onClick:click,
      style:{...control,cursor:'pointer',fontWeight:primary||selected?650:400,
        background:primary||selected?'color-mix(in srgb, currentColor 9%, transparent)':'transparent'}
    },t(key))
    const actions=(...items)=>h('div',{style:{display:'flex',flexWrap:'wrap',gap:8}},...items)
    function select(mode) { choose(mode);setCandidate('');setMessage('') }
    return h('div',{style:{display:'grid',gap:12}},
      h('strong',{style:{fontSize:'1.15em'}},t('heading')),
      h('div',{role:'status'},busy?t(busy):message?t(message):current?t(current.phase):''),
      current && !current.editable && h('div',null,t('readOnly')),
      current?.editable && !enabled && h(React.Fragment,null,
        actions(button('tls',()=>select('tailscale'),false,!custom),button('proxy',()=>select('custom-https'),false,custom)),
        h('div',null,t(custom?'proxyInfo':'intro')),
        custom?h('label',{style:{display:'grid',gap:6}},t('domain'),
          h('input',{autoCapitalize:'none',autoComplete:'off',spellCheck:false,disabled:!!busy,
            style:control,value:candidate,maxLength:253,onChange:e=>setCandidate(e.target.value.trim())}))
          :actions(button('detect',()=>run('detect'),!candidate))),
      name && h('div',null,t('preview'),h('br'),h('code',{style:{userSelect:'all',overflowWrap:'anywhere'}},'https://'+name)),
      !enabled && candidate && current?.editable && h('strong',null,t('review')),
      enabled && h('div',null,t('pause')),
      enabled && current.transport==='custom-https' && h('div',null,t('proxyInfo')),
      actions(canPair && button('next',onPair,true),
        current?.editable && (enabled?button('disable',()=>run('disable')):candidate && button('enable',()=>run('enable'),true)),
        button('refresh',()=>run('status'))),
      canPair && h('small',null,t('push')))
  }
}
