import { useSearchParams } from 'react-router-dom'
import { usePermissions } from '../../context/PermissionsContext'
import CommissionsPage from './CommissionsPage'
import RechargeManagementPage from './RechargeManagementPage'
import AdManagerFeePage from './AdManagerFeePage'
import SubscriptionPlansPage from './SubscriptionPlansPage'

// One place for everything the platform earns through percentages and fees: the four former pages (Commission
// Management, Recharge Management, AdManager Access Fee, Inquiry-Unlock Plans) as tabs. Each tab says what it shows.
// A tab appears only when the staff member can open its page (Commission needs `financeCommission`, the others
// `financeRecharge`), exactly the rule the separate pages had.
const TABS = [
  {
    id: 'commission',
    pageId: 'financeCommission',
    label: 'Commission & Markup',
    page: CommissionsPage,
    summary: 'The percentages Jashanz earns on every service booking, and what each booking earned.',
    points: [
      ['Top tiles', 'Platform Revenue (commission + markup earned), Platform Pending (earned, not yet settled), Vendor Payable (owed to vendors) and the count of Pending / Settled / On Hold bookings.'],
      ['Commission Rates', 'The global commission % taken from the vendor on each booking, plus a per-vendor override (for example 15% for one vendor). A new rate applies to bookings that complete after the change.'],
      ['Platform Markup', 'The % added on top of the vendor’s own price before the customer sees it. This is pure Jashanz revenue; the vendor is always paid their real price. It can be set globally and per category (0% means no markup).'],
      ['Bookings table', 'One row per completed booking: vendor, customer, booking amount, commission rate, markup, platform revenue, settlement owed to the vendor, status (Pending / Settled / On Hold), scheduled settlement date and the commission invoice. Filter by status, city, category and date.'],
    ],
  },
  {
    id: 'registration',
    pageId: 'financeRecharge',
    label: 'Registration Fee',
    page: RechargeManagementPage,
    summary: 'The one-time fee a business pays to register on Jashanz.',
    points: [
      ['Business Registration Fee', 'The global fee every new business pays when it registers. Edit changes it for businesses that start paying from now on.'],
      ['Per-Category Override', 'A different registration fee for a specific category (for example Salon or Event Shows). A category without an override pays the global fee; Clear removes an override. Each override shows as a chip below.'],
      ['Who sees what', 'The price live at the moment a business starts its registration payment is the one it is charged. Payments already made are listed on the Vendor Registration Fee page.'],
    ],
  },
  {
    id: 'admanager',
    pageId: 'financeRecharge',
    label: 'AdManager Access Fee',
    page: AdManagerFeePage,
    summary: 'The fee a business pays to unlock AdManager (boosted ads and wider reach), and every payment made for it.',
    points: [
      ['AdManager Access Fee', 'The price of AdManager access. Edit changes it for future purchases.'],
      ['AdManager Access Payments', 'Every payment received for it: business, amount paid, payment order ID and date. The eye icon opens the details (including when the access expires). Delete only hides a row from this list; the record stays in the database.'],
    ],
  },
  {
    id: 'plans',
    pageId: 'financeRecharge',
    label: 'Inquiry-Unlock Plans',
    page: SubscriptionPlansPage,
    summary: 'The paid plans a business can buy to unlock customer inquiries beyond the free limit, and every subscription payment.',
    points: [
      ['Plans', 'Each plan with its price and duration (in days); an inactive plan is marked. Edit a price to change it for future purchases.'],
      ['Subscription Payments', 'Every plan purchase: business, plan, amount paid, order ID and date. A plan given free through a coupon shows as “Free (coupon …)”. The eye icon opens the details, including when the subscription ends.'],
    ],
  },
]

export default function FeesAndCommissionPage() {
  const { can } = usePermissions()
  const [params, setParams] = useSearchParams()
  const tabs = TABS.filter((t) => can(t.pageId, 'READ'))

  if (!tabs.length) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <p className="text-lg font-black text-slate-800">Access Restricted</p>
        <p className="text-sm text-slate-500 mt-1 max-w-sm">You don't have permission to view this page. Ask a Super Admin to grant access.</p>
      </div>
    )
  }

  const active = tabs.find((t) => t.id === params.get('tab')) || tabs[0]
  const Page = active.page

  return (
    <div className="space-y-5 pb-6">
      <div>
        <h1 className="text-xl font-black text-slate-800">Fees &amp; Commission</h1>
        <p className="text-sm text-slate-500 mt-0.5">Everything Jashanz earns through commission, markup, registration, AdManager and inquiry plans, in one place.</p>
      </div>

      <div role="tablist" aria-label="Fees and commission" className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={t.id === active.id}
            onClick={() => setParams({ tab: t.id }, { replace: true })}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-colors cursor-pointer ${t.id === active.id ? 'bg-brand text-white shadow-sm' : 'bg-white border border-slate-200 text-slate-600 hover:border-brand/50 hover:text-brand'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="bg-info/5 border border-info/20 rounded-2xl px-5 py-4">
        <p className="text-sm font-black text-slate-800">What this tab shows</p>
        <p className="text-sm text-slate-600 mt-0.5">{active.summary}</p>
        <ul className="mt-2.5 space-y-1.5">
          {active.points.map(([title, text]) => (
            <li key={title} className="text-[13px] text-slate-600 leading-relaxed">
              <span className="font-bold text-slate-700">{title}: </span>{text}
            </li>
          ))}
        </ul>
      </div>

      <Page key={active.id} />
    </div>
  )
}
