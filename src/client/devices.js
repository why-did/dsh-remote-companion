import {deviceRows,revokeDevice} from './device-policy.js'

export const deviceLocales={
  en:{
    paired:'Paired devices', refresh:'Refresh', loading:'Loading devices…',
    readFailed:'Could not load devices. Refresh to try again.',
    unavailable:'Device management is unavailable in this session.',
    readOnly:'Device list is read-only. DSH needs to recognize this Mac and allow sign-out. Try reopening Desktop.',
    empty:'No other devices listed. Open DSH on your phone to reconnect it.',
    current:'This Mac', phone:'Mobile device', browser:'Browser', desktop:'Desktop', device:'Device',
    online:'Online', offline:'Offline', pairing:'Pairing', waiting:'Connecting', unknown:'Status unknown',
    recent:'Last sign-in', noTime:'Last sign-in unavailable',
    revoke:'Revoke pairing', confirm:'Confirm revocation', cancel:'Cancel', revoking:'Signing out…',
    impact:'This signs out the associated browser sessions. You’ll need to sign in again. Manage push notifications separately.',
    revoked:'Signed out. Reopen DSH on the device to pair again.',
    changed:'The device list changed. Check the device before trying again.',
    unmanaged:'DSH found no sign-in it can manage for this device. The device may still have access.',
    unsupported:'The sign-in provider does not support remote sign-out.',
    rejected:'DSH declined the request. Check the current device status.',
    partial:'Some sessions may still have access. Check the device before retrying.',
    failed:'DSH could not sign out this device.',
    unconfirmed:'Sign-out could not be confirmed. Check the device before retrying.'
  },
  zh:{
    paired:'已配对设备', refresh:'刷新', loading:'正在读取设备…',
    readFailed:'无法读取设备。请刷新重试。', unavailable:'当前会话无法管理设备。',
    readOnly:'设备列表只读。DSH 需要识别本机并允许远程退出登录。请尝试重新打开桌面应用。',
    empty:'暂无其他设备。请在手机上打开 DSH 以重新连接。',
    current:'本机', phone:'移动设备', browser:'浏览器', desktop:'桌面客户端', device:'设备',
    online:'在线', offline:'离线', pairing:'配对中', waiting:'连接中', unknown:'状态未知',
    recent:'上次登录', noTime:'无上次登录时间',
    revoke:'撤销配对', confirm:'确认撤销', cancel:'取消', revoking:'正在退出登录…',
    impact:'相关浏览器会话将退出登录，需要重新登录才能访问。推送通知需要单独关闭。',
    revoked:'已退出登录。请在设备上重新打开 DSH 以再次配对。',
    changed:'设备列表已变更。请检查设备后重试。',
    unmanaged:'DSH 未找到可管理的登录记录。此设备可能仍有访问权限。',
    unsupported:'此登录方式不支持远程退出。',
    rejected:'DSH 拒绝了请求。请检查设备状态。', partial:'部分会话可能仍有访问权限。重试前请检查设备。',
    failed:'DSH 无法让此设备退出登录。', unconfirmed:'无法确认退出登录的结果。重试前请检查设备。'
  }
}

const secondary={color:'var(--dsw-alias-label-secondary)',fontSize:'0.92em'}
const line={display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}
const platforms=new Map([['ios','iOS'],['macos','macOS'],['android','Android'],['windows','Windows'],['linux','Linux'],['chromeos','Chrome OS']])

function label(row,t) {
  const kind=['phone','browser','desktop'].includes(row.kind)?row.kind:'device'
  const platform=platforms.get(row.platform) || row.platform
  const details=[row.model,row.browser,platform].filter(Boolean)
  return [...new Set(details)].join(' · ') || t(kind)
}

