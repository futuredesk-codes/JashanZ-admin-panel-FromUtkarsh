import { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getCreatorLedger, getCreatorLedgerPromotions, getCreatorPayoutHistory } from '../../api/finance'
import { ApiError } from '../../api/client'
import { usePermissions } from '../../context/PermissionsContext'
import {
  fmtMoney, fmtDate, fmtDateTime, STATUS_LABEL, STATUS_STYLES, PAYMENT_METHOD_LABEL, selectCls, splitPercents,
} from './vendorLedgerUtils'

const TYPE_LABEL = { BOOM_VIDEO: 'BOOM video', STORY: 'Story', POST: 'Post' }
const PAYOUT_STYLES = { TRANSFERRED: 'bg-success/10 text-success', QUEUED: 'bg-warning/10 text-warning', PROCESSING: 'bg-info/10 text-info', FAILED: 'bg-danger/10 text-danger' }
const emptyPagination = { total: 0, limit: 20, totalPages: 1, hasNextPage: false }

const TH = ({ children }) => (
  <th className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-wide whitespace-nowrap">{children}</th>
)

function Kpi({ label, value, hint, tone = 'text-slate-800' }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 p-4">
      <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide mb-1">{label}</p>
      <p className={`text-2xl font-black ${tone}`}>{value}</p>
      <p className="text-[11px] text-slate-400 mt-1 leading-snug">{hint}</p>
    </div>
  )
}

function Pager({ pagination, page, setPage, noun }) {
  const pages = pagination.totalPages || Math.max(Math.ceil(pagination.total / (pagination.limit || 20)), 1)
  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-xs text-slate-400">
      <span>{pagination.total} {noun}</span>
      <div className="flex items-center gap-2">
        <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} className="px-3 py-1.5 rounded-lg border border-slate-200 font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50">Prev</button>
        <span className="font-semibold text-slate-500">Page {page} of {pages}</span>
        <button onClick={() => setPage(p => p + 1)} disabled={!pagination.hasNextPage} className="px-3 py-1.5 rounded-lg border border-slate-200 font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50">Next</button>
      </div>
    </div>
  )
}

// Loads one paginated list; refetches whenever its params change.
function useList(fetcher, creatorId, params, page) {
  const [state, setState] = useState({ items: [], sums: null, pagination: emptyPagination })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const key = JSON.stringify(params)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    fetcher(creatorId, { ...JSON.parse(key), page, limit: 20 })
      .then(res => setState({ items: res.items || [], sums: res.sums || null, pagination: res.pagination || emptyPagination }))
      .catch(err => setError(err instanceof ApiError ? err.message : 'Could not load this list.'))
      .finally(() => setLoading(false))
  }, [fetcher, creatorId, key, page])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-filter-change trigger
  useEffect(() => { load() }, [load])

  return { ...state, loading, error }
}

