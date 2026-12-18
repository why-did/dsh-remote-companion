import test from 'node:test'
import assert from 'node:assert/strict'
import {deviceRows,revokeDevice} from '../src/client/device-policy.js'
import {cleanName,readName,saveName} from '../src/client/device-names.js'

const live={source:'dsh/gateway',status:'live'}
const phone={id:'mobile',kind:'phone',model:'Phone',browser:{name:'Safari'},platform:'iOS',states:[live],lastLoginAt:100}
const mac={id:'host',kind:'desktop',states:[live]}
const offline={...phone,id:'previous',states:[{...live,status:'disconnected'}],lastLoginAt:50}
const pending={id:'new',kind:'browser',states:[{source:'dsh/admission',status:'pending'}]}
const list={hostId:'host',currentDeviceId:'host',devices:[offline,phone,pending,mac]}
const key=deviceRows(list).find(r=>r.id===phone.id).key
const ok=value=>({ok:true,value})
const signal=new AbortController().signal

const chrome={...phone,model:undefined,browser:{name:'Chrome'},platform:'ios'}
const personal={...chrome,id:'12345678-0000-8000-8000-000000000001'}
const work={...chrome,id:'23456789-0000-8000-8000-000000000002'}
const directory={...list,devices:[mac,personal,work]}

test('identical iPhones have distinct IDs that match the signed-in phone and survive host restarts',()=>{
  const [,a,b]=deviceRows(directory)
  assert.match(a.shortId,/^[2-9A-HJ-NP-Z]{6}$/)
  assert.notEqual(a.shortId,b.shortId)
  const restarted={...directory,hostId:'new-host',devices:[work,{...personal,states:offline.states}]}
  for (const row of [a,b]) {
    const phoneRows=deviceRows({...restarted,currentDeviceId:row.id})
    assert.equal(phoneRows.find(item=>item.current).shortId,row.shortId)
  }
  const provisional={...personal,id:personal.id.replace('-8000-','-4000-')}
  assert.ok(deviceRows({...list,devices:[mac,provisional,{...pending,id:work.id}]}).every(r=>!r.shortId))
})

test('colliding prefixes extend on both screens and invalidate a previous sign-out selection',async()=>{
  const collision={...personal,id:'12345679-f000-8000-8000-000000000001'}
  const devices=[mac,personal,collision,work]
  const [,a,b,c]=deviceRows({...directory,devices})
  assert.ok(a.shortId.length>6)
  assert.notEqual(a.shortId,b.shortId)
  assert.equal(c.shortId.length,6)
  const reversed=deviceRows({...directory,currentDeviceId:collision.id,devices:[...devices].reverse()})
  assert.equal(reversed.find(row=>row.current).shortId,b.shortId)
  assert.equal(reversed.find(row=>row.id===a.id).shortId,a.shortId)
  const hub={list:async()=>ok({...directory,devices}),requestLogout:async()=>assert.fail('stale selection')}
  assert.equal(await revokeDevice(hub,deviceRows(directory)[1].key,signal),'changed')
  const near={...personal,id:personal.id.slice(0,-1)+'2'}
  const last=deviceRows({...directory,devices:[personal,near]})
  assert.notEqual(last[0].shortId,last[1].shortId)
})

test('local aliases use the full ID, restore defaults, and reject stale or unsafe updates',t=>{
  const store=new Map()
  const saved=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value),removeItem:key=>store.delete(key)
  }})
  t.after(()=>{if (saved) Object.defineProperty(globalThis,'localStorage',saved); else delete globalThis.localStorage})
  const [host,a,b]=deviceRows(directory)
  assert.equal(saveName(host,'','No'),'nameFailed')
  assert.equal(saveName(a,'','  私人手机 📱 '),'nameSaved')
  assert.equal(readName({...a,shortId:b.shortId}),'私人手机 📱')
  assert.equal(readName({...b,shortId:a.shortId}),'')
  assert.equal(saveName(a,'','Stale'),'changed')
  assert.equal(saveName(a,readName(a),'  '),'nameRemoved')
  assert.equal(store.size,0)
  for (const invalid of ['a'.repeat(49),'x\ny','\u200b','\u202etest','\u0000',42,null]) {
    assert.equal(cleanName(invalid),null)
    assert.equal(saveName(b,'',invalid),'invalidName')
  }
  Object.defineProperty(globalThis,'localStorage',{get:()=>{throw Error('disabled')}})
  assert.equal(readName(a),null)
  assert.equal(saveName(a,null,'No'),'nameFailed')
})

