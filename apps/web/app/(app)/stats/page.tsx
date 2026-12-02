'use client'

import { useMemo, useState } from 'react'

import {
  Button,
  Card,
  EmptyState,
  ErrorNote,
  PageHeader,
  Progress,
  Segmented,
  Skeleton,
  Stat,
  cn,
} from '@/components/ui'
import {
  ChartIcon,
  ChevronDownIcon,
  ClockIcon,
  FlameIcon,
  HeartIcon,
  MountainIcon,
  RouteIcon,
  RunIcon,
  TargetIcon,
  TaskIcon,
  TimerIcon,
  TrophyIcon,
  ZapIcon,
} from '@/components/icons'
import { useAuth } from '@/lib/auth'
import { useCollection, useDoc, userPath } from '@/lib/db'
import { activityStreak, dateKey, rangeDays, rangeLabel, rangeStart, type StatsRange } from '@/lib/stats'
import { addDays, durationLabel, startOfDay, startOfWeek, toDate } from '@/lib/time'
import type {
  DailyHealth,
  GarminStatus,
  Profile,
  PtSession,
  PtType,
  StudySession,
  Subject,
  Task,
} from '@/lib/types'

const PT_LABEL: Record<PtType, string> = {
  run: 'Running',
  football: 'Football',
  gym: 'Gym',
  other: 'Other',
}

const PT_COLOR: Record<PtType, string> = {
  run: 'indigo',
  football: 'emerald',
  gym: 'amber',
  other: 'violet',
}

function barHeight(value: number, max: number): number {
  return Math.max(value > 0 ? 5 : 2, Math.round((value / Math.max(max, 1)) * 100))
}

function totalMinutes(
  sessions: Array<{ startedAt: unknown; durationMinutes: number }>,
  from?: Date,
): number {
  return sessions.reduce((total, session) => {
    const started = toDate(session.startedAt as never)
    if (!started) return total
    if (from && started < from) return total
    return total + session.durationMinutes
  }, 0)
}

function average(values: Array<number | null | undefined>): number | null {
  const present = values.filter((value): value is number => typeof value === 'number')
  if (present.length === 0) return null
  return present.reduce((total, value) => total + value, 0) / present.length
}

function sleepLabel(minutes: number | null): string {
  if (minutes === null) return '—'
  const hours = Math.floor(minutes / 60)
  return `${hours}h ${Math.round(minutes % 60)}m`
}

function Heatmap({
  days,
  values,
  tone,
  label,
}: {
  days: Date[]
  values: Map<string, number>
  tone: 'accent' | 'success'
  label: string
}) {
  const max = Math.max(1, ...days.map((day) => values.get(dateKey(day)) ?? 0))
  const today = startOfDay(new Date())

  return (
    <div role="img" aria-label={label} className="flex gap-1 overflow-x-auto pb-1">
      {Array.from({ length: Math.ceil(days.length / 7) }, (_, weekIndex) => (
        <div key={weekIndex} className="flex flex-col gap-1">
          {days.slice(weekIndex * 7, weekIndex * 7 + 7).map((day) => {
            const value = values.get(dateKey(day)) ?? 0
            const future = day > today
            const level = value <= 0 ? 0 : Math.max(1, Math.ceil((value / max) * 4))
            return (
              <span
                key={day.toISOString()}
                title={`${day.toLocaleDateString(undefined, {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                })} · ${durationLabel(value)}`}
                className={cn(
                  'size-3 rounded-[3px]',
                  future
                    ? 'bg-canvas'
                    : level === 0
                      ? 'bg-border'
                      : tone === 'accent'
                        ? 'bg-accent'
                        : 'bg-success',
                )}
                style={!future && level > 0 ? { opacity: 0.25 + level * 0.19 } : undefined}
              />
            )
          })}
        </div>
      ))}
    </div>
  )
}

