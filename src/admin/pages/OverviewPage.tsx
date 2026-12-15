import { CartesianGrid, Legend, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts'
import { Card } from '../components/Card'
import { CardState } from '../components/CardState'
import { ChartFrame, chartTheme } from '../components/ChartFrame'
import { StatSlot } from '../components/StatCard'
import { TopScreens } from '../components/TopScreens'
import { buildSummary, type OverviewModel } from '../ga/reports/overview'
import { useGa } from '../hooks/useGa'
import { cardQuery, useOverview, useRealtimeTotal } from '../hooks/useReports'
import { formatDuration, formatNumber, formatShortDate } from '../lib/format'

const INFO_USERS = '앱을 한 번 이상 연 사람 수예요. 같은 사람이 여러 번 열어도 1명으로 세요.'
const INFO_NEW = '이 기간에 앱을 처음 연 사람 수예요.'
const INFO_AVG = '앱이 화면에 떠 있던 시간을 사람 수로 나눈 값이에요.'
const TREND_TITLE = '날짜별 앱을 쓴 사람'

// Told apart by line style and the legend as well as hue, never color alone.
const SERIES = [
  { key: 'android', name: 'Android', color: 'var(--adm-series-3)', dash: '6 4' },
  { key: 'ios', name: 'iOS', color: 'var(--adm-series-2)', dash: '2 4' },
  { key: 'web', name: 'Web', color: 'var(--adm-series-4)', dash: '10 3 2 3' },
  { key: 'appUsers', name: '앱 사용자', color: 'var(--adm-series-5)', dash: undefined },
  { key: 'activeUsers', name: '전체', color: 'var(--adm-accent)', dash: undefined },
] as const

function trendLabel(trend: OverviewModel['trend']): string {
  if (trend.length === 0) return `${TREND_TITLE} 선 차트`
  const values = trend.map((t) => t.activeUsers)
  const first = formatShortDate(trend[0].date)
  const last = formatShortDate(trend[trend.length - 1].date)
  const peak = (series: number[]) => formatNumber(Math.max(...series))
  return `${TREND_TITLE} 선 차트. Android, iOS, Web, 앱 사용자, 전체 선이 있어요. ${first}부터 ${last}까지 전체는 가장 많은 날 ${peak(values)}명, 가장 적은 날 ${formatNumber(Math.min(...values))}명이에요. 가장 많은 날은 앱 사용자 ${peak(trend.map((t) => t.appUsers))}명, Android ${peak(trend.map((t) => t.android))}명, iOS ${peak(trend.map((t) => t.ios))}명, Web ${peak(trend.map((t) => t.web))}명이에요.`
}

export function OverviewPage() {
  const { ranges, period, periodLabel } = useGa()
  const overview = useOverview()
  const realtime = useRealtimeTotal()
  const data = overview.data

  const isPreset = period.kind === 'preset'
  // With days = null (custom period) buildSummary ignores the label and says '선택한 기간'.
  const summary =
    data && ranges
      ? buildSummary(isPreset ? `지난 ${ranges.days}일` : periodLabel, isPreset ? ranges.days : null, data.users)
      : null

  return (
    <>
      {summary && <p className="adm-page__lead">{summary}</p>}
      <div className="adm-grid adm-grid--stats">
        <StatSlot
          query={overview}
          title="앱을 쓴 사람"
          subtitle="활성 사용자"
          info={INFO_USERS}
          value={(d) => formatNumber(d.users.current)}
          delta={(d) => d.users.delta}
        />
        <StatSlot
          query={overview}
          title="처음 온 사람"
          subtitle="신규 사용자"
          info={INFO_NEW}
          value={(d) => formatNumber(d.newUsers.current)}
          delta={(d) => d.newUsers.delta}
        />
        <StatSlot
          query={overview}
          title="한 사람당 평균 이용 시간"
          subtitle="평균 참여 시간"
          info={INFO_AVG}
          value={(d) => formatDuration(d.avgEngagementSec.current)}
          delta={(d) => d.avgEngagementSec.delta}
        />
        <StatSlot query={realtime} title="지금 접속 중" subtitle="최근 30분" value={formatNumber} />
      </div>
      <div className="adm-grid">
        <Card title={TREND_TITLE} subtitle="활성 사용자" info={INFO_USERS}>
          <CardState
            query={cardQuery(overview)}
            isEmpty={data !== undefined && data.trend.length === 0 && data.users.current === 0}
          >
            {data && (
              <ChartFrame label={trendLabel(data.trend)}>
                <LineChart accessibilityLayer={false} data={data.trend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} {...chartTheme.grid} />
                  <XAxis dataKey="date" tickFormatter={formatShortDate} tick={chartTheme.tick} tickLine={false} />
                  <YAxis tickFormatter={formatNumber} tick={chartTheme.tick} tickLine={false} axisLine={false} width={48} allowDecimals={false} />
                  <Tooltip
                    {...chartTheme.tooltip}
                    labelFormatter={(d) => formatShortDate(String(d))}
                    formatter={(v) => `${formatNumber(Number(v))}명`}
                  />
                  <Legend {...chartTheme.legend} />
                  {SERIES.map((s) => (
                    <Line
                      key={s.key}
                      type="monotone"
                      dataKey={s.key}
                      name={s.name}
                      stroke={s.color}
                      strokeDasharray={s.dash}
                      strokeWidth={2}
                      // One day is a single point with no line to draw, so show it as a dot.
                      dot={data.trend.length === 1}
                      isAnimationActive={false}
                    />
                  ))}
                </LineChart>
              </ChartFrame>
            )}
          </CardState>
        </Card>
        <TopScreens query={cardQuery(overview)} screens={data?.screens} range={ranges?.current} />
      </div>
    </>
  )
}
