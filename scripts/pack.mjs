import {execFileSync} from 'node:child_process'
import {constants,copyFileSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
import {files,checkText} from './privacy.mjs'

const dist=fileURLToPath(new URL('../dist/',import.meta.url))
const stage=mkdtempSync(join(tmpdir(),'companion-pack-'))
try {
  const [pack]=JSON.parse(execFileSync('npm',['pack','--offline','--json','--ignore-scripts','--cache',join(stage,'cache'),dist],
    {cwd:stage,encoding:'utf8',stdio:['ignore','pipe','pipe']}))
  const archive=join(stage,pack.filename)
  const tar=(...args)=>execFileSync('tar',args,{encoding:'utf8'})
  const entries=tar('-tzf',archive).trim().split('\n').sort()
  assert.ok(JSON.stringify(entries)===JSON.stringify(files.map(f=>'package/'+f).sort()),'Unexpected package contents')
  for (const file of files) {
    const text=tar('-xOzf',archive,'package/'+file)
    checkText(file,text)
    assert.ok(text===readFileSync(join(dist,file),'utf8'),'Archive differs from build')
  }
  const pkg=JSON.parse(readFileSync(join(dist,'package.json')))
  assert.equal(pkg.name,'dsh-remote-companion')
  assert.ok(!pkg.private && !pkg.scripts && !pkg.devDependencies && pkg.publishConfig?.tag==='alpha')
  assert.equal(pkg.dsh.bundle.patch,'./cordis.patch.yml')
  const hash=createHash('sha256').update(readFileSync(archive)).digest('hex')
  if (process.argv[2]) copyFileSync(archive,resolve(process.argv[2],pack.filename),constants.COPYFILE_EXCL)
  console.log(`Checked ${pack.filename} (${entries.length} files, SHA-256 ${hash}). Nothing published.`)
} finally {
  rmSync(stage,{recursive:true,force:true})
}