function DayBars({
  days,
  values,
  tone,
}: {
  days: Date[]
  values: Map<string, number>
  tone: 'accent' | 'success'
}) {
  const max = Math.max(60, ...days.map((day) => values.get(dateKey(day)) ?? 0))
  const every = days.length > 14 ? Math.ceil(days.length / 8) : 1

  return (
    <div>
      <div className="flex h-28 items-stretch gap-1">
        {days.map((day) => {
          const value = values.get(dateKey(day)) ?? 0
          return (
            <div key={day.toISOString()} className="flex h-full flex-1 flex-col items-center justify-end">
              <div
                className={cn(
                  'w-full rounded-t-[3px]',
                  value > 0 ? (tone === 'accent' ? 'bg-accent' : 'bg-success') : 'bg-border',
                )}
                style={{ height: `${barHeight(value, max)}%` }}
                title={`${day.toLocaleDateString()} · ${durationLabel(value)}`}
              />
            </div>
          )
        })}
      </div>
      <div className="mt-1 flex gap-1">
        {days.map((day, index) => (
          <span
            key={day.toISOString()}
            className="flex-1 text-center text-[9px] tabular-nums text-ink-muted"
          >
            {index % every === 0 || index === days.length - 1 ? day.getDate() : ''}
          </span>
        ))}
      </div>
    </div>
  )
}

function HeatmapSummary({
  title,
  days,
  values,
  tone,
  streak,
}: {
  title: string
  days: Date[]
  values: Map<string, number>
  tone: 'accent' | 'success'
  streak: { current: number; longest: number; total: number }
}) {
  return (
    <Card className="p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <p className="text-sm font-medium text-ink">{title}</p>
            <span className="text-xs text-ink-muted">last 12 weeks</span>
          </div>
          <Heatmap
            days={days}
            values={values}
            tone={tone}
            label={`${title} minutes per day for the last 12 weeks`}
          />
        </div>
        <div className="sm:w-44 sm:text-right">
          <p className="text-lg font-semibold tabular-nums text-ink">
            {streak.current} day streak
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            best {streak.longest} · {streak.total} active days
          </p>
        </div>
      </div>
    </Card>
  )
}

function WeeklyLoadChart({
  weeks,
}: {
  weeks: Array<{ start: Date; minutes: number; km: number; sessions: number }>
}) {
  const maxMinutes = Math.max(1, ...weeks.map((week) => week.minutes))
  const maxKm = Math.max(1, ...weeks.map((week) => week.km))
  const first = weeks[0]?.start
  const last = weeks[weeks.length - 1]?.start

  return (
    <div>
      <div className="flex h-32 items-end gap-1.5">
        {weeks.map((week) => {
          const minuteHeight = week.minutes > 0 ? Math.max(6, Math.round((week.minutes / maxMinutes) * 100)) : 3
          const kmHeight = week.km > 0 ? Math.max(6, Math.round((week.km / maxKm) * 100)) : 3
          return (
            <div
              key={week.start.toISOString()}
              className="flex h-full flex-1 items-end justify-center gap-0.5"
              title={`${week.minutes} min · ${Math.round(week.km * 10) / 10} km · ${week.sessions} sessions`}
            >
              <div
                aria-hidden
                className="w-1/2 rounded-t-[3px]"
                style={{
                  height: `${minuteHeight}%`,
                  backgroundColor: 'var(--color-accent-solid)',
                  opacity: week.minutes > 0 ? 0.85 : 0.35,
                }}
              />
              <div
                aria-hidden
                className="w-1/2 rounded-t-[3px]"
                style={{
                  height: `${kmHeight}%`,
                  backgroundColor: 'var(--tag-emerald)',
                  opacity: week.km > 0 ? 0.75 : 0.35,
                }}
              />
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex items-center justify-between text-[10px] tabular-nums text-ink-muted">
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span aria-hidden className="size-1.5 rounded-pill bg-accent-solid" /> minutes
          </span>
          <span className="flex items-center gap-1">
            <span aria-hidden className="size-1.5 rounded-pill" style={{ backgroundColor: 'var(--tag-emerald)' }} /> km
          </span>
        </span>
        <span>
          {first ? first.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : ''} –{' '}
          {last ? last.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : ''}
        </span>
      </div>
    </div>
  )
}

function paceText(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${Math.round(seconds % 60)
    .toString()
    .padStart(2, '0')}`
}

function PaceTrendChart({
  points,
}: {
  points: Array<{ date: Date; secondsPerKm: number }>
}) {
  if (points.length < 2) {
    return (
      <p className="py-8 text-center text-sm text-ink-muted">
        Log at least two runs with distance to see a pace trend.
      </p>
    )
  }

  const width = 320
  const height = 120
  const pad = 10
  const paces = points.map((point) => point.secondsPerKm)
  const min = Math.min(...paces)
  const max = Math.max(...paces)
  const span = Math.max(1, max - min)
  const x = (index: number) => pad + (index * (width - 2 * pad)) / (points.length - 1)
  const y = (value: number) => pad + ((value - min) / span) * (height - 2 * pad)
  const path = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(point.secondsPerKm).toFixed(1)}`)
    .join(' ')

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Pace trend">
        <path
          d={path}
          fill="none"
          stroke="var(--color-accent-solid)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {points.map((point, index) => (
          <circle
            key={`${point.date.toISOString()}-${index}`}
            cx={x(index)}
            cy={y(point.secondsPerKm)}
            r="2.6"
            fill="var(--color-accent-solid)"
          />
        ))}
      </svg>
      <div className="flex justify-between text-[10px] tabular-nums text-ink-muted">
        <span>fastest {paceText(min)} /km</span>
        <span>slowest {paceText(max)} /km</span>
      </div>
    </div>
  )
}

