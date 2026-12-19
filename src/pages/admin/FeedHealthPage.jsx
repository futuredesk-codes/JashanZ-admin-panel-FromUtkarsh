import { useState, useEffect, useCallback } from 'react'
import { getRankingStatus, getRankingMetrics, getTopRanked, getFlagged, clearFlag as clearFlagApi } from '../../api/ranking'
import { ApiError } from '../../api/client'
import { usePermissions } from '../../context/PermissionsContext'

// Feed health: how the ranked BOOM feed and the ranked vibe post feed do against the plain (newest first) feed, what
// they put on top, and items held back for suspicious traffic. Read only, except "Clear flag" (contentModeration FULL).

const MODE_TEXT = {
  off: 'Off: everyone gets the newest-first feed',
  optin: 'Team test: ranked only with ?ranked=1',
  percent: 'A/B test',
  on: 'On: everyone gets the ranked feed',
}

const JOB_LABELS = {
  rankerScoreActive: 'Scores (every 5 min)',
  rankerRescoreAll: 'Full rescore (every 3 h)',
  rankerAverages: 'Platform averages (hourly)',
  rankerFreshness: 'Freshness (hourly)',
  rankerTastes: 'Viewer tastes (every 30 min)',
  rankerDailyMetrics: 'Daily metrics (every 6 h)',
  rankerPostScoreActive: 'Post scores (every 5 min)',
  rankerPostRescoreAll: 'Post full rescore (every 3 h)',
  rankerPostAverages: 'Post averages (hourly)',
  rankerPostFreshness: 'Post freshness (hourly)',
}

const KINDS = [
  { key: 'boom', label: 'BOOMs' },
  { key: 'post', label: 'Vibe posts' },
]

// what each daily number means and how to show it; `better` = which direction is good
const METRICS = [
  { key: 'intentPer100', label: 'Intent taps / 100 views', fmt: (v) => v.toFixed(2), better: 'up', main: true },
  { key: 'bookingsFromBooms', label: 'Bookings after a tap (7 d)', fmt: (v) => String(v), better: 'up', sum: true },
  { key: 'watchMsPerViewer', label: 'Watch time / viewer', fmt: (v) => `${(v / 60000).toFixed(1)} min`, better: 'up' },
  { key: 'completionRate', label: 'Completion', fmt: (v) => `${(v * 100).toFixed(1)}%`, better: 'up' },
  { key: 'fastSkipRate', label: 'Fast skips', fmt: (v) => `${(v * 100).toFixed(1)}%`, better: 'down' },
  { key: 'return7', label: 'Back after 7 days', fmt: (v) => `${(v * 100).toFixed(1)}%`, better: 'up' },
  { key: 'newVendorShare', label: 'Views to new vendors', fmt: (v) => `${(v * 100).toFixed(1)}%`, better: 'up' },
  { key: 'top5Share', label: 'Views to top 5% makers', fmt: (v) => `${(v * 100).toFixed(1)}%`, better: 'down' },
  { key: 'notInterestedPer100', label: 'Not interested / 100', fmt: (v) => v.toFixed(2), better: 'down' },
  { key: 'reportPer100', label: 'Reports / 100', fmt: (v) => v.toFixed(2), better: 'down' },
]

// vibe post rows (kind=post)
const POST_METRICS = [
  { key: 'actionsPer100', label: 'Taps + comments / 100 posts seen', fmt: (v) => v.toFixed(2), better: 'up', main: true },
  { key: 'tapsPer100', label: 'Vendor / profile taps / 100', fmt: (v) => v.toFixed(2), better: 'up' },
  { key: 'commentsPer100', label: 'Comments / 100', fmt: (v) => v.toFixed(2), better: 'up' },
  { key: 'dwellRate', label: 'Real looks (3 s+)', fmt: (v) => `${(v * 100).toFixed(1)}%`, better: 'up' },
  { key: 'return7', label: 'Back after 7 days', fmt: (v) => `${(v * 100).toFixed(1)}%`, better: 'up' },
  { key: 'top5Share', label: 'Views to top 5% makers', fmt: (v) => `${(v * 100).toFixed(1)}%`, better: 'down' },
  { key: 'notInterestedPer100', label: 'Not interested / 100', fmt: (v) => v.toFixed(2), better: 'down' },
  { key: 'reportPer100', label: 'Reports / 100', fmt: (v) => v.toFixed(2), better: 'down' },
]

const modeTextOf = (c) => (c ? (c.mode === 'percent' ? `A/B test: ranked for ${c.rankedPercent}% of viewers` : MODE_TEXT[c.mode]) : '')

