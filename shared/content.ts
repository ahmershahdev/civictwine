export const photoLimit = 2_000_000
export const encodedPhotoLimit = Math.ceil(photoLimit / 3) * 4
export const photoTypes = ['image/jpeg', 'image/png', 'image/webp']
export const linkError =
  'Check the link. Use a full HTTPS address without credentials or a custom port.'

function publicAddress(raw: string) {
  if (!/^https:\/\/[a-z\d.-]+(?:[/?#]|$)/i.test(raw) || /\\|%(?![\da-f]{2})/i.test(raw))
    return false
  try {
    const url = new URL(raw)
    const labels = url.hostname.split('.')
    const last = labels.at(-1) ?? ''
    return (
      labels.length > 1 &&
      url.hostname.length <= 253 &&
      /^[a-z]{2,63}$/.test(last) &&
      !['localhost', 'local', 'internal', 'lan', 'home', 'onion'].includes(last) &&
      labels.every(
        (label) => /^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/.test(label) && !label.startsWith('xn--'),
      )
    )
  } catch {
    return false
  }
}

// Addresses stay plain text. Never resolve a member-supplied host or fetch a preview.
export function safeText(value: string) {
  const text = value.normalize('NFKC')
  if (
    [...text].some((c) => c < ' ' && !'\t\r\n'.includes(c)) ||
    /[\u007f\u200b\u202a-\u202e\u2066-\u2069]/u.test(text)
  )
    return false
  if (
    /\b(?:javascript|vbscript|data|file|blob|intent|mailto|tel)\s*:/i.test(
      text.replace(/[\t\n\r]/g, ''),
    )
  )
    return false
  for (const match of text.matchAll(
    /(?:[a-z][a-z\d+.-]{0,32}:\/\/|https?:|\/\/|www\.)[^\s<>"']*/gi,
  )) {
    let address = match[0]
    while (address && '),.!?;]}'.includes(address.slice(-1))) address = address.slice(0, -1)
    if (!publicAddress(address)) return false
  }
  return true
}
