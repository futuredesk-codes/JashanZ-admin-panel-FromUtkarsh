import { api } from './client'

// fileSize (bytes, videos only): the server refuses a video over the limit before the upload and locks the size into the
// link; the server can be set to refuse a video link without it.
export const getPresignedUrl = (fileName, fileType, folder = 'general', fileSize) =>
  api.post('/upload/presigned-url', { fileName, fileType, folder, ...(fileSize && String(fileType).startsWith('video/') ? { fileSize } : {}) })
