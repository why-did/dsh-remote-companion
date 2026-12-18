export type Configuration =
  | { transport: 'off'; hostname: null }
  | { transport: 'tailscale' | 'custom-https'; hostname: string }

declare const __COMPANION_CONFIG__: Configuration
export const config = __COMPANION_CONFIG__
