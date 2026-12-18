import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,createECDH} from 'node:crypto'
import {Readable} from 'node:stream'
import {setTimeout as delay} from 'node:timers/promises'
import {generateVAPIDKeys} from 'web-push'
import {preferences,recentAlerts,settingsFor,shouldAlert} from '../src/host/alerts.js'
import {observe,startNotifications} from '../src/host/notifications.js'
import {validRef} from '../src/alert-click.js'

const defaults=settingsFor({})
const quiet={start:'22:00',end:'07:00',zone:'UTC',allowRequests:true}
const tick=()=>new Promise(resolve=>setImmediate(resolve))

test('quiet hours respect category choices, time zones, DST and exact boundaries',()=>{
  const p=preferences({enabled:['finished','approval','failed'],quiet})
  const at=(time,kind='finished')=>shouldAlert(p,kind,Date.parse('2026-06-01T'+time+':00Z'))
  assert.equal(at('21:59'),true)
  assert.equal(at('22:00'),false)
  assert.equal(at('03:00','failed'),false)
  assert.equal(at('06:59','approval'),true)
  assert.equal(at('06:59','question'),false)
  assert.equal(at('07:00'),true)
  p.quiet.allowRequests=false
  assert.equal(at('03:00','approval'),false)
  const local=preferences({...defaults,quiet:{...quiet,start:'08:00',end:'09:00',zone:'America/New_York'}})
  assert.equal(shouldAlert(local,'finished',Date.parse('2026-06-01T12:30Z')),false)
  assert.equal(shouldAlert(local,'finished',Date.parse('2026-01-01T12:30Z')),true)
  for (const input of [null,{enabled:['test'],quiet:null},{enabled:['finished','finished'],quiet:null},
    ...[{start:'07:00'},{end:'24:00'},{zone:'invalid/zone'},{allowRequests:1}].map(change=>({...defaults,quiet:{...quiet,...change}}))]) {
    assert.throws(()=>preferences(input))
  }
})

test('history expires, stays bounded and preserves arrivals during mark or clear',()=>{
  let now=1
  const recent=recentAlerts(()=>now)
  const session={sessionId:'one'}
  for (let i=0;i<55;i++) recent.add('browser','finished',session,false)
  const items=recent.list('browser')
  assert.equal(items.length,50)
  const before=items.map(x=>x.ref)
  assert.equal(new Set(before).size,50)
  const ref=recent.add('browser','approval',session,true)
  recent.mark('browser',before)
  assert.equal(recent.list('browser').filter(x=>x.read).length,49)
  recent.clear('browser',before)
  assert.deepEqual(recent.list('browser').map(x=>x.ref),[ref])
  assert.equal(recent.find('other',ref),undefined)
  now+=86400000
  assert.deepEqual(recent.list('browser'),[])
})

test('pending alerts follow exact request lifetimes and suppress duplicate events',async()=>{
  const sent=[]
  const watcher=observe((kind,target)=>sent.push({kind,target}),3)
  const event=(id,type,data)=>watcher.event({id,header:{}},{type,data})
  const ask=id=>event(id,'approval/asked',{id:'request',callId:'op'})
  ask('s');ask('s');ask('s:child')
  event('s','tool/call',{name:'ask_user_question',callId:'op'})
  await delay(15)
  assert.equal(sent.length,3)
  assert.equal(sent[0].target.callId,'op')
  event('s','approval/decided',{id:'request'})
  assert.deepEqual(sent.map(entry=>entry.target.resolved),[true,false,false])
  event('s','tool/result',{message:{toolCallId:'op'}})
  assert.deepEqual(sent.map(entry=>entry.target.resolved),[true,false,true])
  event('s:child','turn/end',{reason:{kind:'aborted'}})
  assert.ok(sent.every(x=>x.target.resolved))
  watcher.stop()
})

function subscriber(suffix) {
  return {endpoint:'https://web.push.apple.com/demo'+suffix,keys:{
    auth:randomBytes(16).toString('base64url'),p256dh:createECDH('prime256v1').generateKeys().toString('base64url')
  }}
}
function setup(t,devices=[]) {
  let state={payload:{keys:generateVAPIDKeys(),devices}},manage,event
  const sent=[]
  const host='mobile.example.org'
  startNotifications({
    credentials:{readRecord:async()=>structuredClone(state),modifyRecord:async(_,fn)=>state=await fn(structuredClone(state))},
    on(name,fn){assert.equal(name,'session/event');event=fn},
    effect(fn){t.after(fn())},
    webServer:{register(route){
      assert.equal(route.auth,'required')
      if (route.path==='/dsh-push/manage') manage=route.handler
      return ()=>{}
    }}
  },host,async(sub,body)=>sent.push({endpoint:sub.endpoint,data:JSON.parse(body)}))
  const emit=(sessionId='session-one')=>event({id:sessionId,header:{}},{type:'turn/end',data:{reason:{kind:'completed'}}})
  async function call(sub,action,input={},role='owner',origin='https://'+host) {
    const req=Readable.from([JSON.stringify({action,subscription:sub,...input})])
    req.method='POST'
    req.headers={origin,host,'content-type':'application/json','x-dsh-mobile':'1'}
    let code,body
    await manage(req,{writeHead(status){code=status;return this},end(data){body=JSON.parse(data)}},{principal:{kind:role}})
    return {code,body}
  }
  return {call,sent,emit,state:()=>state.payload}
}