export default function StatsPage() {
  const { user } = useAuth()
  const [range, setRange] = useState<StatsRange>('week')
  const [section, setSection] = useState<'academics' | 'training'>('academics')
  const [showMore, setShowMore] = useState(false)

  const study = useCollection<StudySession>(user ? userPath(user.uid, 'studySessions') : null)
  const tasks = useCollection<Task>(user ? userPath(user.uid, 'tasks') : null)
  const subjects = useCollection<Subject>(user ? userPath(user.uid, 'subjects') : null)
  const pt = useCollection<PtSession>(user ? userPath(user.uid, 'ptSessions') : null)
  const health = useCollection<DailyHealth>(user ? userPath(user.uid, 'dailyHealth') : null)
  const garmin = useDoc<GarminStatus & { id: string }>(
    user ? userPath(user.uid, 'meta/garmin') : null,
  )
  const taskStats = useDoc<{ totalCompleted?: number; id: string }>(
    user ? userPath(user.uid, 'meta/taskStats') : null,
  )
  const profile = useDoc<Profile & { id: string }>(
    user ? userPath(user.uid, 'meta/profile') : null,
  )

  const meta = profile.item

  const start = useMemo(() => rangeStart(range, meta), [range, meta])
  const days = useMemo(() => rangeDays(range, meta), [range, meta])

  const heatDays = useMemo(() => {
    const first = addDays(startOfWeek(new Date()), -77)
    return Array.from({ length: 84 }, (_, index) => addDays(first, index))
  }, [])

  const studyByDay = useMemo(() => {
    const map = new Map<string, number>()
    for (const session of study.items) {
      const started = toDate(session.startedAt)
      if (!started) continue
      map.set(dateKey(started), (map.get(dateKey(started)) ?? 0) + session.durationMinutes)
    }
    return map
  }, [study.items])

  const ptByDay = useMemo(() => {
    const map = new Map<string, number>()
    for (const session of pt.items) {
      const started = toDate(session.startedAt)
      if (!started) continue
      map.set(dateKey(started), (map.get(dateKey(started)) ?? 0) + session.durationMinutes)
    }
    return map
  }, [pt.items])

  const studyStreak = useMemo(() => {
    const today = startOfDay(new Date())
    const list = Array.from({ length: 84 }, (_, index) => {
      const day = addDays(today, index - 83)
      return { date: day, minutes: studyByDay.get(dateKey(day)) ?? 0 }
    })
    return {
      ...activityStreak(list),
      total: list.filter((day) => day.minutes > 0).length,
    }
  }, [studyByDay])

  const ptStreak = useMemo(() => {
    const today = startOfDay(new Date())
    const list = Array.from({ length: 84 }, (_, index) => {
      const day = addDays(today, index - 83)
      return { date: day, minutes: ptByDay.get(dateKey(day)) ?? 0 }
    })
    return {
      ...activityStreak(list),
      total: list.filter((day) => day.minutes > 0).length,
    }
  }, [ptByDay])

  const studyRange = totalMinutes(study.items, start)
  const studyAll = totalMinutes(study.items)
  const ptRange = totalMinutes(pt.items, start)
  const ptAll = totalMinutes(pt.items)
  const ptRangeCount = pt.items.filter((session) => {
    const started = toDate(session.startedAt)
    return started !== null && started >= start
  }).length
  const kmRange = pt.items.reduce((total, session) => {
    const started = toDate(session.startedAt)
    return started && started >= start ? total + (session.distanceKm ?? 0) : total
  }, 0)

  const ptRangeItems = pt.items.filter((session) => {
    const started = toDate(session.startedAt)
    return started !== null && started >= start
  })
  const longestRunKm = pt.items.reduce((best, session) => Math.max(best, session.distanceKm ?? 0), 0)
  const elevationRange = ptRangeItems.reduce((total, session) => total + (session.elevationGain ?? 0), 0)
  const caloriesRange = ptRangeItems.reduce((total, session) => total + (session.calories ?? 0), 0)
  const runDistanceRange = ptRangeItems
    .filter((session) => session.type === 'run')
    .reduce((total, session) => total + (session.distanceKm ?? 0), 0)
  const runMinutesRange = ptRangeItems
    .filter((session) => session.type === 'run')
    .reduce((total, session) => total + session.durationMinutes, 0)
  const avgPace =
    runDistanceRange > 0
      ? (() => {
          const seconds = (runMinutesRange * 60) / runDistanceRange
          return `${Math.floor(seconds / 60)}:${Math.round(seconds % 60)
            .toString()
            .padStart(2, '0')} /km`
        })()
      : '—'

  const doneTasks = tasks.items.filter((task) => task.status === 'done')
  const doneInRange = doneTasks.filter((task) => {
    const completed = toDate(task.completedAt)
    return completed !== null && completed >= start
  })
  const doneAll = taskStats.item?.totalCompleted ?? doneTasks.length
  const openTasks = tasks.items.filter((task) => task.status !== 'done' && !task.archived).length

  const bySubject = useMemo(() => {
    return subjects.items
      .filter((subject) => !subject.archived)
      .map((subject) => ({
        subject,
        minutes: study.items.reduce((total, session) => {
          const started = toDate(session.startedAt)
          return session.subjectId === subject.id && started && started >= start
            ? total + session.durationMinutes
            : total
        }, 0),
      }))
      .filter((row) => row.minutes > 0)
      .sort((a, b) => b.minutes - a.minutes)
  }, [subjects.items, study.items, start])

  const byType = useMemo(() => {
    const types: PtType[] = ['run', 'football', 'gym', 'other']
    return types
      .map((type) => ({
        type,
        minutes: pt.items.reduce((total, session) => {
          const started = toDate(session.startedAt)
          return session.type === type && started && started >= start
            ? total + session.durationMinutes
            : total
        }, 0),
      }))
      .filter((row) => row.minutes > 0)
      .sort((a, b) => b.minutes - a.minutes)
  }, [pt.items, start])

  const recentHealth = useMemo(
    () =>
      health.items
        .filter((item) => {
          const parsed = new Date(`${item.date}T00:00:00`)
          return !Number.isNaN(parsed.getTime()) && parsed >= addDays(startOfDay(new Date()), -6)
        })
        .sort((a, b) => a.date.localeCompare(b.date)),
    [health.items],
  )

  const avgSleep = average(recentHealth.map((item) => item.sleepMinutes))
  const avgSteps = average(recentHealth.map((item) => item.steps))
  const avgHrv = average(recentHealth.map((item) => item.hrv))
  const latestHealth = recentHealth[recentHealth.length - 1] ?? null

  const subjectMax = Math.max(1, ...bySubject.map((row) => row.minutes))
  const typeMax = Math.max(1, ...byType.map((row) => row.minutes))

  const runSessions = pt.items.filter((session) => session.type === 'run')
  const allRunKm = runSessions.reduce((total, session) => total + (session.distanceKm ?? 0), 0)
  const allRunMinutes = runSessions.reduce((total, session) => total + session.durationMinutes, 0)
  const avgPaceAllSeconds = allRunKm > 0 ? (allRunMinutes * 60) / allRunKm : null
  const avgPaceAll = avgPaceAllSeconds
    ? `${Math.floor(avgPaceAllSeconds / 60)}:${Math.round(avgPaceAllSeconds % 60)
        .toString()
        .padStart(2, '0')} /km`
    : '—'
  const totalElevationAll = pt.items.reduce(
    (total, session) => total + (session.elevationGain ?? 0),
    0,
  )
  const totalCaloriesAll = pt.items.reduce((total, session) => total + (session.calories ?? 0), 0)
  const trainingDayKeys = new Set(
    pt.items
      .map((session) => {
        const started = toDate(session.startedAt)
        return started ? dateKey(started) : null
      })
      .filter((key): key is string => key !== null),
  )
  const avgSessionAll = pt.items.length ? Math.round(ptAll / pt.items.length) : 0
  const longestSessionAll = pt.items.reduce(
    (best, session) => Math.max(best, session.durationMinutes),
    0,
  )
  const avgDistancePerRun = runSessions.length ? allRunKm / runSessions.length : 0
  const avgHrAll = average(pt.items.map((session) => session.avgHr))
  const maxHrAll = pt.items.reduce((best, session) => Math.max(best, session.maxHr ?? 0), 0)
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  const monthMinutes = pt.items.reduce((total, session) => {
    const started = toDate(session.startedAt)
    return started && started >= monthStart ? total + session.durationMinutes : total
  }, 0)
  const thirtyStart = addDays(startOfDay(new Date()), -30)
  const last30 = pt.items.filter((session) => {
    const started = toDate(session.startedAt)
    return started !== null && started >= thirtyStart
  })
  const fastestPaceSeconds = runSessions.reduce((best, session) => {
    const km = session.distanceKm ?? 0
    return km > 0 ? Math.min(best, (session.durationMinutes * 60) / km) : best
  }, Number.POSITIVE_INFINITY)
  const fastestPace = Number.isFinite(fastestPaceSeconds)
    ? `${Math.floor(fastestPaceSeconds / 60)}:${Math.round(fastestPaceSeconds % 60)
        .toString()
        .padStart(2, '0')} /km`
    : '—'
  const longestTrainingStreak = (() => {
    const sorted = Array.from(trainingDayKeys).sort()
    let best = 0
    let run = 0
    let previous: Date | null = null
    for (const key of sorted) {
      const day = new Date(`${key}T00:00:00`)
      run = previous && dateKey(addDays(previous, 1)) === key ? run + 1 : 1
      previous = day
      best = Math.max(best, run)
    }
    return best
  })()
  const trainingFirstStart = pt.items.reduce((earliest, session) => {
    const started = toDate(session.startedAt)
    return started && (!earliest || started < earliest) ? started : earliest
  }, null as Date | null)
  const trainingWeeks = trainingFirstStart
    ? Math.max(1, (Date.now() - trainingFirstStart.getTime()) / (7 * 24 * 60 * 60 * 1000))
    : 1
  const sessionsPerWeek = pt.items.length / trainingWeeks
  const activeDayCount = trainingDayKeys.size
  const restDays = Math.max(
    0,
    trainingFirstStart
      ? Math.round((Date.now() - trainingFirstStart.getTime()) / (24 * 60 * 60 * 1000)) -
          activeDayCount
      : 0,
  )

  const weeklyLoad = useMemo(() => {
    const monday = startOfWeek(new Date())
    const weeks = Array.from({ length: 12 }, (_, index) => ({
      start: addDays(monday, -7 * (11 - index)),
      minutes: 0,
      km: 0,
      sessions: 0,
    }))
    for (const session of pt.items) {
      const started = toDate(session.startedAt)
      if (!started) continue
      const week = weeks.find(
        (entry) => started >= entry.start && started < addDays(entry.start, 7),
      )
      if (!week) continue
      week.minutes += session.durationMinutes
      week.km += session.distanceKm ?? 0
      week.sessions += 1
    }
    return weeks
  }, [pt.items])

  const paceTrend = useMemo(() => {
    return pt.items
      .filter((session) => session.type === 'run' && (session.distanceKm ?? 0) > 0)
      .map((session) => ({ session, started: toDate(session.startedAt) }))
      .filter((row): row is { session: PtSession; started: Date } => row.started !== null)
      .sort((a, b) => a.started.getTime() - b.started.getTime())
      .slice(-12)
      .map((row) => ({
        date: row.started,
        secondsPerKm: (row.session.durationMinutes * 60) / (row.session.distanceKm as number),
      }))
  }, [pt.items])

  const loading = study.loading || tasks.loading || subjects.loading || pt.loading

  if (!user) return null

  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <PageHeader
          title="Stats"
          icon={<ChartIcon size={20} />}
          description="What the term actually looked like — study on one side, training and recovery on the other."
        />

        {study.error ?? pt.error ? (
          <ErrorNote error={study.error ?? pt.error} what="your stats" />
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Segmented<StatsRange>
            label="Stats range"
            value={range}
            onChange={setRange}
            options={[
              { value: 'week', label: 'Week' },
              { value: 'month', label: 'Month' },
              { value: 'term', label: 'Term' },
            ]}
          />
          <span aria-hidden className="hidden h-5 w-px bg-border sm:block" />
          <Segmented<'academics' | 'training'>
            label="Stats section"
            value={section}
            onChange={setSection}
            options={[
              { value: 'academics', label: 'Academics' },
              { value: 'training', label: 'Training' },
            ]}
          />
          <span className="text-xs text-ink-muted sm:ml-auto">
            {rangeLabel(range)}
            {meta?.termName && range === 'term' ? ` · ${meta.termName}` : ''}
          </span>
        </div>
      </div>

      {section === 'academics' ? (
        <section aria-labelledby="academic-stats">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat
              label="Studied"
              value={durationLabel(studyRange)}
              hint={`all time ${durationLabel(studyAll)}`}
              icon={<TimerIcon size={16} />}
            />
            <Stat
              label="Tasks done"
              value={doneInRange.length}
              hint={`${doneAll} all time · ${openTasks} open`}
              icon={<TaskIcon size={16} />}
            />
            <Stat
              label="Study all time"
              value={durationLabel(studyAll)}
              hint={`${study.items.length} sessions`}
              icon={<ClockIcon size={16} />}
            />
            <Stat
              label="Completed all time"
              value={doneAll}
              hint={`${subjects.items.filter((subject) => !subject.archived).length} subjects`}
              icon={<TrophyIcon size={16} />}
            />
          </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <div className="flex items-baseline justify-between">
              <p className="text-sm font-medium text-ink">Study, {rangeLabel(range).toLowerCase()}</p>
              <span className="text-sm tabular-nums text-ink-muted">{durationLabel(studyRange)}</span>
            </div>
            {loading ? (
              <Skeleton className="mt-4 h-28 w-full" />
            ) : (
              <div className="mt-4">
                <DayBars days={days} values={studyByDay} tone="accent" />
              </div>
            )}
          </Card>

          <Card className="p-5">
            <p className="text-sm font-medium text-ink">Study by subject</p>
            {loading ? (
              <Skeleton className="mt-4 h-24 w-full" />
            ) : bySubject.length === 0 ? (
              <p className="mt-4 text-sm text-ink-muted">No study in this range.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {bySubject.slice(0, 5).map(({ subject, minutes }) => (
                  <li key={subject.id}>
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="truncate text-ink">{subject.name}</span>
                      <span className="tabular-nums text-ink-muted">{durationLabel(minutes)}</span>
                    </div>
                    <Progress
                      className="mt-1.5"
                      value={subjectMax > 0 ? minutes / subjectMax : 0}
                      label={`${subject.name} share of study`}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

          <div className="mt-4">
            <HeatmapSummary
              title="Study heatmap"
              days={heatDays}
              values={studyByDay}
              tone="accent"
              streak={studyStreak}
            />
          </div>
        </section>
      ) : (
      <section aria-labelledby="training-stats">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm text-ink-muted">
              {studyRange + ptRange > 0
                ? `Study ${Math.round((studyRange / (studyRange + ptRange)) * 100)}% · training ${Math.round(
                    (ptRange / (studyRange + ptRange)) * 100,
                  )}%`
                : 'No study or training in this range'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat
              label="Trained"
              value={durationLabel(ptRange)}
              hint={`all time ${durationLabel(ptAll)}`}
              icon={<RunIcon size={16} />}
            />
            <Stat
              label="Sessions"
              value={ptRangeCount}
              hint={`${pt.items.length} all time`}
              icon={<TargetIcon size={16} />}
            />
            <Stat
              label="Distance"
              value={
                <>
                  {Math.round(kmRange * 10) / 10}
                  <span className="ml-1 text-base font-medium text-ink-muted">km</span>
                </>
              }
              hint={`average pace ${avgPace}`}
              icon={<RouteIcon size={16} />}
            />
            <Stat
              label="Longest run"
              value={
                <>
                  {Math.round(longestRunKm * 10) / 10}
                  <span className="ml-1 text-base font-medium text-ink-muted">km</span>
                </>
              }
              hint="personal best"
              icon={<TrophyIcon size={16} />}
            />
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat
              label="Elevation"
              value={`${Math.round(elevationRange)} m`}
              icon={<MountainIcon size={16} />}
            />
            <Stat
              label="Calories"
              value={`${Math.round(caloriesRange)} kcal`}
              icon={<ZapIcon size={16} />}
            />
            <Stat
              label="Avg session"
              value={ptRangeCount > 0 ? durationLabel(Math.round(ptRange / ptRangeCount)) : '—'}
              icon={<TimerIcon size={16} />}
            />
            <Stat
              label="Study balance"
              value={
                studyRange + ptRange > 0
                  ? `${Math.round((studyRange / (studyRange + ptRange)) * 100)}%`
                  : '—'
              }
              icon={<ChartIcon size={16} />}
            />
          </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <div className="flex items-baseline justify-between">
              <p className="text-sm font-medium text-ink">Training, {rangeLabel(range).toLowerCase()}</p>
              <span className="text-sm tabular-nums text-ink-muted">{durationLabel(ptRange)}</span>
            </div>
            <div className="mt-4">
              <DayBars days={days} values={ptByDay} tone="success" />
            </div>
          </Card>

          <Card className="p-5">
            <p className="text-sm font-medium text-ink">Training by type</p>
            {byType.length === 0 ? (
              <EmptyState
                title="No training logged"
                description="Log a run or a gym session in the Training tab."
              />
            ) : (
              <ul className="mt-4 space-y-3">
                {byType.map((row) => (
                  <li key={row.type}>
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="flex items-center gap-2 text-ink">
                        <span
                          aria-hidden
                          className="size-2 rounded-pill"
                          style={{ backgroundColor: `var(--tag-${PT_COLOR[row.type]})` }}
                        />
                        {PT_LABEL[row.type]}
                      </span>
                      <span className="tabular-nums text-ink-muted">{durationLabel(row.minutes)}</span>
                    </div>
                    <Progress
                      className="mt-1.5"
                      value={typeMax > 0 ? row.minutes / typeMax : 0}
                      label={`${PT_LABEL[row.type]} share of training`}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

          <div className="mt-4">
            <HeatmapSummary
              title="Training heatmap"
              days={heatDays}
              values={ptByDay}
              tone="success"
              streak={ptStreak}
            />
          </div>

          <div className="mt-5 flex justify-center">
            <Button
              variant="secondary"
              size="sm"
              aria-expanded={showMore}
              onClick={() => setShowMore((value) => !value)}
            >
              {showMore ? 'Show less' : 'Show more stats'}
              <ChevronDownIcon
                className={cn('size-4 transition-transform duration-150', showMore && 'rotate-180')}
              />
            </Button>
          </div>

          {showMore ? (
            <div className="mt-4 space-y-4">
              <div className="grid gap-4 lg:grid-cols-2">
                <Card className="p-5">
                  <div className="flex items-baseline justify-between">
                    <p className="text-sm font-medium text-ink">Weekly load</p>
                    <span className="text-xs text-ink-muted">last 12 weeks</span>
                  </div>
                  <div className="mt-4">
                    <WeeklyLoadChart weeks={weeklyLoad} />
                  </div>
                </Card>
                <Card className="p-5">
                  <div className="flex items-baseline justify-between">
                    <p className="text-sm font-medium text-ink">Pace trend</p>
                    <span className="text-xs text-ink-muted">last 12 runs</span>
                  </div>
                  <div className="mt-4">
                    <PaceTrendChart points={paceTrend} />
                  </div>
                </Card>
              </div>

              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat
                  label="Total sessions"
                  value={pt.items.length}
                  hint={`${runSessions.length} runs`}
                  icon={<RunIcon size={16} />}
                />
                <Stat
                  label="Distance all time"
                  value={`${Math.round(allRunKm * 10) / 10} km`}
                  hint={`${Math.round(avgDistancePerRun * 10) / 10} km per run`}
                  icon={<RouteIcon size={16} />}
                />
                <Stat
                  label="Elevation all time"
                  value={`${Math.round(totalElevationAll)} m`}
                  icon={<MountainIcon size={16} />}
                />
                <Stat
                  label="Calories all time"
                  value={`${Math.round(totalCaloriesAll)} kcal`}
                  icon={<ZapIcon size={16} />}
                />
                <Stat
                  label="Avg session"
                  value={`${avgSessionAll} min`}
                  hint={`longest ${longestSessionAll} min`}
                  icon={<TimerIcon size={16} />}
                />
                <Stat
                  label="Active days"
                  value={activeDayCount}
                  hint={`${longestTrainingStreak} day best streak`}
                  icon={<FlameIcon size={16} />}
                />
                <Stat
                  label="Avg pace all time"
                  value={avgPaceAll}
                  hint={`fastest ${fastestPace}`}
                  icon={<TargetIcon size={16} />}
                />
                <Stat
                  label="Sessions per week"
                  value={Math.round(sessionsPerWeek * 10) / 10}
                  hint={`${Math.round((ptAll / trainingWeeks / 60) * 10) / 10} h average`}
                  icon={<ChartIcon size={16} />}
                />
                <Stat
                  label="This month"
                  value={durationLabel(monthMinutes)}
                  hint="month to date"
                  icon={<ClockIcon size={16} />}
                />
                <Stat
                  label="Last 30 days"
                  value={durationLabel(last30.reduce((total, session) => total + session.durationMinutes, 0))}
                  hint={`${last30.length} sessions`}
                  icon={<ClockIcon size={16} />}
                />
                <Stat
                  label="Average HR"
                  value={avgHrAll ? `${Math.round(avgHrAll)} bpm` : '—'}
                  hint={maxHrAll > 0 ? `max ${Math.round(maxHrAll)} bpm` : 'no HR data'}
                  icon={<HeartIcon size={16} />}
                />
                <Stat
                  label="Rest days"
                  value={restDays}
                  hint="since your first session"
                  icon={<TimerIcon size={16} />}
                />
                <Stat
                  label="Runs"
                  value={runSessions.length}
                  hint={`${Math.round((allRunMinutes / 60) * 10) / 10} h on feet`}
                  icon={<RunIcon size={16} />}
                />
                <Stat
                  label="Football"
                  value={pt.items.filter((session) => session.type === 'football').length}
                  hint="sessions"
                  icon={<TargetIcon size={16} />}
                />
                <Stat
                  label="Gym"
                  value={pt.items.filter((session) => session.type === 'gym').length}
                  hint="sessions"
                  icon={<ZapIcon size={16} />}
                />
                <Stat
                  label="Disciplines"
                  value={new Set(pt.items.map((session) => session.type)).size}
                  hint="types logged"
                  icon={<ChartIcon size={16} />}
                />
              </div>
            </div>
          ) : null}

        <div className="mt-8" aria-labelledby="wellbeing">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 id="wellbeing" className="text-base font-medium text-ink">
              Recovery
            </h2>
            <span className="text-xs text-ink-muted">Garmin · last 7 days</span>
          </div>
          {health.loading ? (
            <Skeleton className="h-20 w-full" />
          ) : health.items.length === 0 ? (
            <Card className="p-4">
              <p className="text-sm text-ink-muted">
                {garmin.item?.healthError
                  ? `Garmin health sync is failing: ${garmin.item.healthError}`
                  : 'Connect Garmin in the Android app to see sleep, steps and HRV here.'}
              </p>
              {garmin.item?.healthLastSyncAt ? (
                <p className="mt-1 text-xs text-ink-muted">
                  Last health sync{' '}
                  {garmin.item.healthLastSyncAt.toDate().toLocaleString(undefined, {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              ) : null}
            </Card>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <Card className="p-3">
                <p className="text-[11px] uppercase tracking-wide text-ink-muted">Sleep</p>
                <p className="mt-1.5 text-lg font-semibold tabular-nums text-ink">
                  {latestHealth?.sleepMinutes != null ? sleepLabel(latestHealth.sleepMinutes) : '—'}
                </p>
                <p className="mt-1 text-[11px] text-ink-muted">
                  7d avg {sleepLabel(avgSleep)}
                  {latestHealth?.sleepScore ? ` · score ${latestHealth.sleepScore}` : ''}
                </p>
              </Card>
              <Card className="p-3">
                <p className="text-[11px] uppercase tracking-wide text-ink-muted">Steps</p>
                <p className="mt-1.5 text-lg font-semibold tabular-nums text-ink">
                  {latestHealth?.steps == null ? '—' : latestHealth.steps.toLocaleString()}
                </p>
                <p className="mt-1 text-[11px] text-ink-muted">
                  {avgSteps === null ? 'no data' : `7d avg ${Math.round(avgSteps).toLocaleString()}`}
                </p>
              </Card>
              <Card className="p-3">
                <p className="text-[11px] uppercase tracking-wide text-ink-muted">HRV</p>
                <p className="mt-1.5 text-lg font-semibold tabular-nums text-ink">
                  {latestHealth?.hrv == null ? '—' : Math.round(latestHealth.hrv)}
                  <span className="ml-1 text-xs font-medium text-ink-muted">ms</span>
                </p>
                <p className="mt-1 text-[11px] text-ink-muted">
                  {avgHrv === null ? 'no data' : `7d avg ${Math.round(avgHrv)} ms`}
                </p>
              </Card>
            </div>
          )}
        </div>
      </section>
      )}
    </div>
  )
}