const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—')
const pct = (v) => (v == null ? '—' : `${(v * 100).toFixed(0)}%`)

// views-weighted average of a metric over rows (sum for counts); null when no row has it
const combine = (rows, m) => {
  const usable = rows.filter((r) => r[m.key] != null)
  if (!usable.length) return null
  if (m.sum) return usable.reduce((s, r) => s + r[m.key], 0)
  const weight = (r) => (m.key === 'watchMsPerViewer' || m.key === 'return7' ? r.viewers : r.views) || 0
  const total = usable.reduce((s, r) => s + weight(r), 0)
  return total ? usable.reduce((s, r) => s + r[m.key] * weight(r), 0) / total : null
}

function Card({ title, children, right }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-100">
        <h2 className="text-sm font-black text-slate-700">{title}</h2>
        {right}
      </div>
      {children}
    </div>
  )
}

function Th({ children }) {
  return <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-wide whitespace-nowrap">{children}</th>
}

export default function FeedHealthPage() {
  const { can } = usePermissions()
  const canAct = can('contentModeration', 'FULL')

  const [status, setStatus] = useState(null)
  const [rows, setRows] = useState([])
  const [top, setTop] = useState([])
  const [flagged, setFlagged] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [clearing, setClearing] = useState(null)
  const [actionError, setActionError] = useState('')
  const [range, setRange] = useState(7)
  const [kind, setKind] = useState('boom')
  const isPost = kind === 'post'

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    Promise.all([getRankingStatus(), getRankingMetrics(30, kind), getTopRanked(50, kind), getFlagged(kind)])
      .then(([s, m, t, f]) => {
        setStatus(s)
        setRows(m.items || [])
        setTop(t.items || [])
        setFlagged(f.items || [])
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Could not load feed health.'))
      .finally(() => setLoading(false))
  }, [kind])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- load()'s own setState calls are the fetch-on-mount trigger
  useEffect(() => { load() }, [load])

  const clearFlag = async (item) => {
    setClearing(item._id)
    setActionError('')
    try {
      await clearFlagApi(item._id, kind)
      setFlagged((prev) => prev.filter((x) => x._id !== item._id))
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not clear the flag.')
    } finally {
      setClearing(null)
    }
  }

  const days = [...new Set(rows.map((r) => r.day))].sort().reverse()
  const recentDays = new Set(days.slice(0, range))
  const ranked = rows.filter((r) => r.group === 'ranked' && recentDays.has(r.day))
  const chrono = rows.filter((r) => r.group === 'chrono' && recentDays.has(r.day))

  // the selected feed's switch and counts (older servers send no `post`)
  const feed = status ? (isPost ? status.post : status) : null
  const modeText = modeTextOf(feed)
  const metrics = isPost ? POST_METRICS : METRICS
  const itemWord = isPost ? 'post' : 'BOOM'

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-black text-slate-800">Feed Health</h1>
          <p className="text-sm text-slate-500 mt-0.5">How the ranked {isPost ? 'vibe post' : 'BOOM'} feed does against the newest-first feed, what it puts on top, and {itemWord}s held back for suspicious views</p>
          <div className="flex gap-1.5 mt-3">
            {KINDS.map((k) => (
              <button key={k.key} onClick={() => setKind(k.key)} className={`px-3.5 py-1.5 rounded-lg text-xs font-bold ${kind === k.key ? 'bg-brand text-white' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'}`}>
                {k.label}
              </button>
            ))}
          </div>
        </div>
        <button onClick={load} disabled={loading} className="px-4 py-2 rounded-xl text-sm font-bold bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 disabled:opacity-40">
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {error && <div className="bg-danger/8 text-danger rounded-xl px-4 py-3 text-sm font-semibold">{error}</div>}
      {actionError && <div className="bg-danger/8 text-danger rounded-xl px-4 py-3 text-sm font-semibold">{actionError}</div>}

      {status && !feed && (
        <div className="bg-warning/10 text-warning rounded-xl px-4 py-3 text-sm font-semibold">The server does not have vibe post ranking yet.</div>
      )}

      {feed && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white rounded-2xl border border-slate-100 p-4 lg:col-span-2">
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">Ranking switch</p>
            <p className="text-base font-black text-slate-800 mt-1">{modeText}</p>
            <p className="text-xs text-slate-400 mt-1">Settings version {feed.version}. Changed on the server only (rankingConfig{isPost ? ', --kind=post' : ''}).</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-100 p-4">
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">{isPost ? 'Posts' : 'BOOMs'} scored</p>
            <p className="text-2xl font-black text-slate-800 mt-1">{feed.counts.scored}</p>
            <p className="text-xs text-slate-400 mt-1">{isPost ? `${feed.counts.discoverable} public ones can be shown to anyone` : `${feed.counts.eligible} can be shown`}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-100 p-4">
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">Held back</p>
            <p className={`text-2xl font-black mt-1 ${feed.counts.flagged ? 'text-warning' : 'text-slate-800'}`}>{feed.counts.flagged}</p>
            <p className="text-xs text-slate-400 mt-1">suspicious views, see below</p>
          </div>
        </div>
      )}

      <Card
        title="Ranked vs newest-first"
        right={
          <div className="flex gap-1.5">
            {[7, 14, 30].map((d) => (
              <button key={d} onClick={() => setRange(d)} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${range === d ? 'bg-brand text-white' : 'bg-slate-50 text-slate-500 hover:bg-slate-100'}`}>
                {d} days
              </button>
            ))}
          </div>
        }
      >
        {!ranked.length && !chrono.length ? (
          <p className="px-4 py-10 text-center text-sm text-slate-400">No daily numbers yet. They appear once the ranking worker has run for a full day.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50/70 border-b border-slate-100">
                <tr><Th>Measure</Th><Th>Ranked</Th><Th>Newest first</Th><Th>Difference</Th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="px-4 py-3 text-xs font-bold text-slate-700">Viewers / views</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{ranked.reduce((s, r) => s + r.viewers, 0)} / {ranked.reduce((s, r) => s + r.views, 0)}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{chrono.reduce((s, r) => s + r.viewers, 0)} / {chrono.reduce((s, r) => s + r.views, 0)}</td>
                  <td className="px-4 py-3 text-xs text-slate-300">—</td>
                </tr>
                {metrics.map((m) => {
                  const a = combine(ranked, m)
                  const b = combine(chrono, m)
                  const diff = a != null && b ? (a - b) / b : null
                  const good = diff == null || Math.abs(diff) < 0.02 ? null : (diff > 0) === (m.better === 'up')
                  return (
                    <tr key={m.key} className={m.main ? 'bg-brand/5' : ''}>
                      <td className="px-4 py-3 text-xs font-bold text-slate-700 whitespace-nowrap">{m.label}{m.main && <span className="ml-1.5 text-[10px] text-brand">main measure</span>}</td>
                      <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">{a == null ? '—' : m.fmt(a)}</td>
                      <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">{b == null ? '—' : m.fmt(b)}</td>
                      <td className={`px-4 py-3 text-xs font-bold whitespace-nowrap ${good == null ? 'text-slate-400' : good ? 'text-success' : 'text-danger'}`}>
                        {diff == null ? '—' : `${diff > 0 ? '+' : ''}${(diff * 100).toFixed(0)}%`}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p className="px-4 py-3 text-xs text-slate-400 border-t border-slate-100">
              {isPost
                ? 'Ranked = viewers who got ranked posts that day. Stop a rollout step when "Back after 7 days" falls more than 3% or reports rise more than 20%.'
                : 'Ranked = viewers who got ranked BOOMs that day. Stop a rollout step when "Back after 7 days" falls more than 3%, "Views to new vendors" halves, or reports rise more than 20%.'}
            </p>
          </div>
        )}
      </Card>

      <Card title={`Held back for suspicious views (${flagged.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50/70 border-b border-slate-100">
              <tr><Th>{isPost ? 'Post' : 'BOOM'}</Th><Th>Maker</Th><Th>All viewers</Th><Th>New accounts</Th><Th>Posted</Th><Th>Action</Th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {flagged.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400 text-sm">Nothing held back</td></tr>
              ) : flagged.map((item) => (
                <tr key={item._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-xs text-slate-700 max-w-[260px] truncate">{(isPost ? item.post?.description : item.boom?.caption) || <span className="text-slate-400">{isPost ? 'No text' : 'No caption'}</span>}</td>
                  <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{item.authorName || '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{item.allViewers}</td>
                  <td className="px-4 py-3 text-xs font-bold text-warning">{item.allViewers ? pct(item.youngViewers / item.allViewers) : '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{fmtDateTime(item.createdAt)}</td>
                  <td className="px-4 py-3">
                    {canAct ? (
                      <button onClick={() => clearFlag(item)} disabled={clearing === item._id} className="px-2.5 py-1.5 rounded-lg bg-success/10 text-success hover:bg-success/15 text-xs font-bold disabled:opacity-40">
                        Clear flag
                      </button>
                    ) : <span className="text-xs text-slate-300">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-4 py-3 text-xs text-slate-400 border-t border-slate-100">A {itemWord} is held back when, past 100 viewers, most of them are accounts under 3 days old. Clearing it puts it back in the feed for good.{isPost ? ' A held-back post still shows to its author\'s own connections.' : ''}</p>
        </div>
      </Card>

      <Card title={isPost ? 'Top 50 public posts in the ranked feed' : 'Top 50 in the ranked feed'}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50/70 border-b border-slate-100">
              {isPost ? (
                <tr><Th>#</Th><Th>Post</Th><Th>Maker</Th><Th>City</Th><Th>Quality</Th><Th>Score</Th><Th>Viewers</Th><Th>Real looks</Th><Th>Taps</Th><Th>Comments</Th><Th>Test stage</Th></tr>
              ) : (
                <tr><Th>#</Th><Th>BOOM</Th><Th>Maker</Th><Th>City</Th><Th>Quality</Th><Th>Score</Th><Th>Viewers</Th><Th>Completion</Th><Th>Intent taps</Th><Th>Test stage</Th></tr>
              )}
            </thead>
            <tbody className="divide-y divide-slate-100">
              {top.length === 0 ? (
                <tr><td colSpan={11} className="px-4 py-8 text-center text-slate-400 text-sm">{loading ? 'Loading…' : 'No scores yet'}</td></tr>
              ) : top.map((item, i) => (
                <tr key={item._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-xs text-slate-400">{i + 1}</td>
                  <td className="px-4 py-3 text-xs text-slate-700 max-w-[240px] truncate">
                    {isPost
                      ? item.post?.mediaUrl
                        ? <a href={item.post.mediaUrl} target="_blank" rel="noreferrer" className="hover:text-brand">{item.post.type === 'VIDEO' ? '▶ ' : ''}{item.post.description || 'No text'}</a>
                        : item.post?.description || 'No text'
                      : item.boom?.videoUrl
                        ? <a href={item.boom.videoUrl} target="_blank" rel="noreferrer" className="hover:text-brand">{item.boom.caption || 'No caption'}</a>
                        : item.boom?.caption || 'No caption'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{item.authorName || '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-500 capitalize whitespace-nowrap">{item.city || '—'}</td>
                  <td className={`px-4 py-3 text-xs font-bold ${item.quality >= 1 ? 'text-success' : 'text-slate-600'}`}>{item.quality?.toFixed(2)}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{item.feedScore?.toFixed(3)}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{item.viewers}</td>
                  {isPost ? (
                    <>
                      <td className="px-4 py-3 text-xs text-slate-600">{item.mediaType === 'VIDEO' ? '—' : pct(item.dwellRate)}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{item.taps}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{item.comments}</td>
                    </>
                  ) : (
                    <>
                      <td className="px-4 py-3 text-xs text-slate-600">{pct(item.completionRate)}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{item.intents}</td>
                    </>
                  )}
                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{item.stage >= 3 ? 'Done' : `${item.stage}${item.inWave ? ' (testing)' : ''}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-4 py-3 text-xs text-slate-400 border-t border-slate-100">
            {isPost
              ? 'Quality 1.00 = as good as the average post. Score = quality fading with age (half every 36 h). Only public posts of public profiles are listed; private posts reach only their maker\'s connections.'
              : 'Quality 1.00 = as good as the average BOOM. Score = quality fading with age. Each viewer\'s feed also depends on their city, who they follow and what they like.'}
          </p>
        </div>
      </Card>

      {status?.jobs?.length > 0 && (
        <Card title="Ranking worker">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50/70 border-b border-slate-100"><tr><Th>Job</Th><Th>Last run</Th><Th>Took</Th><Th>Last error</Th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {status.jobs.map((j) => (
                  <tr key={j._id}>
                    <td className="px-4 py-3 text-xs font-bold text-slate-700 whitespace-nowrap">{JOB_LABELS[j._id] || j._id}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{fmtDateTime(j.lastOkAt)}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{j.lastMs != null ? `${(j.lastMs / 1000).toFixed(1)} s` : '—'}</td>
                    <td className="px-4 py-3 text-xs text-danger max-w-[320px] truncate">{j.lastError && (!j.lastOkAt || new Date(j.lastErrorAt) > new Date(j.lastOkAt)) ? `${fmtDateTime(j.lastErrorAt)}: ${j.lastError}` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}
