import { useState, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getSupportBusinesses, verifyBusinessAsSupport, getSupportBusinessBookings, resetKycChecksAsSupport } from '../../api/business'
import { ApiError } from '../../api/client'
import ConfirmDialog from '../../components/ConfirmDialog'
import { useBusinessStatusSocket } from '../../hooks/useBusinessStatusSocket'
import GstCheckStatus from '../../components/GstCheckStatus'
import PanCheckBlock from '../../components/PanCheckBlock'
import KycChecksReset from '../../components/KycChecksReset'
import { shownRange, totalPagesOf } from '../../utils/pageRange'

const STATUSES_LIST = ['PENDING', 'VERIFIED', 'REJECTED']
const STATUS_LABEL = { PENDING: 'Pending', VERIFIED: 'Approved', REJECTED: 'Rejected' }
// Where a vendor stands. The list hides registrations whose fee is not paid and removed vendors unless this
// view is picked; approving or rejecting is only possible for a "live" one (fee paid, not removed).
const REGISTRATION_VIEWS = [
  { value: 'live', label: 'Registered vendors' },
  { value: 'incomplete', label: 'Registration incomplete' },
  { value: 'deleted', label: 'Deleted' },
]
const registrationState = (b) => (b.isActive === false ? 'deleted' : (!b.isPaid && b.status !== 'VERIFIED' ? 'incomplete' : 'live'))
const STATE_BADGE = { incomplete: 'Fee not paid', deleted: 'Deleted' }
const STATE_LOCK_TITLE = { incomplete: 'The registration fee is not paid yet', deleted: 'This vendor was deleted' }
const STATUS_STYLES = {
  PENDING: 'bg-warning/10 text-warning',
  VERIFIED: 'bg-success/10 text-success',
  REJECTED: 'bg-danger/10 text-danger',
}

const BOOKING_STATUS_STYLES = {
  COMPLETED: 'bg-success/10 text-success',
  PENDING: 'bg-warning/10 text-warning',
  CONFIRMED: 'bg-info/10 text-info',
  CANCELLED: 'bg-danger/10 text-danger',
  PAYMENT_PENDING: 'bg-slate-100 text-slate-500',
}

const fmtMoney = n => `₹${(n || 0).toLocaleString('en-IN')}`
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }) : '—'

// Mirrors the backend gate in adminBusiness.js's verifyBusiness. Support
// staff never get the force-bypass (that's SUPER_ADMIN/ADMIN only, via the
// admin panel's BusinessesPage), so this is purely informational here.
const getBankPendingReason = biz => {
  if (!biz.bankName || !biz.holderName || !biz.accountNumber || !biz.bankIfsc) return 'Bank details are incomplete'
  if (!biz.isBankVerified) return 'Bank account has not passed verification'
  return null
}

const IconEye = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
const IconCheck = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="20 6 9 17 4 12" /></svg>
const IconX = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
const IconXSmall = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>

/* ── Business Detail Modal — same shape as Admin's BusinessesPage.jsx, just
   pointed at Support's own bookings endpoint/verify action ── */
