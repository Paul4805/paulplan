'use client'

import { Timestamp } from 'firebase/firestore'
import { useEffect, useMemo, useRef, useState } from 'react'

import { SessionDetail } from '@/components/session-detail'
import { ActionMenu } from '@/components/action-menu'
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorNote,
  Field,
  Input,
  PageHeader,
  Select,
  Skeleton,
  Stat,
  Textarea,
  cn,
} from '@/components/ui'
import {
  ClockIcon,
  FlameIcon,
  HeartIcon,
  LayersIcon,
  MountainIcon,
  RouteIcon,
  RunIcon,
  TargetIcon,
  TimerIcon,
  TrophyIcon,
  ZapIcon,
} from '@/components/icons'
import { useAuth } from '@/lib/auth'
import { createDoc, removeDoc, useCollection, userPath } from '@/lib/db'
import { parseGarminJson } from '@/lib/garmin'
import type { ImportedSession } from '@/lib/importers'
import { parseStravaCsv } from '@/lib/strava'
import { dateKey } from '@/lib/stats'
import { addDays, pad2, startOfDay, startOfWeek, toDate } from '@/lib/time'
import { useToast } from '@/lib/toast'
import { PT_TYPES, type PtSession, type PtType } from '@/lib/types'

const TYPE_LABEL: Record<PtType, string> = {
  run: 'Run',
  football: 'Football',
  gym: 'Gym',
  other: 'Other',
}

const TYPE_COLOR: Record<PtType, string> = {
  run: 'indigo',
  football: 'emerald',
  gym: 'amber',
  other: 'violet',
}

function paceLabel(minutes: number, km: number): string {
  if (km <= 0) return '—'
  const seconds = (minutes * 60) / km
  return `${Math.floor(seconds / 60)}:${Math.round(seconds % 60)
    .toString()
    .padStart(2, '0')} /km`
}

