import { api } from "./client";

/* ── Auth ── */
export const financeLogin = (username, password) =>
  api.post("/finance/auth/login", { username, password });

/* ── View (read-only, works for FINANCE_ADMIN/FINANCE_STAFF/SUPER_ADMIN) ── */
export const getFinanceDashboard = () => api.get("/finance/dashboard");
/** Rich, filterable finance-portal dashboard. params: { from, to, city, category, granularity } */
export const getFinanceDashboardOverview = (params) =>
  api.get("/finance/dashboard-overview", params);
export const getFinanceRevenue = (params) =>
  api.get("/finance/revenue", params);
export const getVendorPayments = (params) =>
  api.get("/finance/vendor-payments", params);
export const getBookingPayments = (params) =>
  api.get("/finance/booking-payments", params);
export const getBookingPaymentsByVendor = (params) =>
  api.get("/finance/booking-payments/by-vendor", params);
export const getBookingPaymentDetails = (id) =>
  api.get(`/finance/booking-payments/${id}`);

export const deleteBookingPayment = (id) =>
  api.delete(`/finance/booking-payments/${id}`);
export const getPromotionPayments = (params) =>
  api.get("/finance/promotion-payments", params);
export const getPromotionPaymentDetails = (id) =>
  api.get(`/finance/promotion-payments/${id}`);
export const refundPromotionPayment = (id) =>
  api.post(`/finance/promotion-payments/${id}/refund`);
export const getCreatorLedgerList = (params) =>
  api.get("/finance/creator-ledger", params);
export const getCreatorLedger = (creatorId) =>
  api.get(`/finance/creator-ledger/${creatorId}`);
export const getCreatorLedgerPromotions = (creatorId, params) =>
  api.get(`/finance/creator-ledger/${creatorId}/promotions`, params);
export const getCreatorPayouts = (params) =>
  api.get("/finance/creator-payouts", params);
export const getCreatorPendingCommissions = (creatorId, params) =>
  api.get(`/finance/creator-payouts/${creatorId}/pending`, params);
// without a creatorId: the payouts of every creator
export const getCreatorPayoutHistory = (creatorId, params) =>
  api.get(`/finance/creator-payouts/${creatorId ? `${creatorId}/` : ""}history`, params);
export const markCreatorPaid = (creatorId, payload) =>
  api.post(`/finance/creator-payouts/${creatorId}/mark-paid`, payload);
export const verifyCreatorBank = (creatorId) =>
  api.post(`/finance/creator-payouts/${creatorId}/verify-bank`, {});
export const payCreatorViaCashfree = (creatorId, payload) =>
  api.post(`/finance/creator-payouts/${creatorId}/pay-cashfree`, payload);
export const refreshCreatorPayout = (payoutId) =>
  api.post(`/finance/creator-payouts/payouts/${payoutId}/refresh`, {});
export const getFinancePayouts = (params) =>
  api.get("/finance/settlements", params);
export const getFinancePayoutsByVendor = (params) =>
  api.get("/finance/settlements/by-vendor", params);
// The bookings one payout (settlement) was for.
export const getSettlementBookings = (settlementId) =>
  api.get(`/finance/settlements/${settlementId}/bookings`);
export const getFinanceCommissions = (params) =>
  api.get("/finance/commissions", params);
export const getFinanceCommissionRates = () =>
  api.get("/finance/commission-rates");
export const setFinanceGlobalCommissionRate = (rate) =>
  api.post("/finance/commission-rate/global", { rate });
export const setFinanceVendorCommissionRate = (businessId, rate) =>
  api.post(`/finance/commission-rate/vendor/${businessId}`, { rate });
export const getFinanceRegistrationFeeRates = () =>
  api.get("/finance/registration-fee-rates");
export const setFinanceCategoryRegistrationFee = (categoryId, fee) =>
  api.post(`/finance/registration-fee/category/${categoryId}`, { fee });
export const getFinanceMarkupRates = () =>
  api.get("/finance/markup-rates");
export const setFinanceGlobalMarkupRate = (rate) =>
  api.post("/finance/markup-rate/global", { rate });
export const setFinanceCategoryMarkupRate = (categoryId, rate) =>
  api.post(`/finance/markup-rate/category/${categoryId}`, { rate });
export const getRefundablePayments = (params) =>
  api.get("/finance/refunds/payments", params);
