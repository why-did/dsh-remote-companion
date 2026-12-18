export const alertLocales={
  en:{
    categories:'Notify me about',finished:'Task finished',failedTask:'Task failed or blocked',approval:'Approval needed',question:'Question for you',
    quiet:'Quiet hours',from:'From',until:'Until',allow:'Allow selected approvals and questions during quiet hours',
    zone:'Time zone',localZone:'Use current time zone',range:'Choose different start and end times.',
    save:'Save preferences',saved:'Notification preferences saved.',changed:'These settings changed. Refresh and try again.',
    activity:'Recent activity',unread:'unread',mark:'Mark all read',dismiss:'Clear history',confirmDismiss:'Confirm clear history',
    empty:'No recent activity for this browser.',retention:'The last 50 events, including muted ones, stay on your Mac for up to 24 hours. Restarting Desktop or turning off remote access clears them.',
    muted:'Muted',resolved:'Resolved',session:'Session',open:'Open session',
    missingSession:'This session is archived or unavailable.',expired:'This alert has expired or is no longer available on this browser.',
    openFailed:'Could not open this alert. Check your connection and try Recent activity.',
    resolvedAlert:'This request has already closed. The conversation is open.',
    checkRequest:'The session is open. DSH could not confirm this exact request. Check any pending action carefully.'
  },
  zh:{
    categories:'通知类型',finished:'任务已完成',failedTask:'任务失败或受阻',approval:'需要批准',question:'需要你的回复',
    quiet:'免打扰时段',from:'开始',until:'结束',allow:'免打扰时仍接收已勾选的审批和提问通知',
    zone:'时区',localZone:'使用当前时区',range:'开始和结束时间不能相同。',
    save:'保存通知偏好',saved:'已保存通知偏好。',changed:'设置已更改，请刷新后重试。',
    activity:'近期活动',unread:'条未读',mark:'全部标为已读',dismiss:'清空历史',confirmDismiss:'确认清空历史',
    empty:'此浏览器暂无近期活动。',retention:'Mac 最多保留 24 小时内最近的 50 条活动（含静音通知）。重启桌面端或关闭移动访问后将清空。',
    muted:'已静音',resolved:'已处理',session:'会话',open:'打开会话',
    missingSession:'此会话已归档或无法访问。',expired:'此提醒已过期或在此浏览器上不可用。',
    openFailed:'无法打开此提醒。请检查连接，在近期活动中重试。',
    resolvedAlert:'此请求已结束，已打开对应会话。',
    checkRequest:'已打开会话，但无法确认原请求。请仔细核对待处理的操作。'
  }
}

const line={display:'flex',flexWrap:'wrap',alignItems:'center',gap:10}
const block={display:'grid',gap:8,minWidth:0,borderTop:'1px solid var(--dsw-alias-border-l2)',paddingTop:14}
const muted={color:'var(--dsw-alias-label-secondary)',fontSize:'0.9em'}
const input={font:'inherit',background:'transparent',color:'inherit',border:'1px solid currentColor',padding:7,borderRadius:8,minHeight:42}
const kinds=['finished','failed','approval','question']
const label=kind=>kind==='failed'?'failedTask':kind

export function createAlertSettings({createElement:h,useState}) {
  function Preferences({t,feed,run,busy,button}) {
    const [draft,edit]=useState(null)
    const {enabled,quiet}=draft??feed.preferences
    const zone=Intl.DateTimeFormat().resolvedOptions().timeZone
    const invalid=quiet && (!quiet.start || !quiet.end || quiet.start===quiet.end)
    const update=patch=>edit({enabled,quiet,...patch})
    function check(text,checked,change) {
      return h('label',{style:{...line,minHeight:42,cursor:'pointer'}},
        h('input',{type:'checkbox',style:{width:18,height:18},checked,disabled:busy,onChange:e=>change(e.target.checked)}),text)
    }
    function time(field,title) {
      return h('label',{style:{display:'grid',gap:4,flex:'1 1 110px'}},t(title),
        h('input',{type:'time',value:quiet[field],disabled:busy,style:input,
          onChange:e=>update({quiet:{...quiet,[field]:e.target.value}})}))
    }
    return h('section',{style:block,'aria-label':t('categories')},
      h('strong',null,t('categories')),
      h('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 210px),1fr))'}},
        kinds.map(kind=>h('div',{key:kind},check(t(label(kind)),enabled.includes(kind),on=>
          update({enabled:on?[...enabled,kind]:enabled.filter(x=>x!==kind)}))))),
      check(t('quiet'),!!quiet,on=>update({quiet:on?{start:'22:00',end:'07:00',zone,allowRequests:true}:null})),
      quiet && h('div',{style:{display:'grid',gap:8}},
        h('div',{style:line},time('start','from'),time('end','until')),
        invalid && h('span',{role:'alert'},t('range')),
        h('small',{style:muted},t('zone')+' · '+quiet.zone),
        zone!==quiet.zone && button('localZone',()=>update({quiet:{...quiet,zone}})),
        check(t('allow'),quiet.allowRequests,on=>update({quiet:{...quiet,allowRequests:on}}))),
      draft && h('div',{style:line},
        button('save',()=>run('preferences',{preferences:draft,revision:feed.revision}),true,!!invalid),
        button('cancel',()=>edit(null))))
  }

  function Activity({t,items,run,busy,button,open,title}) {
    const [clearing,setClearing]=useState(null)
    const unread=items.filter(item=>!item.read)
    return h('section',{style:block,'aria-label':t('activity')},
      h('div',{style:{...line,justifyContent:'space-between'}},
        h('strong',null,t('activity')),h('span',{style:muted},unread.length+' '+t('unread'))),
      h('small',{style:muted},t('retention')),
      !items.length && h('span',null,t('empty')),
      items.length>0 && h('div',{style:line},
        unread.length>0 && button('mark',()=>run('read',{refs:unread.map(item=>item.ref)})),
        clearing ? h('div',{style:line},button('confirmDismiss',()=>{setClearing(null);run('dismiss',{refs:clearing})}),
          button('cancel',()=>setClearing(null))) : button('dismiss',()=>setClearing(items.map(item=>item.ref)))),
      items.map(item=>{
        const name=title(item.sessionId)||t('session')
        const date=new Date(item.at)
        return h('button',{key:item.ref,type:'button',disabled:busy,onClick:()=>open(item.ref),
          style:{...block,border:'none',borderTop:block.borderTop,padding:'12px 2px',cursor:'pointer',gap:3,
            background:'transparent',color:'inherit',textAlign:'start',font:'inherit',overflowWrap:'anywhere'}},
          h('span',{style:{...line,fontWeight:item.read?400:650}},
            !item.read && h('span',{'aria-label':t('unread'),style:{color:'var(--dsw-alias-label-secondary)'}},'●'),
            t(label(item.kind)),item.resolved && h('small',null,t('resolved')),item.silent && h('small',null,t('muted'))),
          h('bdi',null,name),
          h('span',{style:{...line,...muted,justifyContent:'space-between'}},
            h('time',{dateTime:date.toISOString()},date.toLocaleString()),t('open')+' →'))
      }))
  }
  return {Preferences,Activity}
}
