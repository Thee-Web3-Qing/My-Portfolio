const key = 'qing_hire_campaign'
const safe = (value, max) => typeof value === 'string' && /^[a-z0-9._-]+$/i.test(value) && value.length <= max ? value.toLowerCase() : ''

export function sanitizeHireAttribution(value) {
  if (!value || typeof value !== 'object') return null
  const source = safe(value.source, 45), medium = safe(value.medium, 45)
  const campaign = safe(value.campaign, 80), content = safe(value.content, 80)
  const path = typeof value.path === 'string' && /^\/hire(?:\/[a-z0-9-]{1,55})?\/?$/.test(value.path) ? value.path.replace(/\/$/, '') : ''
  return source && campaign && path ? { source, medium, campaign, content, path } : null
}

export function readHireAttribution(location, storage) {
  const params = new URLSearchParams(location.search)
  const tagged = sanitizeHireAttribution({ source: params.get('utm_source'), medium: params.get('utm_medium'),
    campaign: params.get('utm_campaign'), content: params.get('utm_content'), path: location.pathname })
  try {
    if (tagged) storage.setItem(key, JSON.stringify(tagged))
    else if (!params.has('utm_source') && !params.has('utm_campaign')) return sanitizeHireAttribution(JSON.parse(storage.getItem(key) || 'null'))
    else storage.removeItem(key)
  } catch {}
  return tagged
}