test('pre-ID enrollments support alerts and history without re-pairing or automatic credential updates',async t=>{
  const a=subscriber('old-a'),b=subscriber('old-b')
  const devices=[a,b].map(sub=>({origin:'https://mobile.example.org',sub}))
  const {call,sent,emit,state}=setup(t,devices)
  const before=structuredClone(state())
  const initial=(await call(a,'feed')).body
  assert.deepEqual(initial.preferences,defaults)
  assert.ok(initial.revision)
  assert.notEqual(initial.revision,(await call(b,'feed')).body.revision)
  emit();await tick()
  const {ref}=sent[0].data
  assert.ok(validRef(ref))
  assert.equal((await call(a,'open',{ref})).body.sessionId,'session-one')
  assert.equal((await call(b,'open',{ref})).code,404)
  assert.equal((await call(a,'read',{refs:[ref]})).body.items[0].read,true)
  assert.deepEqual(state(),before)
  const edit={revision:initial.revision,preferences:{enabled:[],quiet:null}}
  assert.equal((await call(a,'preferences',edit)).code,200)
  assert.equal((await call(a,'preferences',edit)).code,409)
  assert.deepEqual(state().devices.map(d=>d.sub),[a,b])
  assert.deepEqual(state().keys,before.keys)
  emit();await tick()
  assert.equal(sent.length,3)
  assert.equal(sent.at(-1).endpoint,b.endpoint)
  assert.equal((await call(a,'feed')).body.items[0].silent,true)
  const restarted=setup(t,structuredClone(state().devices))
  assert.deepEqual((await restarted.call(a,'feed')).body.preferences,edit.preferences)
  assert.equal((await restarted.call(a,'open',{ref})).code,404)
  await call(a,'enable')
  assert.equal((await call(a,'open',{ref})).code,404)
  assert.deepEqual((await call(a,'feed')).body.preferences,edit.preferences)
})

test('opaque links are owner, origin and enrollment scoped and never expose raw identifiers',async t=>{
  const {call,sent,emit,state}=setup(t)
  const a=subscriber('a'),b=subscriber('b')
  for (const sub of [a,b]) assert.equal((await call(sub,'enable')).code,200)
  emit();await tick()
  assert.equal(sent.length,2)
  const {ref}=sent[0].data
  assert.ok(validRef(ref))
  assert.deepEqual(sent[0].data,{ref,kind:'finished'})
  assert.notEqual(sent[1].data.ref,ref)
  assert.equal(JSON.stringify(state()).includes('session-one'),false)
  assert.equal((await call(a,'open',{ref},'guest')).code,403)
  assert.equal((await call(a,'open',{ref},'owner','https://other.example.org')).code,403)
  assert.equal((await call(b,'open',{ref})).code,404)
  assert.equal((await call({...a,keys:b.keys},'open',{ref})).code,404)
  assert.equal((await call(a,'open',{ref,sessionId:'wrong'})).body.sessionId,'session-one')
  const feed=(await call(a,'feed')).body
  assert.deepEqual(feed.preferences,defaults)
  assert.equal(feed.items.length,1)
  assert.equal(feed.items[0].ref,ref)
  assert.equal(feed.items[0].read,false)
  assert.equal((await call(a,'read',{refs:[ref]})).body.items[0].read,true)
  assert.equal((await call(a,'dismiss',{refs:'all'})).code,400)
  assert.deepEqual((await call(a,'dismiss',{refs:[ref]})).body.items,[])
  assert.equal((await call(a,'open',{ref})).code,404)
  assert.equal((await call(b,'feed')).body.items.length,1)
  await call(b,'disable')
  await call(b,'enable')
  assert.equal((await call(b,'open',{ref:sent[1].data.ref})).code,404)
})

test('only the selected browser is muted, stale preference edits fail, and tests still send',async t=>{
  const {call,sent,emit}=setup(t)
  const a=subscriber('a'),b=subscriber('b')
  for (const sub of [a,b]) await call(sub,'enable')
  const {revision}=(await call(a,'feed')).body
  const input={revision,preferences:{enabled:[],quiet:null}}
  assert.equal((await call(b,'preferences',input)).code,409)
  assert.equal((await call(a,'preferences',{revision,preferences:{enabled:['unknown']}})).code,400)
  assert.equal((await call(a,'preferences',input)).code,200)
  assert.equal((await call(a,'preferences',{revision,preferences:defaults})).code,409)
  emit();await tick()
  assert.deepEqual(sent.map(d=>d.endpoint),[b.endpoint])
  const feed=(await call(a,'feed')).body
  assert.equal(feed.items[0].silent,true)
  assert.deepEqual(feed.preferences,input.preferences)
  assert.equal((await call(a,'test')).code,200)
  assert.deepEqual(sent[1].data,{kind:'test'})
  assert.equal((await call(a,'preferences',{preferences:defaults})).code,400)
  await call(a,'enable')
  const replaced=(await call(a,'feed')).body
  assert.notEqual(replaced.revision,feed.revision)
  assert.deepEqual(replaced.preferences,feed.preferences)
  assert.deepEqual(replaced.items,[])
  assert.equal((await call(a,'preferences',{revision:feed.revision,preferences:defaults})).code,409)
  await call(a,'clear')
  assert.equal((await call(a,'feed')).code,404)
  assert.equal((await call(b,'feed')).code,404)
})
