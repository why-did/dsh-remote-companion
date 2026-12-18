import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {serveLifecycle} from '../src/host/tailscale.js'

const hostname='mac.example.ts.net'
const origin='http://127.0.0.1:34001'
const running={Self:{DNSName:hostname+'.'},BackendState:'Running'}
const login={status:401,text:async()=>'dsh-device-pairing'}
const status=['status','--json','--peers=false']
const routes=['serve','status','--json']

function fixture(overrides={}) {
  const timers=new Map()
  const queries=[], probes=[], launches=[], signals=[], reports=[]
  const child=Object.assign(new EventEmitter(),{
    pid:1,exitCode:null,signalCode:null,kill:signal=>signals.push(signal)
  })
  const io={
    getOrigin:()=>origin,
    query:async args=>args[0]==='status'?running:{},
    fetch:async()=>login,
    ...overrides
  }
  const stop=serveLifecycle(hostname,{
    getOrigin:()=>io.getOrigin(),
    query(args,signal){ queries.push(args); return io.query(args,signal) },
    fetch(url,options){ probes.push({url,...options}); return io.fetch(url,options) },
    launch(args){ launches.push(args); return child },
    setTimeout(fn,ms){ timers.set(fn,ms); return fn },
    clearTimeout:fn=>timers.delete(fn),
    report:phase=>reports.push(phase)
  })
  async function tick(delay=1000) {
    assert.deepEqual([...timers.values()],[delay])
    const [fn]=timers.keys()
    timers.delete(fn)
    await fn()
  }
  return {io,stop,tick,timers,queries,probes,launches,signals,child,reports}
}

test('Serve checks the listener, machine, routes and login before starting one foreground child',async()=>{
  const f=fixture()
  await f.tick()
  assert.deepEqual(f.queries,[status,routes,routes])
  assert.equal(f.probes[0].url,origin+'/')
  assert.equal(f.probes[0].redirect,'error')
  assert.deepEqual(f.launches,[['serve','--https=443',origin]])
  assert.equal(f.timers.size,0)
  f.stop()
  f.stop()
  f.child.emit('close')
  assert.deepEqual(f.signals,['SIGINT'])
  assert.equal(f.timers.size,0)
})

test('invalid listeners, other machines and signed-out backends never reach the probe',async()=>{
  for (const url of ['http://192.0.2.1:1234',origin+'/app','http://127.0.0.1:0','http://127.0.0.1:65536']) {
    const f=fixture({getOrigin:()=>url})
    await f.tick()
    assert.deepEqual(f.queries,[])
    assert.deepEqual(f.launches,[])
    f.stop()
  }
  for (const state of [{...running,Self:{DNSName:'other.example.ts.net.'}},{...running,BackendState:'Stopped'}]) {
    const f=fixture({query:async()=>state})
    await f.tick()
    assert.deepEqual(f.queries,[status])
    assert.deepEqual(f.probes,[])
    assert.deepEqual(f.launches,[])
    f.stop()
    assert.equal(f.timers.size,0)
  }
})

test('occupied, malformed and newly occupied Serve state stops without mutations',async()=>{
  for (const value of [null,false,0,'',[],{TCP:{}},{Foreground:{}},{AllowFunnel:{}},{unknown:true}]) {
    const f=fixture({query:async args=>args[0]==='status'?running:value})
    await f.tick()
    assert.deepEqual(f.queries,[status,routes])
    assert.deepEqual(f.probes,[])
    assert.deepEqual(f.launches,[])
    assert.equal(f.timers.size,0)
    f.stop()
  }
  const f=fixture({fetch:async()=>{
    f.io.query=async()=>({Foreground:{}})
    return login
  }})
  await f.tick()
  assert.deepEqual(f.queries,[status,routes,routes])
  assert.deepEqual(f.launches,[])
  assert.equal(f.timers.size,0)
  f.stop()
})

test('unexpected login or CLI failure retries without logging response details',async()=>{
  for (const override of [
    {fetch:async()=>({...login,status:200})},
    {fetch:async()=>({...login,text:async()=>'unexpected response'})},
    {query:async()=>{throw Error('sensitive diagnostic')}}
  ]) {
    const f=fixture(override)
    await f.tick()
    assert.deepEqual(f.launches,[])
    assert.doesNotMatch(f.reports.join(' '),/sensitive|unexpected response/)
    f.io.query=async args=>args[0]==='status'?running:{}
    f.io.fetch=async()=>login
    await f.tick(30000)
    assert.equal(f.launches.length,1)
    f.stop()
  }
})

test('a port change during login or after child exit requires fresh checks',async()=>{
  const next='http://127.0.0.1:34002'
  const f=fixture({fetch:async()=>{
    f.io.getOrigin=()=>next
    f.io.fetch=async()=>login
    return login
  }})
  await f.tick()
  assert.deepEqual(f.launches,[])
  await f.tick(30000)
  f.child.emit('close')
  f.io.getOrigin=()=>origin
  await f.tick(30000)
  assert.deepEqual(f.probes.map(p=>p.url),[origin+'/',next+'/',origin+'/'])
  assert.deepEqual(f.launches.map(args=>args.at(-1)),[next,origin])
  f.stop()
})

test('disposal cancels pending work and prevents a late launch or restart',async()=>{
  for (const phase of ['timer','status','routes','login','recheck']) {
    let calls=0
    const f=fixture({
      query:async args=>{
        const step=['status','routes','recheck'][calls++]
        if (step===phase) f.stop()
        return args[0]==='status'?running:{}
      },
      fetch:async()=>{
        if (phase==='login') f.stop()
        return login
      }
    })
    if (phase==='timer') f.stop()
    else await f.tick()
    assert.equal(f.queries.length,{timer:0,status:1,routes:2,login:2,recheck:3}[phase])
    if (f.probes.length) assert.ok(f.probes[0].signal.aborted)
    assert.deepEqual(f.launches,[])
    assert.equal(f.timers.size,0)
  }
})
