import { initial, parseConfig, type Config } from './config.ts'
export const projectKey = 'cks:last-project'
export const prefix = '#project='

// Detect accidental edits or truncated links. This is not authentication.
function checksum(data: string) {
  let hash = 2166136261
  for (const char of data) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  return (hash >>> 0).toString(36)
}
export function shareURL(page: string, c: Config) {
  const url = new URL(page)
  url.search = ''
  const clean = parseConfig(JSON.stringify(c))
  const bytes = new TextEncoder().encode(JSON.stringify(clean))
  const data = btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
  url.hash = prefix + checksum(data) + '.' + data
  return url.href
}
export function readLink(hash: string) {
  const m = /^#project=([a-z0-9]+)\.([A-Za-z0-9_-]+)$/.exec(hash)
  if (hash.length > 4096 || !m || checksum(m[2]) !== m[1]) throw Error('link')
  const binary = atob(m[2].replaceAll('-', '+').replaceAll('_', '/'))
  return parseConfig(
    new TextDecoder('utf-8', { fatal: true }).decode(
      Uint8Array.from(binary, (ch) => ch.charCodeAt(0)),
    ),
  )
}
export function restoreProject() {
  let config = initial
  let warning = ''
  try {
    const raw = localStorage.getItem(projectKey)
    if (raw !== null) {
      try {
        config = parseConfig(raw)
      } catch {
        warning = 'invalid'
      }
    }
  } catch {
    warning = 'offline'
  }
  return { config, warning }
}