export const getRefunds = (params) => api.get("/finance/refunds", params);
export const initiateRefund = (payload) =>
  api.post("/finance/refunds", payload);
export const getCancellationRefunds = (params) =>
  api.get("/finance/cancellation-refunds", params);
export const initiateCancellationRefund = (payload) =>
  api.post("/finance/cancellation-refunds", payload);
export const getCancellationRefundHistory = (params) =>
  api.get("/finance/cancellation-refunds/history", params);
// Manual fallback for an INITIATED refund whose Cashfree webhook was missed
// or delayed — asks Cashfree directly and reconciles local status with it.
export const checkRefundStatus = (refundId) =>
  api.post(`/finance/refunds/${refundId}/check-status`);
export const getWalletTransactions = (params) =>
  api.get("/finance/transactions", params);
export const getLeadRecharges = (params) =>
  api.get("/finance/lead-recharges", params);
export const exportFinanceReport = (params) =>
  api.get("/finance/reports/export", params);

export const getPricing = () => api.get("/finance/pricing");
export const updateFee = (key, value) =>
  api.post("/finance/pricing/fee", { key, value });
export const updateSubscriptionPlanPrice = (planId, price) =>
  api.post(`/finance/pricing/subscription-plan/${planId}`, { price });

export const deleteTransaction = (id) =>
  api.delete(`/finance/transactions/${id}`);

/* ── Commissions (view via /admin, edit/delete = SUPER_ADMIN only) ── */
export const getCommissions = (params) => api.get("/admin/commissions", params);
export const updateCommission = (id, status) =>
  api.post(`/admin/commission/${id}/update`, { status });
export const deleteCommission = (id) =>
  api.post(`/admin/commission/${id}/delete`);

export const getSettlements = (params) => api.get("/admin/settlements", params);
export const createSettlement = (businessId) =>
  api.post("/admin/settlement/create", { businessId });
export const markSettlementTransferred = (id, razorpayPayoutId) =>
  api.post(
    `/admin/settlement/${id}/mark-transferred`,
    razorpayPayoutId ? { razorpayPayoutId } : {},
  );
export const deleteSettlement = (id) =>
  api.post(`/admin/settlement/${id}/delete`);

/* ── Vendor Settlements page (Finance portal) — one row per vendor with pending commissions ── */
export const getVendorSettlementSummary = (params) =>
  api.get("/finance/vendor-settlements", params);
export const getVendorPendingCommissions = (businessId, params) =>
  api.get(`/finance/vendor-settlements/${businessId}/pending`, params);
export const getVendorSettlementHistory = (businessId, params) =>
  api.get(`/finance/vendor-settlements/${businessId}/history`, params);
export const markVendorPaymentDone = (businessId, payload) =>
  api.post(`/finance/vendor-settlements/${businessId}/mark-paid`, payload);
// Automatic payout through Cashfree Payouts: { enabled, mode: 'TEST' | 'LIVE' }, send, and ask where a payout stands.
export const getPayoutConfig = () => api.get("/finance/payout-config");
export const payVendorViaCashfree = (businessId, payload) =>
  api.post(`/finance/vendor-settlements/${businessId}/pay-cashfree`, payload);
export const refreshSettlementPayout = (settlementId) =>
  api.post(`/finance/settlements/${settlementId}/refresh`, {});

// Vendor Ledger — read-only per-vendor money view (earned / paid / pending / on hold).
export const getVendorLedgerList = (params) =>
  api.get("/finance/vendor-ledger", params);
export const getVendorLedger = (businessId) =>
  api.get(`/finance/vendor-ledger/${businessId}`);
export const getVendorLedgerBookings = (businessId, params) =>
  api.get(`/finance/vendor-ledger/${businessId}/bookings`, params);
export const getVendorLedgerSettlements = (businessId, params) =>
  api.get(`/finance/vendor-ledger/${businessId}/settlements`, params);
export const getVendorLedgerEventSales = (businessId, params) =>
  api.get(`/finance/vendor-ledger/${businessId}/event-sales`, params);

export const setRegistrationPayment = (businessId, isPaid) =>
  api.post(`/admin/business/${businessId}/registration-payment`, { isPaid });

export const creditCoinsToVendor = (businessId, coins, reason) =>
  api.post("/admin/vendor/credit-coins", { businessId, coins, reason });
