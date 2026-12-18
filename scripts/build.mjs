import {build} from 'esbuild'
import {readFile,writeFile,mkdir,copyFile,realpath} from 'node:fs/promises'
import {resolve,join,relative,isAbsolute,dirname,basename,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {configuration,patch} from './config.mjs'
import {runtimeLock} from './runtime-lock.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const [transport,hostname,output,...extra]=process.argv.slice(2)
if (extra.length) throw Error('Unexpected build arguments')
const config=configuration(transport,hostname)
let out=resolve(root,output || 'dist')
if (config.hostname) {
  const outside=path=>relative(root,path).startsWith('..'+sep)
  const message='Configured builds require a new private directory outside this repository'
  if (!output || !isAbsolute(output) || !outside(out)) throw Error(message)
  // A parent symlink can point back into the checkout. Write only to the resolved location.
  out=join(await realpath(dirname(out)),basename(out))
  if (!outside(out)) throw Error(message)
  await mkdir(out,{mode:0o700})
}
await mkdir(join(out,'locale'),{recursive:true})
await mkdir(join(out,'worker'),{recursive:true})
await mkdir(join(out,'host'),{recursive:true})
const pkg=JSON.parse(await readFile(join(root,'package.json'),'utf8'))
const shared={absWorkingDir:root,bundle:true,target:'es2022',define:{__COMPANION_CONFIG__:JSON.stringify(config)},legalComments:'inline'}
const remote=config.transport!=='off'
const host=remote?'src/host/index.ts':'src/host/off.ts'
await build({...shared,entryPoints:[host],platform:'node',format:'esm',packages:'external',outfile:join(out,'host/index.js')})
await build({...shared,entryPoints:['src/client/index.ts'],platform:'browser',format:'iife',outfile:join(out,'client.js')})
await copyFile(join(root,'src/worker/worker.js'),join(out,'worker/worker.js'))
for(const path of ['LICENSE','locale/en.json','locale/zh.json','icon.svg']) await copyFile(join(root,path),join(out,path))
await writeFile(join(out,'cordis.patch.yml'),patch(config))
const manifest={name:pkg.name,version:pkg.version,license:pkg.license,private:true,type:'module',description:pkg.description,engines:pkg.engines,
  files:['host/index.js','client.js','worker/worker.js','icon.svg','locale/*.json','cordis.patch.yml'],
  exports:{'.':'./host/index.js','./client':'./client.js','./locale/*.json':'./locale/*.json','./icon':'./icon.svg'},
  dsh:{bundle:{patch:'./cordis.patch.yml'},client:{platform:'web',immediately:true,inject:['@deepseek-ai/dsh-client-remote-connection']}}}
if (remote) {
  manifest.dependencies=pkg.dependencies
  manifest.files.push('npm-shrinkwrap.json')
  const lock=JSON.parse(await readFile(join(root,'package-lock.json'),'utf8'))
  await writeFile(join(out,'npm-shrinkwrap.json'),JSON.stringify(runtimeLock(lock,pkg),null,2)+'\n')
}
await writeFile(join(out,'package.json'),JSON.stringify(manifest,null,2)+'\n')
console.log(`Built ${pkg.name} (${config.transport}); no plugin installed or network route started.`)
