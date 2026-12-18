import {spawn, execFile} from 'node:child_process'
import {localOrigin} from '../local-origin.js'

const cli = '/Applications/Tailscale.app/Contents/MacOS/Tailscale'
function report(phase) { console.info('[remote-companion]',phase) }

function query(args, options) {
  return new Promise((resolve,reject)=>execFile(cli,args,options,(error,stdout)=>{
    if (error) return reject(error)
    try { resolve(JSON.parse(stdout)) }
    catch { reject(new Error('Invalid CLI response')) }
  }))
}

export function startTailscale(ctx, hostname) {
  // DSH_PROFILE is supplied to tool shells, not necessarily to the Electron host.
  if (process.platform !== 'darwin' || !process.execPath.includes('/DeepSeek Harness.app/')) return report('not Desktop')
  ctx.effect(() => {
    const env = {...process.env, TAILSCALE_BE_CLI:'1'}
    const stop = serveLifecycle(hostname, {
      getOrigin: () => ctx.webServer.getOrigin(),
      query: (args,signal) => query(args,{timeout:6000, maxBuffer:4194304, env, encoding:'utf8', signal}),
      launch: args => spawn(cli,args,{stdio:'ignore',env}),
      fetch, setTimeout, clearTimeout, report
    })
    process.once('exit',stop)
    return () => { process.off('exit',stop); stop() }
  },'Private Tailscale Serve for this Desktop listener')
}

// All external operations are supplied by the Desktop adapter.
export function serveLifecycle(hostname, io) {
  const controller = new AbortController()
  const {signal} = controller
  let timer, child
  function schedule(ms) {
    if (!signal.aborted) timer = io.setTimeout(start, ms)
  }
  function retry(reason) {
    if (signal.aborted) return
    io.report(reason)
    schedule(30000)
  }
  async function vacant() {
    const routes = await io.query(['serve','status','--json'],signal)
    // Only an explicit empty object establishes vacancy. Never reset a route.
    if (signal.aborted) return false
    if (!routes || typeof routes !== 'object' || Array.isArray(routes) || Object.keys(routes).length) {
      io.report('route occupied or unknown')
      return false
    }
    return true
  }
  async function start() {
    if (signal.aborted || child) return
    let phase = 'listener'
    try {
      const origin = localOrigin(io.getOrigin())
      if (!origin) return io.report('not loopback')
      phase = 'tailscale'
      const state = await io.query(['status','--json','--peers=false'],signal)
      if (signal.aborted) return
      if (state?.Self?.DNSName !== hostname+'.' || state.BackendState !== 'Running') return retry('not signed in')
      phase = 'routes'
      if (!await vacant() || signal.aborted) return
      phase = 'login check'
      const probe = await io.fetch(origin+'/', {redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(5000)])})
      if (probe.status !== 401 || !(await probe.text()).includes('dsh-device-pairing')) return retry('login unavailable')
      if (signal.aborted) return
      // The probe can take several seconds. Recheck both before spawning.
      phase = 'routes'
      if (!await vacant() || signal.aborted) return
      if (localOrigin(io.getOrigin()) !== origin) return retry('listener changed')
      phase = 'starting'
      io.report(phase)
      child = io.launch(['serve','--https=443',origin])
      child.on('error',()=>io.report('Serve error'))
      child.once('close',()=>{
        child = undefined
        retry('stopped')
      })
    } catch { retry(phase+' failed') }
  }
  io.report('loaded')
  schedule(1000)
  return function stop() {
    if (signal.aborted) return
    controller.abort()
    io.clearTimeout(timer)
    if (child?.pid && child.exitCode === null && child.signalCode === null) child.kill('SIGINT')
  }
}
