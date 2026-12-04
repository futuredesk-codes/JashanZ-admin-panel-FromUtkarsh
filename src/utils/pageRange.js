// Numbers for a list footer: "Showing 41–50 of 101 … Page 5 of 11".
// `pagination` is what the API sends ({ page, limit, total }); `perPage` is the page size asked for, used until
// the first answer arrives.

/** The positions, in the whole list, of the rows on screen. `count` = rows on screen, when the page knows it. */
export function shownRange(pagination, perPage, count) {
  const size = pagination?.limit || perPage
  const total = pagination?.total || 0
  const first = ((pagination?.page || 1) - 1) * size + 1
  const rows = count ?? Math.max(0, Math.min(size, total - first + 1))
  return rows > 0 ? `${first}–${first + rows - 1}` : '0'
}

export function totalPagesOf(pagination, perPage) {
  return Math.max(1, Math.ceil((pagination?.total || 0) / (pagination?.limit || perPage)))
}
