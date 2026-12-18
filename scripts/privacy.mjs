export const files=[
  'LICENSE','README.md','client.js','cordis.patch.yml','host/index.js','icon.svg',
  'locale/en.json','locale/zh.json','npm-shrinkwrap.json','package.json','worker/worker.js'
]

// Fail closed without printing matched values. This complements manual review
// and an independent secret scanner on the final extracted package.
const rules=[
  /[\x00\ufffd]|\/(?:Users|home|private\/var|private\/tmp|tmp)\/|[a-z]:\\Users\\|\.local\b/i,
  /(?:[\w-]+\.)+ts\.net\b|(?:^|[^\w])(?:\d{1,3}\.){3}\d{1,3}\b|\bf[cd][\da-f]{2}:(?:[\da-f]{0,4}:)+/i,
  /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i,
  /-----BEGIN [\w ]*PRIVATE KEY|(?:tskey-|github_pat_|gh[pousr]_|npm_)[\w-]{12,}|(?:_authToken|authorization)\s*[:=]\s*["']?[\w-]{10,}/i,
  /[?&](?:token|key|access_token|login|code)=[^&\s"']{5,}/i,
  /["']?(?:pairing_?code|loginToken|privateKey|accessToken|p256dh|authToken|password|secret)["']?\s*[:=]\s*["'][^"']{5,}/i,
  /https:\/\/(?:web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com)\//i,
  /(?:^|\s)(?:sourceMappingURL|file:\/\/)|\.\.\/artifacts\/|remote-companion-dev\b/i
]

export function checkText(file,text) {
  if (!files.includes(file)) throw Error('Unexpected package file')
  const safe=text.replaceAll('127.0.0.1','loopback')
  if (rules.some(rule=>rule.test(safe))) throw Error('Potential sensitive information in '+file)
  // No arbitrary URLs, including registry mirrors and embedded credentials.
  for (const [url,host] of text.matchAll(/https?:\/\/([a-z0-9._@-]+)[^\s"']*/ig)) {
    if (file==='npm-shrinkwrap.json' &&
        ['https://www.patreon.com/feross','https://feross.org/support'].includes(url)) continue
    if (!['registry.npmjs.org','github.com','www.w3.org','127.0.0.1','example.org'].includes(host)) {
      throw Error('Unexpected URL in '+file)
    }
  }
}