test('current Mac, other browsers and pending applicants have distinct states and permissions',()=>{
  const rows=deviceRows(list)
  assert.deepEqual(rows.map(r=>[r.id,r.status,r.canRevoke]),[
    ['host','online',false],['mobile','online',true],['previous','offline',true],['new','pairing',false]
  ])
  assert.equal(rows[1].lastLoginAt,100)
  assert.equal(rows[1].browser,'Safari')
  assert.ok(deviceRows({...list,currentDeviceId:null}).every(r=>!r.canRevoke))
  assert.ok(deviceRows({...list,currentDeviceId:'mobile'}).filter(r=>r.current).every(r=>!r.canRevoke))
  assert.equal(deviceRows({...list,devices:[phone,phone]}),null)
  assert.equal(deviceRows(null),null)
})

test('recheck identity and revoke only the confirmed device, even if connection state changes',async()=>{
  const calls=[]
  const hub={
    list:async s=>{assert.equal(s,signal);return ok({...list,devices:[mac,{...phone,states:offline.states}]})},
    requestLogout:async (id,s)=>{calls.push([id,s]);return ok({deviceId:id,status:'completed'})}
  }
  assert.equal(await revokeDevice(hub,key,signal),'revoked')
  assert.deepEqual(calls,[['mobile',signal]])
})

test('stale choices, pending requests, the host, missing access and cancellation never send logout',async()=>{
  let calls=0
  const hub={requestLogout:async()=>{calls++}}
  for (const change of [
    {hostId:'new-host'}, {currentDeviceId:null}, {currentDeviceId:'other'},
    {devices:[mac]}, {devices:[phone,phone]}, {devices:[{...phone,model:'Different'}]},
    {devices:[{...phone,lastLoginAt:200}]}, {devices:[{...phone,states:pending.states}]}
  ]) {
    hub.list=async()=>ok({...list,...change})
    assert.equal(await revokeDevice(hub,key,signal),'changed')
  }
  hub.list=async()=>ok(list)
  for (const row of deviceRows(list).filter(r=>!r.canRevoke)) {
    assert.equal(await revokeDevice(hub,row.key,signal),'changed')
  }
  hub.list=async()=>({ok:false})
  assert.equal(await revokeDevice(hub,key,signal),'readFailed')
  const controller=new AbortController()
  hub.list=async()=>{controller.abort();return ok(list)}
  await revokeDevice(hub,key,controller.signal)
  assert.equal(calls,0)
})

test('only matching completed outcomes count as success and ambiguous results are never retried',async()=>{
  for (const [result,expected] of [
    [ok({status:'completed',deviceId:'other'}),'unconfirmed'],
    [ok({status:'rejected',reason:'unsupported'}),'unsupported'],
    [ok({status:'rejected',reason:'no-known-issuer'}),'unmanaged'],
    [ok({status:'rejected',reason:'not-found'}),'changed'],
    [ok({status:'rejected',reason:'in-progress'}),'rejected'],
    [ok({status:'failed',deviceId:'mobile',issuers:[{state:'partial'}]}),'partial'],
    [ok({status:'failed',deviceId:'mobile',issuers:[{state:'failed'}]}),'failed'],
    [{ok:false},'unconfirmed'],[null,'unconfirmed']
  ]) {
    let calls=0
    const hub={list:async()=>ok(list),requestLogout:async()=>{
      calls++
      if(!result)throw Error('disconnected')
      return result
    }}
    assert.equal(await revokeDevice(hub,key,signal),expected)
    assert.equal(calls,1)
  }
})
