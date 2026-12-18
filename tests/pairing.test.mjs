import test from 'node:test'
import assert from 'node:assert/strict'
import {localOrigin} from '../src/local-origin.js'
import {matchingRequest, validCode} from '../src/client/pairing-policy.js'

const origin = 'http://127.0.0.1:34001'
const code = 'ABCDEFG2'
const row = {id:'fixture', code, sourceIp:'127.0.0.1', expiresInMs:1500, authority:origin}

test('only a plain loopback origin is accepted; no tokens, paths or invalid ports', () => {
  assert.equal(localOrigin(origin+'/'),origin)
  for (const bad of [null, origin+'/settings',origin+'?login=qr','http://127.0.0.1:99999','http://192.0.2.1:443']) {
    assert.equal(localOrigin(bad),null)
  }
})

test('local and remote requests cannot approve one another', () => {
  for (const hostname of ['mac.example.ts.net','private.example.org']) {
    const remote = {...row,id:'phone',authority:`http://${hostname}`}
    const options = {origin,hostname,code,mobile:true}
    assert.equal(matchingRequest([row,remote],options),'phone')
    assert.equal(matchingRequest([row,remote],{...options,mobile:false}),'fixture')
    assert.equal(matchingRequest([remote],{...options,hostname:null}),undefined)
    assert.equal(matchingRequest([remote],{...options,hostname:'other.example.org'}),undefined)
  }
})

test('reject stale, ambiguous, invalid and non-loopback requests', () => {
  const check=rows=>matchingRequest(rows,{origin,code,mobile:false})
  assert.equal(check([row,row]),undefined)
  for (const changes of [{expiresInMs:0},{expiresInMs:'10'},{sourceIp:null},{sourceIp:'192.0.2.1'},{code:'BBBBBBBB'}]) {
    assert.equal(check([{...row,...changes}]),undefined)
  }
  for (const invalid of ['0','1','O','I']) assert.equal(validCode(invalid.repeat(8)),false)
})
