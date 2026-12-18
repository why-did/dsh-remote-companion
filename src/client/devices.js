import {deviceRows,revokeDevice} from './device-policy.js'
import {cleanName,nameLimit,readName,saveName} from './device-names.js'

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
    match:'On your phone, open Settings → Mobile notifications to match the device ID.',
    id:'Device ID', rename:'Rename', name:'Device name', save:'Save',
    hint:'Only saved on this Mac. Clear the name to restore the default.',
    nameSaved:'Name saved on this Mac.', nameRemoved:'Default name restored.',
    nameFailed:'Desktop storage is unavailable. Could not save the name.',
    invalidName:'Enter a single line of visible text or clear the name.',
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
    match:'在手机上打开“设置 → 移动通知”以核对设备 ID。',
    id:'设备 ID', rename:'重命名', name:'设备名称', save:'保存',
    hint:'名称仅保存在本机。清空名称可恢复默认值。',
    nameSaved:'名称已保存在本机。', nameRemoved:'已恢复默认名称。',
    nameFailed:'桌面端存储不可用，无法保存名称。',
    invalidName:'请输入单行可见文字，或清空名称。',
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

function description(row,t) {
  return [row.alias,label(row,t),row.shortId && t('id')+' '+row.shortId].filter(Boolean).join(' · ')
}