export function createDevices(React, control) {
  const {createElement:h,useState,useRef,useEffect}=React
  const button={...control,cursor:'pointer',padding:'6px 12px'}
  const danger={...button,color:'color-mix(in srgb, var(--dsw-alias-state-error-primary) 74%, var(--dsw-alias-label-primary))'}
  return function Devices({t,getHub,useResource,useRemoteAccess,setRevoking}) {
    const [revision,refresh]=useState(0)
    const [confirm,setConfirm]=useState(null)
    const [busy,setBusy]=useState(null)
    const [notice,setNotice]=useState(null)
    const pending=useRef(null)
    const refreshButton=useRef(null)
    const trigger=useRef(null)
    const directory=useResource('dsh-resource://device-hub/devices?retry='+revision)
    const allowed=useRemoteAccess('deviceHub/requestLogout')
    const list=directory.status==='live'?directory.value:null
    const rows=deviceRows(list)
    const selected=allowed && rows?.find(row=>row.canRevoke && row.key===confirm)
    useEffect(()=>()=>pending.current?.abort(),[])
    useEffect(()=>{
      if (confirm && !selected) {
        setConfirm(null)
        setNotice({outcome:'changed'})
        refreshButton.current?.focus()
      }
    },[confirm,selected?.key])

    function cancel() {
      setConfirm(null)
      trigger.current?.focus()
    }

    async function revoke(row) {
      if (pending.current || !selected || selected.key!==row.key) return
      const controller=new AbortController()
      pending.current=controller
      setRevoking(true)
      setBusy(row.key)
      setConfirm(null)
      const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])
      let outcome='unconfirmed'
      try { outcome=await revokeDevice(getHub(),row.key,signal) }
      catch { /* The service may be gone after a connection reset. */ }
      finally {
        pending.current=null
        if (!controller.signal.aborted) {
          setRevoking(false)
          setBusy(null)
          setNotice({name:label(row,t),outcome})
          refresh(n=>n+1)
        }
      }
    }

    function device(row) {
      const name=label(row,t)
      const login=Number.isFinite(row.lastLoginAt)?new Date(row.lastLoginAt):null
      const asking=selected?.key===row.key
      const online=row.status==='online'
      return h('li',{key:row.key,style:{paddingBlock:14,borderTop:'1px solid var(--dsw-alias-border-l2)'}},
        h('div',{style:{...line,justifyContent:'space-between'}},
          h('div',{style:{minWidth:0,flex:'1 1 220px',overflowWrap:'anywhere'}},
            h('div',{style:line},
              h('strong',null,name),
              h('span',{style:{...secondary,padding:'1px 8px',borderRadius:12,
                background:online?'var(--dsw-alias-state-success-tertiary)':'var(--dsw-alias-interactive-bg-active)',
                color:online?'color-mix(in srgb, var(--dsw-alias-state-success-primary) 48%, var(--dsw-alias-label-primary))':'var(--dsw-alias-label-secondary)'}},t(row.status)),
              row.current && h('span',{style:secondary},t('current'))),
            h('div',{style:{...secondary,marginTop:4}},login && Number.isFinite(login.getTime())
              ? h('time',{dateTime:login.toISOString()},t('recent')+' · '+login.toLocaleString())
              : t('noTime'))),
          allowed && row.canRevoke && h('button',{type:'button',style:button,disabled:!!busy,
            'aria-expanded':asking,'aria-label':t('revoke')+' · '+name,onClick:event=>{
              if (asking) return cancel()
              trigger.current=event.currentTarget
              setNotice(null)
              setConfirm(row.key)
            }},
            t(busy===row.key?'revoking':'revoke'))),
        asking && h('div',{role:'group','aria-label':t('revoke')+' · '+name,
          onKeyDown:e=>{if(e.key==='Escape'){e.stopPropagation();cancel()}}},
          h('p',null,h('strong',null,t('revoke')+' · '+name),h('br'),t('impact')),
          h('div',{style:line},
            h('button',{type:'button',style:button,autoFocus:true,onClick:cancel},t('cancel')),
            h('button',{type:'button',style:danger,onClick:()=>revoke(row)},t('confirm')))))
    }

    return h('section',{'aria-label':t('paired')},
      h('div',{style:{...line,justifyContent:'space-between'}},
        h('strong',{style:{fontSize:'1.15em'}},t('paired')),
        h('button',{type:'button',style:button,ref:refreshButton,disabled:!!busy,onClick:()=>{
          setConfirm(null);setNotice(null);refresh(n=>n+1)
        }},t('refresh'))),
      notice && h('p',{role:'status'},notice.name && h('strong',null,notice.name,' · '),t(notice.outcome)),
      !rows && h('p',{role:'status'},t(directory.status==='loading'?'loading':directory.status==='none'?'unavailable':'readFailed')),
      rows && (!allowed || !list.currentDeviceId) && h('p',{role:'status'},t('readOnly')),
      rows && h('ul',{style:{listStyle:'none',padding:0,margin:'10px 0'}},rows.map(device)),
      rows && rows.every(row=>row.current) && h('p',{style:secondary},t('empty')))
  }
}
