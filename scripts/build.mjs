import {build} from 'esbuild'
import {readFile,writeFile,mkdir,copyFile,readdir,lstat} from 'node:fs/promises'
import {join,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {patch} from './config.mjs'
import {runtimeLock} from './runtime-lock.mjs'
import {files,checkText} from './privacy.mjs'

if (process.argv.length!==2) throw Error('Unexpected build arguments. Configure access in Desktop settings.')
const root=fileURLToPath(new URL('../',import.meta.url))
const out=join(root,'dist')
await mkdir(out,{recursive:true})
// Reject stale files, symlinks and hard links before overwriting a build.
async function checkOutput(dir,base='') {
  if (!(await lstat(dir)).isDirectory()) throw Error('Unsafe build directory')
  for (const name of await readdir(dir)) {
    const path=join(dir,name),info=await lstat(path)
    if (info.isDirectory() && files.some(file=>file.startsWith(base+name+'/'))) {
      await checkOutput(path,base+name+'/')
    } else if (!info.isFile() || info.nlink!==1 || !files.includes(base+name)) {
      throw Error('Unexpected item in dist. Use a fresh output directory.')
    }
  }
}
await checkOutput(out)
for (const file of files) await mkdir(dirname(join(out,file)),{recursive:true})
const pkg=JSON.parse(await readFile(join(root,'package.json'),'utf8'))
const lock=JSON.parse(await readFile(join(root,'package-lock.json'),'utf8'))
const shared={absWorkingDir:root,bundle:true,target:'es2022',legalComments:'inline'}
await build({...shared,entryPoints:['src/host/index.ts'],platform:'node',format:'esm',packages:'external',outfile:join(out,'host/index.js')})
const qrLicense=await readFile(new URL('../LICENSE',import.meta.resolve('uqr')),'utf8')
await build({...shared,entryPoints:['src/client/index.ts'],platform:'browser',format:'iife',outfile:join(out,'client.js'),
  banner:{js:'/*! uqr\n'+qrLicense.trim()+'\n*/'}})
await build({...shared,entryPoints:['src/worker/worker.js'],platform:'browser',format:'iife',outfile:join(out,'worker/worker.js')})
for (const path of ['LICENSE','README.md','locale/en.json','locale/zh.json','icon.svg']) await copyFile(join(root,path),join(out,path))
await writeFile(join(out,'cordis.patch.yml'),patch)
const {name,version,description,license,engines,dependencies}=pkg
const manifest={name,version,description,license,engines,dependencies,type:'module',
  repository:{type:'git',url:'git+https://github.com/why-did/dsh-remote-companion.git'},
  publishConfig:{access:'public',tag:'alpha'},
  files:files.filter(file=>file!=='package.json'),
  exports:{'.':'./host/index.js','./client':'./client.js','./locale/*.json':'./locale/*.json','./icon':'./icon.svg'},
  dsh:{bundle:{patch:'./cordis.patch.yml'},client:{platform:'web',immediately:true,inject:['@deepseek-ai/dsh-client-remote-connection']}}}
await writeFile(join(out,'npm-shrinkwrap.json'),JSON.stringify(runtimeLock(lock,pkg),null,2)+'\n')
await writeFile(join(out,'package.json'),JSON.stringify(manifest,null,2)+'\n')
for (const file of files) checkText(file,await readFile(join(out,file),'utf8'))
console.log(`Built ${name}@${version} with remote access off by default.`)