export function createDevices(React, control) {
  const {createElement:h,useState,useRef,useEffect}=React
  const button={...control,cursor:'pointer',padding:'6px 12px'}
  const danger={...button,color:'color-mix(in srgb, var(--dsw-alias-state-error-primary) 74%, var(--dsw-alias-label-primary))'}
  return function Devices({t,getHub,useResource,useRemoteAccess,setRevoking}) {
    const [revision,refresh]=useState(0)
    const [action,setAction]=useState(null)
    const [busy,setBusy]=useState(null)
    const [notice,setNotice]=useState(null)
    const pending=useRef(null)
    const refreshButton=useRef(null)
    const trigger=useRef(null)
    const directory=useResource('dsh-resource://device-hub/devices?retry='+revision)
    const allowed=useRemoteAccess('deviceHub/requestLogout')
    const list=directory.status==='live'?directory.value:null
    const rows=deviceRows(list)?.map(row=>({...row,alias:readName(row)}))
    const selected=allowed && action && rows?.find(row=>
      row.canRevoke && row.key===action.key && row.alias===action.original)
    useEffect(()=>()=>pending.current?.abort(),[])
    useEffect(()=>{
      if (action && !selected) {
        setAction(null)
        setNotice({outcome:'changed'})
        refreshButton.current?.focus()
      }
    },[action,selected?.key])

    function begin(event,row,kind) {
      trigger.current=event.currentTarget
      setNotice(null)
      setAction({key:row.key,kind,original:row.alias,draft:row.alias??''})
    }

    function cancel() {
      setAction(null)
      trigger.current?.focus()
    }

    function save(event,row) {
      event.preventDefault()
      if (action?.kind!=='rename' || selected?.key!==row.key) return
      const outcome=saveName(row,action.original,action.draft)
      if (outcome==='nameSaved' || outcome==='nameRemoved' || outcome==='changed') cancel()
      setNotice({outcome})
    }

    async function revoke(row) {
      if (pending.current || action?.kind!=='revoke' || selected?.key!==row.key) return
      if (readName(row)!==action.original) {
        cancel()
        setNotice({outcome:'changed'})
        return
      }
      const controller=new AbortController()
      pending.current=controller
      setRevoking(true)
      setBusy(row.key)
      setAction(null)
      const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])
      let outcome='unconfirmed'
      try { outcome=await revokeDevice(getHub(),row.key,signal) }
      catch { /* The service may be gone after a connection reset. */ }
      finally {
        pending.current=null
        if (!controller.signal.aborted) {
          setRevoking(false)
          setBusy(null)
          setNotice({name:description(row,t),outcome})
          refresh(n=>n+1)
        }
      }
    }

    function device(row) {
      const details=label(row,t)
      const name=description(row,t)
      const login=Number.isFinite(row.lastLoginAt)?new Date(row.lastLoginAt):null
      const active=selected?.key===row.key
      const asking=active && action.kind==='revoke'
      const editing=active && action.kind==='rename'
      const invalid=editing && cleanName(action.draft)===null
      const online=row.status==='online'
      const escape=e=>{if(e.key==='Escape' && !e.nativeEvent?.isComposing){e.stopPropagation();cancel()}}
      const manage=allowed && row.canRevoke
      return h('li',{key:row.key,style:{paddingBlock:14,borderTop:'1px solid var(--dsw-alias-border-l2)',overflowWrap:'anywhere'}},
        h('div',{style:{...line,justifyContent:'space-between'}},
          h('div',{style:{minWidth:0,flex:'1 1 220px',overflowWrap:'anywhere'}},
            h('div',{style:line},
              h('strong',{dir:'auto'},row.alias||details),
              h('span',{style:{...secondary,padding:'1px 8px',borderRadius:12,
                background:online?'var(--dsw-alias-state-success-tertiary)':'var(--dsw-alias-interactive-bg-active)',
                color:online?'color-mix(in srgb, var(--dsw-alias-state-success-primary) 48%, var(--dsw-alias-label-primary))':'var(--dsw-alias-label-secondary)'}},t(row.status)),
              row.current && h('span',{style:secondary},t('current'))),
            row.shortId && h('div',{style:{...line,marginTop:4}},
              row.alias && h('span',{style:secondary},details),
              h('span',{style:secondary},t('id')),
              h('code',{dir:'ltr',style:{fontWeight:600,letterSpacing:'0.06em',userSelect:'all'}},row.shortId)),
            h('div',{style:{...secondary,marginTop:4}},login && Number.isFinite(login.getTime())
              ? h('time',{dateTime:login.toISOString()},t('recent')+' · '+login.toLocaleString())
              : t('noTime'))),
          manage && h('div',{style:line},
            row.shortId && h('button',{type:'button',style:button,disabled:!!busy,
              'aria-expanded':editing,'aria-label':t('rename')+' · '+name,onClick:event=>
                editing?cancel():begin(event,row,'rename')},t('rename')),
            h('button',{type:'button',style:button,disabled:!!busy || editing,
              'aria-expanded':asking,'aria-label':t('revoke')+' · '+name,onClick:event=>
                asking?cancel():begin(event,row,'revoke')},
              t(busy===row.key?'revoking':'revoke')))),
        editing && h('form',{style:{display:'grid',gap:8,marginTop:12},
          'aria-label':t('rename')+' · '+name,onKeyDown:escape,onSubmit:event=>save(event,row)},
          h('label',{style:{display:'grid',gap:4}},t('name'),
            h('input',{style:{...control,minWidth:0},autoFocus:true,autoComplete:'off',maxLength:nameLimit,
              dir:'auto',value:action.draft,placeholder:details,'aria-invalid':invalid,
              onChange:e=>{setNotice(null);setAction({...action,draft:e.target.value})}})),
          h('div',{style:secondary,role:'status'},t(invalid?'invalidName':'hint')),
          h('div',{style:line},
            h('button',{type:'submit',style:{...button,fontWeight:600},
              disabled:invalid || action.draft.trim()===action.original},t('save')),
            h('button',{type:'button',style:button,onClick:cancel},t('cancel')))),
        asking && h('div',{role:'group','aria-label':t('revoke')+' · '+name,
          onKeyDown:escape},
          h('p',null,h('strong',null,t('revoke')+' · '+name),h('br'),t('impact')),
          h('div',{style:line},
            h('button',{type:'button',style:button,autoFocus:true,onClick:cancel},t('cancel')),
            h('button',{type:'button',style:danger,onClick:()=>revoke(row)},t('confirm')))))
    }

    return h('section',{'aria-label':t('paired')},
      h('div',{style:{...line,justifyContent:'space-between'}},
        h('strong',{style:{fontSize:'1.15em'}},t('paired')),
        h('button',{type:'button',style:button,ref:refreshButton,disabled:!!busy,onClick:()=>{
          setAction(null);setNotice(null);refresh(n=>n+1)
        }},t('refresh'))),
      h('p',{style:secondary},t('match')),
      notice && h('p',{role:'status'},notice.name && h('strong',null,notice.name,' · '),t(notice.outcome)),
      !rows && h('p',{role:'status'},t(directory.status==='loading'?'loading':directory.status==='none'?'unavailable':'readFailed')),
      rows && (!allowed || !list.currentDeviceId) && h('p',{role:'status'},t('readOnly')),
      rows && h('ul',{style:{listStyle:'none',padding:0,margin:'10px 0'}},rows.map(device)),
      rows && rows.every(row=>row.current) && h('p',{style:secondary},t('empty')))
  }
}
