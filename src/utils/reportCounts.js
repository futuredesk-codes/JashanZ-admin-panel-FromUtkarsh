import { useState, useEffect } from 'react'
import { getReportCounts } from '../api/content'

const CHANGED = 'jz:reports-changed'
const EMPTY = { booms: 0, posts: 0, total: 0 }

// Tell every badge to ask again, after an admin dealt with a reported item.
export const notifyReportsChanged = () => window.dispatchEvent(new Event(CHANGED))

// How many reported Booms / posts are waiting for review; asked again every minute.
export function useReportCounts(enabled) {
  const [counts, setCounts] = useState(EMPTY)

  useEffect(() => {
    if (!enabled) return undefined
    let cancelled = false
    const load = () => {
      getReportCounts()
        .then(data => { if (!cancelled) setCounts({ ...EMPTY, ...data }) })
        .catch(() => {}) // a badge is not worth an error on every page
    }
    load()
    const timer = setInterval(load, 60000)
    window.addEventListener(CHANGED, load)
    return () => { cancelled = true; clearInterval(timer); window.removeEventListener(CHANGED, load) }
  }, [enabled])

  return enabled ? counts : EMPTY
}
