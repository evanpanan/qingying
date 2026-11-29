import {isTauri} from '../lib/env'
// Public site token only; never an API key. Tracking stays off until configured.
export function startWebAnalytics() {
  const token=(import.meta.env.VITE_CLOUDFLARE_ANALYTICS_TOKEN??'3afd1e5fa77e4679a359e375ac990f3c').trim()
  if(isTauri()||!import.meta.env.PROD||!token||!['www.lightvid.app','lightvid.app'].includes(location.hostname))return
  if(!/^[a-f0-9]{32}$/.test(token)||document.querySelector('script[src^="https://static.cloudflareinsights.com/beacon.min.js"]'))return
  const script=document.createElement('script')
  script.src='https://static.cloudflareinsights.com/beacon.min.js'
  script.type='module'
  script.defer=true
  script.dataset.lightvidAnalytics='cloudflare'
  script.setAttribute('data-cf-beacon',JSON.stringify({token,spa:true}))
  // Only Cloudflare's page/performance beacon: no form, file or transcript events.
  document.head.appendChild(script)
}
