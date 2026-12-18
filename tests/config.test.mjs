import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {policy,settings,validHost} from '../src/host/settings.js'
import {patch} from '../scripts/config.mjs'
import {checkText} from '../scripts/privacy.mjs'

test('one universal patch preserves startup authorities and never requires Companion for DSH to load',()=>{
  assert.doesNotMatch(patch,/inject:|https?:|\.ts\.net|webServer\.port|browserLogout/)
  assert.match(patch,/\.\.\.ctx\.webStartup\.trustedHosts/)
  assert.equal(patch.match(/ctx.get\('remoteCompanionAccess'\)\?\./g)?.length,2)
  for (const state of [undefined,{},null,{enabled:true},{enabled:1,transport:'custom-https',hostname:'a.example.org'}]) {
    assert.deepEqual(policy(state),{hosts:[],logoutRealm:undefined})
    assert.equal(settings(state).enabled,false)
  }
})

test('remote sign-out follows the hostname across restarts and pauses without keeping trust',()=>{
  for (const [transport,hostname] of [['tailscale','mac.example.ts.net'],['custom-https','private.example.org']]) {
    const value={transport,hostname,enabled:true}
    const realm='dsh-remote-companion:'+hostname
    assert.deepEqual(policy(value),{hosts:[hostname],logoutRealm:realm})
    assert.deepEqual(policy({...value,enabled:false}),{hosts:[],logoutRealm:realm})
  }
})

test('no build can embed a local hostname through command-line arguments',()=>{
  const build=fileURLToPath(new URL('../scripts/build.mjs',import.meta.url))
  const result=spawnSync(process.execPath,[build,'custom-https','private.example.org'],{encoding:'utf8'})
  assert.equal(result.status,1)
  assert.match(result.stderr,/Unexpected build arguments/)
})

test('only a single private DNS authority is accepted',()=>{
  for(const host of ['*.test.dev','https://site.example','site.example/a','0.0.0.0','127.0.0.1','site.example:8443',
      "a' + ctx.x + '.dev",'bad.localhost','a..example','bad\n.example','Bad.example',null,'example.org.']) {
    assert.equal(validHost('custom-https',host),false)
    assert.deepEqual(policy({enabled:true,transport:'custom-https',hostname:host}).hosts,[])
  }
  assert.equal(validHost('tailscale','host.example.org'),false)
  assert.equal(validHost('unknown','host.example.org'),false)
})

test('the release scanner rejects extra files and sensitive values without printing them',()=>{
  assert.throws(()=>checkText('.env',''),/Unexpected package file/)
  for (const bad of ['device.'+'sample.'+'ts.net','https://private.example.org','user'+'@'+'test.invalid',
    '192.0.2.2','fd00::1','/Us'+'ers/test','privateKey: "'+'x'.repeat(25)+'"','?login='+'x'.repeat(10)]) {
    assert.throws(()=>checkText('client.js',bad),err=>!err.message.includes(bad))
  }
})
