// Only exact, lower-case ASCII DNS names enter the DSH trust list.
export function validHost(transport, name) {
  if (typeof name!=='string' || name.length>253 ||
      !name.split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
      !/\.[a-z]{2,63}$/.test(name) || name.endsWith('.localhost')) return false
  if (transport==='tailscale') return /^[^.]+\.[^.]+\.ts\.net$/.test(name)
  return transport==='custom-https'
}

export function settings(access) {
  const {transport,hostname,enabled}=access??{}
  if (typeof enabled!=='boolean' || !validHost(transport,hostname)) {
    return {enabled:false,transport:null,hostname:null}
  }
  return {enabled,transport,hostname}
}

export function policy(access) {
  const {enabled,hostname}=settings(access)
  // Preserve ownership when access is paused, without trusting the host.
  return {
    hosts:enabled?[hostname]:[],
    logoutRealm:hostname?'dsh-remote-companion:'+hostname:undefined
  }
}

export function detectedHostname(status) {
  const dns=status?.Self?.DNSName
  if (status?.BackendState!=='Running' || typeof dns!=='string' || !dns.endsWith('.')) return null
  const name=dns.slice(0,-1)
  return validHost('tailscale',name)?name:null
}

export function vacant(routes) {
  return !!routes && typeof routes==='object' && !Array.isArray(routes) && !Object.keys(routes).length
}
