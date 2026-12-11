export const NG_VIDEO_PATH = '/hire/video-packages-ng'
export const NG_VIDEO_API = '/api/ng-video-checkout'
export const NG_VIDEO_WHATSAPP = 'https://wa.me/qr/RXOOOIDIHPHUD1?s=p'
export const NG_VIDEO_PACKAGES = Object.freeze([
  {key:'starter', label:'Monthly editing starter', term:'1 month', amount:120000, count:4},
  {key:'edit', label:'You film. I edit.', term:'3 months', amount:300000, count:12},
  {key:'six', label:'Six-month editing pack', term:'6 months', amount:600000, count:24},
  {key:'retainer', label:'Annual editing retainer', term:'1 year', amount:1200000, count:52},
  {key:'ai', label:'AI video + editing', term:'3 months', amount:450000, count:12},
].map(Object.freeze))
export const getNgVideoPackage = key => NG_VIDEO_PACKAGES.find(item => item.key === key)
export const formatNaira = amount => '₦' + amount.toLocaleString('en-NG')
