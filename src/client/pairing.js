import {createDevices,deviceLocales} from './devices.js'
import {createAccess,accessLocales,accessRequest} from './access.js'
import {localOrigin} from '../local-origin.js'
import {matchingRequest, phoneAddress, validCode} from './pairing-policy.js'
import {createPhoneAddress} from './phone-qr.js'

export function createPanel(require) {
    const React = require('react')
    const {createElement: h, useState, useEffect} = React
    const en = {
      title: 'Remote Companion', local: 'Pair a browser on this Mac',
      open: 'Open this address in your browser on this Mac:', mobile:'Pair a phone over HTTPS',
      phone:'On your phone, open this private address in Safari or Chrome:', mac:'This Mac', back:'Back to mobile access',
      scan:'Scan with your phone’s camera', qrLabel:'QR code for the private HTTPS address',
      manual:'Open the link on your phone, or enter this address in Safari or Chrome.',
      next: 'Choose “Request to pair” in the browser. Keep that tab open and enter its eight-character code here.',
      warning: 'This grants full owner access to all sessions and tools. Only enter a code from your own browser. Never use a code someone sends you.',
      label: 'Pairing code', allow: 'Approve browser', busy: 'Checking…',
      format: 'Use 8 letters or digits. Codes never include I, O, 0 or 1.',
      missing: 'No matching request. Check the device, code and address, or request a new code.',
      failed: 'Could not confirm pairing. Check the browser before retrying.',
      approved: 'Approved. Return to your browser to finish signing in.',
      unavailable: 'This request is no longer available. Request a new code in your browser.',
      loading:'Reading the local browser address…', retry:'Retry',
      attempt:'Attempt', deniedAccess:'DSH refused access to the pairing service.',
      invalid:'DSH did not advertise a local IPv4 browser address. Pairing is disabled.',
      denied: 'The request was denied.', offline: 'Could not reach the DSH pairing service.'
    }
    const zh = {
      title:'远程助手',local:'配对本机浏览器',open:'在本机浏览器打开以下地址：',mobile:'通过 HTTPS 配对手机',phone:'在手机上，在浏览器中打开以下私有地址：',mac:'本机',back:'返回移动访问',
      scan:'用手机相机扫描二维码',qrLabel:'私有 HTTPS 地址二维码',
      manual:'在手机上打开扫码得到的链接，或在 Safari 或 Chrome 中输入以下地址。',
      next:'在浏览器中选择“请求配对”，保持标签页打开，在此输入八位配对码。',
      warning:'配对将授予所有会话和工具的所有者权限。仅使用自己浏览器中的配对码，不要输入他人提供的代码。',
      label:'配对码',allow:'批准浏览器',busy:'检查中…',missing:'没有匹配的请求，请检查设备、地址及配对码或重新请求。',
      format:'请输入 8 位字母或数字，不含 I、O、0 或 1。',
      failed:'无法确认配对，请先查看浏览器再重试。',approved:'已批准，请返回浏览器完成登录。',
      loading:'正在读取本机浏览器地址…', retry:'重试', invalid:'DSH 未提供本机 IPv4 浏览器地址，配对已禁用。',
      attempt:'尝试次数', deniedAccess:'DSH 拒绝访问配对服务。',
      unavailable:'请求已失效，请重新请求。',denied:'请求已被拒绝。',offline:'无法连接 DSH 配对服务。'
    }
    async function deployment(getRemote, signal) {
      try {
        const result = await Promise.race([
          getRemote().status(null),
          new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), {once:true}))
        ])
        if (!result.ok) return {issue:'deniedAccess', tag: String(result.error?.code || 'unknown').replace(/[^a-z-]/gi,'-').slice(0,50)}
        const address = localOrigin(result.value.url)
        return address ? {address,tag:'local'} : {issue:'invalid',tag:'invalid'}
      } catch (e) { return {issue:'offline',tag:e instanceof TypeError?'type-error':signal.aborted?'timeout':'exception'} }
    }
    const control = {font:'inherit', color:'inherit', background:'transparent', padding:'8px 12px',WebkitAppRegion:'no-drag',pointerEvents:'auto',
      border:'1px solid color-mix(in srgb, currentColor 32%, transparent)', borderRadius:8}
    const Devices = createDevices(React,control)
    const Access = createAccess(React,control)
    const PhoneAddress = createPhoneAddress(React,control)
    function Panel({t, getRemote, getHub, deviceText, accessText, useResource, useRemoteAccess}) {
      const [view, setView] = useState('access')
      const [current,setCurrent] = useState(null)
      const [saving,setSaving] = useState(false)
      const address = phoneAddress(current)
      const [revoking, setRevoking] = useState(false)
      const mobile = view==='pairPhone'
      const activeTab = mobile ? 'access' : view
      const [input, setInput] = useState('')
      const [status, setStatus] = useState('')
      const [pending] = useState(() => ({current:null}))
      useEffect(() => () => pending.current?.abort(), [])
      const [origin, setOrigin] = useState(null)
      const [issue, setIssue] = useState('loading')
      const [attempt, retry] = useState(0)
      useEffect(() => {
        const controller = new AbortController()
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)])
        async function load() {
          setIssue('loading')
          const result = await deployment(getRemote, signal)
          if (controller.signal.aborted) return
          if (result.address) setOrigin(result.address)
          else setIssue(result.issue)
        }
        load()
        return () => controller.abort()
      }, [attempt, getRemote])
      const code = input.toUpperCase().replace(/[\s-]/g, '')
      const valid = validCode(code)
      const ready = valid && status !== 'busy' && (!mobile || !!address)
      async function approve(event) {
        event.preventDefault()
        if (!ready || pending.current) return
        const controller = new AbortController()
        pending.current = controller
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(12000)])
        setStatus('busy')
        let outcome = 'failed'
        try {
          const remote = getRemote()
          if (!remote) { outcome = 'offline'; return }
          if (mobile) {
            const fresh=await accessRequest({action:'status'},signal)
            if (phoneAddress(fresh)!==address || fresh.revision!==current.revision) {
              // Retire the displayed QR as soon as its address or access session changes.
              setCurrent(null)
              outcome='unavailable'
              return
            }
          }
          const list = await remote.pairingRequests(signal)
          if (!list.ok) return
          const id = matchingRequest(list.value.requests, {code, origin, mobile, hostname:current?.hostname})
          if (!id) { outcome = 'missing'; return }
          signal.throwIfAborted()
          const decision = await remote.decidePairing(id, 'allow', signal)
          if (decision.ok) outcome = decision.value
        } catch { /* Never retry an uncertain approval. */ }
        finally {
          pending.current = null
          if (!controller.signal.aborted) {
            setStatus(outcome)
            if (outcome !== 'missing') setInput('')
          }
        }
      }
      function navigate(next) {
        setView(next)
        setInput('')
        setStatus('')
      }
      const locked = status==='busy'||revoking||saving
      const navigation = h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},
        ['access','mac','paired'].map(mode=>h('button',{
          key:mode,type:'button','aria-pressed':activeTab===mode,disabled:locked,
          style:{...control,cursor:'pointer',fontWeight:activeTab===mode?700:400,
            border:activeTab===mode?'1px solid currentColor':control.border},
          onClick:()=>navigate(mode)
        },mode==='paired'?deviceText(mode):mode==='access'?accessText(mode):t(mode))))
      const back = mobile && h('button',{type:'button',disabled:locked,onClick:()=>navigate('access'),
        style:{...control,justifySelf:'start',border:'none',padding:0,cursor:'pointer'}},
        h('span',{'aria-hidden':true},'← '),t('back'))
      const section = (...children)=>h('section',{style:{display:'grid',gap:14,lineHeight:1.5,maxWidth:600,paddingBlock:12}},navigation,back,...children)
      if (view==='access') return section(h(Access,{t:accessText,current,setCurrent,setSaving,onPair:()=>navigate('pairPhone')}))
      if (view==='paired') return section(useResource && useRemoteAccess
        ? h(Devices,{t:deviceText,getHub,useResource,useRemoteAccess,setRevoking})
        : h('p',{role:'status'},deviceText('unavailable')))
      if (mobile && !address) return section(h('p',{role:'status'},accessText('changed')))
      if (!origin) return section(h('p',{role:'status'},t(issue),' · ',t('attempt'),' ',attempt+1),
        h('button',{type:'button',disabled:issue==='loading',style:{...control,cursor:'pointer'},onClick:()=>{setIssue('loading');retry(n=>n+1)}},t('retry')))
      return section(
        h('strong',{style:{fontSize:'1.15em'}},t(mobile?'mobile':'local')),
        mobile ? h(PhoneAddress,{address,t}) : h(React.Fragment,null,
          h('div',null,t('open')),
          h('code',{style:{...control,userSelect:'all',fontFamily:'monospace',overflowWrap:'anywhere'}},origin)),
        h('div',null,t('next')),h('strong',null,t('warning')),
        h('form',{onSubmit:approve,style:{display:'flex',gap:10,flexWrap:'wrap',alignItems:'end'}},
          h('label',{style:{display:'grid',gap:5}},t('label'),h('input',{value:input,autoComplete:'off',spellCheck:false,
            disabled:status==='busy',maxLength:16,style:{...control,width:'14ch',letterSpacing:'0.1em',textTransform:'uppercase'},
            onChange:e=>{setInput(e.target.value);setStatus('')}})),
          h('button',{type:'submit',disabled:!ready,style:{...control,fontWeight:600,background:ready?'color-mix(in srgb, currentColor 10%, transparent)':'transparent',cursor:ready?'pointer':'default',opacity:ready?1:0.55}},t('allow'))),
        h('div',{role:'status'},status ? t(status) : input && !valid ? t('format') : ''))
    }
    return {inject:['slots','locale','remote'],apply(ctx) {
      if (!('dshDesktop' in globalThis)) return
      ctx.effect(()=>ctx.locale.register('desktopPairing',{en,zh}), 'Desktop pairing labels')
      ctx.effect(()=>ctx.locale.register('companionDevices',deviceLocales), 'Companion device labels')
      ctx.effect(()=>ctx.locale.register('companionAccess',accessLocales), 'Mobile access labels')
      const accessText=ctx.locale.bind('companionAccess')
      const deviceText = ctx.locale.bind('companionDevices')
      const translate = ctx.locale.bind('desktopPairing')
      const t = key => translate(key) || en[key]
      ctx.inject(['remote.remoteConnection'], scope => {
        // Keep the translator and service out of the slot's runtime props.
        const getRemote = () => scope.get('remote.remoteConnection')
        const getHub = () => scope.get('remote.deviceHub')
        function DesktopPairingSection({useResource,useRemoteAccess}) {
          return h('div',{style:{width:'100%',overflowY:'auto',padding:16}},
            h('h2',null,t('title')),h(Panel,{t,getRemote,getHub,deviceText,accessText,useResource,useRemoteAccess}))
        }
        scope.slots.inject('settings.section',()=>scope.slots.register({
          name:'settings.section',id:'remote-companion',order:25,label:()=>t('title')
        },DesktopPairingSection))
      })
    }}
}