function dateInput(date: Date): string {  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function timeInput(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

function durationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = Math.round(minutes % 60)
  return hours > 0 ? `${hours}h ${pad2(rest)}m` : `${rest}m`
}

function chunk<T>(items: T[], size: number): T[][] {
  const groups: T[][] = []
  for (let index = 0; index < items.length; index += size) groups.push(items.slice(index, index + size))
  return groups
}

export default function TrainingPage() {
  const { user } = useAuth()
  const toast = useToast()
  const sessions = useCollection<PtSession>(user ? userPath(user.uid, 'ptSessions') : null)

  const [logOpen, setLogOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [detail, setDetail] = useState<PtSession | null>(null)
  const [visible, setVisible] = useState(12)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [form, setForm] = useState({
    type: 'run' as PtType,
    title: '',
    date: '',
    time: '',
    minutes: '45',
    km: '',
    notes: '',
  })

  const [source, setSource] = useState<'garmin-json' | 'strava-csv'>('garmin-json')
  const [unit, setUnit] = useState<'km' | 'mi'>('km')
  const [fileName, setFileName] = useState<string | null>(null)
  const [imported, setImported] = useState<ImportedSession[]>([])
  const [importSkipped, setImportSkipped] = useState(0)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!logOpen) return
    const now = new Date()
    setForm({
      type: 'run',
      title: '',
      date: dateInput(now),
      time: timeInput(now),
      minutes: '45',
      km: '',
      notes: '',
    })
    setError(null)
  }, [logOpen])

  const sorted = useMemo(
    () =>
      [...sessions.items].sort(
        (a, b) => (b.startedAt?.toMillis() ?? 0) - (a.startedAt?.toMillis() ?? 0),
      ),
    [sessions.items],
  )

  const weekStart = useMemo(() => startOfWeek(new Date()), [])
  const thisWeek = sorted.filter((session) => {
    const started = toDate(session.startedAt)
    return started !== null && started >= weekStart
  })

  const weekMinutes = thisWeek.reduce((total, session) => total + session.durationMinutes, 0)
  const weekKm = thisWeek.reduce((total, session) => total + (session.distanceKm ?? 0), 0)
  const allMinutes = sessions.items.reduce((total, session) => total + session.durationMinutes, 0)
  const longestRunKm = sessions.items.reduce((best, session) => Math.max(best, session.distanceKm ?? 0), 0)
  const totalElevation = sessions.items.reduce((total, session) => total + (session.elevationGain ?? 0), 0)
  const totalCalories = sessions.items.reduce((total, session) => total + (session.calories ?? 0), 0)
  const weekRunDistance = thisWeek
    .filter((session) => session.type === 'run')
    .reduce((total, session) => total + (session.distanceKm ?? 0), 0)
  const weekRunMinutes = thisWeek
    .filter((session) => session.type === 'run')
    .reduce((total, session) => total + session.durationMinutes, 0)
  const avgPace = paceLabel(weekRunMinutes, weekRunDistance)
  const runSessions = sessions.items.filter((session) => session.type === 'run')
  const allRunKm = runSessions.reduce((total, session) => total + (session.distanceKm ?? 0), 0)
  const allRunMinutes = runSessions.reduce((total, session) => total + session.durationMinutes, 0)
  const avgPaceAll = paceLabel(allRunMinutes, allRunKm)
  const fastestPace = (() => {
    let best = Number.POSITIVE_INFINITY
    for (const session of runSessions) {
      const km = session.distanceKm ?? 0
      if (km > 0) best = Math.min(best, session.durationMinutes / km)
    }
    return Number.isFinite(best) ? paceLabel(best, 1) : '—'
  })()
  const avgSessionMinutes = sessions.items.length
    ? Math.round(allMinutes / sessions.items.length)
    : 0
  const longestSessionMinutes = sessions.items.reduce(
    (best, session) => Math.max(best, session.durationMinutes),
    0,
  )
  const activeDays = new Set(
    sessions.items
      .map((session) => {
        const started = toDate(session.startedAt)
        return started ? dateKey(started) : null
      })
      .filter((key): key is string => key !== null),
  ).size
  const weekElevation = thisWeek.reduce((total, session) => total + (session.elevationGain ?? 0), 0)
  const weekCalories = thisWeek.reduce((total, session) => total + (session.calories ?? 0), 0)
  const hrValues = sessions.items
    .map((session) => session.avgHr)
    .filter((value): value is number => value !== null && value !== undefined && value > 0)
  const avgHr = hrValues.length
    ? Math.round(hrValues.reduce((total, value) => total + value, 0) / hrValues.length)
    : null
  const maxHr = sessions.items.reduce(
    (best, session) => Math.max(best, session.maxHr ?? 0),
    0,
  )
  const last30 = sessions.items.filter((session) => {
    const started = toDate(session.startedAt)
    return started !== null && started >= addDays(startOfDay(new Date()), -30)
  })
  const last30Minutes = last30.reduce((total, session) => total + session.durationMinutes, 0)
  const firstStart = sessions.items.reduce((earliest, session) => {
    const started = toDate(session.startedAt)
    return started && (!earliest || started < earliest) ? started : earliest
  }, null as Date | null)
  const weeksSpan = firstStart
    ? Math.max(1, (Date.now() - firstStart.getTime()) / (7 * 24 * 60 * 60 * 1000))
    : 1
  const weeklyAverageMinutes = Math.round(allMinutes / weeksSpan)
  const avgDistancePerRun = runSessions.length ? allRunKm / runSessions.length : 0
  const typeCounts = sessions.items.reduce<Record<string, number>>((counts, session) => {
    counts[session.type] = (counts[session.type] ?? 0) + 1
    return counts
  }, {})
  const dayCounts = new Map<number, number>()
  for (const session of sessions.items) {
    const started = toDate(session.startedAt)
    if (!started) continue
    dayCounts.set(started.getDay(), (dayCounts.get(started.getDay()) ?? 0) + 1)
  }
  const mostActiveDay = (() => {
    let bestDay = 0
    let bestCount = 0
    for (const [day, count] of dayCounts) {
      if (count > bestCount) {
        bestDay = day
        bestCount = count
      }
    }
    return sessions.items.length
      ? new Date(2024, 0, 7 + bestDay).toLocaleDateString(undefined, { weekday: 'long' })
      : '—'
  })()
  const dayKeys = new Set(
    sessions.items
      .map((session) => {
        const started = toDate(session.startedAt)
        return started ? dateKey(started) : null
      })
      .filter((key): key is string => key !== null),
  )
  const todayKey = dateKey(new Date())
  const yesterdayKey = dateKey(addDays(startOfDay(new Date()), -1))
  let streak = 0
  if (dayKeys.has(todayKey) || dayKeys.has(yesterdayKey)) {
    let cursor = dayKeys.has(todayKey) ? startOfDay(new Date()) : addDays(startOfDay(new Date()), -1)
    while (dayKeys.has(dateKey(cursor))) {
      streak += 1
      cursor = addDays(cursor, -1)
    }
  }
  const longestStreak = (() => {
    const sorted = Array.from(dayKeys).sort()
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
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  const monthMinutes = sessions.items.reduce((total, session) => {
    const started = toDate(session.startedAt)
    return started && started >= monthStart ? total + session.durationMinutes : total
  }, 0)
  const daysSinceStart = firstStart
    ? Math.max(1, Math.round((Date.now() - firstStart.getTime()) / (24 * 60 * 60 * 1000)))
    : 1
  const restDays = Math.max(0, daysSinceStart - activeDays)
  const caloriesPerSession = sessions.items.length ? totalCalories / sessions.items.length : 0
  const elevationPerSession = sessions.items.length ? totalElevation / sessions.items.length : 0
  const minutesPerActiveDay = activeDays ? Math.round(allMinutes / activeDays) : 0
  const runsPerWeek = weeksSpan > 0 ? runSessions.length / weeksSpan : 0
  const longestSession = sessions.items.reduce(
    (best, session) => (session.durationMinutes > (best?.durationMinutes ?? 0) ? session : best),
    null as PtSession | null,
  )

  if (!user) return null

  const path = userPath(user.uid, 'ptSessions')

  async function save() {
    const started = new Date(`${form.date}T${form.time || '18:00'}`)
    const minutes = Number(form.minutes)

    if (Number.isNaN(started.getTime())) {
      setError('Pick a valid date and time.')
      return
    }
    if (!Number.isFinite(minutes) || minutes <= 0) {
      setError('How long was the session?')
      return
    }

    const km = form.type === 'run' ? Number(form.km) : NaN
    setBusy(true)
    setError(null)

    try {
      await createDoc(path, {
        type: form.type,
        title: form.title.trim() || TYPE_LABEL[form.type],
        startedAt: Timestamp.fromDate(started),
        durationMinutes: Math.min(Math.round(minutes), 1440),
        distanceKm: Number.isFinite(km) && km > 0 ? Math.round(km * 100) / 100 : null,
        source: 'manual',
        notes: form.notes.trim(),
      })
      toast({ title: 'Session logged', tone: 'success' })
      setLogOpen(false)
    } catch (cause) {
      console.error(cause)
      toast({ title: 'Could not log the session', tone: 'danger' })
    } finally {
      setBusy(false)
    }
  }

  async function remove(session: PtSession) {
    if (!window.confirm(`Delete "${session.title ?? TYPE_LABEL[session.type]}"?`)) return
    try {
      await removeDoc(path, session.id)
      toast({ title: 'Session deleted', tone: 'success' })
    } catch (cause) {
      console.error(cause)
      toast({ title: 'Could not delete the session', tone: 'danger' })
    }
  }

  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return

    const text = await file.text()
    const result =
      source === 'garmin-json' ? parseGarminJson(text) : parseStravaCsv(text, unit)
    setFileName(file.name)
    setImported(result.sessions)
    setImportSkipped(result.skipped)
  }

  async function runImport() {
    if (imported.length === 0) return

    const existing = new Set(
      sessions.items
        .map((session) => session.externalId)
        .filter((id): id is string => Boolean(id)),
    )
    const fresh = imported.filter((run) => !existing.has(run.externalId))
    const duplicates = imported.length - fresh.length

    if (fresh.length === 0) {
      toast({ title: 'Nothing new to import', description: `${duplicates} already in PaulPlan.` })
      return
    }

    setBusy(true)
    try {
      for (const group of chunk(fresh, 10)) {
        await Promise.all(
          group.map((run) =>
            createDoc(path, {
              type: run.type,
              title: run.title,
              startedAt: Timestamp.fromDate(run.startedAt),
              durationMinutes: run.durationMinutes,
              distanceKm: run.distanceKm,
              source,
              externalId: run.externalId,
              notes: '',
            }),
          ),
        )
      }

      toast({
        title: `Imported ${fresh.length} sessions`,
        description: duplicates > 0 ? `${duplicates} duplicates skipped.` : undefined,
        tone: 'success',
      })
      setImportOpen(false)
      setImported([])
      setFileName(null)
    } catch (cause) {
      console.error(cause)
      toast({ title: 'Import failed part-way', description: 'Re-importing is safe; duplicates are skipped.', tone: 'danger' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Training"
        icon={<RunIcon size={20} />}
        description="Runs, football, gym — the physical side, tracked separately from study."
        actions={
          <>
            <ActionMenu
              label="More"
              variant="secondary"
              size="sm"
              ariaLabel="More training actions"
              items={[
                {
                  label: 'Import',
                  description: 'Garmin JSON or Strava CSV',
                  onSelect: () => setImportOpen(true),
                },
              ]}
            />
            <Button size="sm" onClick={() => setLogOpen(true)}>
              Log session
            </Button>
          </>
        }
      />

      {sessions.error ? (
        <div className="mb-4">
          <ErrorNote error={sessions.error} what="your training" />
        </div>
      ) : null}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="This week"
          value={
            <>
              {Math.round((weekMinutes / 60) * 10) / 10}
              <span className="ml-1 text-base font-medium text-ink-muted">h</span>
            </>
          }
          hint={`${thisWeek.length} sessions · ${Math.round(weekKm * 10) / 10} km`}
          icon={<TimerIcon size={16} />}
        />
        <Stat
          label="All time"
          value={
            <>
              {Math.round((allMinutes / 60) * 10) / 10}
              <span className="ml-1 text-base font-medium text-ink-muted">h</span>
            </>
          }
          hint={`${sessions.items.length} sessions`}
          icon={<ClockIcon size={16} />}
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
        <Stat
          label="Average pace"
          value={avgPace}
          hint="runs this week"
          icon={<RouteIcon size={16} />}
        />
      </section>

      <section className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Total sessions"
          value={sessions.items.length}
          hint={`${runSessions.length} runs`}
          icon={<LayersIcon size={16} />}
        />
        <Stat
          label="Distance all time"
          value={
            <>
              {Math.round(allRunKm * 10) / 10}
              <span className="ml-1 text-base font-medium text-ink-muted">km</span>
            </>
          }
          hint={`${Math.round(avgDistancePerRun * 10) / 10} km per run`}
          icon={<RouteIcon size={16} />}
        />
        <Stat
          label="Elevation all time"
          value={`${Math.round(totalElevation)} m`}
          hint={`${Math.round(weekElevation)} m this week`}
          icon={<MountainIcon size={16} />}
        />
        <Stat
          label="Calories all time"
          value={`${Math.round(totalCalories)} kcal`}
          hint={`${Math.round(weekCalories)} kcal this week`}
          icon={<ZapIcon size={16} />}
        />
        <Stat
          label="Avg session"
          value={`${avgSessionMinutes} min`}
          hint={`longest ${longestSessionMinutes} min`}
          icon={<TimerIcon size={16} />}
        />
        <Stat
          label="Active days"
          value={activeDays}
          hint={`${streak} day streak`}
          icon={<FlameIcon size={16} />}
        />
        <Stat
          label="Avg pace all time"
          value={avgPaceAll}
          hint={`fastest ${fastestPace}`}
          icon={<RunIcon size={16} />}
        />
        <Stat
          label="Sessions per week"
          value={Math.round((sessions.items.length / weeksSpan) * 10) / 10}
          hint={`${Math.round((weeklyAverageMinutes / 60) * 10) / 10} h average`}
          icon={<TargetIcon size={16} />}
        />
      </section>

      <section className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Distance this week"
          value={`${Math.round(weekKm * 10) / 10} km`}
          hint={`${thisWeek.length} sessions`}
          icon={<RouteIcon size={16} />}
        />
        <Stat
          label="Disciplines"
          value={new Set(sessions.items.map((session) => session.type)).size}
          hint={`${typeCounts.run ?? 0} run · ${typeCounts.football ?? 0} football · ${typeCounts.gym ?? 0} gym`}
          icon={<LayersIcon size={16} />}
        />
        <Stat
          label="Average heart rate"
          value={avgHr ? `${avgHr} bpm` : '—'}
          hint={maxHr > 0 ? `max ${Math.round(maxHr)} bpm` : 'no HR data'}
          icon={<HeartIcon size={16} />}
        />
        <Stat
          label="Last 30 days"
          value={
            <>
              {Math.round((last30Minutes / 60) * 10) / 10}
              <span className="ml-1 text-base font-medium text-ink-muted">h</span>
            </>
          }
          hint={`${last30.length} sessions`}
          icon={<ClockIcon size={16} />}
        />
        <Stat
          label="Most active day"
          value={mostActiveDay}
          hint={sessions.items.length ? 'by session count' : 'log a session'}
          icon={<FlameIcon size={16} />}
        />
        <Stat
          label="Running distance"
          value={`${Math.round(allRunKm * 10) / 10} km`}
          hint={`${Math.round((allRunMinutes / 60) * 10) / 10} h on feet`}
          icon={<RunIcon size={16} />}
        />
        <Stat
          label="Football"
          value={typeCounts.football ?? 0}
          hint="sessions"
          icon={<TargetIcon size={16} />}
        />
        <Stat
          label="Gym"
          value={typeCounts.gym ?? 0}
          hint="sessions"
          icon={<ZapIcon size={16} />}
        />
      </section>

      <section className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="This month"
          value={
            <>
              {Math.round((monthMinutes / 60) * 10) / 10}
              <span className="ml-1 text-base font-medium text-ink-muted">h</span>
            </>
          }
          hint="month to date"
          icon={<ClockIcon size={16} />}
        />
        <Stat
          label="Longest streak"
          value={`${longestStreak} d`}
          hint={`${activeDays} active days`}
          icon={<FlameIcon size={16} />}
        />
        <Stat
          label="Rest days"
          value={restDays}
          hint={`of ${daysSinceStart} since start`}
          icon={<TimerIcon size={16} />}
        />
        <Stat
          label="Calories per session"
          value={`${Math.round(caloriesPerSession)} kcal`}
          hint={`${Math.round(elevationPerSession)} m climb average`}
          icon={<ZapIcon size={16} />}
        />
        <Stat
          label="Minutes per active day"
          value={`${minutesPerActiveDay} min`}
          hint="average session day"
          icon={<ClockIcon size={16} />}
        />
        <Stat
          label="Runs per week"
          value={Math.round(runsPerWeek * 10) / 10}
          hint={`${runSessions.length} runs total`}
          icon={<RunIcon size={16} />}
        />
        <Stat
          label="Longest session"
          value={longestSession ? `${longestSession.durationMinutes} min` : '—'}
          hint={longestSession ? TYPE_LABEL[longestSession.type] : 'no sessions'}
          icon={<TrophyIcon size={16} />}
        />
        <Stat
          label="Total hours"
          value={
            <>
              {Math.round((allMinutes / 60) * 10) / 10}
              <span className="ml-1 text-base font-medium text-ink-muted">h</span>
            </>
          }
          hint={`${Math.round((allMinutes / 60 / 24) * 10) / 10} full days`}
          icon={<LayersIcon size={16} />}
        />
      </section>

      <section className="mt-8" aria-labelledby="sessions">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="sessions" className="text-base font-medium text-ink">
            Sessions
          </h2>
          <span className="text-sm text-ink-muted">{sorted.length} total</span>
        </div>

        {sessions.loading ? (
          <div className="space-y-2">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : sorted.length === 0 ? (
          <EmptyState
            title="No training yet"
            description="Log a run, a football match or a gym session. Or import your Garmin export."
            action={
              <div className="flex items-center gap-2">
                <Button size="sm" variant="secondary" onClick={() => setImportOpen(true)}>
                  Import
                </Button>
                <Button size="sm" onClick={() => setLogOpen(true)}>
                  Log session
                </Button>
              </div>
            }
          />
        ) : (
          <ul className="space-y-2">
            {sorted.slice(0, visible).map((session) => {
              const started = toDate(session.startedAt)
              return (
                <li
                  key={session.id}
                  className="flex items-center gap-2 rounded-card border border-border bg-surface p-2"
                >
                  <button
                    type="button"
                    onClick={() => setDetail(session)}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-chip p-1 text-left transition-colors hover:bg-surface-elevated"
                  >
                    <span
                      aria-hidden
                      className="h-8 w-1 shrink-0 rounded-pill"
                      style={{ backgroundColor: `var(--tag-${TYPE_COLOR[session.type]})` }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">
                        {session.title ?? TYPE_LABEL[session.type]}
                      </p>
                      <p className="text-xs text-ink-muted">
                        {started ? started.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) : '—'}
                        {started ? ` · ${timeInput(started)}` : ''}
                        {session.source === 'strava-csv'
                          ? ' · Strava'
                          : session.source === 'garmin-json' || session.source === 'garmin-api'
                            ? ' · Garmin'
                            : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm tabular-nums text-ink">{durationLabel(session.durationMinutes)}</p>
                      {session.distanceKm ? (
                        <p className="text-xs tabular-nums text-ink-muted">
                          {Math.round(session.distanceKm * 10) / 10} km
                        </p>
                      ) : null}
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        {!sessions.loading && sorted.length > visible ? (
          <div className="mt-4 flex justify-center">
            <Button variant="secondary" size="sm" onClick={() => setVisible((count) => count + 20)}>
              Show {Math.min(20, sorted.length - visible)} more
            </Button>
          </div>
        ) : null}
      </section>

      <Dialog
        open={logOpen}
        onClose={() => setLogOpen(false)}
        title="Log a session"
        description="Football and gym live here too — no watch required."
        footer={
          <>
            <Button variant="secondary" onClick={() => setLogOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={save} disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div role="group" aria-label="Session type" className="flex flex-wrap gap-2">
            {PT_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setForm({ ...form, type })}
                aria-pressed={form.type === type}
                className={cn(
                  'rounded-pill border px-3 py-1.5 text-sm font-medium transition-colors',
                  form.type === type
                    ? 'border-accent bg-accent-subtle text-accent-text'
                    : 'border-border bg-surface text-ink-muted hover:text-ink',
                )}
              >
                {TYPE_LABEL[type]}
              </button>
            ))}
          </div>

          <Field label="Title" htmlFor="pt-title" hint="Optional. Defaults to the session type.">
            <Input
              id="pt-title"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder={form.type === 'run' ? 'Easy 5k' : 'Five-a-side'}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Date" htmlFor="pt-date">
              <Input
                id="pt-date"
                type="date"
                value={form.date}
                onChange={(event) => setForm({ ...form, date: event.target.value })}
              />
            </Field>
            <Field label="Start" htmlFor="pt-time">
              <Input
                id="pt-time"
                type="time"
                value={form.time}
                onChange={(event) => setForm({ ...form, time: event.target.value })}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Duration (minutes)" htmlFor="pt-minutes">
              <Input
                id="pt-minutes"
                type="number"
                min="1"
                max="1440"
                inputMode="numeric"
                value={form.minutes}
                onChange={(event) => setForm({ ...form, minutes: event.target.value })}
              />
            </Field>
            {form.type === 'run' ? (
              <Field label="Distance (km)" htmlFor="pt-km">
                <Input
                  id="pt-km"
                  type="number"
                  min="0"
                  step="0.1"
                  inputMode="decimal"
                  value={form.km}
                  onChange={(event) => setForm({ ...form, km: event.target.value })}
                  placeholder="5.0"
                />
              </Field>
            ) : null}
          </div>

          <Field label="Notes" htmlFor="pt-notes">
            <Textarea
              id="pt-notes"
              rows={2}
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
              placeholder="How it felt, who with…"
            />
          </Field>

          {error ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}
        </div>
      </Dialog>

      <Dialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import training"
        description="Garmin: Account → Data Management → Export Your Data, then pick summarizedActivities.json from the archive."
        footer={
          <>
            <Button variant="secondary" onClick={() => setImportOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={runImport} disabled={busy || imported.length === 0}>
              {busy ? 'Importing…' : `Import ${imported.length || ''} sessions`}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Source" htmlFor="import-source">
            <Select
              id="import-source"
              value={source}
              onChange={(event) => {
                setSource(event.target.value as 'garmin-json' | 'strava-csv')
                if (fileRef.current) fileRef.current.value = ''
                setImported([])
                setFileName(null)
              }}
            >
              <option value="garmin-json">Garmin export (summarizedActivities.json)</option>
              <option value="strava-csv">Strava export (activities.csv)</option>
            </Select>
          </Field>

          {source === 'strava-csv' ? (
            <Field label="Distance unit in your export" htmlFor="import-unit">
              <Select
                id="import-unit"
                value={unit}
                onChange={(event) => {
                  setUnit(event.target.value as 'km' | 'mi')
                  if (fileRef.current) fileRef.current.value = ''
                  setImported([])
                  setFileName(null)
                }}
              >
                <option value="km">Kilometres</option>
                <option value="mi">Miles</option>
              </Select>
            </Field>
          ) : null}

          <Field
            label={source === 'garmin-json' ? 'summarizedActivities.json' : 'activities.csv'}
            htmlFor="import-file"
          >
            <input
              id="import-file"
              ref={fileRef}
              type="file"
              accept={source === 'garmin-json' ? '.json,application/json' : '.csv,text/csv'}
              onChange={onFile}
              className="w-full rounded-chip border border-border bg-surface px-3 py-2 text-sm text-ink file:mr-3 file:rounded-chip file:border-0 file:bg-accent-subtle file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-accent-text"
            />
          </Field>

          {fileName ? (
            <div className="rounded-chip border border-border bg-canvas p-3 text-sm">
              <p className="font-medium text-ink">{fileName}</p>
              <p className="mt-1 text-ink-muted">
                {imported.length} sessions ready, {importSkipped} rows skipped.
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Duplicates already in PaulPlan are skipped on import.
              </p>
            </div>
          ) : null}

          <p className="text-xs leading-relaxed text-ink-muted">
            Garmin&apos;s official API needs partner approval, and Strava&apos;s API is now
            subscription-gated. The data export is the practical path: no server, no secret, and
            re-running it is safe.
          </p>
        </div>
      </Dialog>

      <SessionDetail
        session={detail}
        onClose={() => setDetail(null)}
        onDelete={
          detail
            ? () => {
                const target = detail
                setDetail(null)
                void remove(target)
              }
            : undefined
        }
      />
    </div>
  )
}
