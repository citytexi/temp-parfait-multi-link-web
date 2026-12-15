import { formatNumber, type Delta } from '../../lib/format'
import type { DateRange } from '../../lib/period'
import type { RunReportRequest, RunReportResponse } from '../types'
import { APP_ONLY, compared, splitByDateRange, toRows, type Compared } from './common'
import { buildScreensRequest, parseScreens, type ScreensModel } from './screens'

export type TrendPoint = {
  date: string
  activeUsers: number
  /** Android or iOS, each person counted once. */
  appUsers: number
  android: number
  ios: number
  web: number
}

export type OverviewModel = {
  users: Compared
  newUsers: Compared
  avgEngagementSec: Compared
  trend: TrendPoint[]
  screens: ScreensModel
}

export function buildOverviewRequests(r: {
  current: DateRange
  previous: DateRange
}): RunReportRequest[] {
  return [
    {
      dateRanges: [r.current, r.previous],
      metrics: [{ name: 'activeUsers' }, { name: 'newUsers' }, { name: 'userEngagementDuration' }],
      // The stat cards count app use only.
      dimensionFilter: APP_ONLY,
    },
    // Left unfiltered, like the platform split after it: the chart's 전체 and Web lines include web.
    {
      dateRanges: [r.current],
      dimensions: [{ name: 'date' }],
      metrics: [{ name: 'activeUsers' }],
      orderBys: [{ dimension: { dimensionName: 'date' }, desc: false }],
      // Days with no activity come back as zero rows instead of gaps in the chart.
      keepEmptyRows: true,
    },
    {
      dateRanges: [r.current],
      dimensions: [{ name: 'date' }, { name: 'platform' }],
      metrics: [{ name: 'activeUsers' }],
      orderBys: [{ dimension: { dimensionName: 'date' }, desc: false }],
      keepEmptyRows: true,
    },
    buildScreensRequest(r),
    {
      dateRanges: [r.current],
      dimensions: [{ name: 'date' }],
      metrics: [{ name: 'activeUsers' }],
      dimensionFilter: APP_ONLY,
      orderBys: [{ dimension: { dimensionName: 'date' }, desc: false }],
      keepEmptyRows: true,
    },
  ]
}

type PlatformCounts = { android: number; ios: number; web: number }
const NO_PLATFORMS: PlatformCounts = { android: 0, ios: 0, web: 0 }

/**
 * Total trend with app users, Android, iOS and web merged in by date. The total and app users count
 * each person once, so they can be less than the sum of the platforms when someone used more than one.
 */
function mergeTrend(total: RunReportResponse, byPlatform: RunReportResponse, app: RunReportResponse): TrendPoint[] {
  const platforms = new Map<string, PlatformCounts>()
  for (const row of toRows(byPlatform)) {
    const key = row.dims.platform?.toLowerCase()
    if (key !== 'android' && key !== 'ios' && key !== 'web') continue
    const entry = platforms.get(row.dims.date) ?? { ...NO_PLATFORMS }
    entry[key] += row.mets.activeUsers ?? 0
    platforms.set(row.dims.date, entry)
  }
  const appUsers = new Map(toRows(app).map((row) => [row.dims.date, row.mets.activeUsers ?? 0]))
  const totalRows = toRows(total)
  const base =
    totalRows.length > 0
      ? totalRows.map((row) => ({ date: row.dims.date, activeUsers: row.mets.activeUsers ?? 0 }))
      : [...platforms.keys()].sort().map((date) => ({ date, activeUsers: 0 }))
  return base.map((point) => ({
    ...point,
    appUsers: appUsers.get(point.date) ?? 0,
    ...(platforms.get(point.date) ?? NO_PLATFORMS),
  }))
}

const avg = (total: number, users: number): number => (users === 0 ? 0 : total / users)

export function parseOverview(reports: RunReportResponse[]): OverviewModel {
  const { current, previous } = splitByDateRange(reports[0] ?? {})
  const cur = current[0]?.mets ?? {}
  const prev = previous[0]?.mets ?? {}
  const trend = mergeTrend(reports[1] ?? {}, reports[2] ?? {}, reports[4] ?? {})
  return {
    users: compared(cur.activeUsers ?? 0, prev.activeUsers ?? 0),
    newUsers: compared(cur.newUsers ?? 0, prev.newUsers ?? 0),
    avgEngagementSec: compared(
      avg(cur.userEngagementDuration ?? 0, cur.activeUsers ?? 0),
      avg(prev.userEngagementDuration ?? 0, prev.activeUsers ?? 0),
    ),
    trend,
    screens: parseScreens(reports[3] ?? {}),
  }
}

function comparison(delta: Delta, before: string): string | null {
  if (delta.tone === 'none') return null
  if (delta.tone === 'flat' || delta.ratio === null) return `${before}과 같아요.`
  const percent = Math.round(Math.abs(delta.ratio) * 100)
  return `${before}보다 ${percent}% ${delta.tone === 'up' ? '늘었어요' : '줄었어요'}.`
}

export function buildSummary(label: string, days: number | null, users: Compared): string {
  const head = days === null ? '선택한 기간 동안' : `${label} 동안`
  const before = days === null ? '그 전 같은 기간' : `그 전 ${days}일`
  const first = `${head} ${formatNumber(users.current)}명이 파르페를 썼어요.`
  const second = comparison(users.delta, before)
  return second === null ? first : `${first} ${second}`
}
