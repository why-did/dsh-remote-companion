// Desktop's app origin survives listener port changes. Keep one local
// preference per full profile ID, separate from credentials and access config.
const prefix='dsh-remote-companion.device-name.v1.'
export const nameLimit=48

export function cleanName(value) {
  if (typeof value!=='string' || value.length>nameLimit || /[\p{Cc}\p{Bidi_Control}\u2028\u2029]/u.test(value)) return null
  const name=value.trim()
  return name && !/[^\s\p{Cf}\p{M}]/u.test(name) ? null : name
}

export function readName(row) {
  if (!row.shortId || row.current) return ''
  try {
    return cleanName(localStorage.getItem(prefix+row.id)) ?? ''
  } catch { return null }
}

export function saveName(row,previous,draft) {
  if (!row.shortId || !row.canRevoke || row.current || previous===null) return 'nameFailed'
  const name=cleanName(draft)
  if (name===null) return 'invalidName'
  if (readName(row)!==previous) return 'changed'
  try {
    if (name) localStorage.setItem(prefix+row.id,name)
    else localStorage.removeItem(prefix+row.id)
    return name ? 'nameSaved' : 'nameRemoved'
  } catch { return 'nameFailed' }
}
