import { useState, useEffect, useCallback, useMemo } from 'react'
import { getFinancePayouts, getFinancePayoutsByVendor, refreshSettlementPayout, getSettlementBookings } from '../../api/finance'
import { PayoutBreakdownModal } from './VendorSettlementsPage'
import { ApiError } from '../../api/client'
import SearchableSelect from '../../components/SearchableSelect'
import { shownRange, totalPagesOf } from '../../utils/pageRange'

const fmtMoney = n => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
const fmtDate = d => (d ? new Date(d).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }) : '—')
const fmtDateTime = d => (d ? new Date(d).toLocaleString('en-IN') : '—')

const selectCls = 'bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-brand/20'

const STATUS_STYLES = {
  QUEUED: 'bg-info/10 text-info',
  PROCESSING: 'bg-warning/10 text-warning',
  TRANSFERRED: 'bg-success/10 text-success',
  FAILED: 'bg-danger/10 text-danger',
}
const STATUSES = ['QUEUED', 'PROCESSING', 'TRANSFERRED', 'FAILED']

// An automatic payout Cashfree is holding because the Payouts account does not have enough money.
const isWaitingForBalance = (v) => v.mode === 'AUTO' && (v.status === 'QUEUED' || v.status === 'PROCESSING') && /LOW_BALANCE|INSUFFICIENT_BALANCE/i.test(v.cashfreeStatusCode || '')

const IconClose = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
const IconEye = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
const IconReceipt = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z" /><path d="M8 7h8M8 11h8M8 15h5" /></svg>

