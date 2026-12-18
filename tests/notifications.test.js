import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,createECDH} from 'node:crypto'
import {Readable} from 'node:stream'
import {setTimeout as wait} from 'node:timers/promises'
import {generateRequestDetails,generateVAPIDKeys} from 'web-push'
import {startNotifications,observe,subscription} from '../src/host/notifications.js'

function sample() {
  return {endpoint:'https://web.push.apple.com/demo',keys:{auth:randomBytes(16).toString('base64url'),p256dh:createECDH('prime256v1').generateKeys().toString('base64url')}}
}
test('allowed providers, real Web Push encryption, and endpoint restrictions',()=>{
  const sub=sample()
  for (const host of ['web.push.apple.com','fcm.googleapis.com','updates.push.services.mozilla.com']) {
    const target=subscription({...sub,endpoint:`https://${host}/demo`})
    const req=generateRequestDetails(target,'{"kind":"finished"}',{vapidDetails:{...generateVAPIDKeys(),subject:'https://demo.example.ts.net'}})
    assert.ok(req.headers.Authorization && !req.body.includes('finished'))
  }
  for (const endpoint of ['http://web.push.apple.com/x','https://127.0.0.1/x','https://fcm.googleapis.com.invalid/x','https://web.push.apple.com:123/x','https://example.com@web.push.apple.com/x']) assert.throws(()=>subscription({...sub,endpoint}))
  assert.throws(()=>subscription({...sub,keys:{}}))
})
test('only real, unresolved requests; no child completion, cancellation, or late alerts',async()=>{
  const seen=[]
  const o=observe(kind=>seen.push(kind),5)
  const emit=(type,data,origin)=>o.event({id:'s',header:{origin}},{type,data})
  emit('approval/asked',{id:'1'});emit('approval/decided',{id:'1'})
  emit('approval/asked',{id:'2'})
  emit('tool/call',{name:'ask_user_question',callId:'3'})
  emit('tool/call',{name:'ask_user_question',callId:'4'});emit('tool/result',{message:{toolCallId:'4'}})
  await wait(20)
  emit('turn/end',{reason:{kind:'completed'}},'subagent')
  for (const kind of ['completed','error','blocked','max-tokens','aborted','forked','interrupted']) emit('turn/end',{reason:{kind}})
  emit('approval/asked',{id:'5'});o.stop();await wait(15)
  assert.deepEqual(seen,['approval','question','finished','failed','failed','failed'])
})
test('owner-only API, exact origin, device enrollment, duplicate, disable and clear',async()=>{
  const routes={},dispose=[];let saved
  startNotifications({credentials:{readRecord:async()=>saved,modifyRecord:async(_,fn)=>saved=await fn(saved)},on(){},effect(fn){dispose.push(fn())},webServer:{register(route){assert.equal(route.auth,'required');routes[route.path]=route.handler;return ()=>{}}}},'demo.example.ts.net')
  const sub=sample()
  async function call(action,peer='owner',origin='https://demo.example.ts.net') {
    const req=Readable.from([JSON.stringify({action,subscription:sub})]);req.method='POST';req.headers={origin,host:'demo.example.ts.net','content-type':'application/json','x-dsh-mobile':'1'}
    let code,body
    await routes['/dsh-push/manage'](req,{writeHead(status){code=status;return this},end(data){body=JSON.parse(data)}},{principal:{kind:peer}})
    return {code,body}
  }
  assert.equal((await call('key','guest')).code,403)
  assert.equal((await call('key','owner','https://other.example.ts.net')).code,403)
  assert.equal(saved,undefined)
  assert.deepEqual(Object.keys((await call('key')).body),['key'])
  for(const action of ['enable','enable','disable','enable','clear']) {
    assert.equal((await call(action)).code,200)
    const enabled=action==='enable'
    assert.deepEqual((await call('status')).body,{enabled,count:Number(enabled)})
  }
  dispose.forEach(fn=>fn())
})

function broadcaster(devices,sender,read) {
  const state={devices,keys:generateVAPIDKeys()}
  let listener,manage
  const dispose=[]
  const ctx={
    credentials:{
      readRecord:read??(async()=>({payload:state})),
      modifyRecord:async(_,update)=>{
        const next=await update({payload:state})
        if (next) Object.assign(state,next.payload)
        return {payload:state}
      }
    },
    on(name,fn){if(name==='session/event')listener=fn},
    effect(fn){dispose.push(fn())},
    webServer:{register(row){
      if(row.path.endsWith('/manage')) manage=row.handler
      return ()=>{}
    }}
  }
  startNotifications(ctx,'demo.example.ts.net',sender)
  return {
    state,stop:()=>dispose.forEach(fn=>fn()),
    emit:()=>listener({id:'demo',header:{}},{type:'turn/end',data:{reason:{kind:'completed'}}}),
    async enroll(subscription){
      const req=Readable.from([JSON.stringify({action:'enable',subscription})])
      req.method='POST'
      req.headers={host:'demo.example.ts.net',origin:'https://demo.example.ts.net',
        'content-type':'application/json','x-dsh-mobile':'1'}
      await manage(req,{writeHead(code){assert.equal(code,200);return this},end(){}},{principal:{kind:'owner'}})
    }
  }
}
const tick=()=>new Promise(resolve=>setImmediate(resolve))

test('broadcast is scoped to the active origin and never forwards session data',async()=>{
  const sent=[]
  const f=broadcaster([{origin:'https://other.example.ts.net',sub:sample()},
    {origin:'https://demo.example.ts.net',sub:sample()}],
    async(_,body,options)=>sent.push([JSON.parse(body),options.vapidDetails.subject]))
  f.emit()
  await tick()
  const ref=sent[0][0].ref
  assert.match(ref,/^[0-9a-f-]{36}$/)
  assert.deepEqual(sent,[[{kind:'finished',ref},'https://demo.example.ts.net']])
  f.stop()
})

test('a late provider failure cannot remove a replacement subscription, even with identical keys',async()=>{
  let reject
  const f=broadcaster([],()=>new Promise((_,fail)=>{reject=fail}))
  const sub=sample()
  await f.enroll(sub)
  const first=f.state.devices[0].id
  f.emit()
  await tick()
  await f.enroll(sub)
  assert.notEqual(first,f.state.devices[0].id)
  reject({statusCode:410})
  await tick()
  assert.equal(f.state.devices.length,1)
  f.emit()
  await tick()
  reject({statusCode:404})
  await tick()
  assert.equal(f.state.devices.length,0)
  f.stop()
})

test('disposing the host cancels sends waiting for the store',async()=>{
  let complete,sends=0
  const f=broadcaster([{origin:'https://demo.example.ts.net',sub:sample()}],async()=>sends++,
    ()=>new Promise(resolve=>{complete=resolve}))
  f.emit()
  f.stop()
  complete({payload:f.state})
  await tick()
  assert.equal(sends,0)
})
