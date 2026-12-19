import { Routes, Route, Navigate } from "react-router-dom";

import { AdminAuthProvider, useAdminAuth } from "./context/AdminAuthContext";
import {
  FinanceAuthProvider,
  useFinanceAuth,
} from "./context/FinanceAuthContext";
import {
  SupportAuthProvider,
  useSupportAuth,
} from "./context/SupportAuthContext";
import {
  AdManagerAuthProvider,
  useAdManagerAuth,
} from "./context/AdManagerAuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import ProtectedRoute from "./components/ProtectedRoute";
import PagePermissionGuard from "./components/PagePermissionGuard";
import SubdomainGuard from "./components/SubdomainGuard";

import AdminLoginPage from "./pages/admin/LoginPage";
import AdminDashboard from "./pages/admin/DashboardPage";
import AdminLayout from "./components/layout/AdminLayout";

import SupportLoginPage from "./pages/support/LoginPage";
import SupportLayout from "./components/layout/SupportLayout";
import SupportDashboardPage from "./pages/support/DashboardPage";
import SupportTicketsPage from "./pages/support/TicketsPage";
import SupportBroadcastPage from "./pages/support/BroadcastPage";
import SupportVendorApprovalsPage from "./pages/support/VendorApprovalsPage";
import SupportAdReviewPage from "./pages/support/AdReviewPage";

import FinanceLoginPage from "./pages/finance/LoginPage";
import FinanceDashboardPage from "./pages/finance/DashboardPage";
import RevenuePage from "./pages/finance/RevenuePage";
import VendorPaymentsPage from "./pages/finance/VendorPaymentsPage";
import BookingPaymentsPage from "./pages/finance/BookingPaymentsPage";
import PromotionPaymentsPage from "./pages/finance/PromotionPaymentsPage";
import CreatorPayoutsPage from "./pages/finance/CreatorPayoutsPage";
import CreatorLedgerPage from "./pages/finance/CreatorLedgerPage";
import CreatorLedgerDetailPage from "./pages/finance/CreatorLedgerDetailPage";
import PayoutsPage from "./pages/finance/PayoutsPage";
import VendorSettlementsPage from "./pages/finance/VendorSettlementsPage";
import VendorLedgerPage from "./pages/finance/VendorLedgerPage";
import VendorLedgerDetailPage from "./pages/finance/VendorLedgerDetailPage";
import FinanceRefundsPage from "./pages/finance/RefundsPage";
import CancellationRefundsPage from "./pages/finance/CancellationRefundsPage";
import FinanceReportsPage from "./pages/finance/ReportsPage";
import FeesAndCommissionPage from "./pages/finance/FeesAndCommissionPage";
import FinanceLayout from "./components/layout/FinanceLayout";

import AdManagerLoginPage from "./pages/admanager/LoginPage";
import AdManagerLayout from "./components/layout/AdManagerLayout";
import AdManagerDashboardPage from "./pages/admanager/DashboardPage";
import AdManagerProfilePage from "./pages/admanager/ProfilePage";
import AdManagerCreateAdPage from "./pages/admanager/CreateAdPage";
import AdManagerWalletPage from "./pages/admanager/WalletPage";
import AdManagerAdHistoryPage from "./pages/admanager/AdHistoryPage";
import AdManagerSupportPage from "./pages/admanager/SupportPage";
import AdManagerPreviewPage from "./pages/admanager/PreviewPage";

import PlaceholderPage from "./pages/PlaceholderPage";
import StaffProfilePage from "./pages/StaffProfilePage";

import BusinessesPage from "./pages/admin/BusinessesPage";
import CreatorsPage from "./pages/admin/CreatorsPage";
import CustomersPage from "./pages/admin/CustomersPage";
import CategoriesPage from "./pages/admin/CategoriesPage";
import CouponsPage from "./pages/admin/CouponsPage";
import CirclesPage from "./pages/admin/CirclesPage";
import ContentModerationPage from "./pages/admin/ContentModerationPage"
import ReportedUsersPage from "./pages/admin/ReportedUsersPage";
import FeedHealthPage from "./pages/admin/FeedHealthPage";
import FinancePage from "./pages/admin/FinancePage";
import SupportUsersPage from "./pages/admin/SupportUsersPage";
import FinanceUsersPage from "./pages/admin/FinanceUsersPage";
import AdManagerUsersPage from "./pages/admin/AdManagerUsersPage";
import ReportsPage from "./pages/admin/ReportsPage";
import AuditLogsPage from "./pages/admin/AuditLogsPage";
import SecurityPage from "./pages/admin/SecurityPage";
import AdminSettingsPage from "./pages/admin/AdminSettingsPage";
import PolicyEditorPage from "./pages/admin/PolicyEditorPage";

const FINANCE_ROLES = ["FINANCE_ADMIN", "FINANCE_STAFF", "SUPER_ADMIN"];
const SUPPORT_ROLES = ["SUPPORT_LEAD", "SUPPORT_AGENT", "SUPER_ADMIN", "ADMIN"];
const ADMANAGER_ROLES = ["ADMANAGER"];