function BusinessDetailModal({ biz, onClose, onVerify }) {
  const state = registrationState(biz)
  const [tab, setTab] = useState('Overview')
  const tabs = ['Overview', 'Documents', 'Bank Details', 'Bookings']
  const [bookings, setBookings] = useState([])
  const [bookingsLoading, setBookingsLoading] = useState(false)
  const profile = biz.profile || {}
  const bankPendingReason = getBankPendingReason(biz)

  useEffect(() => {
    if (tab !== 'Bookings') return
    (async () => {
      setBookingsLoading(true)
      try {
        const data = await getSupportBusinessBookings(biz._id, { limit: 20 })
        setBookings(data.items || [])
      } catch {
        setBookings([])
      } finally {
        setBookingsLoading(false)
      }
    })()
  }, [tab, biz._id])

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Modal header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            {biz.profileImg
              ? <img src={biz.profileImg} alt={biz.username} className="w-10 h-10 rounded-xl object-cover" />
              : <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 font-black">{biz.username?.[0]?.toUpperCase()}</div>}
            <div>
              <h3 className="font-black text-slate-800 text-base">{profile.name || biz.username}</h3>
              <p className="text-xs text-slate-400">{biz.username} &middot; {biz.category?.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${STATUS_STYLES[biz.status]}`}>{STATUS_LABEL[biz.status]}</span>
            <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200"><IconX /></button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-100 px-6">
          {tabs.map(t => (
            <button key={t} onClick={() => setTab(t)} className={`px-4 py-3 text-xs font-bold border-b-2 transition-colors ${tab === t ? 'border-brand text-brand' : 'border-transparent text-slate-400 hover:text-slate-600'}`}>{t}</button>
          ))}
        </div>

        {/* Tab content */}
        <div className="overflow-y-auto flex-1 p-6">
          {tab === 'Overview' && (
            <div className="grid grid-cols-2 gap-4">
              {bankPendingReason && biz.status !== 'VERIFIED' && (
                <div className="col-span-2 bg-warning/10 text-warning rounded-xl p-3 text-sm font-semibold">
                  Approval pending: {bankPendingReason} — see Bank Details tab.
                </div>
              )}
              {[
                ['Username', biz.username],
                ['Email', biz.email || '—'],
                ['Mobile', `${biz.countryCode || ''} ${biz.phoneNumber || ''}`],
                ['Category', biz.category?.name || '—'],
                ['Area', profile.area || '—'],
                ['Address', profile.address || '—'],
                ['Rating', profile.averageRating ? `${profile.averageRating} (${profile.totalReviews} reviews)` : 'No reviews yet'],
                ['Total Bookings', biz.bookingsCount],
                ['Revenue', fmtMoney(biz.revenue)],
                ['Registration Paid', biz.isPaid ? 'Yes' : 'No'],
                ['Registered On', fmtDate(biz.createdAt)],
              ].map(([k, v]) => (
                <div key={k} className="bg-slate-50 rounded-xl p-3">
                  <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wide mb-1">{k}</p>
                  <p className="text-sm font-bold text-slate-800">{v || '—'}</p>
                </div>
              ))}
              {profile.description && (
                <div className="col-span-2 bg-slate-50 rounded-xl p-3">
                  <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wide mb-1">Description</p>
                  <p className="text-sm text-slate-700">{profile.description}</p>
                </div>
              )}
            </div>
          )}

          {tab === 'Documents' && (
            <div className="space-y-3">
              <KycChecksReset key={biz._id} biz={biz} reset={resetKycChecksAsSupport} />
              <div className="bg-slate-50 rounded-xl p-3">
                <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wide mb-1">GST Number</p>
                <p className="text-sm font-bold text-slate-800">{profile.gstNumber || 'Not provided'}</p>
                <GstCheckStatus profile={profile} />
              </div>
              <PanCheckBlock profile={profile} />
              {[['GST Certificate', profile.gstCertificate], ['PAN Card', profile.panCard]].map(([label, url]) => (
                <div key={label} className="flex items-center justify-between bg-slate-50 rounded-xl p-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 bg-info/8 rounded-xl flex items-center justify-center text-info">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-800">{label}</p>
                      <p className="text-xs text-slate-400">{url ? 'Uploaded' : 'Not uploaded'}</p>
                    </div>
                  </div>
                  {url && <a href={url} target="_blank" rel="noreferrer" className="bg-info/8 text-info text-xs font-bold px-3 py-1.5 rounded-lg hover:bg-info/15">View</a>}
                </div>
              ))}
              {profile.otherVerificationMethod && (
                <p className="text-xs text-slate-400">Verification via shop visit / online data collection selected instead of GST/PAN.</p>
              )}
            </div>
          )}

          {tab === 'Bank Details' && (
            <div className="space-y-4">
              {bankPendingReason ? (
                <div className="bg-warning/10 text-warning rounded-xl p-3 text-sm font-semibold">
                  Pending: {bankPendingReason}
                </div>
              ) : (
                <div className="bg-success/10 text-success rounded-xl p-3 text-sm font-semibold">
                  Bank account verified
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                {[
                  ['Account Holder', biz.holderName],
                  ['Account Number', biz.accountNumber ? `••••${String(biz.accountNumber).slice(-4)}` : '—'],
                  ['Bank', biz.bankName],
                  ['IFSC Code', biz.bankIfsc],
                ].map(([k, v]) => (
                  <div key={k} className="bg-slate-50 rounded-xl p-3">
                    <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wide mb-1">{k}</p>
                    <p className="text-sm font-bold text-slate-800">{v || '—'}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'Bookings' && (
            <div className="overflow-x-auto">
              {bookingsLoading ? (
                <p className="text-sm text-slate-400 py-8 text-center">Loading bookings...</p>
              ) : bookings.length === 0 ? (
                <p className="text-sm text-slate-400 py-8 text-center">No bookings yet</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left">
                      <th className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide pb-3">Customer</th>
                      <th className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide pb-3">Service</th>
                      <th className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide pb-3">Date</th>
                      <th className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide pb-3">Amount</th>
                      <th className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide pb-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bookings.map(b => (
                      <tr key={b._id} className="hover:bg-slate-50">
                        <td className="py-2.5 font-semibold text-slate-700">{b.user?.name || b.bookerBusiness?.username || '—'}</td>
                        <td className="py-2.5 text-slate-500">{b.service?.name || '—'}</td>
                        <td className="py-2.5 text-slate-500">{fmtDate(b.bookingDate)}</td>
                        <td className="py-2.5 font-bold text-slate-800">{fmtMoney(b.totalAmount)}</td>
                        <td className="py-2.5"><span className={`px-2.5 py-1 rounded-full text-xs font-bold ${BOOKING_STATUS_STYLES[b.status] || 'bg-slate-100 text-slate-500'}`}>{b.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50/50">
          <button onClick={onClose} className="bg-slate-100 text-slate-600 rounded-xl px-4 py-2 text-sm font-bold hover:bg-slate-200">Close</button>
          <div className="flex gap-2">
            <button
              onClick={() => onVerify(biz._id, 'VERIFIED')}
              disabled={biz.status === 'VERIFIED' || state !== 'live'}
              title={STATE_LOCK_TITLE[state]}
              className="bg-success/10 text-success rounded-xl px-4 py-2 text-sm font-bold hover:bg-success/20 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Approve
            </button>
            <button
              onClick={() => onVerify(biz._id, 'REJECTED')}
              disabled={biz.status === 'REJECTED' || state !== 'live'}
              title={STATE_LOCK_TITLE[state]}
              className="bg-danger/10 text-danger rounded-xl px-4 py-2 text-sm font-bold hover:bg-danger/20 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Reject
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function VendorApprovalsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [viewFilter, setViewFilter] = useState('live')
  const [businesses, setBusinesses] = useState([])
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, hasNextPage: false })
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionId, setActionId] = useState(null)
  const [viewBiz, setViewBiz] = useState(null)
  const [confirmAction, setConfirmAction] = useState(null) // { biz, status }
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search)
      setPage(1)
    }, 350)
    return () => clearTimeout(t)
  }, [search])

  const loadBusinesses = useCallback(() => {
    setLoading(true)
    setError('')
    getSupportBusinesses({ page, limit: 10, search: debouncedSearch, status: statusFilter, view: viewFilter })
      .then(data => {
        setBusinesses(data.items || [])
        setPagination(data.pagination)
      })
      .catch(err => setError(err instanceof ApiError ? err.message : 'Could not load vendors.'))
      .finally(() => setLoading(false))
  }, [page, debouncedSearch, statusFilter, viewFilter])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- loadBusinesses' own setState calls are the actual fetch-on-mount-and-filter-change trigger, not a derived-render value
  useEffect(() => { loadBusinesses() }, [loadBusinesses])

  // Deep-link from the notification bell (e.g. "New Vendor Registration") —
  // ?businessId=... opens that vendor's detail modal directly, regardless
  // of which page/filter it would otherwise fall on in the list.
  useEffect(() => {
    const businessId = searchParams.get('businessId')
    if (!businessId) return
    getSupportBusinesses({ businessId, page: 1, limit: 1 })
      .then(data => {
        const biz = data.items?.[0]
        if (biz) setViewBiz(biz)
      })
      .catch(() => {})
      .finally(() => {
        const next = new URLSearchParams(searchParams)
        next.delete('businessId')
        setSearchParams(next, { replace: true })
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only ever meant to run once on mount for the initial deep-link, not on every searchParams/setSearchParams identity change
  }, [])

  // Live cross-portal sync — if an Admin (or another Support agent in a
  // second tab) approves/rejects a vendor while this page is open, patch
  // that row (and the open detail modal, if it's the same vendor) in place
  // instead of waiting for the next manual refresh.
  useBusinessStatusSocket({
    onStatusChanged: ({ businessId, status }) => {
      setBusinesses(prev => {
        const stillMatchesFilter = !statusFilter || statusFilter === status
        if (!stillMatchesFilter) {
          return prev.filter(b => b._id !== businessId)
        }
        return prev.map(b => b._id === businessId ? { ...b, status } : b)
      })
      setViewBiz(v => v && v._id === businessId ? { ...v, status } : v)
    },
  })

  const handleVerify = async (businessId, status) => {
    setActionId(businessId)
    setActionError('')
    try {
      await verifyBusinessAsSupport(businessId, status)
      // The socket handler above will also patch this in via the broadcast,
      // but updating locally too means the actor sees it instantly rather
      // than waiting on their own round-trip socket echo.
      setBusinesses(prev => {
        const stillMatchesFilter = !statusFilter || statusFilter === status
        if (!stillMatchesFilter) return prev.filter(b => b._id !== businessId)
        return prev.map(b => b._id === businessId ? { ...b, status } : b)
      })
      setViewBiz(v => v && v._id === businessId ? { ...v, status } : v)
      setConfirmAction(null)
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not update vendor status.')
    } finally {
      setActionId(null)
    }
  }

  return (
    <div className="space-y-5 pb-6">
      <div>
        <h1 className="text-xl font-black text-slate-800">Vendor Approvals</h1>
        <p className="text-sm text-slate-500 mt-0.5">Review newly registered vendors and approve or reject them</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="text"
          placeholder="Search by username or phone..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="flex-1 min-w-48 bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-brand/20"
        />
        <select
          value={statusFilter}
          onChange={e => { setStatusFilter(e.target.value); setPage(1) }}
          className="bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-brand/20"
        >
          <option value="">All Statuses</option>
          {STATUSES_LIST.map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <select
          value={viewFilter}
          onChange={e => { setViewFilter(e.target.value); setPage(1) }}
          className="bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-brand/20"
        >
          {REGISTRATION_VIEWS.map(v => <option key={v.value} value={v.value}>{v.label}</option>)}
        </select>
      </div>

      {error && <p className="text-sm text-danger font-semibold">{error}</p>}

      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50/70 border-b border-slate-100">
              <tr>
                {['Business', 'Category', 'Area', 'Status', 'Registered', 'Actions'].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-400 text-sm">Loading vendors...</td></tr>
              ) : businesses.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-400 text-sm">No vendors match your filters</td></tr>
              ) : businesses.map(biz => (
                <tr key={biz._id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {biz.profileImg
                        ? <img src={biz.profileImg} alt={biz.username} className="w-8 h-8 rounded-lg object-cover shrink-0" />
                        : <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 text-xs font-black shrink-0">{biz.username?.[0]?.toUpperCase()}</div>}
                      <div>
                        <p className="font-bold text-slate-800 text-xs leading-tight">{biz.profile?.name || biz.username}</p>
                        <p className="text-[11px] text-slate-400">{biz.username}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 font-semibold">{biz.category?.name || '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{biz.profile?.area || '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${STATUS_STYLES[biz.status]}`}>{STATUS_LABEL[biz.status]}</span>
                      {registrationState(biz) !== 'live' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500 whitespace-nowrap">{STATE_BADGE[registrationState(biz)]}</span>
                      )}
                      {biz.status !== 'VERIFIED' && getBankPendingReason(biz) && (
                        <span className="w-2 h-2 rounded-full bg-warning" title={`Approval pending: ${getBankPendingReason(biz)}`} />
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{fmtDate(biz.createdAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => setViewBiz(biz)} className="w-7 h-7 flex items-center justify-center rounded-lg bg-info/8 text-info hover:bg-info/15 transition-colors" title="View"><IconEye /></button>
                      <button
                        onClick={() => { setActionError(''); setConfirmAction({ biz, status: 'VERIFIED' }) }}
                        disabled={actionId === biz._id || biz.status === 'VERIFIED' || registrationState(biz) !== 'live'}
                        className="w-7 h-7 flex items-center justify-center rounded-lg bg-success/8 text-success hover:bg-success/15 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                        title="Approve"
                      >
                        <IconCheck />
                      </button>
                      <button
                        onClick={() => { setActionError(''); setConfirmAction({ biz, status: 'REJECTED' }) }}
                        disabled={actionId === biz._id || biz.status === 'REJECTED' || registrationState(biz) !== 'live'}
                        className="w-7 h-7 flex items-center justify-center rounded-lg bg-danger/8 text-danger hover:bg-danger/15 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                        title="Reject"
                      >
                        <IconXSmall />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-xs text-slate-400">
          <span>Showing {shownRange(pagination, 10, businesses.length)} of {pagination.total} vendors</span>
          <div className="flex items-center gap-2">
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} className="px-3 py-1.5 rounded-lg border border-slate-200 font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50">Prev</button>
            <span className="font-semibold text-slate-500">Page {pagination.page} of {totalPagesOf(pagination, 10)}</span>
            <button onClick={() => setPage(p => p + 1)} disabled={!pagination.hasNextPage} className="px-3 py-1.5 rounded-lg border border-slate-200 font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50">Next</button>
          </div>
        </div>
      </div>

      {viewBiz && (
        <BusinessDetailModal
          biz={viewBiz}
          onClose={() => setViewBiz(null)}
          onVerify={(businessId, status) => {
            const biz = businesses.find(b => b._id === businessId) || viewBiz
            setActionError('')
            setConfirmAction({ biz, status })
          }}
        />
      )}

      {confirmAction && (() => {
        const bankPendingReason = confirmAction.status === 'VERIFIED' ? getBankPendingReason(confirmAction.biz) : null
        const name = confirmAction.biz.profile?.name || confirmAction.biz.username
        return (
          <ConfirmDialog
            title={confirmAction.status === 'VERIFIED' ? 'Approve this vendor?' : 'Reject this vendor?'}
            message={
              bankPendingReason
                ? `${name}: ${bankPendingReason}. Approval is blocked until this is resolved — only a Super Admin/Admin can override it from the admin panel.`
                : confirmAction.status === 'VERIFIED'
                  ? `${name} will be approved and go live on the platform.`
                  : `${name} will be rejected.`
            }
            confirmLabel={confirmAction.status === 'VERIFIED' ? 'Approve' : 'Reject'}
            loading={actionId === confirmAction.biz._id}
            confirmDisabled={Boolean(bankPendingReason)}
            onConfirm={() => handleVerify(confirmAction.biz._id, confirmAction.status)}
            onCancel={() => setConfirmAction(null)}
          />
        )
      })()}

      {actionError && (
        <div className="fixed bottom-4 right-4 z-[70] bg-danger/10 text-danger rounded-xl px-4 py-3 text-sm font-semibold shadow-lg max-w-sm cursor-pointer" onClick={() => setActionError('')}>
          {actionError}
        </div>
      )}
    </div>
  )
}