/* ── Auto-generated payment receipt (client-side print → "Save as PDF") ── */
function openReceipt(item) {
  const g = item.gst || {}
  const bank = item.bank || {}
  const esc = s => String(s ?? '—').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))
  const line = (k, v) => `<tr><td class="k">${esc(k)}</td><td class="v">${esc(v)}</td></tr>`
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Payment Receipt ${esc(item._id)}</title>
    <style>
      *{box-sizing:border-box} body{font-family:Arial,Helvetica,sans-serif;color:#111827;margin:0;padding:32px;font-size:13px}
      h1{font-size:18px;margin:0 0 2px} .muted{color:#6b7280;font-size:12px}
      .sec{margin-top:22px} .sec h2{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#6b7280;margin:0 0 8px;border-bottom:1px solid #e5e7eb;padding-bottom:4px}
      table{border-collapse:collapse;width:100%} td{padding:5px 0;vertical-align:top}
      td.k{color:#6b7280;width:45%} td.v{font-weight:600;text-align:right}
      .total td{border-top:2px solid #111827;padding-top:8px;font-size:15px}
      .status{display:inline-block;padding:2px 10px;border-radius:999px;font-weight:700;font-size:11px;background:#ecfdf5;color:#059669}
      .foot{margin-top:28px;color:#9ca3af;font-size:11px}
    </style></head><body>
    <h1>Payment Receipt</h1>
    <p class="muted">Jashanz · Vendor Settlement Payout</p>
    <p class="muted">Receipt No: ${esc(item._id)} &nbsp;·&nbsp; Generated: ${esc(new Date().toLocaleString('en-IN'))}</p>

    <div class="sec"><h2>Payout</h2><table>
      ${line('Vendor', item.vendor?.name)}
      ${line('Vendor ID', item.vendor?.id)}
      ${line('Payout Method', item.payoutMethod)}
      ${line('Bank', bank.bankName)}
      ${line('Account Holder', bank.holderName)}
      ${line('Account', bank.accountMasked)}
      ${line('IFSC', bank.ifsc)}
      ${line('Settlement Date', fmtDate(item.settlementDate))}
      ${line('Payout Reference', item.payoutId)}
      <tr><td class="k">Status</td><td class="v"><span class="status">${esc(item.status)}</span></td></tr>
    </table></div>

    <div class="sec"><h2>Bundled Bookings (${esc(item.bookingCount)})</h2>
      <p class="muted">${(item.bookingRefs || []).map(esc).join(' &nbsp; ') || '—'}</p>
    </div>

    <div class="sec"><h2>GST Breakdown (derived @ ${esc(g.rate)}% on platform commission)</h2><table>
      ${line('Gross Booking Value', fmtMoney(g.grossBookingValue))}
      ${line('Platform Commission', fmtMoney(g.platformCommission))}
      ${line(`GST @ ${g.rate ?? 18}%`, fmtMoney(g.gstOnCommission))}
      ${line('Commission (excl. GST)', fmtMoney(g.commissionExclGst))}
      <tr class="total"><td class="k">Net Payout to Vendor</td><td class="v">${esc(fmtMoney(item.amount))}</td></tr>
    </table></div>

    <p class="foot">GST figures are derived at ${esc(g.rate)}% on the platform commission for the bundled bookings — they are not stored per settlement and are shown for reconciliation only. This is a system-generated receipt.</p>
    <script>window.onload=function(){window.print()}</script>
    </body></html>`
  const w = window.open('', '_blank')
  if (!w) { alert('Popup blocked — allow popups to download the receipt.'); return }
  w.document.write(html)
  w.document.close()
}

/* ── Low balance popup: payouts are stuck until money is added to the Cashfree Payouts account ── */
function LowBalanceModal({ items, onClose }) {
  const total = items.reduce((sum, v) => sum + (v.amount || 0), 0)
  return (
    <div className="fixed inset-0 bg-black/40 z-[70] flex items-center justify-center p-4" onClick={e => e.target === e.currentTarget && onClose()}>
      <div role="alertdialog" aria-labelledby="low-balance-title" className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
        <div className="w-12 h-12 rounded-full bg-warning/10 text-warning flex items-center justify-center mx-auto text-xl font-black">!</div>
        <div className="text-center">
          <h3 id="low-balance-title" className="font-black text-slate-800 text-base">Cashfree balance is low</h3>
          <p className="text-sm text-slate-500 mt-1">
            {items.length} payout{items.length === 1 ? ' is' : 's are'} waiting, {fmtMoney(total)} in all. The vendor has not been paid yet.
          </p>
        </div>
        <ul className="bg-slate-50 rounded-xl p-3 space-y-1">
          {items.map(v => (
            <li key={v._id} className="flex justify-between gap-3 text-sm">
              <span className="text-slate-600 truncate">{v.vendor?.name}</span>
              <span className="font-bold text-slate-800 whitespace-nowrap">{fmtMoney(v.amount)}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 leading-relaxed">
          Open Cashfree → Payouts → Fund Sources and add at least this amount plus the transfer charges. Then press “Check status” here. Do not pay these bookings by hand, or the vendor can be paid twice.
        </p>
        <div className="flex gap-3">
          <button onClick={onClose} className="flex-1 bg-slate-100 text-slate-600 rounded-xl px-4 py-2.5 text-sm font-bold hover:bg-slate-200">Close</button>
          <a href="https://merchant.cashfree.com/payouts" target="_blank" rel="noreferrer" className="flex-1 text-center bg-brand text-white rounded-xl px-4 py-2.5 text-sm font-bold hover:bg-brand/90">Add balance in Cashfree</a>
        </div>
      </div>
    </div>
  )
}

/* ── Everything about one booking of a payout: who, what, when, what was paid and what the vendor got ── */
const dash = (v) => (v === undefined || v === null || v === '' ? '—' : v)
const PLACE = { AT_BUSINESS: 'At the business', HOME_VISIT: 'Home visit' }

const DetailLine = ({ k, v, strong }) => (
  <div className="flex items-start justify-between gap-4 py-1.5 text-sm">
    <span className="text-slate-500">{k}</span>
    <span className={`text-right break-all ${strong ? 'font-black text-slate-900' : 'font-semibold text-slate-800'}`}>{v}</span>
  </div>
)
const DetailBlock = ({ title, children }) => (
  <div className="bg-slate-50 rounded-xl px-4 py-3">
    <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wide mb-1">{title}</p>
    <div className="divide-y divide-slate-100">{children}</div>
  </div>
)

function BookingDetailModal({ c, settlement, onClose }) {
  const b = c.booking || {}
  const who = b.user?.name || b.user?.username || (b.bookerBusiness?.username ? `${b.bookerBusiness.username} (vendor)` : '—')
  const items = [
    ...(b.appointmentItems || []).map(i => ({ name: i.name, note: i.durationMins ? `${i.durationMins} min` : '', price: i.customerPrice ?? i.price })),
    ...(b.bookedItems || []).map(i => ({ name: i.name, note: [i.quantity > 1 || i.unit ? `${i.quantity} ${i.unit || ''}`.trim() : '', i.from && i.to ? `${i.from}–${i.to}` : ''].filter(Boolean).join(' · '), price: (i.customerPrice ?? i.price) * (i.quantity || 1) })),
    ...(b.selectedTickets || []).map(t => ({ name: t.ticketClassName, note: `× ${t.quantity}`, price: t.price * t.quantity })),
    ...(b.selectedFacilities || []).map(f => ({ name: `${f.name} (add-on)`, note: '', price: f.charge })),
  ]
  const total = Number(b.totalAmount) || 0
  const online = Number(b.amountPaid) || 0
  const rest = Math.max(total - online, 0)
  const events = [
    ['Booked', b.createdAt],
    ['Payment received', b.paidAt],
    ['Accepted by the vendor', b.confirmedAt],
    ['Visit verified' + (b.visitVerifiedBy ? ` (${b.visitVerifiedBy === 'OTP' ? 'OTP' : 'QR scan'})` : ''), b.qrVerifiedAt],
    ['Service completed', b.completedAt],
    ['Paid out to the vendor', c.settledAt || settlement?.settlementDate],
  ]
  return (
    <div className="fixed inset-0 bg-black/50 z-[70] flex items-center justify-center p-4" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <div>
            <h3 className="font-black text-slate-800 text-base">Booking details</h3>
            <p className="text-xs text-slate-400 font-mono">{b._id}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${BOOKING_STATUS_STYLES[b.status] || 'bg-slate-100 text-slate-500'}`}>{b.status || '—'}</span>
            <button onClick={onClose} aria-label="Close" className="w-8 h-8 flex items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200"><IconClose /></button>
          </div>
        </div>
        <div className="overflow-y-auto p-6 space-y-3">
          <DetailBlock title="Booking">
            <DetailLine k="Customer" v={who} />
            <DetailLine k="Service" v={dash(b.service?.name || b.package?.name)} />
            <DetailLine k="Date" v={fmtDate(b.bookingDate)} />
            <DetailLine k="Time" v={b.startTime ? `${b.startTime}${b.endTime ? ` – ${b.endTime}` : ''}${b.durationMins ? ` (${b.durationMins} min)` : ''}` : '—'} />
            {b.visitMode && <DetailLine k="Place" v={PLACE[b.visitMode] || b.visitMode} />}
            {b.notes && <DetailLine k="Customer note" v={b.notes} />}
          </DetailBlock>
          {items.length > 0 && (
            <DetailBlock title="What was booked">
              {items.map((i, n) => <DetailLine key={n} k={`${i.name}${i.note ? ` · ${i.note}` : ''}`} v={fmtMoney(i.price)} />)}
            </DetailBlock>
          )}
          <DetailBlock title="Payment">
            <DetailLine k="Customer total (incl. GST)" v={fmtMoney(total)} />
            <DetailLine k="Paid online through Jashanz" v={fmtMoney(online)} />
            <DetailLine k="Rest, paid to the vendor in person" v={rest > 0 ? `${fmtMoney(rest)}${b.remainingCollectedInCash ? ' (collected)' : ''}` : '—'} />
            <DetailLine k="Payment status" v={dash(b.paymentStatus)} />
            <DetailLine k="Order ID" v={dash(b.razorpayOrderId)} />
          </DetailBlock>
          <DetailBlock title="This payout">
            <DetailLine k="Commission" v={`${fmtMoney(c.commissionAmount)} (${c.commissionRate}%)`} />
            <DetailLine k="Vendor payout for this booking" v={fmtMoney(c.vendorRevenue)} strong />
            <DetailLine k="Payout status" v={dash(settlement?.status)} />
            <DetailLine k="Payout reference" v={dash(settlement?.payoutId)} />
          </DetailBlock>
          <DetailBlock title="What happened, and when">
            {events.filter(([, at]) => at).map(([label, at]) => <DetailLine key={label} k={label} v={fmtDateTime(at)} />)}
          </DetailBlock>
        </div>
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 shrink-0">
          <button onClick={onClose} className="bg-slate-100 text-slate-600 rounded-xl px-4 py-2 text-sm font-bold hover:bg-slate-200">Close</button>
        </div>
      </div>
    </div>
  )
}

/* ── The bookings this payout was for (the same rows Pending Vendor Settlements showed before it was paid) ── */
const BOOKING_STATUS_STYLES = { CONFIRMED: 'bg-brand/10 text-brand', COMPLETED: 'bg-success/10 text-success', CANCELLED: 'bg-danger/10 text-danger', PENDING: 'bg-info/10 text-info' }

function SettlementBookings({ settlementId, amount, settlement }) {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(null) // the row whose working is shown
  const [viewing, setViewing] = useState(null) // the row whose whole booking is shown

  useEffect(() => {
    let cancelled = false
    getSettlementBookings(settlementId)
      .then(data => { if (!cancelled) setRows(data.commissions || []) })
      .catch(err => { if (!cancelled) setError(err instanceof ApiError ? err.message : 'Could not load the bookings of this payout.') })
    return () => { cancelled = true }
  }, [settlementId])

  if (error) return <p className="text-sm text-danger">{error}</p>
  if (!rows) return <p className="text-sm text-slate-400">Loading bookings…</p>
  if (rows.length === 0) return <p className="text-sm text-slate-400">No bookings are recorded for this payout.</p>

  const sum = rows.reduce((n, c) => n + (c.vendorRevenue || 0), 0)
  return (
    <div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <table className="w-full text-xs">
          <thead className="bg-slate-50">
            <tr>
              {['Customer', 'Service', 'Date', 'Status', 'Amount', 'Commission', 'Payout', ''].map(h => (
                <th key={h} className="px-2 py-2 text-left text-[10px] font-semibold text-slate-400 uppercase tracking-wide whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(c => {
              const b = c.booking || {}
              const who = b.user?.name || b.user?.username || (b.bookerBusiness?.username ? `${b.bookerBusiness.username} (vendor)` : '—')
              return (
                <tr key={c._id}>
                  <td className="px-2 py-2 whitespace-nowrap">
                    <p className="font-bold text-slate-800">{who}</p>
                    <p className="font-mono text-[10px] text-slate-400" title={b._id}>{b._id ? String(b._id).slice(-8).toUpperCase() : '—'}</p>
                  </td>
                  <td className="px-2 py-2 text-slate-600">{b.service?.name || b.package?.name || '—'}</td>
                  <td className="px-2 py-2 text-slate-600">{fmtDate(b.bookingDate)}{b.startTime ? ` · ${b.startTime}` : ''}</td>
                  <td className="px-2 py-2 whitespace-nowrap"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${BOOKING_STATUS_STYLES[b.status] || 'bg-slate-100 text-slate-500'}`}>{b.status || '—'}</span></td>
                  <td className="px-2 py-2 text-slate-600 whitespace-nowrap">{fmtMoney(c.bookingAmount)}</td>
                  <td className="px-2 py-2 text-slate-600 whitespace-nowrap">{fmtMoney(c.commissionAmount)} <span className="text-slate-400">({c.commissionRate}%)</span></td>
                  <td className="px-2 py-2 font-bold text-slate-800 whitespace-nowrap">{fmtMoney(c.vendorRevenue)}</td>
                  <td className="px-2 py-2 whitespace-nowrap">
                    <button onClick={() => setOpen(c)} className="text-[11px] font-bold text-brand hover:underline">Breakdown</button>
                    <button onClick={() => setViewing(c)} aria-label="View booking details" title="View booking details" className="ml-2 inline-flex align-middle w-7 h-7 items-center justify-center rounded-lg bg-slate-100 text-slate-500 hover:bg-brand/10 hover:text-brand"><IconEye /></button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-slate-400 mt-2">
        Vendor payout of these bookings: {fmtMoney(sum)}
        {Math.abs(sum - (amount || 0)) > 0.01 && <span className="text-warning font-semibold"> · differs from the payout amount {fmtMoney(amount)}</span>}
      </p>
      {open && <PayoutBreakdownModal c={open} onClose={() => setOpen(null)} />}
      {viewing && <BookingDetailModal c={viewing} settlement={settlement} onClose={() => setViewing(null)} />}
    </div>
  )
}

/* ── Detail modal ── */
function PayoutDetailModal({ item, onClose }) {
  const g = item.gst || {}
  const bank = item.bank || {}
  const rows = [
    ['Vendor', item.vendor?.name],
    ['Vendor ID', item.vendor?.id],
    ['Amount', fmtMoney(item.amount)],
    ['Bundled Bookings', item.bookingCount],
    ['Payout Method', item.payoutMethod],
    ['Bank', bank.bankName || '—'],
    ['Account Holder', bank.holderName || '—'],
    ['Account', bank.accountMasked || 'Not on file'],
    ['IFSC', bank.ifsc || '—'],
    ['Settlement Date', fmtDate(item.settlementDate)],
    ['Payout Reference', item.payoutId || '—'],
    ...(item.failureReason ? [['Failure Reason', item.failureReason]] : []),
    ['Created', fmtDateTime(item.createdAt)],
  ]
  return (
    <div className="fixed inset-0 bg-black/40 z-[60] flex items-center justify-center p-4" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h3 className="font-black text-slate-800 text-base">{item.vendor?.name}</h3>
            <p className="text-xs text-slate-400">Payout {fmtMoney(item.amount)} · {item.bookingCount} booking{item.bookingCount === 1 ? '' : 's'}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${STATUS_STYLES[item.status] || 'bg-slate-100 text-slate-500'}`}>{item.status}</span>
            <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200"><IconClose /></button>
          </div>
        </div>

        <div className="overflow-y-auto flex-1 p-6 space-y-5">
          <div className="grid grid-cols-2 gap-3">
            {rows.map(([k, v]) => (
              <div key={k} className="bg-slate-50 rounded-xl p-3">
                <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wide mb-1">{k}</p>
                <p className="text-sm font-bold text-slate-800 break-all">{String(v ?? '—')}</p>
              </div>
            ))}
          </div>

          {item.proofImage && (
            <div>
              <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wide mb-1.5">Payment Screenshot</p>
              <a href={item.proofImage} target="_blank" rel="noreferrer" title="Open full size">
                <img src={item.proofImage} alt="Payment screenshot" className="max-h-56 rounded-xl border border-slate-200" />
              </a>
            </div>
          )}

          <div>
            <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wide mb-1.5">Bookings paid in this payout ({item.bookingCount})</p>
            <SettlementBookings settlementId={item._id} amount={item.amount} settlement={item} />
          </div>

          <div className="bg-slate-50 rounded-xl p-4">
            <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wide mb-3">GST Breakdown · derived @ {g.rate ?? 18}% on platform commission</p>
            <div className="space-y-1.5 text-sm">
              {[
                ['Gross Booking Value', g.grossBookingValue],
                ['Platform Commission', g.platformCommission],
                [`GST @ ${g.rate ?? 18}%`, g.gstOnCommission],
                ['Commission (excl. GST)', g.commissionExclGst],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between">
                  <span className="text-slate-500">{k}</span>
                  <span className="font-semibold text-slate-800">{fmtMoney(v)}</span>
                </div>
              ))}
              <div className="flex items-center justify-between pt-2 mt-1 border-t border-slate-200">
                <span className="font-black text-slate-800">Net Payout to Vendor</span>
                <span className="font-black text-slate-800">{fmtMoney(item.amount)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50/50">
          <button onClick={onClose} className="bg-slate-100 text-slate-600 rounded-xl px-4 py-2 text-sm font-bold hover:bg-slate-200">Close</button>
          <button onClick={() => openReceipt(item)} className="bg-brand text-white rounded-xl px-4 py-2 text-sm font-bold hover:bg-brand/90 flex items-center gap-1.5">
            <IconReceipt /> Download Receipt (PDF)
          </button>
        </div>
      </div>
    </div>
  )
}

/* ── All settled payouts for one vendor — opened by clicking a row in the
   "Group by Vendor" summary table. Reuses the same settlements list
   endpoint, narrowed to this vendor via businessId. ── */
function VendorPayoutsModal({ vendor, params, onClose, onViewPayout }) {
  const [items, setItems] = useState([])
  const [pagination, setPagination] = useState({ total: 0, page: 1, hasNextPage: false })
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the fetch's own setState calls are the fetch-on-mount/page-change trigger, not a derived-render value
    setLoading(true)
    setError('')
    getFinancePayouts({ ...params, businessId: vendor.id, page, limit: 20 })
      .then(data => {
        setItems(data.items || [])
        setPagination(data.pagination || { total: 0, page: 1, hasNextPage: false })
      })
      .catch(err => setError(err instanceof ApiError ? err.message : "Could not load this vendor's payouts."))
      .finally(() => setLoading(false))
  }, [vendor.id, params, page])

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 shrink-0">
          <div>
            <h3 className="font-black text-slate-800 text-base">{vendor.name}</h3>
            <p className="text-xs text-slate-400">{vendor.category || '—'} · All payouts</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200"><IconClose /></button>
        </div>
        <div className="overflow-y-auto flex-1 p-6">
          {loading ? (
            <p className="text-sm text-slate-400 py-8 text-center">Loading payouts...</p>
          ) : error ? (
            <p className="text-sm text-danger py-4">{error}</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">No payouts for this vendor match the current filters.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left">
                    {['Amount', 'Bookings', 'Payout Method', 'Settlement Date', 'Status', ''].map(h => (
                      <th key={h} className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide pb-2 whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map(v => (
                    <tr key={v._id}>
                      <td className="py-2.5 pr-3 font-bold text-slate-800 whitespace-nowrap">{fmtMoney(v.amount)}</td>
                      <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap" title={(v.bookingRefs || []).join(', ')}>{v.bookingCount}</td>
                      <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap">
                        {v.payoutMethod}
                        {v.bank?.accountMasked && <span className="text-slate-400"> · {v.bank.accountMasked}</span>}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap">{fmtDate(v.settlementDate)}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap"><span className={`px-2.5 py-1 rounded-full text-xs font-bold ${STATUS_STYLES[v.status] || 'bg-slate-100 text-slate-500'}`}>{v.status}</span></td>
                      <td className="py-2.5">
                        <button onClick={() => onViewPayout(v)} className="text-xs font-bold text-brand hover:underline">View</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="flex items-center justify-between px-6 py-3 border-t border-slate-100 text-xs text-slate-400 shrink-0">
          <span>Showing {shownRange(pagination, 20, items.length)} of {pagination.total} payouts</span>
          <div className="flex items-center gap-2">
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} className="px-3 py-1.5 rounded-lg border border-slate-200 font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50">Prev</button>
            <span className="font-semibold text-slate-500">Page {pagination.page} of {totalPagesOf(pagination, 20)}</span>
            <button onClick={() => setPage(p => p + 1)} disabled={!pagination.hasNextPage} className="px-3 py-1.5 rounded-lg border border-slate-200 font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50">Next</button>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ── Per-vendor summary table — "Group by Vendor" view: how many bookings
   each vendor has been paid for and how much, across all their settlements,
   under the same filters as the flat list above. ── */
function VendorPayoutsTable({ params, invalidRange, onViewVendor }) {
  const [items, setItems] = useState([])
  const [pagination, setPagination] = useState({ total: 0, page: 1, hasNextPage: false })
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // eslint-disable-next-line react-hooks/set-state-in-effect -- filters changing underneath this view should reset it back to page 1, not keep an out-of-range page
  useEffect(() => { setPage(1) }, [params])

  useEffect(() => {
    if (invalidRange) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the fetch's own setState calls are the fetch-on-filter/page-change trigger, not a derived-render value
    setLoading(true)
    setError('')
    getFinancePayoutsByVendor({ ...params, page })
      .then(data => {
        setItems(data.items || [])
        setPagination(data.pagination || { total: 0, page: 1, hasNextPage: false })
      })
      .catch(err => setError(err instanceof ApiError ? err.message : 'Could not load vendor payout summary.'))
      .finally(() => setLoading(false))
  }, [params, page, invalidRange])

  return (
    <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50/70 border-b border-slate-100">
            <tr>
              {['Vendor', 'Category', 'Bookings Paid', 'Settlements', 'Total Amount Paid', 'Last Payout'].map(h => (
                <th key={h} className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-wide whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {error ? (
              <tr><td colSpan={6} className="px-4 py-12 text-center text-danger text-sm font-semibold">{error}</td></tr>
            ) : loading ? (
              <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-400 text-sm">Loading…</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-400 text-sm">No vendors match your filters</td></tr>
            ) : items.map(v => (
              <tr key={v.vendor.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => onViewVendor(v.vendor)}>
                <td className="px-4 py-3 font-bold text-xs text-slate-800 whitespace-nowrap">{v.vendor.name}</td>
                <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{v.vendor.category || '—'}</td>
                <td className="px-4 py-3 text-xs font-bold text-slate-800 whitespace-nowrap">{v.bookingCount}</td>
                <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{v.settlementCount}</td>
                <td className="px-4 py-3 text-sm font-black text-success whitespace-nowrap">{fmtMoney(v.totalAmount)}</td>
                <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{fmtDate(v.lastPayoutAt)}</td>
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
  )
}

export default function PayoutsPage() {
  const [items, setItems] = useState([])
  const [pagination, setPagination] = useState({ total: 0, page: 1, hasNextPage: false })
  const [gstRate, setGstRate] = useState(18)
  const [filterOptions, setFilterOptions] = useState({ cities: [], categories: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [viewItem, setViewItem] = useState(null)
  const [groupByVendor, setGroupByVendor] = useState(false)
  const [viewingVendor, setViewingVendor] = useState(null)
  const [checkingId, setCheckingId] = useState(null)
  const [checkError, setCheckError] = useState('')
  const [closedBalanceKey, setClosedBalanceKey] = useState('') // which waiting payouts the popup was already closed for

  const [page, setPage] = useState(1)
  const [filters, setFilters] = useState({ status: '', city: '', category: '', from: '', to: '' })
  const setF = (k, v) => { setFilters(f => ({ ...f, [k]: v })); setPage(1) }
  const invalidRange = Boolean(filters.from && filters.to && filters.from > filters.to)

  const params = useMemo(() => {
    const p = {}
    Object.entries(filters).forEach(([k, v]) => { if (v) p[k] = v })
    return p
  }, [filters])

  const load = useCallback(() => {
    if (invalidRange || groupByVendor) return
    setLoading(true)
    setError('')
    getFinancePayouts({ ...params, page, limit: 20 })
      .then(data => {
        setItems(data.items || [])
        setPagination(data.pagination || { total: 0, page: 1, hasNextPage: false })
        if (typeof data.gstRate === 'number') setGstRate(data.gstRate)
        if (data.filterOptions) setFilterOptions(data.filterOptions)
      })
      .catch(err => setError(err instanceof ApiError ? err.message : 'Could not load payout records.'))
      .finally(() => setLoading(false))
  }, [params, page, invalidRange, groupByVendor])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- load()'s own setState calls are the fetch-on-filter-change trigger, not a derived-render value
  useEffect(() => { load() }, [load])

  // Asks Cashfree where an automatic payout stands now, then reloads the list.
  const handleCheckStatus = async (id) => {
    setCheckingId(id)
    setCheckError('')
    try {
      await refreshSettlementPayout(id)
      setClosedBalanceKey('') // still short of money after checking: say so again
      load()
    } catch (err) {
      setCheckError(err instanceof ApiError ? err.message : 'Could not check the payout status.')
    } finally {
      setCheckingId(null)
    }
  }

  const waitingForBalance = items.filter(isWaitingForBalance)
  const balanceKey = waitingForBalance.map(v => v._id).join(',')

  const anyFilter = filters.status || filters.city || filters.category || filters.from || filters.to

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-800">Vendor Settlement Tracking</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {groupByVendor
              ? 'Per vendor — bookings paid for and total amount settled so far'
              : 'Vendor payout lifecycle — bank transfers, status, GST breakdown, and receipts'}
          </p>
        </div>
        <div className="flex items-center bg-white border border-slate-200 rounded-xl p-1 shrink-0">
          <button
            onClick={() => setGroupByVendor(false)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${!groupByVendor ? 'bg-brand text-white' : 'text-slate-500 hover:bg-slate-50'}`}
          >
            All Payouts
          </button>
          <button
            onClick={() => setGroupByVendor(true)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${groupByVendor ? 'bg-brand text-white' : 'text-slate-500 hover:bg-slate-50'}`}
          >
            Group by Vendor
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 p-4 flex flex-wrap items-center gap-3">
        <select className={selectCls} value={filters.status} onChange={e => setF('status', e.target.value)}>
          <option value="">Any status</option>
          {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <SearchableSelect
          value={filters.category}
          onChange={v => setF('category', v)}
          options={filterOptions.categories.map(c => ({ value: c.id, label: c.name }))}
          placeholder="All categories"
        />
        <SearchableSelect
          value={filters.city}
          onChange={v => setF('city', v)}
          options={filterOptions.cities.map(c => ({ value: c, label: c }))}
          placeholder="All cities"
        />
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400">Created</span>
          <input type="date" max={filters.to || undefined} className={selectCls} value={filters.from} onChange={e => setF('from', e.target.value)} />
          <span className="text-xs text-slate-400">to</span>
          <input type="date" min={filters.from || undefined} className={selectCls} value={filters.to} onChange={e => setF('to', e.target.value)} />
        </div>
        {anyFilter && (
          <button onClick={() => { setFilters({ status: '', city: '', category: '', from: '', to: '' }); setPage(1) }} className="text-xs font-semibold text-slate-400 hover:text-slate-600">Clear</button>
        )}
      </div>

      <p className="text-xs text-slate-400 -mt-2">
        Read-only history of settlements already recorded — to pay a vendor, use Pending Vendor Settlements. GST is derived at {gstRate}% on the platform commission for reconciliation — it isn't stored per settlement.
      </p>

      {invalidRange && <div className="bg-danger/8 text-danger rounded-xl px-4 py-3 text-sm font-semibold">"From" date is after "To" date.</div>}
      {error && <div className="bg-danger/8 text-danger rounded-xl px-4 py-3 text-sm font-semibold">{error}</div>}
      {checkError && <div className="bg-danger/8 text-danger rounded-xl px-4 py-3 text-sm font-semibold">{checkError}</div>}

      {groupByVendor ? (
        <VendorPayoutsTable params={params} invalidRange={invalidRange} onViewVendor={setViewingVendor} />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50/70 border-b border-slate-100">
                <tr>
                  {['Vendor', 'Amount', 'Bookings', 'Payout Method', 'Settlement Date', 'Status', 'GST', 'Receipt'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-[11px] font-semibold text-slate-400 uppercase tracking-wide whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-400 text-sm">Loading…</td></tr>
                ) : items.length === 0 ? (
                  <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-400 text-sm">No payout records match your filters</td></tr>
                ) : items.map(v => (
                  <tr key={v._id} className="hover:bg-slate-50 cursor-pointer" onClick={() => setViewItem(v)}>
                    <td className="px-4 py-3">
                      <p className="font-bold text-xs text-slate-800 leading-tight">{v.vendor?.name}</p>
                      <p className="text-[10px] text-slate-300 font-mono">{v.vendor?.id}</p>
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-800 whitespace-nowrap">{fmtMoney(v.amount)}</td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap" title={(v.bookingRefs || []).join(', ')}>{v.bookingCount}</td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {v.payoutMethod}
                      {v.bank?.accountMasked && <span className="text-slate-400"> · {v.bank.accountMasked}</span>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{fmtDate(v.settlementDate)}</td>
                    <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${STATUS_STYLES[v.status] || 'bg-slate-100 text-slate-500'}`}>{v.status}</span>
                      {v.mode === 'AUTO' && <span className="ml-1.5 text-[10px] font-bold text-brand bg-brand/10 rounded-md px-1.5 py-0.5">Auto</span>}
                      {isWaitingForBalance(v) && <p className="text-[10px] font-bold text-danger mt-1">Low Cashfree balance</p>}
                      {v.status === 'FAILED' && v.failureReason && <p className="text-[10px] text-danger mt-1 max-w-[180px]">{v.failureReason}</p>}
                      {v.mode === 'AUTO' && (v.status === 'QUEUED' || v.status === 'PROCESSING') && (
                        <button onClick={() => handleCheckStatus(v._id)} disabled={checkingId === v._id} className="block text-[11px] font-bold text-brand hover:underline mt-1 disabled:opacity-50">
                          {checkingId === v._id ? 'Checking...' : 'Check status'}
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{fmtMoney(v.gst?.gstOnCommission)}</td>
                    <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                      <button onClick={() => openReceipt(v)} className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline">
                        <IconReceipt /> PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-xs text-slate-400">
            <span>Showing {shownRange(pagination, 20, items.length)} of {pagination.total} payouts</span>
            <div className="flex items-center gap-2">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} className="px-3 py-1.5 rounded-lg border border-slate-200 font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50">Prev</button>
              <span className="font-semibold text-slate-500">Page {pagination.page} of {totalPagesOf(pagination, 20)}</span>
              <button onClick={() => setPage(p => p + 1)} disabled={!pagination.hasNextPage} className="px-3 py-1.5 rounded-lg border border-slate-200 font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50">Next</button>
            </div>
          </div>
        </div>
      )}

      {balanceKey && balanceKey !== closedBalanceKey && !loading && (
        <LowBalanceModal items={waitingForBalance} onClose={() => setClosedBalanceKey(balanceKey)} />
      )}
      {viewItem && <PayoutDetailModal item={viewItem} onClose={() => setViewItem(null)} />}
      {viewingVendor && (
        <VendorPayoutsModal
          vendor={viewingVendor}
          params={params}
          onClose={() => setViewingVendor(null)}
          onViewPayout={setViewItem}
        />
      )}
    </div>
  )
}
