import { api } from './client'

/* ── Content Moderation (Booms & Posts) ── */
export const getAllBooms = (params) => api.get('/admin/content/booms', params)
export const getAllPosts = (params) => api.get('/admin/content/posts', params)

export const suspendBoom = (id) => api.post(`/admin/content/boom/${id}/suspend`)
export const suspendPost = (id) => api.post(`/admin/content/post/${id}/suspend`)

export const reactivateBoom = (id) => api.post(`/admin/content/boom/${id}/reactivate`)
export const reactivatePost = (id) => api.post(`/admin/content/post/${id}/reactivate`)

/* ── Reported Users ("Report User" submissions) ── */
export const getReportedUsers = (params) => api.get('/admin/reported-users', params)
export const updateReportedUserStatus = (id, status) => api.post(`/admin/reported-users/${id}/status`, { status })

/* ── Reports waiting for review (Booms & Posts) ── */
export const getReportCounts = () => api.get('/admin/content/report-counts')
export const dismissBoomReports = (id) => api.post(`/admin/content/boom/${id}/dismiss-reports`)
export const dismissPostReports = (id) => api.post(`/admin/content/post/${id}/dismiss-reports`)

export const removeBoom = (id) => api.post(`/admin/content/boom/${id}/remove`)
export const removePost = (id) => api.post(`/admin/content/post/${id}/remove`)
