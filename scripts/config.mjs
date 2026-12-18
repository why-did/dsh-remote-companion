export function configuration(transport='off', hostname) {
  if (transport==='off' && !hostname) return {transport,hostname:null}
  if (!['tailscale','custom-https'].includes(transport)) throw Error('Unknown or disabled transport')
  if (typeof hostname !== 'string' || hostname.length>253 || !hostname.includes('.') ||
      !hostname.split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
      !/\.[a-z]{2,63}$/.test(hostname) || /\.localhost$/.test(hostname)) {
    throw Error('Use a lowercase DNS name only, without a scheme, port, path or wildcard')
  }
  if (transport==='tailscale' && !/^[^.]+\.[^.]+\.ts\.net$/.test(hostname)) throw Error('Expected a Tailscale machine name')
  return {transport,hostname}
}

export function patch(config) {
  const trust=config.hostname ? `- id: connection\n  config:\n    trustedHosts: !!js "['${config.hostname}', ...ctx.webStartup.trustedHosts]"\n` : ''
  return trust + '- insert:\n    - id: remote-companion\n      name: dsh-remote-companion\n'
}
