import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {startCompanion} from '../src/host/access.js'
import {detectTailscale} from '../src/host/tailscale.js'
import {policy,settings} from '../src/host/settings.js'

const hostname='mac.example.ts.net'
const enabled={enabled:true,hostname,transport:'tailscale'}
const desktop={id:'mac',principal:{kind:'owner'},signal:new AbortController().signal,
  ctx:{fiber:{parent:{fiber:{runtime:{name:'host-authentication-desktop'}}}}}}
const origin='http://127.0.0.1:34001'
const headers={origin,host:'127.0.0.1:34001','content-type':'application/json','x-dsh-companion':'1'}

function fixture(access=settings(),overrides={}) {
  const calls=[],writes=[],clean=[]
  const entry={options:{config:{access,other:true}}}
  const editor={async edit(target,change){
    assert.equal(target,entry)
    writes.push(change(target.options.config))
  }}
  const owner={fiber:{entry},get:name=>name==='configEditor'?editor:null}
  let route
  const ctx={
    connection:{trustedHosts:policy(access).hosts},
    remoteConnection:{config:{logoutRealm:policy(access).logoutRealm}},
    webServer:{getOrigin:()=>origin,register(r){route=r;return ()=>{}}},
    effect(fn){clean.push(fn())},inject(){},
    ...overrides.ctx
  }
  startCompanion(owner,ctx,access,{
    detect:async()=>{calls.push('detect');return {hostname}},
    notify:(_,host)=>calls.push(['push',host]),
    serve:(_,host,report)=>{calls.push(['serve',host]);report('started')},
    ...overrides.io
  })
  assert.equal(route.auth,'required')
  async function post(input,peer=desktop,opts={}) {
    let code,body
    const req=Object.assign(Readable.from([JSON.stringify(input)]),{method:'POST',headers,...opts})
    await route.handler(req,{writeHead(n){code=n;return this},end(data){body=JSON.parse(data)}},peer)
    return {code,...body}
  }
  return {calls,writes,post,entry,editor,dispose:()=>clean.forEach(fn=>fn())}
}

test('reading settings never probes or enables access, detection is explicit and approval rechecks identity',async()=>{
  const f=fixture()
  const {revision,phase}=await f.post({action:'status'})
  assert.equal(phase,'off')
  assert.deepEqual(f.calls,[])
  assert.deepEqual(await f.post({action:'detect',revision}),{code:200,hostname})
  assert.deepEqual(f.writes,[])
  assert.equal((await f.post({...enabled,action:'enable',revision})).saved,true)
  assert.deepEqual(f.writes,[{access:enabled,other:true}])
  assert.deepEqual(f.calls,['detect','detect'])
})

test('Desktop forwards requests without Origin only for its admitted owner on the loopback host',async()=>{
  const f=fixture()
  const forwarded={...headers}
  delete forwarded.origin
  const input={action:'status'}
  assert.equal((await f.post(input,desktop,{headers:forwarded})).code,200)
  assert.equal((await f.post(input,{...desktop,ctx:{}},{headers:forwarded})).code,403)
  assert.equal((await f.post(input,desktop,{headers:{...forwarded,host:hostname}})).code,403)
  assert.equal((await f.post(input,desktop,{headers:{...forwarded,origin:'null'}})).code,403)
  assert.deepEqual(f.writes,[])
})

test('applications, guests, spoofed origins, stale choices and malformed settings cannot change access',async()=>{
  const f=fixture()
  const {revision}=await f.post({action:'status'})
  const input={...enabled,action:'enable',revision}
  for (const peer of [null,{...desktop,ctx:{}},{...desktop,principal:{kind:'guest'}},{...desktop,signal:AbortSignal.abort()}]) {
    assert.equal((await f.post(input,peer)).code,403)
  }
  for (const opts of [{method:'GET'},{headers:{...headers,origin:'https://'+hostname}},
      {headers:{...headers,host:hostname}},{headers:{...headers,'x-dsh-companion':''}}]) {
    assert.equal((await f.post(input,desktop,opts)).code,403)
  }
  assert.equal((await f.post({...input,revision:'old'})).code,409)
  assert.equal((await f.post({...input,hostname:'*'})).code,400)
  assert.equal((await f.post({...input,hostname:'x'.repeat(1500)})).code,413)
  f.editor.edit=null
  assert.equal((await f.post(input)).error,'readOnly')
  assert.deepEqual(f.writes,[])
  assert.deepEqual(f.calls,[])
})

test('changed device, occupied route, concurrent save, stale configuration and disposal block activation',async()=>{
  for (const result of [{hostname:'new.example.ts.net'},{error:'occupied'}]) {
    const f=fixture(undefined,{io:{detect:async()=>result}})
    const {revision}=await f.post({action:'status'})
    assert.equal((await f.post({...enabled,action:'enable',revision})).code,409)
    assert.deepEqual(f.writes,[])
  }
  for (const disposing of [true,false]) {
    let resume
    const f=fixture(undefined,{io:{detect:()=>new Promise(resolve=>{resume=resolve})}})
    const {revision}=await f.post({action:'status'})
    const request={...enabled,action:'enable',revision}
    const pending=f.post(request)
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal((await f.post(request)).code,409)
    if (disposing) f.dispose()
    else f.entry.options.config.access=enabled
    resume({hostname})
    assert.equal((await pending).code,503)
    assert.deepEqual(f.writes,[])
  }
})

test('only the effective approved authority starts transports and disable keeps logout ownership',async()=>{
  for(const ctx of [{connection:{trustedHosts:[]}}, {remoteConnection:{config:{}}}]) {
    const f=fixture(enabled,{ctx})
    assert.equal((await f.post({action:'status'})).phase,'conflict')
    assert.deepEqual(f.calls,[])
  }
  const f=fixture(enabled)
  assert.deepEqual(f.calls,[['push',hostname],['serve',hostname]])
  const {revision,phase}=await f.post({action:'status'})
  assert.equal(phase,'started')
  await f.post({action:'disable',revision})
  assert.deepEqual(f.writes[0].access,{...enabled,enabled:false})
  const custom=fixture({...enabled,transport:'custom-https'})
  assert.deepEqual(custom.calls,[['push',hostname]])
  assert.equal((await custom.post({action:'status'})).phase,'custom')
})

test('Tailscale discovery reads only local status, refuses unknown routes and redacts CLI failures',async()=>{
  const signal=new AbortController().signal
  const status={BackendState:'Running',Self:{DNSName:hostname+'.'},Peer:{ignored:true}}
  const calls=[]
  const result=await detectTailscale(signal,async args=>{calls.push(args);return args[0]==='status'?status:{}})
  assert.deepEqual(result,{hostname})
  assert.deepEqual(calls,[['status','--json','--peers=false'],['serve','status','--json']])
  assert.deepEqual(await detectTailscale(signal,async()=>status),{error:'occupied'})
  assert.deepEqual(await detectTailscale(signal,async()=>null),{error:'signedOut'})
  assert.deepEqual(await detectTailscale(signal,async()=>{throw Error('sensitive diagnostic')}),{error:'unavailable'})
})

test('settings recovery after a disconnect only repeats reads and waits for the new revision',async()=>{
  const {readBack}=await import('../src/client/access.js')
  const updates=[]
  const current={...enabled,revision:'new'}
  const result=await readBack({...enabled,action:'enable',revision:'old'},new AbortController().signal,async input=>{
    updates.push(input)
    if (updates.length===1) throw Error('reconnecting')
    return current
  })
  assert.deepEqual(updates,[{action:'status'},{action:'status'}])
  assert.deepEqual(result,current)
})
