import { api } from './client'

export const login = (username, password) =>
  api.post('/support/auth/login', { username, password })

// Forgot password (any staff account): a 6-digit code goes to the email saved on the account
export const requestPasswordReset = (username) =>
  api.post('/support/auth/forgot-password', { username })

export const resetPassword = (username, code, newPassword) =>
  api.post('/support/auth/reset-password', { username, code, newPassword })
