import test from 'node:test'
import assert from 'node:assert/strict'
import {deviceRows,revokeDevice} from '../src/client/device-policy.js'

const live={source:'dsh/gateway',status:'live'}
const phone={id:'mobile',kind:'phone',model:'Phone',browser:{name:'Safari'},platform:'iOS',states:[live],lastLoginAt:100}
const mac={id:'host',kind:'desktop',states:[live]}
const offline={...phone,id:'previous',states:[{...live,status:'disconnected'}],lastLoginAt:50}
const pending={id:'new',kind:'browser',states:[{source:'dsh/admission',status:'pending'}]}
const list={hostId:'host',currentDeviceId:'host',devices:[offline,phone,pending,mac]}
const key=deviceRows(list).find(r=>r.id===phone.id).key
const ok=value=>({ok:true,value})
const signal=new AbortController().signal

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
    [ok({status:'rejected',reason:'no-known-issuer'}),'unsupported'],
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
