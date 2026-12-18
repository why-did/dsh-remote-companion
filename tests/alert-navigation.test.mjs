import {test} from 'node:test'
import assert from 'node:assert/strict'
import {followAlert} from '../src/client/alert-navigation.js'

const tick=()=>new Promise(resolve=>setImmediate(resolve))
function store(data) {
  const listeners=new Set()
  return {getSnapshot:()=>data,subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
    emit(){for (const fn of listeners) fn()},listeners}
}

function desktop() {
  const selected=[],reveal=[]
  const sessions=store({phase:'ready',byId:{one:{},two:{}}})
  const workspaces=store({phase:'ready',archivedSessionIds:[]})
  const pending=store(new Map())
  let navigation
  const services={
    sessions:{list:sessions},workspaces:{list:workspaces},
    layout:{beginNavigation(){navigation?.abort();navigation=new AbortController();return navigation.signal}},
    uiWorkspace:{openSession(id){navigation.abort();selected.push(id)}},
    uiSession:{pendingInteractions:pending},
    userQuestionPanels:{reveal(sessionId,callId){
      reveal.push({sessionId,callId})
      pending.getSnapshot().set(sessionId,{kind:'question',callId})
      pending.emit()
      return true
    }}
  }
  const ctx={get:name=>services[name]}
  const follow=(item,signal=new AbortController().signal)=>followAlert(ctx,async()=>item,signal)
  return {sessions,workspaces,pending,services,selected,reveal,follow}
}

test('cold navigation waits for both lists before resolving the alert',async()=>{
  const {sessions,workspaces,selected,follow}=desktop()
  sessions.getSnapshot().phase='loading'
  workspaces.getSnapshot().phase='loading'
  const open=follow({sessionId:'two',kind:'finished'})
  await tick()
  assert.deepEqual(selected,[])
  sessions.getSnapshot().phase='ready'
  sessions.emit()
  await tick()
  assert.deepEqual(selected,[])
  workspaces.getSnapshot().phase='ready'
  workspaces.emit()
  assert.equal(await open,'opened')
  assert.deepEqual(selected,['two'])
  assert.equal(sessions.listeners.size+workspaces.listeners.size,0)
})

test('missing, archived and inherited session names never open a fallback conversation',async()=>{
  const {workspaces,selected,follow}=desktop()
  workspaces.getSnapshot().archivedSessionIds.push('one')
  for (const sessionId of ['one','gone','__proto__','',null]) {
    assert.equal(await follow({sessionId,kind:'failed'}),'missingSession')
  }
  assert.deepEqual(selected,[])
})

test('a later navigation or plugin disposal cancels a delayed lookup',async()=>{
  const {follow,selected,services,sessions}=desktop()
  let finish
  const first=follow(new Promise(resolve=>{finish=resolve}))
  await tick()
  services.layout.beginNavigation()
  finish({sessionId:'one',kind:'approval'})
  assert.equal(await first,'superseded')
  sessions.getSnapshot().phase='loading'
  const controller=new AbortController()
  const next=follow({sessionId:'one',kind:'question'},controller.signal)
  controller.abort()
  await assert.rejects(next,{name:'AbortError'})
  assert.deepEqual(selected,[])
  assert.equal(sessions.listeners.size,0)
})

test('opens the correct question without answering it and never reopens a resolved request',async()=>{
  const {pending,selected,follow,reveal}=desktop()
  pending.getSnapshot().set('one',{kind:'question',callId:'other'})
  assert.equal(await follow({sessionId:'two',kind:'question',callId:'ask'}),'opened')
  assert.deepEqual(reveal,[{sessionId:'two',callId:'ask'}])
  assert.equal(await follow({sessionId:'one',kind:'question',callId:'other',resolved:true}),'resolvedAlert')
  assert.equal(reveal.length,1)
  assert.deepEqual(selected,['two','one'])
})

test('an approval must match its call and session, with no decision or question action',async()=>{
  const {pending,selected,follow,reveal}=desktop()
  pending.getSnapshot().set('two',{kind:'approval',callId:'op'})
  const request=follow({sessionId:'one',kind:'approval',callId:'op'})
  await tick()
  assert.equal(pending.listeners.size,1)
  pending.getSnapshot().set('one',{kind:'approval',callId:'op',decide:()=>assert.fail('never decide')})
  pending.emit()
  assert.equal(await request,'opened')
  assert.equal(pending.listeners.size,0)
  assert.equal(await follow({sessionId:'one',kind:'approval'}),'checkRequest')
  assert.deepEqual(selected,['one','one'])
  assert.deepEqual(reveal,[])
})
