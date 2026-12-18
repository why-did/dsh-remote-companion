import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {existsSync,mkdtempSync,rmSync,symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {basename,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {configuration,patch} from '../scripts/config.mjs'

test('configured builds reject a parent symlink into the checkout',t=>{
  const root=fileURLToPath(new URL('../',import.meta.url))
  const tmp=mkdtempSync(join(tmpdir(),'companion-test-'))
  t.after(()=>rmSync(tmp,{recursive:true,force:true}))
  const link=join(tmp,'checkout')
  symlinkSync(root,link,'junction')
  const output=join(link,basename(tmp))
  const result=spawnSync(process.execPath,[join(root,'scripts/build.mjs'),'custom-https','private.example.org',output],{encoding:'utf8'})
  assert.equal(result.status,1)
  assert.match(result.stderr,/outside this repository/)
  assert.equal(existsSync(output),false)
})

test('default bundle leaves trusted hosts and remote sign-out unchanged',()=>{
  assert.equal(configuration().transport,'off')
  assert.doesNotMatch(patch(configuration()),/trustedHosts|remote-connection|logoutRealm/)
})

test('remote sign-out uses one stable realm per hostname across Desktop port changes',()=>{
  for (const [mode,host] of [['tailscale','mac.example.ts.net'],['custom-https','private.example.org']]) {
    const yaml=patch(configuration(mode,host))
    assert.ok(yaml.includes(`- id: remote-connection
  name: '@deepseek-ai/dsh-client-remote-connection'
  config:
    logoutRealm: 'dsh-remote-companion:${host}'
`))
    assert.equal(yaml.match(/logoutRealm:/g).length,1)
    assert.doesNotMatch(yaml,/webServer\.port|browserLogout/)
  }
})

test('unexpected build arguments are rejected before creating a configured package',t=>{
  const tmp=mkdtempSync(join(tmpdir(),'companion-test-'))
  t.after(()=>rmSync(tmp,{recursive:true,force:true}))
  const build=fileURLToPath(new URL('../scripts/build.mjs',import.meta.url))
  const output=join(tmp,'package')
  const result=spawnSync(process.execPath,[build,'custom-https','private.example.org',output,'--unexpected'],{encoding:'utf8'})
  assert.equal(result.status,1)
  assert.match(result.stderr,/Unexpected build arguments/)
  assert.equal(existsSync(output),false)
})

test('one trusted DNS name; no wildcard, URL, path, address or patch expression',()=>{
  for(const host of ['*.test.dev','https://site.example','site.example/a','0.0.0.0','127.0.0.1','site.example:8443',"a' + ctx.x + '.dev",'bad.localhost','a..example'])
    assert.throws(()=>configuration('custom-https',host))
  assert.throws(()=>configuration('tailscale','host.example.org'))
  assert.throws(()=>configuration('off','host.example.org'))
  for(const [mode,host] of [['tailscale','mac.example.ts.net'],['custom-https','private.example.org']]){
    assert.ok(patch(configuration(mode,host)).includes(`['${host}', ...ctx.webStartup.trustedHosts]`))
  }
})
