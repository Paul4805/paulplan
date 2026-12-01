'use client'

import type { ReactNode } from 'react'

import { Button, Dialog } from '@/components/ui'
import {
  ClockIcon,
  FlameIcon,
  HeartIcon,
  MountainIcon,
  RouteIcon,
  RunIcon,
  TargetIcon,
  TimerIcon,
  ZapIcon,
} from '@/components/icons'
import { durationLabel, toDate } from '@/lib/time'
import { tagTint } from '@/lib/tag'
import type { PtSession, PtType, TagColor } from '@/lib/types'

const PT_LABEL: Record<PtType, string> = {
  run: 'Running',
  football: 'Football',
  gym: 'Gym',
  other: 'Other',
}

const PT_COLOR: Record<PtType, TagColor> = {
  run: 'indigo',
  football: 'emerald',
  gym: 'amber',
  other: 'violet',
}

const PT_ICON: Record<PtType, typeof RunIcon> = {
  run: RunIcon,
  football: TargetIcon,
  gym: ZapIcon,
  other: HeartIcon,
}

function paceLabel(session: PtSession): string | null {
  if (!session.distanceKm || session.distanceKm <= 0) return null
  const seconds = (session.durationMinutes * 60) / session.distanceKm
  const minutes = Math.floor(seconds / 60)
  const rest = Math.round(seconds % 60)
  return `${minutes}:${rest.toString().padStart(2, '0')} /km`
}

function sourceLabel(source: string): string {
  if (source === 'garmin-api' || source === 'garmin-json') return 'Garmin'
  if (source === 'strava-csv') return 'Strava'
  return 'Manual'
}

export function SessionDetail({
  session,
  onClose,
  onDelete,
}: {
  session: PtSession | null
  onClose: () => void
  onDelete?: () => void
}) {
  if (!session) return null
  const started = toDate(session.startedAt)
  const pace = paceLabel(session)
  const distance = session.distanceKm ?? 0
  const TypeIcon = PT_ICON[session.type]
  const color = PT_COLOR[session.type]

  const speed = distance > 0 ? (distance / session.durationMinutes) * 60 : null
  const climbPerKm = distance > 0 && session.elevationGain ? session.elevationGain / distance : null
  const caloriesPerHour =
    session.calories && session.durationMinutes > 0
      ? (session.calories / session.durationMinutes) * 60
      : null

  const hero: Array<{ label: string; value: string; hint?: string }> = [
    {
      label: 'Distance',
      value: distance > 0 ? `${Math.round(distance * 100) / 100} km` : '—',
      hint: distance > 0 ? '' : 'not recorded',
    },
    { label: 'Time', value: durationLabel(session.durationMinutes) },
    {
      label: session.type === 'run' ? 'Pace' : 'Speed',
      value: pace ?? (speed ? `${Math.round(speed * 10) / 10} km/h` : '—'),
    },
  ]

  const details: Array<{ label: string; value: string; icon: ReactNode }> = [
    {
      label: 'Average HR',
      value: session.avgHr ? `${Math.round(session.avgHr)} bpm` : '—',
      icon: <HeartIcon size={15} />,
    },
    {
      label: 'Max HR',
      value: session.maxHr ? `${Math.round(session.maxHr)} bpm` : '—',
      icon: <FlameIcon size={15} />,
    },
    {
      label: 'Elevation',
      value: session.elevationGain ? `${Math.round(session.elevationGain)} m` : '—',
      icon: <MountainIcon size={15} />,
    },
    {
      label: 'Calories',
      value: session.calories ? `${Math.round(session.calories)} kcal` : '—',
      icon: <ZapIcon size={15} />,
    },
    {
      label: 'Avg speed',
      value: speed ? `${Math.round(speed * 10) / 10} km/h` : '—',
      icon: <RouteIcon size={15} />,
    },
    {
      label: 'Climb per km',
      value: climbPerKm ? `${Math.round(climbPerKm)} m/km` : '—',
      icon: <TimerIcon size={15} />,
    },
    {
      label: 'Calories / hour',
      value: caloriesPerHour ? `${Math.round(caloriesPerHour)} kcal` : '—',
      icon: <ZapIcon size={15} />,
    },
    {
      label: 'Logged',
      value: sourceLabel(session.source),
      icon: <ClockIcon size={15} />,
    },
  ]

  return (
    <Dialog
      open
      onClose={onClose}
      title={session.title ?? PT_LABEL[session.type]}
      footer={
        <>
          {onDelete ? (
            <Button variant="ghost" className="mr-auto text-danger" onClick={onDelete}>
              Delete
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="flex size-12 shrink-0 items-center justify-center rounded-card border"
          style={{ ...tagTint(color), color: `var(--tag-${color})` }}
        >
          <TypeIcon size={24} />
        </span>
        <div className="min-w-0">
          <p className="text-sm text-ink-muted">
            {started
              ? started.toLocaleString(undefined, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'Session detail'}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span
              className="rounded-pill border px-2 py-0.5 text-xs font-medium"
              style={tagTint(color)}
            >
              {PT_LABEL[session.type]}
            </span>
            <span className="rounded-pill border border-border bg-surface px-2 py-0.5 text-xs text-ink-muted">
              {sourceLabel(session.source)}
            </span>
            {session.externalId ? (
              <span className="rounded-pill border border-border bg-surface px-2 py-0.5 text-xs text-ink-muted">
                Synced
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div
        className="mt-4 grid grid-cols-3 gap-2 rounded-card border p-2"
        style={tagTint(color)}
      >
        {hero.map((item) => (
          <div key={item.label} className="rounded-chip bg-surface px-3 py-2.5 text-center">
            <p className="text-[10px] uppercase tracking-wide text-ink-muted">{item.label}</p>
            <p className="mt-0.5 truncate text-lg font-semibold tabular-nums text-ink">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <p className="mt-5 text-xs font-medium uppercase tracking-wide text-ink-muted">Details</p>
      <dl className="mt-2 grid grid-cols-2 gap-2">
        {details.map((row) => (
          <div
            key={row.label}
            className="flex items-center gap-2.5 rounded-chip border border-border bg-canvas px-3 py-2"
          >
            <span className="text-ink-muted">{row.icon}</span>
            <div className="min-w-0">
              <dt className="truncate text-[10px] uppercase tracking-wide text-ink-muted">
                {row.label}
              </dt>
              <dd className="truncate text-sm font-medium tabular-nums text-ink">{row.value}</dd>
            </div>
          </div>
        ))}
      </dl>

      {session.notes ? (
        <div className="mt-4 rounded-chip border border-border bg-canvas p-3">
          <p className="text-[10px] uppercase tracking-wide text-ink-muted">Notes</p>
          <p className="mt-1 text-sm leading-relaxed text-ink">{session.notes}</p>
        </div>
      ) : null}

      {session.source === 'garmin-api' ? (
        <p className="mt-3 text-xs leading-relaxed text-ink-muted">
          Heart rate, elevation and calories come from Garmin. Splits and the map are on the watch.
        </p>
      ) : null}
    </Dialog>
  )
}
