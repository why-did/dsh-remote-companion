import test from 'node:test'
import assert from 'node:assert/strict'
import {registerDesktopDevice} from '../src/host/desktop-device.js'

function peer(provider,kind='owner') {
  return {id:'desktop-peer',principal:{kind},signal:new AbortController().signal,
    ctx:{fiber:{parent:{fiber:{runtime:{name:provider}}}}}}
}
function fixture() {
  const listeners={},bindings=new Map(),cleanup=[]
  registerDesktopDevice({inject(services,apply){
    assert.deepEqual(services,['webServer','deviceHub'])
    apply({
      deviceHub:{
        lookup:p=>bindings.get(p),
        bind(p,device){bindings.set(p,device);return ()=>bindings.delete(p)}
      },
      effect:fn=>cleanup.push(fn()),
      on:(event,fn)=>{listeners[event]=fn}
    })
  }})
  return {listeners,bindings,cleanup}
}

test('only a verified Desktop owner is registered once, with cleanup',()=>{
  const {listeners,bindings,cleanup}=fixture()
  const desktop=peer('host-authentication-desktop')
  listeners['webserver/index-inject']([],desktop)
  const next=()=>42
  assert.equal(listeners['webserver/upgrade']({},null,null,desktop,next),42)
  assert.equal(cleanup.length,1)
  assert.deepEqual(bindings.get(desktop),{id:desktop.id,kind:'desktop',secure:false})
  cleanup[0]()
  assert.equal(bindings.size,0)
})

test('browser, unrecognized, expired and already-bound peers keep their original identities',()=>{
  const {listeners,bindings,cleanup}=fixture()
  const existing=peer('host-authentication-desktop')
  bindings.set(existing,{id:'known'})
  for(const identity of [undefined,peer('remote-connection'),peer('host-authentication-token'),
    peer('host-authentication-desktop','guest'),peer(undefined),existing,
    {...peer('host-authentication-desktop'),signal:AbortSignal.abort()}]) {
    const request={headers:{'user-agent':'Desktop'},socket:{remoteAddress:'127.0.0.1'}}
    assert.equal(listeners['webserver/upgrade'](request,null,null,identity,()=>true),true)
  }
  assert.equal(cleanup.length,0)
  assert.deepEqual([...bindings.values()],[{id:'known'}])
})
