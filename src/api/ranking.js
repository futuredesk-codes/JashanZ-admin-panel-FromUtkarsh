import { api } from './client'

/* ── Feed health (feed ranking): kind 'boom' (default) or 'post' (vibe posts) ── */
const kindParam = (kind) => (kind === 'post' ? { kind: 'post' } : {})
export const getRankingStatus = () => api.get('/admin/ranking/status')
export const getRankingMetrics = (days = 30, kind = 'boom') => api.get('/admin/ranking/metrics', { days, ...kindParam(kind) })
export const getTopRanked = (limit = 50, kind = 'boom') => api.get('/admin/ranking/top', { limit, ...kindParam(kind) })
export const getFlagged = (kind = 'boom') => api.get('/admin/ranking/flagged', kindParam(kind))
export const clearFlag = (id, kind = 'boom') => api.post(`/admin/ranking/flagged/${id}/clear${kind === 'post' ? '?kind=post' : ''}`)
export const setRankingSwitch = (kind, mode, rankedPercent) => api.post('/admin/ranking/switch', { kind, mode, ...(mode === 'percent' ? { rankedPercent } : {}) })
