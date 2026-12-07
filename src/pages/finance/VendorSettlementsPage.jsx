import { useState, useEffect, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  getVendorSettlementSummary, getVendorPendingCommissions, getVendorSettlementHistory, markVendorPaymentDone,
  getPayoutConfig, payVendorViaCashfree,
} from '../../api/finance'
import { getPresignedUrl } from '../../api/upload'
import { ApiError, uploadToPresignedUrl } from '../../api/client'
import { usePermissions } from '../../context/PermissionsContext'
import { shownRange, totalPagesOf } from '../../utils/pageRange'

const fmtMoney = n => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const fmtPaise = n => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const fmtDate = d => (d ? new Date(d).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }) : '—')
const fmtDateTime = d => (d ? new Date(d).toLocaleString('en-IN', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—')

const PAYMENT_METHOD_LABEL = { BANK_TRANSFER: 'Bank Transfer', UPI: 'UPI', CASH: 'Cash', OTHER: 'Other' }
const SETTLEMENT_STATUS_STYLES = {
  TRANSFERRED: 'bg-success/10 text-success',
  QUEUED: 'bg-warning/10 text-warning',
  PROCESSING: 'bg-info/10 text-info',
  FAILED: 'bg-danger/10 text-danger',
}

const selectCls = 'bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-brand/20'

/* ── Icons ── */
const IconEye = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
const IconCheck = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>
const IconHistory = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 3v5h5"/><path d="M3.05 13A9 9 0 106 5.3L3 8"/><path d="M12 7v5l4 2"/></svg>
const IconX = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>

// Copies a value (account number, IFSC) so it can be pasted into the bank app instead of typed.
export function CopyButton({ value, label }) {
  const [copied, setCopied] = useState(false)
  const copy = async (e) => {
    e.stopPropagation()
    try {
      await navigator.clipboard.writeText(String(value))
    } catch {
      // clipboard not available (older browser / not https): select the text the old way
      const t = document.createElement('textarea')
      t.value = String(value)
      document.body.appendChild(t)
      t.select()
      try { document.execCommand('copy') } catch { /* nothing more to try */ }
      document.body.removeChild(t)
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <button type="button" onClick={copy} aria-label={`Copy ${label}`} className={`shrink-0 text-[11px] font-bold rounded-lg px-2.5 py-1 border transition-colors ${copied ? 'border-success/40 bg-success/10 text-success' : 'border-slate-200 bg-white text-slate-500 hover:text-brand hover:border-brand/40'}`}>
      {copied ? 'Copied ✓' : 'Copy'}
    </button>
  )
}

const NO_BAR = '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden'

// The vendor's photo; the first letter of the name shows when there is none or it cannot be loaded.
function VendorAvatar({ business, size }) {
  const [broken, setBroken] = useState(false)
  const box = size === 'lg' ? 'w-10 h-10 rounded-xl text-base' : 'w-8 h-8 rounded-lg text-xs'
  return business.profileImg && !broken
    ? <img src={business.profileImg} alt={business.username} onError={() => setBroken(true)} className={`${box} object-cover shrink-0`} />
    : <div className={`${box} bg-slate-100 flex items-center justify-center text-slate-400 font-black shrink-0`}>{business.username?.[0]?.toUpperCase()}</div>
}

/* ── How one booking's vendor payout is worked out (same rule the server uses when it books the commission) ── */
function PayoutBreakdown({ c }) {
  const b = c.booking || {}
  const total = Number(b.totalAmount) || 0
  const hasParts = total > 0 && b.vendorSubtotal != null
  if (!hasParts) {
    return (
      <p className="text-xs text-slate-500">
        Booking amount {fmtPaise(c.bookingAmount)} − commission {fmtPaise(c.commissionAmount)} ({c.commissionRate}%) = vendor payout {fmtPaise(c.vendorRevenue)}.
        This older booking has no price details saved, so the earlier steps cannot be shown.
      </p>
    )
  }
  const vendorPrice = (Number(b.vendorSubtotal) || 0) + (Number(b.facilitiesTotal) || 0)
  const markup = Math.max((Number(b.subtotal) || 0) - (Number(b.vendorSubtotal) || 0), 0)
  const gst = Number(b.gstAmount) || 0
  const online = b.paymentMethod === 'ONLINE'
  const share = online && total > 0 ? Math.min((Number(b.amountPaid) || 0) / total, 1) : 1
  const partial = share < 0.9999
  const rows = [
    ['1', 'The customer’s total bill', fmtPaise(total), 'Everything the customer was charged.'],
    ['2', `− GST`, fmtPaise(gst), 'Tax; it is not the vendor’s money.'],
    ['3', `− Platform markup`, fmtPaise(markup), 'Added on top of the vendor’s price; it is Jashanz revenue.'],
    ['4', '= Vendor’s own price', fmtPaise(vendorPrice), 'What the vendor listed (services + add-ons), before markup and tax.'],
    ...(partial
      ? [
          ['5', `× Share paid through Jashanz (${Math.round(share * 100)}%)`, fmtPaise(c.bookingAmount), `The customer paid ${fmtPaise(b.amountPaid)} online (advance). Only this part of the vendor’s price came through Jashanz.`],
          ['', 'The rest, collected by the vendor in person', fmtPaise(vendorPrice - c.bookingAmount), 'Not part of this payout, and no commission is taken on it.'],
        ]
      : [['5', 'Counted for commission', fmtPaise(c.bookingAmount), 'The whole vendor price was paid through Jashanz.']]),
    ['6', `− Commission (${c.commissionRate}%)`, fmtPaise(c.commissionAmount), `${c.commissionRate}% of the amount in step 5, the rate fixed for this booking.`],
    ['7', '= Vendor payout (what we pay)', fmtPaise(c.vendorRevenue), 'Step 5 minus step 6.'],
  ]
  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <table className="w-full text-xs">
        <tbody className="divide-y divide-slate-100">
          {rows.map(([n, label, value, note]) => (
            <tr key={label} className={n === '7' ? 'bg-success/5' : ''}>
              <td className="pl-3 pr-2 py-2 w-6 text-slate-400 font-bold">{n}</td>
              <td className={`py-2 pr-3 font-semibold ${n === '7' ? 'text-slate-900' : 'text-slate-700'}`}>{label}</td>
              <td className={`py-2 pr-3 text-right whitespace-nowrap ${n === '7' ? 'font-black text-slate-900' : 'font-bold text-slate-700'}`}>{value}</td>
              <td className="py-2 pr-3 text-slate-400">{note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ── The working of one booking's payout, in a popup of its own ── */
export function PayoutBreakdownModal({ c, onClose }) {
  const b = c.booking || {}
  return (
    <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <div>
            <h3 className="font-black text-slate-800 text-base">How this payout was worked out</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {b.user?.name || b.bookerBusiness?.username || 'Customer'} · booking of {fmtDate(b.bookingDate)} · completed {fmtDateTime(c.createdAt)}
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 flex items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200"><IconX /></button>
        </div>
        <div className={`overflow-y-auto overflow-x-hidden p-6 ${NO_BAR}`}>
          <PayoutBreakdown c={c} />
        </div>
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 shrink-0">
          <button onClick={onClose} className="bg-slate-100 text-slate-600 rounded-xl px-4 py-2 text-sm font-bold hover:bg-slate-200">Close</button>
        </div>
      </div>
    </div>
  )
}

/* ── Vendor Detail Modal — overview + the bookings/commissions making up the pending total ── */
function VendorDetailModal({ row, onClose, onMarkPaid, onPayCashfree, payoutEnabled }) {
  const [commissions, setCommissions] = useState([])
  const [openBreakdown, setOpenBreakdown] = useState(null) // the commission row whose payout working is open in its popup
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [dateFilter, setDateFilter] = useState({ from: '', to: '' })
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  const invalidRange = Boolean(dateFilter.from && dateFilter.to && dateFilter.from > dateFilter.to)

  useEffect(() => {
    if (invalidRange) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the fetch's own setState calls are the fetch-on-mount/filter-change trigger, not a derived-render value
    setLoading(true)
    setError('')
    setSelectedIds(new Set())
    const params = {}
    if (dateFilter.from) params.from = dateFilter.from
    if (dateFilter.to) params.to = dateFilter.to
    getVendorPendingCommissions(row.businessId, params)
      .then(data => setCommissions(data.commissions || []))
      .catch(err => setError(err instanceof ApiError ? err.message : 'Could not load pending bookings.'))
      .finally(() => setLoading(false))
  }, [row.businessId, dateFilter.from, dateFilter.to, invalidRange])

  const filteredTotal = commissions.reduce((sum, c) => sum + (c.vendorRevenue || 0), 0)
  const anyDateFilter = dateFilter.from || dateFilter.to

  const toggleOne = (id) => {
    if (commissions.some(c => c._id === id && c.payout)) return
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  // bookings already inside a running Cashfree payout cannot be picked again
  const selectable = commissions.filter(c => !c.payout)
  const allSelected = selectable.length > 0 && selectedIds.size === selectable.length
  const toggleAll = () => {
    setSelectedIds(allSelected ? new Set() : new Set(selectable.map(c => c._id)))
  }
  const selectedCommissions = commissions.filter(c => selectedIds.has(c._id))
  const selectedTotal = selectedCommissions.reduce((sum, c) => sum + (c.vendorRevenue || 0), 0)

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3">
            <VendorAvatar business={row.business} size="lg" />
            <div>
              <h3 className="font-black text-slate-800 text-base">{row.business.username}</h3>
              <p className="text-xs text-slate-400">{row.business.category || '—'}</p>
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200"><IconX /></button>
        </div>

        <div className={`overflow-y-auto overflow-x-hidden flex-1 p-6 space-y-5 ${NO_BAR}`}>
          {/* Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-slate-50 rounded-xl p-3">
              <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wide mb-1">Pending Amount</p>
              <p className="text-lg font-black text-warning">{fmtMoney(row.pendingAmount)}</p>
            </div>
            <div className="bg-slate-50 rounded-xl p-3">
              <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wide mb-1">Pending Bookings</p>
              <p className="text-lg font-black text-slate-800">{row.pendingCount}</p>
            </div>
            <div className="bg-slate-50 rounded-xl p-3">
              <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wide mb-1">Oldest Pending</p>
              <p className="text-sm font-bold text-slate-800">{fmtDate(row.oldestPendingAt)}</p>
            </div>
            <div className="bg-slate-50 rounded-xl p-3">
              <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wide mb-1">Last Paid</p>
              <p className="text-sm font-bold text-slate-800">{fmtDate(row.lastPaidAt)}</p>
            </div>
          </div>

          {/* Bank details */}
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">Payout Bank Details</p>
            {row.bank ? (
              <div className="grid grid-cols-2 gap-3">
                {[
                  ['Account Holder', row.bank.holderName, true],
                  ['Account Number', row.bank.accountNumber || row.bank.accountMasked, !!row.bank.accountNumber],
                  ['Bank', row.bank.bankName, false],
                  ['IFSC Code', row.bank.bankIfsc, true],
                ].map(([k, v, copyable]) => (
                  <div key={k} className="bg-slate-50 rounded-xl p-3">
                    <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wide mb-1">{k}</p>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-800 break-all">{v || '—'}</p>
                      {copyable && v && <CopyButton value={v} label={k} />}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-400">No bank details on file for this vendor.</p>
            )}
            <p className="mt-3 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              Paying by hand: send the money from your bank (use Copy to paste the details), then click Mark Payment as Done with the bank’s reference (UTR).
              With “Pay via Cashfree” (when available) the money is sent for you; do not also pay the same bookings by hand.
            </p>
          </div>

          {/* Bookings making up the pending total */}
          <div>
            <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">Bookings in This Pending Total</p>
              <div className="flex items-center gap-2">
                <input type="date" max={dateFilter.to || undefined} className={selectCls} value={dateFilter.from} onChange={e => setDateFilter(f => ({ ...f, from: e.target.value }))} />
                <span className="text-xs text-slate-400">to</span>
                <input type="date" min={dateFilter.from || undefined} className={selectCls} value={dateFilter.to} onChange={e => setDateFilter(f => ({ ...f, to: e.target.value }))} />
                {anyDateFilter && (
                  <button onClick={() => setDateFilter({ from: '', to: '' })} className="text-xs font-semibold text-slate-400 hover:text-slate-600">Clear</button>
                )}
              </div>
            </div>
            {invalidRange ? (
              <p className="text-sm text-danger py-2">"From" date is after "To" date.</p>
            ) : loading ? (
              <p className="text-sm text-slate-400 py-8 text-center">Loading bookings...</p>
            ) : error ? (
              <p className="text-sm text-danger py-4">{error}</p>
            ) : commissions.length === 0 ? (
              <p className="text-sm text-slate-400 py-8 text-center">{anyDateFilter ? 'No pending bookings in this date range.' : 'No pending bookings for this vendor.'}</p>
            ) : (
              <div>
                {anyDateFilter && (
                  <p className="text-xs text-slate-400 mb-2">{commissions.length} booking(s) · {fmtMoney(filteredTotal)} in this range</p>
                )}
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left">
                      <th className="pb-2 pr-2 w-8">
                        <input type="checkbox" checked={allSelected} onChange={toggleAll} className="w-3.5 h-3.5 rounded accent-brand cursor-pointer" />
                      </th>
                      {['Customer', 'Booking Date', 'Booking Amount', 'Commission', 'Vendor Payout', 'Completed On', 'How?'].map(h => (
                        <th key={h} className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide pb-2 whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {commissions.map(c => (
                      <tr key={c._id} className="hover:bg-slate-50 cursor-pointer" onClick={() => toggleOne(c._id)}>
                        <td className="py-2.5 pr-2" onClick={e => e.stopPropagation()}>
                          <input type="checkbox" checked={selectedIds.has(c._id)} disabled={Boolean(c.payout)} onChange={() => toggleOne(c._id)} className="w-3.5 h-3.5 rounded accent-brand cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed" />
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-slate-700 whitespace-nowrap">{c.booking?.user?.name || c.booking?.bookerBusiness?.username || '—'}</td>
                        <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap">{fmtDate(c.booking?.bookingDate)}</td>
                        <td className="py-2.5 pr-3 text-slate-700 whitespace-nowrap">{fmtMoney(c.bookingAmount)}</td>
                        <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap">{fmtMoney(c.commissionAmount)} ({c.commissionRate}%)</td>
                        <td className="py-2.5 pr-3 font-bold text-slate-800 whitespace-nowrap">
                          {fmtMoney(c.vendorRevenue)}
                          {c.payout && <span className="ml-2 text-[10px] font-bold text-info bg-info/10 rounded-md px-1.5 py-0.5">In payout</span>}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap">{fmtDateTime(c.createdAt)}</td>
                        <td className="py-2.5" onClick={e => e.stopPropagation()}>
                          <button
                            onClick={() => setOpenBreakdown(c)}
                            className="text-xs font-bold text-brand hover:underline whitespace-nowrap"
                          >
                            Breakdown
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50/50 shrink-0">
          <button onClick={onClose} className="bg-slate-100 text-slate-600 rounded-xl px-4 py-2 text-sm font-bold hover:bg-slate-200">Close</button>
          <div className="flex items-center gap-3">
            {selectedIds.size > 0 && (
              <span className="text-xs font-semibold text-slate-500">{selectedIds.size} selected · {fmtMoney(selectedTotal)}</span>
            )}
            {payoutEnabled && (
              <button
                onClick={() => onPayCashfree(row, selectedIds.size > 0 ? selectedCommissions : null)}
                disabled={row.pendingAmount <= 0 || !row.bank}
                title={row.bank ? 'Cashfree sends the money to the vendor’s bank account' : 'No bank details on file'}
                className="bg-brand text-white rounded-xl px-4 py-2 text-sm font-bold hover:bg-brand/90 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {selectedIds.size > 0 ? `Pay ${selectedIds.size} via Cashfree` : 'Pay via Cashfree'}
              </button>
            )}
            <button
              onClick={() => onMarkPaid(row, selectedIds.size > 0 ? selectedCommissions : null)}
              disabled={row.pendingAmount <= 0}
              className="bg-success text-white rounded-xl px-4 py-2 text-sm font-bold hover:bg-success/90 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {selectedIds.size > 0 ? `Mark ${selectedIds.size} Selected as Paid` : 'Mark Payment as Done'}
            </button>
          </div>
        </div>
      </div>
      {openBreakdown && <PayoutBreakdownModal c={openBreakdown} onClose={() => setOpenBreakdown(null)} />}
    </div>
  )
}

/* ── Pay via Cashfree — Cashfree Payouts sends the money to the vendor's bank. The bookings are locked into the payout
   first; the bank confirms a little later (webhook / status check), so "Processing" is a normal answer. ── */
function CashfreePayModal({ row, selectedCommissions, mode, onClose, onDone }) {
  const isSelectionMode = Boolean(selectedCommissions?.length)
  const selectedTotal = isSelectionMode ? selectedCommissions.reduce((sum, c) => sum + (c.vendorRevenue || 0), 0) : 0
  const [amount, setAmount] = useState(String(row.pendingAmount))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  const sendAmount = isSelectionMode ? selectedTotal : Number(amount)

  const handleSend = async () => {
    let payload
    if (isSelectionMode) {
      payload = { commissionIds: selectedCommissions.map(c => c._id) }
    } else {
      if (Number.isNaN(sendAmount) || sendAmount < 1) { setError('Minimum payout is ₹1.'); return }
      if (sendAmount > row.pendingAmount) { setError(`Amount can't exceed the pending total of ${fmtMoney(row.pendingAmount)}.`); return }
      payload = { amount: sendAmount }
    }
    setSubmitting(true)
    setError('')
    try {
      setResult(await payVendorViaCashfree(row.businessId, payload))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start the payout.')
    } finally {
      setSubmitting(false)
    }
  }

  if (result) {
    const done = result.status === 'TRANSFERRED'
    const failed = result.status === 'FAILED'
    const tone = done ? 'bg-success/10 text-success' : failed ? 'bg-danger/10 text-danger' : 'bg-warning/10 text-warning'
    return (
      <div className="fixed inset-0 bg-black/40 z-[60] flex items-center justify-center p-4" onClick={e => e.target === e.currentTarget && onDone()}>
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
          <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto ${tone}`}>{done ? <IconCheck /> : failed ? <IconX /> : <IconHistory />}</div>
          <div className="text-center">
            <h3 className="font-black text-slate-800 text-base">{done ? 'Payout Sent' : failed ? 'Payout Failed' : 'Payout Processing'}</h3>
            <p className="text-sm text-slate-500 mt-1">
              {done && `${fmtMoney(result.amount)} sent to ${row.business.username}.`}
              {failed && `${fmtMoney(result.amount)} could not be sent: ${result.failureReason || 'the bank refused it'}. The bookings are back in Pending, nothing was paid.`}
              {!done && !failed && /LOW_BALANCE|INSUFFICIENT_BALANCE/i.test(result.cashfreeStatusCode || '') && `Cashfree balance is low: add money in Cashfree → Payouts → Fund Sources. `}
              {!done && !failed && `${fmtMoney(result.amount)} is on its way to ${row.business.username}. The bank confirms in a few minutes; the status updates by itself (see Vendor Settlement Tracking). Do not pay these bookings again.`}
            </p>
            {result.reference && <p className="text-xs text-slate-400 mt-2">Bank reference (UTR): <span className="font-bold text-slate-600">{result.reference}</span></p>}
          </div>
          <button onClick={onDone} className="w-full bg-brand text-white rounded-xl px-4 py-2.5 text-sm font-bold hover:bg-brand/90">Done</button>
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-[60] flex items-center justify-center p-4" onClick={e => e.target === e.currentTarget && !submitting && onClose()}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
        <div>
          <h3 className="font-black text-slate-800 text-base">Pay {row.business.username} via Cashfree</h3>
          <p className="text-xs text-slate-400 mt-0.5">Cashfree sends the money straight to the vendor’s bank account.</p>
        </div>

        {mode === 'TEST' && (
          <p className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
            TEST mode: no real money moves. Use this only to try the flow.
          </p>
        )}

        <div className="bg-slate-50 rounded-xl p-3 space-y-1 text-sm">
          <p className="text-slate-500">Account holder: <span className="font-bold text-slate-800">{row.bank?.holderName || '—'}</span></p>
          <p className="text-slate-500">Account: <span className="font-bold text-slate-800">{row.bank?.accountNumber || row.bank?.accountMasked || '—'}</span> · {row.bank?.bankIfsc || '—'}</p>
        </div>

        {isSelectionMode ? (
          <p className="text-sm text-slate-600">{selectedCommissions.length} selected booking(s) · <span className="font-black text-slate-800">{fmtMoney(selectedTotal)}</span></p>
        ) : (
          <div>
            <label className="text-xs font-semibold text-slate-500 mb-1 block">Amount (pending: {fmtMoney(row.pendingAmount)})</label>
            <input type="number" min="1" step="0.01" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-brand/20" value={amount} onChange={e => setAmount(e.target.value)} />
            <p className="text-[11px] text-slate-400 mt-1">The oldest pending bookings that fit this amount are paid.</p>
          </div>
        )}

        {error && <p className="text-sm text-danger font-semibold">{error}</p>}

        <div className="flex gap-3 pt-1">
          <button onClick={onClose} disabled={submitting} className="flex-1 bg-slate-100 text-slate-600 rounded-xl px-4 py-2.5 text-sm font-bold hover:bg-slate-200 disabled:opacity-50">Cancel</button>
          <button onClick={handleSend} disabled={submitting} className="flex-1 bg-brand text-white rounded-xl px-4 py-2.5 text-sm font-bold hover:bg-brand/90 disabled:opacity-50">
            {submitting ? 'Sending...' : `Send ${fmtMoney(sendAmount || 0)}`}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ── Mark Payment as Done modal — either a free-typed amount (oldest-pending
   auto-bundle, up to that amount) or, when selectedCommissions is passed
   from the detail modal's checkboxes, those exact bookings only. ── */
const PROOF_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const PROOF_MAX_BYTES = 5 * 1024 * 1024

function MarkPaidModal({ row, selectedCommissions, onClose, onDone }) {
  const isSelectionMode = Boolean(selectedCommissions?.length)
  const selectedTotal = isSelectionMode ? selectedCommissions.reduce((sum, c) => sum + (c.vendorRevenue || 0), 0) : 0

  const [amount, setAmount] = useState(String(row.pendingAmount))
  const [paidAt, setPaidAt] = useState(new Date().toISOString().slice(0, 10))
  const [paymentMethod, setPaymentMethod] = useState('BANK_TRANSFER')
  const [note, setNote] = useState('')
  const [razorpayPayoutId, setRazorpayPayoutId] = useState('')
  // the payment screenshot: the chosen file, its on-screen preview, and where it was uploaded (kept so a retry does not upload again)
  const [proofFile, setProofFile] = useState(null)
  const [proofPreview, setProofPreview] = useState('')
  const [proofUrl, setProofUrl] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  useEffect(() => () => { if (proofPreview) URL.revokeObjectURL(proofPreview) }, [proofPreview])

  const handlePickProof = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!PROOF_TYPES.includes(file.type)) { setError('The screenshot must be a JPG, PNG or WEBP image.'); return }
    if (file.size > PROOF_MAX_BYTES) { setError('The screenshot must be 5 MB or smaller.'); return }
    setError('')
    setProofFile(file)
    setProofPreview(URL.createObjectURL(file))
    setProofUrl('')
  }

  const removeProof = () => {
    setProofFile(null)
    setProofPreview('')
    setProofUrl('')
  }

  const handleSubmit = async () => {
    let payload
    if (isSelectionMode) {
      payload = { commissionIds: selectedCommissions.map(c => c._id) }
    } else {
      const amt = Number(amount)
      if (Number.isNaN(amt) || amt <= 0) { setError('Enter a valid amount.'); return }
      if (amt > row.pendingAmount) { setError(`Amount can't exceed the pending total of ${fmtMoney(row.pendingAmount)}.`); return }
      payload = { amount: amt }
    }
    if (razorpayPayoutId.trim().length < 4) { setError('Enter the bank’s payout reference (UTR / transaction ID). It is the proof that the money was sent.'); return }
    if (!proofFile) { setError('Upload the payment screenshot. It is required.'); return }
    setSubmitting(true)
    setError('')
    try {
      let proofImage = proofUrl
      if (!proofImage) {
        const { presignedUrl, fileUrl } = await getPresignedUrl(proofFile.name, proofFile.type, 'payout-proofs')
        await uploadToPresignedUrl(presignedUrl, proofFile)
        proofImage = fileUrl
        setProofUrl(fileUrl)
      }
      const data = await markVendorPaymentDone(row.businessId, {
        ...payload,
        paidAt: paidAt || undefined,
        paymentMethod,
        note: note.trim() || undefined,
        razorpayPayoutId: razorpayPayoutId.trim() || undefined,
        proofImage,
      })
      setResult(data)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not mark payment as done.')
    } finally {
      setSubmitting(false)
    }
  }

  const inputCls = 'w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-brand/20'

  if (result) {
    return (
      <div className="fixed inset-0 bg-black/40 z-[60] flex items-center justify-center p-4" onClick={e => e.target === e.currentTarget && onDone()}>
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
          <div className="w-12 h-12 rounded-full bg-success/10 text-success flex items-center justify-center mx-auto"><IconCheck /></div>
          <div className="text-center">
            <h3 className="font-black text-slate-800 text-base">Payment Recorded</h3>
            <p className="text-sm text-slate-500 mt-1">
              {fmtMoney(result.settledAmount)} marked as paid to {row.business.username}.
              {result.remainingPending > 0 && !isSelectionMode && ` ${result.remainingPending} booking(s) still pending — amount didn't cover the full total.`}
              {result.remainingPending > 0 && isSelectionMode && ` ${result.remainingPending} other booking(s) for this vendor are still pending.`}
            </p>
          </div>
          <button onClick={onDone} className="w-full bg-brand text-white rounded-xl px-4 py-2.5 text-sm font-bold hover:bg-brand/90">Done</button>
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-[60] flex items-center justify-center p-4" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h3 className="font-black text-slate-800 text-base">Mark Payment as Done</h3>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200"><IconX /></button>
        </div>
        <div className="p-6 space-y-4">
          {isSelectionMode ? (
            <p className="text-xs text-slate-400">
              Paying <span className="font-bold text-slate-700">{row.business.username}</span> for <span className="font-bold text-slate-700">{selectedCommissions.length} manually selected booking(s)</span>, totalling {fmtMoney(selectedTotal)}.
            </p>
          ) : (
            <p className="text-xs text-slate-400">
              Paying <span className="font-bold text-slate-700">{row.business.username}</span> — pending total {fmtMoney(row.pendingAmount)} across {row.pendingCount} booking(s).
              Entering less than the full amount bundles only the oldest bookings that fit (never splits a single booking's commission).
            </p>
          )}

          <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-3 py-2.5 text-xs font-semibold leading-relaxed">
            Send the money from your bank first. Only then mark it done here, with the bank’s reference (UTR) and the payment screenshot as proof. Jashanz does not send the money itself.
          </div>

          {error && <div className="bg-danger/8 text-danger rounded-xl px-3 py-2.5 text-xs font-semibold">{error}</div>}

          {isSelectionMode ? (
            <div>
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide block mb-1">Amount (₹)</label>
              <div className="w-full bg-slate-100 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-700">{fmtMoney(selectedTotal)}</div>
            </div>
          ) : (
            <div>
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide block mb-1">Amount (₹)</label>
              <input type="number" min="1" max={row.pendingAmount} className={inputCls} value={amount} onChange={e => setAmount(e.target.value)} />
            </div>
          )}
          <div>
            <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide block mb-1">Payment Date</label>
            <input type="date" className={inputCls} value={paidAt} onChange={e => setPaidAt(e.target.value)} />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide block mb-1">Payment Method</label>
            <select className={inputCls} value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)}>
              {Object.entries(PAYMENT_METHOD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide block mb-1">Payout Reference (UTR) <span className="text-danger">*</span></label>
            <input type="text" required placeholder="UTR / UPI or transaction ID (cash: receipt number)" className={inputCls} value={razorpayPayoutId} onChange={e => setRazorpayPayoutId(e.target.value)} />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide mb-1">Payment Screenshot <span className="text-danger">*</span></p>
            {proofPreview ? (
              <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-xl p-2">
                <a href={proofPreview} target="_blank" rel="noreferrer" title="Open full size">
                  <img src={proofPreview} alt="Payment screenshot" className="w-16 h-16 rounded-lg object-cover border border-slate-200" />
                </a>
                <p className="flex-1 min-w-0 text-xs font-semibold text-slate-600 truncate">{proofFile?.name}</p>
                <button type="button" onClick={removeProof} disabled={submitting} className="text-xs font-bold text-danger hover:underline disabled:opacity-50">Remove</button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center gap-1 w-full bg-slate-50 border border-dashed border-slate-300 rounded-xl px-3 py-5 cursor-pointer hover:bg-slate-100">
                <span className="text-sm font-bold text-brand">Upload screenshot</span>
                <span className="text-[11px] text-slate-400">JPG, PNG or WEBP, up to 5 MB (cash: photo of the receipt)</span>
                <input type="file" accept={PROOF_TYPES.join(',')} className="sr-only" onChange={handlePickProof} />
              </label>
            )}
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide block mb-1">Note (optional)</label>
            <textarea rows={3} className={`${inputCls} resize-none`} value={note} onChange={e => setNote(e.target.value)} />
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-100 bg-slate-50/50">
          <button onClick={onClose} className="bg-slate-100 text-slate-600 rounded-xl px-4 py-2 text-sm font-bold hover:bg-slate-200">Cancel</button>
          <button onClick={handleSubmit} disabled={submitting || razorpayPayoutId.trim().length < 4 || !proofFile} className="bg-success text-white rounded-xl px-4 py-2 text-sm font-bold hover:bg-success/90 disabled:opacity-50">
            {submitting ? 'Recording…' : 'Confirm Payment'}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ── Settlement History modal ── */
function HistoryModal({ row, onClose }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the fetch's own setState calls are the fetch-on-mount trigger, not a derived-render value
    setLoading(true)
    setError('')
    getVendorSettlementHistory(row.businessId, { limit: 50 })
      .then(data => setItems(data.items || []))
      .catch(err => setError(err instanceof ApiError ? err.message : 'Could not load settlement history.'))
      .finally(() => setLoading(false))
  }, [row.businessId])

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <div>
            <h3 className="font-black text-slate-800 text-base">Settlement History</h3>
            <p className="text-xs text-slate-400">{row.business.username}</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200"><IconX /></button>
        </div>
        <div className="overflow-y-auto flex-1 p-6">
          {loading ? (
            <p className="text-sm text-slate-400 py-8 text-center">Loading history...</p>
          ) : error ? (
            <p className="text-sm text-danger py-4">{error}</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">No past settlements for this vendor yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left">
                    {['Amount', 'Bookings', 'Method', 'Reference', 'Proof', 'Status', 'Paid On', 'Note'].map(h => (
                      <th key={h} className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide pb-2 whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map(s => (
                    <tr key={s._id}>
                      <td className="py-2.5 pr-3 font-bold text-slate-800 whitespace-nowrap">{fmtMoney(s.totalAmount)}</td>
                      <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap">{s.bookingCount}</td>
                      <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap">{PAYMENT_METHOD_LABEL[s.paymentMethod] || '—'}</td>
                      <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap font-mono text-xs">{s.razorpayPayoutId || '—'}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        {s.proofImage ? <a href={s.proofImage} target="_blank" rel="noreferrer" className="text-xs font-bold text-brand hover:underline">View</a> : <span className="text-slate-400">—</span>}
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap"><span className={`px-2.5 py-1 rounded-full text-xs font-bold ${SETTLEMENT_STATUS_STYLES[s.status] || 'bg-slate-100 text-slate-500'}`}>{s.status}</span></td>
                      <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap">{fmtDate(s.processedAt || s.scheduledAt)}</td>
                      <td className="py-2.5 text-slate-500 max-w-[200px] truncate" title={s.note || ''}>{s.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/* ── Main Page ── */
export default function VendorSettlementsPage() {
  const { can } = usePermissions()
  const canAct = can('financeVendorSettlements', 'FULL')

  const navigate = useNavigate()
  // The Vendor Ledger's "Pay" button opens this page already searched for that vendor.
  const [searchParams] = useSearchParams()
  const initialSearch = searchParams.get('search') || ''
  const [search, setSearch] = useState(initialSearch)
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch)
  const [items, setItems] = useState([])
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 20, hasNextPage: false })
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [viewRow, setViewRow] = useState(null)
  const [payRow, setPayRow] = useState(null)
  const [paySelectedCommissions, setPaySelectedCommissions] = useState(null)
  const [historyRow, setHistoryRow] = useState(null)
  const [cashRow, setCashRow] = useState(null)
  const [cashSelected, setCashSelected] = useState(null)
  const [payoutConfig, setPayoutConfig] = useState({ enabled: false, mode: 'TEST' })

  // Is "Pay via Cashfree" switched on at the server, and in which mode (TEST = no real money)?
  useEffect(() => {
    getPayoutConfig().then(cfg => setPayoutConfig({ enabled: Boolean(cfg?.enabled), mode: cfg?.mode || 'TEST' })).catch(() => {})
  }, [])

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedSearch(search); setPage(1) }, 350)
    return () => clearTimeout(t)
  }, [search])

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    getVendorSettlementSummary({ page, limit: 20, search: debouncedSearch })
      .then(data => { setItems(data.items || []); setPagination(data.pagination || { total: 0, page: 1, limit: 20, hasNextPage: false }) })
      .catch(err => setError(err instanceof ApiError ? err.message : 'Could not load vendor settlements.'))
      .finally(() => setLoading(false))
  }, [page, debouncedSearch])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- load()'s own setState calls are the fetch-on-filter-change trigger, not a derived-render value
  useEffect(() => { load() }, [load])

  const totalPending = items.reduce((sum, r) => sum + r.pendingAmount, 0)

  const handleMarkPaidFromView = (row, selectedCommissions) => {
    setViewRow(null)
    setPayRow(row)
    setPaySelectedCommissions(selectedCommissions)
  }

  const handleCashfreeFromView = (row, selectedCommissions) => {
    setViewRow(null)
    setCashRow(row)
    setCashSelected(selectedCommissions)
  }

  const handleCashfreeDone = () => {
    setCashRow(null)
    setCashSelected(null)
    load()
  }

  const handlePaymentDone = () => {
    setPayRow(null)
    setPaySelectedCommissions(null)
    load()
  }

  return (
    <div className="space-y-5 pb-6">
      <div>
        <h1 className="text-xl font-black text-slate-800">Pending Vendor Settlements</h1>
        <p className="text-sm text-slate-500 mt-0.5">Every vendor with a pending payout — view their bookings (filterable by date), record a payment, or check their settlement history</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-100">
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide mb-1">Vendors with Pending Payouts</p>
          <p className="text-2xl font-black text-slate-800">{pagination.total}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-100">
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide mb-1">Pending on This Page</p>
          <p className="text-2xl font-black text-warning">{fmtMoney(totalPending)}</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 p-4">
        <input
          className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-brand/20 w-full max-w-sm"
          placeholder="Search by vendor username..."
          value={search} onChange={e => setSearch(e.target.value)}
        />
      </div>

      {error && <div className="bg-danger/8 text-danger rounded-xl px-4 py-3 text-sm font-semibold">{error}</div>}

      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50/70 border-b border-slate-100">
              <tr>
                {['Vendor', 'Category', 'Pending Amount', 'Pending Bookings', 'Oldest Pending', 'Last Paid', 'Actions'].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-wide whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-400 text-sm">Loading vendors...</td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-400 text-sm">No vendors with pending payouts</td></tr>
              ) : items.map(row => (
                <tr key={row.businessId} className="hover:bg-slate-50 transition-colors cursor-pointer" onClick={() => setViewRow(row)}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <VendorAvatar business={row.business} />
                      <p className="font-bold text-slate-800 text-xs">{row.business.username}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 font-semibold whitespace-nowrap">{row.business.category || '—'}</td>
                  <td className="px-4 py-3 text-sm font-black text-warning whitespace-nowrap">{fmtMoney(row.pendingAmount)}</td>
                  <td className="px-4 py-3 text-xs font-bold text-slate-800 whitespace-nowrap">{row.pendingCount}</td>
                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{fmtDate(row.oldestPendingAt)}</td>
                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{fmtDate(row.lastPaidAt)}</td>
                  <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                    <div className="flex items-center gap-1">
                      <button onClick={() => setViewRow(row)} className="w-7 h-7 flex items-center justify-center rounded-lg bg-info/8 text-info hover:bg-info/15 transition-colors" title="View details"><IconEye /></button>
                      {canAct && payoutConfig.enabled && (
                        <button onClick={() => setCashRow(row)} disabled={!row.bank} className="px-2 h-7 flex items-center justify-center rounded-lg bg-brand text-white text-[11px] font-bold hover:bg-brand/90 disabled:opacity-40 disabled:cursor-not-allowed" title="Pay via Cashfree">Cashfree</button>
                      )}
                      {canAct && (
                        <button onClick={() => setPayRow(row)} className="w-7 h-7 flex items-center justify-center rounded-lg bg-success/8 text-success hover:bg-success/15 transition-colors" title="Mark payment as done"><IconCheck /></button>
                      )}
                      <button onClick={() => setHistoryRow(row)} className="w-7 h-7 flex items-center justify-center rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200 transition-colors" title="Payment history"><IconHistory /></button>
                      <button onClick={() => navigate(`/finance/vendor-ledger/${row.businessId}`)} className="px-2 h-7 flex items-center justify-center rounded-lg bg-brand/8 text-brand text-[11px] font-bold hover:bg-brand/15 transition-colors" title="Open this vendor's full ledger">Ledger</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-xs text-slate-400">
          <span>Showing {shownRange(pagination, 20, items.length)} of {pagination.total} vendors</span>
          <div className="flex items-center gap-2">
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} className="px-3 py-1.5 rounded-lg border border-slate-200 font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50">Prev</button>
            <span className="font-semibold text-slate-500">Page {pagination.page} of {totalPagesOf(pagination, 20)}</span>
            <button onClick={() => setPage(p => p + 1)} disabled={!pagination.hasNextPage} className="px-3 py-1.5 rounded-lg border border-slate-200 font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50">Next</button>
          </div>
        </div>
      </div>

      {viewRow && (
        <VendorDetailModal
          row={viewRow}
          onClose={() => setViewRow(null)}
          onMarkPaid={canAct ? handleMarkPaidFromView : () => {}}
          onPayCashfree={handleCashfreeFromView}
          payoutEnabled={canAct && payoutConfig.enabled}
        />
      )}

      {cashRow && (
        <CashfreePayModal
          row={cashRow}
          selectedCommissions={cashSelected}
          mode={payoutConfig.mode}
          onClose={() => { setCashRow(null); setCashSelected(null) }}
          onDone={handleCashfreeDone}
        />
      )}

      {payRow && (
        <MarkPaidModal
          row={payRow}
          selectedCommissions={paySelectedCommissions}
          onClose={() => { setPayRow(null); setPaySelectedCommissions(null) }}
          onDone={handlePaymentDone}
        />
      )}

      {historyRow && <HistoryModal row={historyRow} onClose={() => setHistoryRow(null)} />}
    </div>
  )
}