/* ── Tab: promotions (what makes up Earned / Paid / Pending) ── */
function PromotionsTab({ creatorId, filter, setFilter, onShowPayout }) {
  const [page, setPage] = useState(1)
  const params = { status: filter.status || undefined, from: filter.from || undefined, to: filter.to || undefined, payoutId: filter.payoutId || undefined }
  const { items, sums, pagination, loading, error } = useList(getCreatorLedgerPromotions, creatorId, params, page)
  const update = (patch) => { setFilter(f => ({ ...f, ...patch })); setPage(1) }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-100 p-4 flex flex-wrap items-center gap-3">
        <select className={selectCls} value={filter.status} onChange={e => update({ status: e.target.value })} aria-label="Status">
          <option value="">All statuses</option>
          <option value="PENDING">Pending (owed)</option>
          <option value="SETTLED">Paid</option>
        </select>
        <label className="flex items-center gap-2 text-xs text-slate-500 font-semibold">From
          <input type="date" max={filter.to || undefined} className={selectCls} value={filter.from} onChange={e => update({ from: e.target.value })} />
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-500 font-semibold">To
          <input type="date" min={filter.from || undefined} className={selectCls} value={filter.to} onChange={e => update({ to: e.target.value })} />
        </label>
        {(filter.status || filter.from || filter.to) && (
          <button onClick={() => update({ status: '', from: '', to: '' })} className="text-xs font-semibold text-slate-400 hover:text-slate-600">Clear</button>
        )}
        <p className="ml-auto text-xs text-slate-400">Dates are the day the promotion was marked completed.</p>
      </div>

      {filter.payoutId && (
        <div className="bg-info/8 border border-info/20 rounded-xl px-4 py-3 text-xs text-slate-700 flex items-center justify-between gap-3">
          <span>Showing only the promotions covered by one payout.</span>
          <button onClick={() => update({ payoutId: '' })} className="font-bold text-info hover:underline shrink-0">Show all promotions</button>
        </div>
      )}

      {error && <div className="bg-danger/8 text-danger rounded-xl px-4 py-3 text-sm font-semibold">{error}</div>}

      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50/70 border-b border-slate-100">
              <tr>{['Completed on', 'Promotion', 'Amount (before GST)', 'Commission', 'Creator share', 'Status', 'Payout'].map(h => <TH key={h}>{h}</TH>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-400 text-sm">Loading promotions...</td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-400 text-sm">No promotions match</td></tr>
              ) : items.map(r => (
                <tr key={r.commissionId} className="hover:bg-slate-50/60 align-top">
                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{fmtDate(r.completedAt)}</td>
                  <td className="px-4 py-3">
                    <p className="text-xs font-bold text-slate-800">{r.productServiceName}</p>
                    <p className="text-[11px] text-slate-400">{[r.requester, TYPE_LABEL[r.promotionType]].filter(Boolean).join(' · ') || '—'}</p>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-700 whitespace-nowrap">{fmtMoney(r.bookingAmount)}</td>
                  <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{fmtMoney(r.commissionAmount)}<span className="block text-[10px] text-slate-400">{r.commissionRate}%</span></td>
                  <td className="px-4 py-3 text-sm font-black text-slate-800 whitespace-nowrap">{fmtMoney(r.creatorRevenue)}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap ${STATUS_STYLES[r.status]}`}>{STATUS_LABEL[r.status]}</span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {r.payout ? (
                      <button onClick={() => onShowPayout(r.payout.payoutId)} className="text-left group" title="Show in Payouts">
                        <span className="block text-xs font-bold text-info group-hover:underline">{fmtMoney(r.payout.amount)} {r.status === 'SETTLED' ? 'paid' : 'processing'}</span>
                        <span className="block text-[10px] text-slate-400">{fmtDate(r.payout.paidAt)} · {r.payout.mode === 'AUTO' ? 'Cashfree' : PAYMENT_METHOD_LABEL[r.payout.method] || '—'}</span>
                      </button>
                    ) : <span className="text-xs text-slate-300">Not paid yet</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {sums && !loading && items.length > 0 && (
          <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/50 text-xs text-slate-500 flex flex-wrap gap-x-6 gap-y-1">
            <span>Creator share (all {pagination.total} matching): <b className="text-slate-800">{fmtMoney(sums.creatorRevenue)}</b></span>
            <span>Platform commission from them: <b className="text-slate-800">{fmtMoney(sums.commissionAmount)}</b></span>
          </div>
        )}
        <Pager pagination={pagination} page={page} setPage={setPage} noun="promotions" />
      </div>
    </div>
  )
}

/* ── Tab: payouts (every CreatorPayout; each links to the promotions it covered) ── */
function PayoutsTab({ creatorId, highlightId, onShowPromotions }) {
  const [page, setPage] = useState(1)
  const { items, pagination, loading, error } = useList(getCreatorPayoutHistory, creatorId, {}, page)

  return (
    <div className="space-y-4">
      {error && <div className="bg-danger/8 text-danger rounded-xl px-4 py-3 text-sm font-semibold">{error}</div>}
      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50/70 border-b border-slate-100">
              <tr>{['Date', 'Amount', 'Method', 'Reference / UTR', 'Proof', 'Note', 'Promotions covered', 'Status'].map(h => <TH key={h}>{h}</TH>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-400 text-sm">Loading payouts...</td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-400 text-sm">No payouts recorded for this creator yet</td></tr>
              ) : items.map(p => (
                <tr key={p._id} className={`align-top ${String(p._id) === String(highlightId) ? 'bg-info/8' : 'hover:bg-slate-50/60'}`}>
                  <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{fmtDateTime(p.paidAt || p.createdAt)}</td>
                  <td className={`px-4 py-3 text-sm font-black whitespace-nowrap ${p.status === 'TRANSFERRED' ? 'text-success' : 'text-slate-500'}`}>{fmtMoney(p.totalAmount)}</td>
                  <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{p.mode === 'AUTO' ? 'Cashfree' : PAYMENT_METHOD_LABEL[p.paymentMethod] || '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-600 font-mono">{p.reference || '—'}</td>
                  <td className="px-4 py-3 text-xs">{p.proofImage ? <a href={p.proofImage} target="_blank" rel="noreferrer" className="font-bold text-brand hover:underline">View</a> : <span className="text-slate-400">—</span>}</td>
                  <td className="px-4 py-3 text-xs text-slate-500 max-w-56">{p.failureReason || p.note || '—'}</td>
                  <td className="px-4 py-3">
                    {/* a failed payout covers nothing: its promotions went back to pending */}
                    {p.status === 'FAILED' ? <span className="text-xs text-slate-400">—</span> : (
                      <button onClick={() => onShowPromotions(p._id)} className="text-xs font-bold text-info hover:underline whitespace-nowrap">
                        {p.count} promotion{p.count === 1 ? '' : 's'} →
                      </button>
                    )}
                  </td>
                  <td className="px-4 py-3"><span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${PAYOUT_STYLES[p.status] || 'bg-slate-100 text-slate-500'}`}>{p.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager pagination={pagination} page={page} setPage={setPage} noun="payouts" />
      </div>
    </div>
  )
}

/* ── Page ── */
export default function CreatorLedgerDetailPage() {
  const { creatorId } = useParams()
  const navigate = useNavigate()
  const { can } = usePermissions()
  const canPay = can('financeVendorSettlements', 'FULL')

  const [ledger, setLedger] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('promotions')
  const [filter, setFilter] = useState({ status: '', from: '', to: '', payoutId: '' })
  const [highlightId, setHighlightId] = useState('')

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      setLoading(true)
      setError('')
      try {
        const data = await getCreatorLedger(creatorId)
        if (!cancelled) setLedger(data)
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Could not load this creator.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    run()
    return () => { cancelled = true }
  }, [creatorId])

  const back = <button onClick={() => navigate('/finance/creator-payouts/ledger')} className="text-xs font-bold text-info hover:underline">← Creator Ledger</button>

  if (loading) return <div className="py-20 text-center text-sm text-slate-400">Loading creator ledger...</div>
  if (error || !ledger) {
    return (
      <div className="space-y-4">
        {back}
        <div className="bg-danger/8 text-danger rounded-xl px-4 py-3 text-sm font-semibold">{error || 'Creator not found.'}</div>
      </div>
    )
  }

  const { creator, summary, inProgress, payouts, reconciled } = ledger
  const p = splitPercents({ ...summary, onHold: 0 })
  const tabs = [
    { id: 'promotions', label: 'Promotions', count: summary.count },
    { id: 'payouts', label: 'Payouts', count: payouts.count },
  ]

  return (
    <div className="space-y-5 pb-6">
      {back}

      <div className="bg-white rounded-2xl border border-slate-100 p-5 flex flex-wrap items-start gap-5">
        {creator.profileImg
          ? <img src={creator.profileImg} alt="" className="w-14 h-14 rounded-xl object-cover shrink-0" />
          : <div className="w-14 h-14 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 text-xl font-black shrink-0">{creator.username?.[0]?.toUpperCase()}</div>}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-black text-slate-800">{creator.username}</h2>
            {!creator.isActive && <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[11px] font-bold">Inactive</span>}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">{creator.joinedAt ? `Joined ${fmtDate(creator.joinedAt)}` : ''}</p>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-xs">
            <div><span className="text-slate-400">Phone</span><p className="font-semibold text-slate-700">{creator.phoneNumber || '—'}</p></div>
            <div>
              <span className="text-slate-400">Payout bank account</span>
              {creator.bank ? (
                <p className="font-semibold text-slate-700">
                  {creator.bank.bankName || 'Bank'} {creator.bank.accountMasked}
                  <span className={`ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${creator.bank.verified ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'}`}>{creator.bank.verified ? 'Verified' : 'Not verified'}</span>
                  <span className="block text-slate-400 font-normal">{creator.bank.holderName || '—'} · {creator.bank.ifsc || '—'}</span>
                </p>
              ) : <p className="font-semibold text-danger">No bank account on file</p>}
            </div>
          </div>
        </div>
        {canPay && summary.pending > 0 && (
          <button
            onClick={() => navigate(`/finance/creator-payouts?search=${encodeURIComponent(creator.username)}`)}
            className="px-4 py-2.5 rounded-xl bg-success text-white text-sm font-bold hover:opacity-90 transition-opacity shrink-0"
          >
            Pay {fmtMoney(summary.pending)}
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kpi label="In progress" value={fmtMoney(inProgress.amount)} hint={`${inProgress.count} accepted promotion${inProgress.count === 1 ? '' : 's'} — not earned until completed`} tone="text-slate-400" />
        <Kpi label="Earned" value={fmtMoney(summary.earned)} hint={`Creator share of ${summary.count} completed promotion${summary.count === 1 ? '' : 's'}`} />
        <Kpi label="Paid" value={fmtMoney(summary.paid)} hint={summary.lastPaidAt ? `Last payout ${fmtDate(summary.lastPaidAt)} · ${fmtMoney(summary.lastPaidAmount)}` : 'No payout yet'} tone="text-success" />
        <Kpi label="Pending payout" value={fmtMoney(summary.pending)} hint={summary.pending > 0 ? `Oldest since ${fmtDate(summary.oldestPendingAt)}` : 'Nothing owed'} tone="text-warning" />
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 p-4">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-2 text-xs">
          <span className="font-bold text-slate-700">Where the {fmtMoney(summary.earned)} earned stands</span>
          <span className="text-slate-400">Platform kept {fmtMoney(summary.commission)} commission on these promotions</span>
        </div>
        <div className="flex h-3 rounded-full overflow-hidden bg-slate-100" role="img" aria-label={`Paid ${p.paid}%, pending ${p.pending}%`}>
          <div className="bg-success" style={{ width: `${p.paid}%` }} />
          <div className="bg-warning" style={{ width: `${p.pending}%` }} />
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 mt-2 text-[11px] text-slate-500">
          <span><i className="inline-block w-2 h-2 rounded-full bg-success mr-1.5" />Paid {p.paid}%</span>
          <span><i className="inline-block w-2 h-2 rounded-full bg-warning mr-1.5" />Pending {p.pending}%</span>
        </div>
        <div className={`mt-3 rounded-lg px-3 py-2 text-[11px] leading-relaxed ${reconciled ? 'bg-success/8 text-success' : 'bg-danger/8 text-danger'}`}>
          {reconciled
            ? `✓ Numbers reconcile: recorded payouts (${fmtMoney(payouts.transferred)}) match the promotions marked paid.`
            : `⚠ These numbers don’t reconcile — check before paying. Payouts recorded ${fmtMoney(payouts.transferred)} ≠ promotions marked paid ${fmtMoney(summary.paid)}.`}
        </div>
      </div>

      <div className="flex items-center gap-1 border-b border-slate-200" role="tablist">
        {tabs.map(t => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => { setFilter(f => ({ ...f, payoutId: '' })); setHighlightId(''); setTab(t.id) }}
            className={`px-4 py-2.5 text-sm font-bold -mb-px border-b-2 transition-colors ${tab === t.id ? 'border-brand text-brand' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
          >
            {t.label} <span className="ml-1 text-[11px] font-semibold text-slate-400">{t.count}</span>
          </button>
        ))}
      </div>

      {tab === 'promotions' && (
        <PromotionsTab creatorId={creatorId} filter={filter} setFilter={setFilter} onShowPayout={(id) => { setHighlightId(id); setTab('payouts') }} />
      )}
      {tab === 'payouts' && (
        <PayoutsTab creatorId={creatorId} highlightId={highlightId} onShowPromotions={(id) => { setFilter({ status: '', from: '', to: '', payoutId: id }); setTab('promotions') }} />
      )}
    </div>
  )
}
