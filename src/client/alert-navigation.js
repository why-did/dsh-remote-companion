import {pendingClick,validRef} from '../alert-click.js'

function waitFor(stores,ready,signal,limit=20000) {
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted()
    const stops=[]
    let done=false
    const timer=setTimeout(()=>finish(Error('timeout')),limit)
    function finish(error) {
      if (done) return
      done=true
      clearTimeout(timer)
      for (const stop of stops) stop()
      signal.removeEventListener('abort',abort)
      if (error) reject(error)
      else resolve()
    }
    function abort() {finish(signal.reason)}
    function check() {
      try {if (ready()) finish()} catch (error) {finish(error)}
    }
    signal.addEventListener('abort',abort,{once:true})
    for (const store of stores) {
      const stop=store.subscribe(check)
      if (done) return stop()
      stops.push(stop)
    }
    check()
  })
}

// DSH owns visibility, pending cards and all decisions. In particular there
// is no fallback to selecting a session by name, index or current workspace.
export async function followAlert(ctx,resolve,signal,onOpened=()=>{}) {
  const sessions=ctx.get('sessions').list
  const workspaces=ctx.get('workspaces').list
  const ready=()=>sessions.getSnapshot().phase==='ready' && workspaces.getSnapshot().phase==='ready'
  await waitFor([sessions,workspaces],ready,signal)
  const navigation=ctx.get('layout').beginNavigation()
  const {sessionId,kind,callId,resolved}=await resolve()
  signal.throwIfAborted()
  if (navigation.aborted) return 'superseded'
  if (!ready() || typeof sessionId!=='string' || !sessionId ||
      !Object.hasOwn(sessions.getSnapshot().byId,sessionId) ||
      workspaces.getSnapshot().archivedSessionIds.includes(sessionId)) return 'missingSession'
  ctx.get('uiWorkspace').openSession(sessionId)
  // In rc.4 Settings is a modal independent of the main panel selection.
  onOpened()
  if (!['question','approval'].includes(kind)) return 'opened'
  if (resolved) return 'resolvedAlert'
  if (!callId) return 'checkRequest'
  // A cold session can bind its composer after openSession returns.
  const pending=ctx.get('uiSession').pendingInteractions
  let revealed=false
  const matches=()=>{
    const card=pending.getSnapshot().get(sessionId)
    if (card?.callId!==callId) return false
    return kind==='question' ? ['question','plan-review'].includes(card.kind) : card.kind==='approval'
  }
  const reveal=()=>{
    if (matches()) return true
    if (!revealed && kind==='question') {
      // Mark before calling reveal since publishing a card can notify synchronously.
      revealed=true
      if (!ctx.get('userQuestionPanels')?.reveal(sessionId,callId)) revealed=false
    }
    return matches()
  }
  try {
    await waitFor([pending],reveal,signal,3000)
    return 'opened'
  } catch {
    signal.throwIfAborted()
    return 'checkRequest'
  }
}

export function connectAlerts(ctx,registration,api,notice,onOpened) {
  let current,disposed=false
  async function open(ref) {
    if (disposed || !validRef(ref)) return
    current?.abort()
    const controller=current=new AbortController()
    const signal=controller.signal
    try {
      const reg=await registration(false)
      const sub=await reg?.pushManager.getSubscription()
      signal.throwIfAborted()
      if (!sub) return notice('expired')
      const result=await followAlert(ctx,()=>api('open',sub,{ref}),signal,onOpened)
      if (controller.signal.aborted || result==='superseded') return
      if (result!=='opened') notice(result)
      if (result!=='missingSession') await api('read',sub,{refs:[ref]}).catch(()=>{})
    } catch (error) {
      if (!controller.signal.aborted) notice(error.message==='expired'?'expired':'openFailed')
    }
  }
  async function consume(data) {
    const ref=data?.saved===false ? data.ref : await pendingClick(null,data?.ref).catch(()=>undefined)
    if (ref) await open(ref)
  }
  function message({source,origin,data}) {
    if (origin!==location.origin || source?.scriptURL!==location.origin+'/dsh-push/worker.js' ||
        data?.type!=='companion:open' || !validRef(data.ref)) return
    void consume(data)
  }
  const service=navigator.serviceWorker
  service.addEventListener('message',message)
  // Existing alpha.5 registrations are scoped to /dsh-push/, outside the
  // main app. Check for a new worker without asking for permission again.
  void registration(false).then(reg=>{
    if (disposed || !reg) return
    void consume()
    return reg.update()
  }).catch(()=>{})
  return {open,stop(){
    disposed=true
    current?.abort()
    service.removeEventListener('message',message)
  }}
}
