import {config} from '../config.js'
import {startTailscale} from './tailscale.js'
import {startNotifications} from './notifications.js'
import {registerDesktopDevice} from './desktop-device.js'

export const inject = ['webServer', 'credentials']

export function apply(ctx: unknown) {
  if (config.transport === 'off') return
  registerDesktopDevice(ctx)
  startNotifications(ctx, config.hostname)
  if (config.transport === 'tailscale') startTailscale(ctx, config.hostname)
}
