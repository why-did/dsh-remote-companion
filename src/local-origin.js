export function localOrigin(url) {
  if (typeof url !== 'string' || !/^http:\/\/127\.0\.0\.1:\d{1,5}\/?$/.test(url)) return null
  try {
    const address = new URL(url)
    return Number(address.port) > 0 ? address.origin : null
  } catch { return null }
}
