import { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { getRankingStatus, getRankingMetrics, getTopRanked, getFlagged, clearFlag as clearFlagApi, setRankingSwitch } from '../../api/ranking'
import { ApiError } from '../../api/client'
import { usePermissions } from '../../context/PermissionsContext'
import FeedRankingGuide from './FeedRankingGuide'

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

// the switch choices, in rollout order
const SWITCH_OPTIONS = [
  { mode: 'off', label: 'Off', hint: 'Everyone gets the newest-first feed' },
  { mode: 'optin', label: 'Team test', hint: 'Ranked only for requests with ?ranked=1; normal users see no change' },
  { mode: 'percent', label: 'A/B test', hint: 'Ranked for a share of viewers, the rest newest first' },
  { mode: 'on', label: 'On', hint: 'Everyone gets the ranked feed' },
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

// "i" icon; hovering (or focusing it with the keyboard) opens a short explanation. `lines` = paragraphs.
// The popup is drawn on document.body (portal) with a fixed position, so no card can cover or cut it; it opens
// below the icon, or above when there is no room, and stays inside the window. It stays open while the mouse is on
// the icon or on the popup itself (a short delay lets the mouse cross the gap); a click pins it for touch screens.
const TIP_WIDTH = 320
function InfoTip({ lines }) {
  const btnRef = useRef(null)
  const tipRef = useRef(null)
  const [pos, setPos] = useState(null)
  const closeTimer = useRef(null)

  const cancelClose = () => clearTimeout(closeTimer.current)
  const hideSoon = () => {
    cancelClose()
    closeTimer.current = setTimeout(() => setPos(null), 200)
  }
  useEffect(() => () => clearTimeout(closeTimer.current), [])

  const show = () => {
    cancelClose()
    if (pos) return
    const r = btnRef.current?.getBoundingClientRect()
    if (!r) return
    const width = Math.min(TIP_WIDTH, window.innerWidth - 16)
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8))
    setPos({ left, width, top: r.bottom + 8, anchorTop: r.top })
  }
  const hide = () => {
    cancelClose()
    setPos(null)
  }

  // after the first paint, flip above the icon when the popup would leave the bottom of the window
  useLayoutEffect(() => {
    if (!pos || pos.flipped || !tipRef.current) return
    const h = tipRef.current.offsetHeight
    if (pos.top + h > window.innerHeight - 8) {
      const above = pos.anchorTop - 8 - h
      setPos({ ...pos, top: above >= 8 ? above : Math.max(8, window.innerHeight - 8 - h), flipped: true })
    }
  }, [pos])

  // page scroll / resize closes it (scrolling inside the popup does not)
  const isOpen = Boolean(pos)
  useEffect(() => {
    if (!isOpen) return
    const close = () => {
      clearTimeout(closeTimer.current)
      setPos(null)
    }
    const onScroll = (e) => {
      if (!tipRef.current?.contains(e.target)) close()
    }
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', close)
    }
  }, [isOpen])

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label="Is section ke baare me"
        onMouseEnter={show}
        onMouseLeave={hideSoon}
        onFocus={show}
        onBlur={hideSoon}
        onClick={() => (pos ? hide() : show())}
        onKeyDown={(e) => e.key === 'Escape' && hide()}
        className="ml-1.5 w-4 h-4 shrink-0 rounded-full border border-slate-300 text-slate-400 text-[10px] font-black leading-none inline-flex items-center justify-center hover:text-brand hover:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        i
      </button>
      {pos &&
        createPortal(
          <div
            ref={tipRef}
            role="tooltip"
            onMouseEnter={cancelClose}
            onMouseLeave={hideSoon}
            style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width, zIndex: 9999 }}
            className="max-h-[80vh] overflow-y-auto rounded-xl bg-slate-900 text-white text-xs font-normal normal-case tracking-normal leading-relaxed shadow-2xl ring-1 ring-white/10 p-3 space-y-1.5 text-left"
          >
            {lines.map((l, i) => (
              <p key={i}>{l}</p>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}

// Hinglish help for every section; `post` = the vibe post tab
const helpFor = (post) => {
  const item = post ? 'post' : 'BOOM'
  return {
    switch: [
      'Yeh batata hai ki users ko abhi kaunsi feed mil rahi hai, aur yahin se use badla jaata hai. BOOM aur Vibe posts ke switch alag hain.',
      '• Off: sabko purani feed (sabse naya sabse upar). Abhi yahi safe setting hai.',
      '• Team test: sirf wahi request ranked feed paati hai jisme ?ranked=1 likha ho. Normal app aur website users pe koi asar nahi; team Postman ya test build se check karti hai.',
      '• A/B test: "A/B share" me jitna % likha hai utne users ko ranked feed, baaki ko purani. Ek user hamesha usi group me rehta hai, to uski feed baar-baar nahi badalti.',
      '• On: sabko ranked feed.',
      'Badlav 1 minute me app aur website dono par lag jaata hai, app update nahi chahiye. Kuch bhi gadbad lage to Off dabao: 1 minute me purani feed wapas.',
    ],
    scored: post
      ? ['Kitne vibe posts ko background worker ne score diya (har 5 minute update hota hai).', 'Neeche wala number: kitne public posts kisi ko bhi dikhaye ja sakte hain. Private posts aur private profile wale posts isme nahi gine jaate, woh sirf apne connections ko hi dikhte hain.']
      : ['Kitne BOOMs ko background worker ne score diya (har 5 minute update hota hai).', 'Neeche wala number: kitne abhi feed me dikh sakte hain. Deleted, suspended ya abhi process ho rahe videos isme nahi aate.'],
    heldBackCount: [`Kitne ${item}s shak wale views ki wajah se roke gaye hain. Inhe naye logon ko nahi dikhaya jaata aur ye aage nahi badhte.`, 'Poori list neeche "Held back for suspicious views" me hai.'],
    compare: [
      `Yeh table do group ki tulna karti hai: "Ranked" = jinko us din ranked ${post ? 'post' : 'BOOM'} feed mili, "Newest first" = jinko purani feed mili. Yeh tabhi bharti hai jab switch Team test, A/B ya On ho.`,
      post
        ? 'Sabse zaroori line (main measure): 100 posts dekhne par kitni baar tagged vendor ya profile par tap hua, ya comment aaya.'
        : 'Sabse zaroori line (main measure): 100 views par kitne logon ne Book / Call / Chat / WhatsApp dabaya.',
      'Difference column: green = ranked feed behtar, red = buri, grey = lagbhag barabar. 7 / 14 / 30 days se dekhne ka samay chuno.',
      'Numbers har 6 ghante me bante hain (India ke din ke hisaab se). "Back after 7 days" 7 din baad hi aata hai.',
      'Kab rokna hai: "Back after 7 days" 3% se zyada gire, reports 20% se zyada badhein' + (post ? '' : ', ya "Views to new vendors" aadha ho jaaye') + ', to switch Off kar do.',
    ],
    heldBack: [
      `Jab kisi ${item} ko 100 se zyada log dekh lein aur unme se aadhe se zyada accounts 3 din se kam purane hon, to shak hota hai ki views fake ya kharide hue hain. Aise ${item}s yahan aate hain aur feed me aage nahi badhte.`,
      'Columns: All viewers = kul dekhne wale, New accounts = unme kitne % naye accounts the, Posted = kab dala gaya.',
      `Agar check karke sab sahi lage to "Clear flag" dabao: ${item} wapas normal ho jaata hai aur dobara flag nahi hota. Yeh button sirf Content Moderation ki full permission walon ko dikhta hai.`,
      ...(post ? ['Roka gaya post bhi uske apne connections ko dikhta rehta hai.'] : []),
    ],
    top: [
      post
        ? 'Ranked feed me abhi sabse upar jaane wale 50 public posts. Private posts yahan kabhi nahi aate.'
        : 'Ranked feed me abhi sabse upar jaane wale 50 BOOMs. Isse check karo ki galat ya kharab content upar to nahi ja raha.',
      `Quality: 1.00 = average ${item}. Usse zyada = achha content (log zyada dekhte, tap, share, save karte hain).`,
      `Score: quality jo time ke saath ghat-ti hai (${post ? 'har 36' : 'har 72'} ghante me aadhi), taaki purana content dheere dheere neeche jaaye.`,
      post
        ? 'Real looks: kitne % logon ne photo 3 second ya zyada dekhi. Taps: tagged vendor ya profile par tap. Comments: comments ki ginti.'
        : 'Completion: kitne % logon ne BOOM poora dekha. Intent taps: Book / Call / Chat / WhatsApp dabane wale. Bookings: jinhone BOOM dekhne ke 7 din ke andar us vendor ki booking ki (sabse bada signal).',
      `Test stage: naya ${item} pehle chhote audience par test hota hai (${post ? '100 / 500 / 2500' : '300 / 1500 / 7500'} log). Achha chala to agle stage me bade audience tak jaata hai. "(testing)" = abhi test chal raha hai, "Done" = saare stage paar.`,
      'Har user ki feed alag hoti hai: uska shehar, jinko woh follow karta hai aur jo use pasand hai, sab mila ke.',
    ],
    worker: [
      'Background me ek alag program (jashanz-ranker) chalta hai jo scores update karta hai. Yeh table uske har kaam ka haal dikhati hai.',
      'Last run = aakhri baar kab sahi chala, Took = kitna time laga, Last error = aakhri galti (khaali ho to sab theek).',
      'Agar "Last run" kaafi purana ho ya error dikhe, to scores update nahi ho rahe: server team ko batao. Users ki feed phir bhi chalti rahti hai.',
    ],
  }
}

function Card({ title, children, right, info }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-100">
        <h2 className="text-sm font-black text-slate-700 flex items-center">{title}{info && <InfoTip lines={info} />}</h2>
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
  // switch change waiting for confirmation: { mode, percent }
  const [pending, setPending] = useState(null)
  const [percentInput, setPercentInput] = useState('10')
  const [saving, setSaving] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)
  const closeGuide = useCallback(() => setGuideOpen(false), [])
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

  const saveSwitch = async () => {
    if (!pending) return
    setSaving(true)
    setActionError('')
    try {
      await setRankingSwitch(kind, pending.mode, pending.percent)
      setPending(null)
      setStatus(await getRankingStatus())
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not change the ranking switch.')
    } finally {
      setSaving(false)
    }
  }

  const chooseMode = (mode) => {
    setActionError('')
    if (mode === 'percent') {
      const n = Number(percentInput)
      if (!Number.isInteger(n) || n < 1 || n > 100) {
        setActionError('Enter a whole number from 1 to 100 for the A/B test.')
        return
      }
      setPending({ mode, percent: n })
    } else setPending({ mode })
  }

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
  const help = helpFor(isPost)
  const itemWord = isPost ? 'post' : 'BOOM'

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-black text-slate-800">Feed Health</h1>
          <p className="text-sm text-slate-500 mt-0.5">How the ranked {isPost ? 'vibe post' : 'BOOM'} feed does against the newest-first feed, what it puts on top, and {itemWord}s held back for suspicious views</p>
          <div className="flex gap-1.5 mt-3">
            {KINDS.map((k) => (
              <button key={k.key} onClick={() => { setKind(k.key); setPending(null) }} className={`px-3.5 py-1.5 rounded-lg text-xs font-bold ${kind === k.key ? 'bg-brand text-white' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'}`}>
                {k.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setGuideOpen(true)} className="px-4 py-2 rounded-xl text-sm font-bold bg-brand/10 text-brand border border-brand/20 hover:bg-brand/15">
            How ranking works
          </button>
          <button onClick={load} disabled={loading} className="px-4 py-2 rounded-xl text-sm font-bold bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 disabled:opacity-40">
            {loading ? 'Loading…' : 'Refresh'}
          </button>
        </div>
      </div>
      {guideOpen && <FeedRankingGuide onClose={closeGuide} initialKind={kind} status={status} />}

      {error && <div className="bg-danger/8 text-danger rounded-xl px-4 py-3 text-sm font-semibold">{error}</div>}
      {actionError && <div className="bg-danger/8 text-danger rounded-xl px-4 py-3 text-sm font-semibold">{actionError}</div>}

      {status && !feed && (
        <div className="bg-warning/10 text-warning rounded-xl px-4 py-3 text-sm font-semibold">The server does not have vibe post ranking yet.</div>
      )}

      {feed && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white rounded-2xl border border-slate-100 p-4 lg:col-span-2">
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide flex items-center">Ranking switch<InfoTip lines={help.switch} /></p>
            <p className="text-base font-black text-slate-800 mt-1">{modeText}</p>
            <p className="text-xs text-slate-400 mt-1">Settings version {feed.version}. A change reaches every app and the website within a minute; no app update needed.</p>
            {canAct ? (
              <div className="mt-3 space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {SWITCH_OPTIONS.map((o) => {
                    const current = feed.mode === o.mode
                    return (
                      <button
                        key={o.mode}
                        title={o.hint}
                        onClick={() => chooseMode(o.mode)}
                        disabled={saving || (current && o.mode !== 'percent')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold disabled:cursor-default ${current ? 'bg-brand text-white' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'}`}
                      >
                        {o.label}
                      </button>
                    )
                  })}
                  <label className="flex items-center gap-1 text-xs text-slate-500 ml-1">
                    A/B share
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={percentInput}
                      onChange={(e) => setPercentInput(e.target.value)}
                      className="w-16 px-2 py-1 rounded-lg border border-slate-200 text-xs"
                    />
                    %
                  </label>
                </div>
                {pending && (
                  <div className="rounded-xl bg-warning/10 px-3 py-2.5 text-xs text-slate-700">
                    <p className="font-bold">
                      Change the {isPost ? 'vibe post' : 'BOOM'} feed to: {pending.mode === 'percent' ? `A/B test, ranked for ${pending.percent}% of viewers` : SWITCH_OPTIONS.find((o) => o.mode === pending.mode).label}?
                    </p>
                    <p className="mt-0.5 text-slate-500">{SWITCH_OPTIONS.find((o) => o.mode === pending.mode).hint}. Off brings the old feed back within a minute.</p>
                    <div className="flex gap-2 mt-2">
                      <button onClick={saveSwitch} disabled={saving} className="px-3 py-1.5 rounded-lg bg-brand text-white font-bold disabled:opacity-40">{saving ? 'Saving…' : 'Confirm'}</button>
                      <button onClick={() => setPending(null)} disabled={saving} className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 font-bold text-slate-600">Cancel</button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400 mt-2">Only staff with full Content Moderation access can change it.</p>
            )}
          </div>
          <div className="bg-white rounded-2xl border border-slate-100 p-4">
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide flex items-center">{isPost ? 'Posts' : 'BOOMs'} scored<InfoTip lines={help.scored} /></p>
            <p className="text-2xl font-black text-slate-800 mt-1">{feed.counts.scored}</p>
            <p className="text-xs text-slate-400 mt-1">{isPost ? `${feed.counts.discoverable} public ones can be shown to anyone` : `${feed.counts.eligible} can be shown`}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-100 p-4">
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide flex items-center">Held back<InfoTip lines={help.heldBackCount} /></p>
            <p className={`text-2xl font-black mt-1 ${feed.counts.flagged ? 'text-warning' : 'text-slate-800'}`}>{feed.counts.flagged}</p>
            <p className="text-xs text-slate-400 mt-1">suspicious views, see below</p>
          </div>
        </div>
      )}

      <Card
        title="Ranked vs newest-first"
        info={help.compare}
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

      <Card title={`Held back for suspicious views (${flagged.length})`} info={help.heldBack}>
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

      <Card title={isPost ? 'Top 50 public posts in the ranked feed' : 'Top 50 in the ranked feed'} info={help.top}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50/70 border-b border-slate-100">
              {isPost ? (
                <tr><Th>#</Th><Th>Post</Th><Th>Maker</Th><Th>City</Th><Th>Quality</Th><Th>Score</Th><Th>Viewers</Th><Th>Real looks</Th><Th>Taps</Th><Th>Comments</Th><Th>Test stage</Th></tr>
              ) : (
                <tr><Th>#</Th><Th>BOOM</Th><Th>Maker</Th><Th>City</Th><Th>Quality</Th><Th>Score</Th><Th>Viewers</Th><Th>Completion</Th><Th>Intent taps</Th><Th>Bookings</Th><Th>Test stage</Th></tr>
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
                      <td className="px-4 py-3 text-xs font-bold text-slate-700">{item.bookings ?? 0}</td>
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
        <Card title="Ranking worker" info={help.worker}>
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
