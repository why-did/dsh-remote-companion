import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runtimeLock} from '../scripts/runtime-lock.mjs'

const read=name=>JSON.parse(readFileSync(new URL('../'+name,import.meta.url)))
const pkg=read('package.json')
const lock=read('package-lock.json')

test('configured builds pin production dependencies without build tools',()=>{
  const {packages}=runtimeLock(lock,pkg)
  assert.deepEqual(packages[''].dependencies,pkg.dependencies)
  assert.equal(packages[''].devDependencies,undefined)
  for (const name of Object.keys(pkg.devDependencies)) assert.ok(!packages['node_modules/'+name])
  for (const name of Object.keys(pkg.dependencies)) assert.ok(packages['node_modules/'+name])
  for (const [path,entry] of Object.entries(packages)) {
    if (!path) continue
    assert.ok(entry.integrity && entry.license)
    assert.deepEqual(entry,lock.packages[path])
  }
})

test('reject a stale or incompatible source lock',()=>{
  assert.throws(()=>runtimeLock(lock,{...pkg,dependencies:{}}),/package lock/)
  assert.throws(()=>runtimeLock({...lock,lockfileVersion:1},pkg),/package lock/)
})
