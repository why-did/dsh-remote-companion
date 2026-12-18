import {localOrigin} from '../local-origin.js'
import {validHost} from '../host/settings.js'

// The QR and the manual fallback share the same validated, credential-free origin.
export function phoneAddress(access) {
  if (access?.enabled !== true) return null
  const {transport,phase,hostname} = access
  if (phase !== (transport === 'tailscale' ? 'started' : 'custom')) return null
  return validHost(transport,hostname) ? 'https://'+hostname : null
}

export function validCode(code) {
  return typeof code === 'string' && /^[A-HJ-NP-Z2-9]{8}$/.test(code)
}

export function matchingRequest(requests, {code, origin, mobile, hostname}) {
  if (!validCode(code) || !localOrigin(origin) || (mobile && !hostname)) return
  // The proxy terminates TLS. DSH binds the ticket to its inner protocol and original Host.
  const authority = mobile ? `http://${hostname}` : localOrigin(origin)
  const matches = requests.filter(row => row.code === code && row.authority === authority &&
    row.sourceIp === '127.0.0.1' && Number.isFinite(row.expiresInMs) && row.expiresInMs > 0)
  if (matches.length === 1) return matches[0].id
}
