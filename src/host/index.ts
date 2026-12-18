import {config} from '../config.js'
import {startTailscale} from './tailscale.js'
import {startNotifications} from './notifications.js'

export const inject = ['webServer', 'credentials']

export function apply(ctx: unknown) {
  if (config.transport === 'off') return
  startNotifications(ctx, config.hostname)
  if (config.transport === 'tailscale') startTailscale(ctx, config.hostname)
}