function RootRedirect() {
  const hostname = window.location.hostname;

  if (hostname === "support.jashanz.com") {
    return <Navigate to="/support/login" replace />;
  }

  if (hostname === "finance.jashanz.com") {
    return <Navigate to="/finance/login" replace />;
  }

  if (hostname === "admanager.jashanz.com") {
    return <Navigate to="/admanager/login" replace />;
  }

  return <Navigate to="/admin/login" replace />;
}

function AppRoutes() {
  const { auth: adminAuth } = useAdminAuth();
  const { auth: financeAuth } = useFinanceAuth();
  const { auth: supportAuth } = useSupportAuth();
  const { auth: admanagerAuth } = useAdManagerAuth();

  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />

      {/* ── Admin Portal ── */}
      <Route path="/admin/login" element={<SubdomainGuard portal="admin"><AdminLoginPage /></SubdomainGuard>} />

      <Route
        path="/admin"
        element={
          <SubdomainGuard portal="admin">
            <ProtectedRoute
              auth={adminAuth}
              roles={["SUPER_ADMIN", "ADMIN"]}
              redirectTo="/admin/login"
            >
              <AdminLayout />
            </ProtectedRoute>
          </SubdomainGuard>
        }
      >
        <Route index element={<Navigate to="dashboard" replace />} />

        <Route
          path="dashboard"
          element={
            <PagePermissionGuard pageId="dashboard">
              <AdminDashboard />
            </PagePermissionGuard>
          }
        />

        <Route
          path="businesses"
          element={
            <PagePermissionGuard pageId="businesses">
              <BusinessesPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="creators"
          element={
            <PagePermissionGuard pageId="creators">
              <CreatorsPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="customers"
          element={
            <PagePermissionGuard pageId="customers">
              <CustomersPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="categories"
          element={
            <PagePermissionGuard pageId="categories">
              <CategoriesPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="coupons"
          element={
            <PagePermissionGuard pageId="coupons">
              <CouponsPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="circles"
          element={
            <PagePermissionGuard pageId="circles">
              <CirclesPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="content-moderation"
          element={
            <PagePermissionGuard pageId="contentModeration">
              <ContentModerationPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="feed-health"
          element={
            <PagePermissionGuard pageId="contentModeration">
              <FeedHealthPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="reported-users"
          element={
            <PagePermissionGuard pageId="contentModeration">
              <ReportedUsersPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="finance"
          element={
            <PagePermissionGuard pageId="adminFinance">
              <FinancePage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="support-users"
          element={
            <PagePermissionGuard pageId="staff">
              <SupportUsersPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="finance-users"
          element={
            <PagePermissionGuard pageId="staff">
              <FinanceUsersPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="admanager-users"
          element={
            <PagePermissionGuard pageId="adManagerAccess">
              <AdManagerUsersPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="reports"
          element={
            <PagePermissionGuard pageId="reports">
              <ReportsPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="audit"
          element={
            <PagePermissionGuard pageId="auditLogs">
              <AuditLogsPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="security"
          element={
            <PagePermissionGuard pageId="security">
              <SecurityPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="settings"
          element={
            <PagePermissionGuard pageId="settings">
              <AdminSettingsPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="policies"
          element={
            <PagePermissionGuard pageId="policies">
              <PolicyEditorPage />
            </PagePermissionGuard>
          }
        />

        <Route path="profile" element={<StaffProfilePage />} />
      </Route>

      {/* ── Support Portal ── */}
      <Route path="/support/login" element={<SubdomainGuard portal="support"><SupportLoginPage /></SubdomainGuard>} />

      <Route
        path="/support"
        element={
          <SubdomainGuard portal="support">
            <ProtectedRoute
              auth={supportAuth}
              roles={SUPPORT_ROLES}
              redirectTo="/support/login"
            >
              <SupportLayout />
            </ProtectedRoute>
          </SubdomainGuard>
        }
      >
        <Route index element={<Navigate to="dashboard" replace />} />

        <Route
          path="dashboard"
          element={
            <PagePermissionGuard pageId="supportDashboard">
              <SupportDashboardPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="approvals"
          element={
            <PagePermissionGuard pageId="supportApprovals">
              <SupportVendorApprovalsPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="ads"
          element={
            <PagePermissionGuard pageId="supportAds">
              <SupportAdReviewPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="tickets"
          element={
            <PagePermissionGuard pageId="tickets">
              <SupportTicketsPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="admanager-requests"
          element={
            <PagePermissionGuard pageId="tickets">
              <SupportTicketsPage
                lockedSource="ADMANAGER"
                title="AdManager Requests"
                subtitle="Support requests raised from the AdManager portal"
              />
            </PagePermissionGuard>
          }
        />

        <Route
          path="circles"
          element={
            <PagePermissionGuard pageId="supportCircles">
              <PlaceholderPage title="Event Circles" />
            </PagePermissionGuard>
          }
        />

        <Route
          path="broadcast"
          element={
            <PagePermissionGuard pageId="supportBroadcast">
              <SupportBroadcastPage />
            </PagePermissionGuard>
          }
        />

        <Route path="profile" element={<StaffProfilePage />} />
      </Route>

      {/* ── Finance Portal ── */}
      <Route path="/finance/login" element={<SubdomainGuard portal="finance"><FinanceLoginPage /></SubdomainGuard>} />

      <Route
        path="/finance"
        element={
          <SubdomainGuard portal="finance">
            <ProtectedRoute
              auth={financeAuth}
              roles={FINANCE_ROLES}
              redirectTo="/finance/login"
            >
              <FinanceLayout />
            </ProtectedRoute>
          </SubdomainGuard>
        }
      >
        <Route index element={<Navigate to="dashboard" replace />} />

        <Route
          path="dashboard"
          element={
            <PagePermissionGuard pageId="financeDashboard">
              <FinanceDashboardPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="revenue"
          element={
            <PagePermissionGuard pageId="financeRevenue">
              <RevenuePage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="bookings"
          element={
            <PagePermissionGuard pageId="financeBookings">
              <VendorPaymentsPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="booking-payments"
          element={
            <PagePermissionGuard pageId="financeBookingPayments">
              <BookingPaymentsPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="promotion-payments"
          element={
            <PagePermissionGuard pageId="financePromotionPayments">
              <PromotionPaymentsPage />
            </PagePermissionGuard>
          }
        />

        {/* Commission, Recharge, AdManager fee and Inquiry-Unlock plans live on one page, as tabs; the page checks access per tab. */}
        <Route path="fees" element={<FeesAndCommissionPage />} />
        <Route path="commission" element={<Navigate to="/finance/fees?tab=commission" replace />} />
        <Route path="recharge" element={<Navigate to="/finance/fees?tab=registration" replace />} />
        <Route path="admanager-fee" element={<Navigate to="/finance/fees?tab=admanager" replace />} />
        <Route path="subscription-plans" element={<Navigate to="/finance/fees?tab=plans" replace />} />

        <Route
          path="settlements"
          element={
            <PagePermissionGuard pageId="financeSettlements">
              <PayoutsPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="creator-payouts"
          element={
            <PagePermissionGuard pageId="financeVendorSettlements">
              <CreatorPayoutsPage />
            </PagePermissionGuard>
          }
        />
        <Route
          path="creator-payouts/ledger"
          element={
            <PagePermissionGuard pageId="financeVendorSettlements">
              <CreatorLedgerPage />
            </PagePermissionGuard>
          }
        />
        <Route
          path="creator-payouts/ledger/:creatorId"
          element={
            <PagePermissionGuard pageId="financeVendorSettlements">
              <CreatorLedgerDetailPage />
            </PagePermissionGuard>
          }
        />
        <Route
          path="vendor-settlements"
          element={
            <PagePermissionGuard pageId="financeVendorSettlements">
              <VendorSettlementsPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="vendor-ledger"
          element={
            <PagePermissionGuard pageId="financeVendorSettlements">
              <VendorLedgerPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="vendor-ledger/:businessId"
          element={
            <PagePermissionGuard pageId="financeVendorSettlements">
              <VendorLedgerDetailPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="refunds"
          element={
            <PagePermissionGuard pageId="financeRefunds">
              <FinanceRefundsPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="cancellation-refunds"
          element={
            <PagePermissionGuard pageId="financeBookingCancellations">
              <CancellationRefundsPage />
            </PagePermissionGuard>
          }
        />

        <Route
          path="reports"
          element={
            <PagePermissionGuard pageId="financeReports">
              <FinanceReportsPage />
            </PagePermissionGuard>
          }
        />

        <Route path="profile" element={<StaffProfilePage />} />
      </Route>

      {/* ── AdManager Portal ── */}
      <Route path="/admanager/login" element={<SubdomainGuard portal="admanager"><AdManagerLoginPage /></SubdomainGuard>} />

      <Route
        path="/admanager"
        element={
          <SubdomainGuard portal="admanager">
            <ProtectedRoute
              auth={admanagerAuth}
              roles={ADMANAGER_ROLES}
              redirectTo="/admanager/login"
            >
              <AdManagerLayout />
            </ProtectedRoute>
          </SubdomainGuard>
        }
      >
        <Route index element={<Navigate to="dashboard" replace />} />

        <Route path="dashboard" element={<AdManagerDashboardPage />} />
        <Route path="create-ad" element={<AdManagerCreateAdPage />} />
        <Route path="ad-history" element={<AdManagerAdHistoryPage />} />
        <Route path="wallet" element={<AdManagerWalletPage />} />
        <Route path="preview" element={<AdManagerPreviewPage />} />
        <Route path="support" element={<AdManagerSupportPage />} />
        <Route path="profile" element={<AdManagerProfilePage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AdminAuthProvider>
        <FinanceAuthProvider>
          <SupportAuthProvider>
            <AdManagerAuthProvider>
              <AppRoutes />
            </AdManagerAuthProvider>
          </SupportAuthProvider>
        </FinanceAuthProvider>
      </AdminAuthProvider>
    </ThemeProvider>
  );
}
