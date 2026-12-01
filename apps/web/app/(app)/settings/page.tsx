'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  EmailAuthProvider,
  deleteUser,
  reauthenticateWithCredential,
  updateProfile,
} from 'firebase/auth'
import { Timestamp, serverTimestamp } from 'firebase/firestore'

import {
  Badge,
  Button,
  Card,
  Dialog,
  ErrorNote,
  Field,
  Input,
  PageHeader,
  Segmented,
  Select,
  Skeleton,
  cn,
} from '@/components/ui'
import { SettingsIcon } from '@/components/icons'
import { useAuth } from '@/lib/auth'
import {
  createDoc,
  fetchAll,
  patchDoc,
  removeDoc,
  useCollection,
  useDoc,
  userPath,
  writeDoc,
} from '@/lib/db'
import { auth } from '@/lib/firebase'
import { useTheme } from '@/lib/theme'
import {
  DAY_LONG,
  minutesToTimeInput,
  termState,
  timeInputToMinutes,
} from '@/lib/time'
import { useToast } from '@/lib/toast'
import {
  DEFAULT_PROFILE,
  type Alarm,
  type GarminStatus,
  type Profile,
  type ThemeMode,
} from '@/lib/types'

const SECTIONS = [
  { id: 'account', label: 'Account' },
  { id: 'appearance', label: 'Appearance' },
  { id: 'alarms', label: 'Alarms' },
  { id: 'connections', label: 'Connections' },
  { id: 'term', label: 'Term' },
  { id: 'data', label: 'Data' },
] as const

type SettingsSection = (typeof SECTIONS)[number]['id']

const RESTORE_COLLECTIONS = [
  'subjects',
  'classes',
  'tasks',
  'studySessions',
  'ptSessions',
  'alarms',
  'alarmState',
  'dailyHealth',
] as const

function revive(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(revive)
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    if (typeof record.seconds === 'number' && typeof record.nanoseconds === 'number') {
      return new Timestamp(record.seconds, record.nanoseconds)
    }
    const next: Record<string, unknown> = {}
    for (const [key, entry] of Object.entries(record)) next[key] = revive(entry)
    return next
  }
  return value
}

export default function SettingsPage() {
  const { user, signOutNow } = useAuth()
  const router = useRouter()
  const toast = useToast()
  const { mode, setMode } = useTheme()

  const profilePath = user ? userPath(user.uid, 'meta/profile') : null
  const profile = useDoc<Profile & { id: string }>(profilePath)
  const alarms = useCollection<Alarm>(user ? userPath(user.uid, 'alarms') : null)
  const garmin = useDoc<GarminStatus & { id: string }>(
    user ? userPath(user.uid, 'meta/garmin') : null,
  )

  const [section, setSection] = useState<SettingsSection>('account')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [requesting, setRequesting] = useState(false)
  const [alarmTitle, setAlarmTitle] = useState('')
  const [alarmRecurrence, setAlarmRecurrence] = useState<'daily' | 'weekly'>('daily')
  const [alarmDay, setAlarmDay] = useState('1')
  const [alarmTime, setAlarmTime] = useState('07:00')
  const [alarmLead, setAlarmLead] = useState('0')

  const [termName, setTermName] = useState('')
  const [termStart, setTermStart] = useState('')
  const [termEnd, setTermEnd] = useState('')
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const restoreRef = useRef<HTMLInputElement>(null)

  const detectedZone = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    [],
  )

  useEffect(() => {
    setName(user?.displayName ?? '')
  }, [user])

  useEffect(() => {
    if (!profile.item) return
    setTermName(profile.item.termName ?? '')
    setTermStart(profile.item.termStart ?? '')
    setTermEnd(profile.item.termEnd ?? '')
  }, [profile.item])

  if (!user) return null

  const meta = { ...DEFAULT_PROFILE, ...(profile.item ?? {}) }
  const leadMinutes = meta.notifications?.leadMinutes ?? 10

  async function saveName() {
    if (!name.trim()) return
    setBusy('name')
    try {
      await patchDoc('users', user!.uid, { displayName: name.trim() })
      if (auth().currentUser) await updateProfile(auth().currentUser!, { displayName: name.trim() })
      toast({ title: 'Name updated', tone: 'success' })
    } catch (cause) {
      console.error(cause)
      toast({ title: 'Could not update your name', tone: 'danger' })
    } finally {
      setBusy(null)
    }
  }

  async function updateProfileDoc(values: Record<string, unknown>, message: string) {
    if (!profilePath) return
    setBusy(message)
    try {
      await writeDoc(profilePath, values)
      toast({ title: message, tone: 'success' })
    } catch (cause) {
      console.error(cause)
      toast({ title: 'Could not save that setting', tone: 'danger' })
    } finally {
      setBusy(null)
    }
  }

  async function addAlarm() {
    if (!user) return
    if (!alarmTitle.trim()) {
      toast({ title: 'Give the alarm a title', tone: 'danger' })
      return
    }

    setBusy('alarm')
    try {
      const payload: Record<string, unknown> = {
        title: alarmTitle.trim(),
        kind: 'custom',
        recurrence: alarmRecurrence,
        timeMinutes: timeInputToMinutes(alarmTime),
        leadMinutes: Number(alarmLead),
        exact: true,
        enabled: true,
        timezone: meta.timezone ?? detectedZone,
      }
      if (alarmRecurrence === 'weekly') payload.dayOfWeek = Number(alarmDay)

      await createDoc(userPath(user.uid, 'alarms'), payload)
      setAlarmTitle('')
      toast({ title: 'Alarm added', description: 'Your phone will schedule it next time it syncs.', tone: 'success' })
    } catch (cause) {
      console.error(cause)
      toast({ title: 'Could not add the alarm', tone: 'danger' })
    } finally {
      setBusy(null)
    }
  }

  async function toggleAlarm(alarm: Alarm) {
    if (!user) return
    try {
      await patchDoc(userPath(user.uid, 'alarms'), alarm.id, { enabled: !alarm.enabled })
    } catch (cause) {
      console.error(cause)
      toast({ title: 'Could not update the alarm', tone: 'danger' })
    }
  }

  async function deleteAlarm(alarm: Alarm) {
    if (!user) return
    if (!window.confirm(`Delete "${alarm.title}"?`)) return
    try {
      await removeDoc(userPath(user.uid, 'alarms'), alarm.id)
      toast({ title: 'Alarm deleted', tone: 'success' })
    } catch (cause) {
      console.error(cause)
      toast({ title: 'Could not delete the alarm', tone: 'danger' })
    }
  }

  async function requestGarminSync() {
    if (!user) return
    setRequesting(true)
    try {
      await writeDoc(userPath(user.uid, 'meta/garmin'), { requestedAt: serverTimestamp() })
      toast({
        title: 'Sync requested',
        description: 'Your phone will pull the latest activities when it is online.',
        tone: 'success',
      })
    } catch (cause) {
      console.error(cause)
      toast({ title: 'Could not request a sync', tone: 'danger' })
    } finally {
      setRequesting(false)
    }
  }

  function lastSyncText(value: Timestamp | null | undefined): string {
    const date = value?.toDate()
    return date
      ? date.toLocaleString(undefined, {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      : 'never'
  }

  async function exportData() {
    if (!user) return
    setBusy('export')
    try {
      const base = userPath(user.uid)
      const [subjects, classes, tasks, studySessions, ptSessions, dailyHealth, alarmDocs, metaDocs] =
        await Promise.all([
          fetchAll<Record<string, unknown>>(`${base}/subjects`),
          fetchAll<Record<string, unknown>>(`${base}/classes`),
          fetchAll<Record<string, unknown>>(`${base}/tasks`),
          fetchAll<Record<string, unknown>>(`${base}/studySessions`),
          fetchAll<Record<string, unknown>>(`${base}/ptSessions`),
          fetchAll<Record<string, unknown>>(`${base}/dailyHealth`),
          fetchAll<Record<string, unknown>>(`${base}/alarms`),
          fetchAll<Record<string, unknown>>(`${base}/meta`),
        ])

      const payload = {
        format: 'paulplan-backup',
        version: 2,
        exportedAt: new Date().toISOString(),
        user: { id: user.uid, email: user.email, displayName: user.displayName },
        subjects,
        classes,
        tasks,
        studySessions,
        ptSessions,
        dailyHealth,
        alarms: alarmDocs,
        meta: metaDocs,
      }

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `paulplan-export-${new Date().toISOString().slice(0, 10)}.json`
      link.click()
      URL.revokeObjectURL(url)
      toast({ title: 'Backup downloaded', tone: 'success' })
    } catch (cause) {
      console.error(cause)
      toast({ title: 'Could not export your data', tone: 'danger' })
    } finally {
      setBusy(null)
    }
  }

  async function restoreData(file: File) {
    if (!user) return
    setBusy('restore')
    try {
      const parsed = revive(JSON.parse(await file.text())) as Record<string, unknown>
      if (parsed.format !== 'paulplan-backup' && !parsed.subjects && !parsed.tasks) {
        throw new Error('That file is not a PaulPlan backup.')
      }

      const base = userPath(user.uid)
      let restored = 0

      for (const name of RESTORE_COLLECTIONS) {
        const docs = (parsed[name] as Array<Record<string, unknown>> | undefined) ?? []
        for (const entry of docs) {
          const { id, ...data } = entry
          if (!id) continue
          const { updatedAt: _updatedAt, createdAt: _createdAt, ...rest } = data
          await writeDoc(`${base}/${name}/${id}`, rest)
          restored += 1
        }
      }

      const metaDocs = (parsed.meta as Array<Record<string, unknown>> | undefined) ?? []
      for (const entry of metaDocs) {
        const { id, ...data } = entry
        if (!id) continue
        const { updatedAt: _updatedAt, createdAt: _createdAt, ...rest } = data
        await writeDoc(`${base}/meta/${id}`, rest)
        restored += 1
      }

      toast({
        title: `Restored ${restored} documents`,
        description: 'Merged with what was already on this account.',
        tone: 'success',
      })
    } catch (cause) {
      console.error(cause)
      toast({
        title: 'Could not restore that backup',
        description: cause instanceof Error ? cause.message : undefined,
        tone: 'danger',
      })
    } finally {
      if (restoreRef.current) restoreRef.current.value = ''
      setBusy(null)
    }
  }

  async function saveTerm() {
    if (!profilePath) return
    await updateProfileDoc(
      {
        termName: termName.trim(),
        termStart: termStart || null,
        termEnd: termEnd || null,
      },
      'Term saved',
    )
  }

  async function archiveTerm() {
    if (!user) return
    if (
      !window.confirm(
        'Archive this term? Active subjects and every task will be hidden, and the weekly timetable will be cleared. Study sessions and training history are kept.',
      )
    ) {
      return
    }

    setBusy('archive')
    try {
      const base = userPath(user.uid)
      const [subjects, tasks, classes] = await Promise.all([
        fetchAll<Record<string, unknown>>(`${base}/subjects`),
        fetchAll<Record<string, unknown>>(`${base}/tasks`),
        fetchAll<Record<string, unknown>>(`${base}/classes`),
      ])

      for (const subject of subjects) {
        await patchDoc(`${base}/subjects`, String(subject.id), { archived: true })
      }
      for (const task of tasks) {
        await patchDoc(`${base}/tasks`, String(task.id), { archived: true })
      }
      for (const entry of classes) {
        await removeDoc(`${base}/classes`, String(entry.id))
      }

      toast({ title: 'Term archived', description: 'Start fresh when the next one begins.', tone: 'success' })
    } catch (cause) {
      console.error(cause)
      toast({ title: 'Could not archive the term', tone: 'danger' })
    } finally {
      setBusy(null)
    }
  }

  async function restoreArchived() {
    if (!user) return
    setBusy('unarchive')
    try {
      const base = userPath(user.uid)
      const [subjects, tasks] = await Promise.all([
        fetchAll<Record<string, unknown>>(`${base}/subjects`),
        fetchAll<Record<string, unknown>>(`${base}/tasks`),
      ])
      for (const subject of subjects) {
        if (subject.archived) {
          await patchDoc(`${base}/subjects`, String(subject.id), { archived: false })
        }
      }
      for (const task of tasks) {
        if (task.archived) {
          await patchDoc(`${base}/tasks`, String(task.id), { archived: false })
        }
      }
      toast({ title: 'Archived items restored', tone: 'success' })
    } catch (cause) {
      console.error(cause)
      toast({ title: 'Could not restore archived items', tone: 'danger' })
    } finally {
      setBusy(null)
    }
  }

  async function enableBrowserNotifications() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      toast({ title: 'This browser has no notification support', tone: 'danger' })
      return
    }
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') {
      toast({ title: 'Notifications were not allowed', tone: 'danger' })
      return
    }
    await updateProfileDoc(
      {
        notifications: {
          ...(meta.notifications ?? {
            enabled: true,
            leadMinutes: 10,
            sound: true,
            vibrate: true,
          }),
          browser: true,
        },
      },
      'Browser notifications enabled',
    )
  }

  async function deleteAccount() {
    if (!user) return
    setBusy('delete')
    try {
      const current = auth().currentUser
      if (!current) throw new Error('You are not signed in.')

      const hasPassword = current.providerData.some((provider) => provider.providerId === 'password')
      if (!hasPassword) {
        throw new Error('Sign in with email and password to delete the account in-app.')
      }
      if (!current.email) throw new Error('This account has no email address.')

      await reauthenticateWithCredential(
        current,
        EmailAuthProvider.credential(current.email, deletePassword),
      )

      const base = userPath(user.uid)
      for (const name of RESTORE_COLLECTIONS) {
        const docs = await fetchAll<Record<string, unknown>>(`${base}/${name}`)
        for (const entry of docs) {
          await removeDoc(`${base}/${name}`, String(entry.id))
        }
      }
      const metaDocs = await fetchAll<Record<string, unknown>>(`${base}/meta`)
      for (const entry of metaDocs) {
        await removeDoc(`${base}/meta`, String(entry.id))
      }
      await removeDoc('users', user.uid)
      await deleteUser(current)

      setDeleteOpen(false)
      toast({ title: 'Account deleted', tone: 'success' })
      router.replace('/login')
    } catch (cause) {
      console.error(cause)
      const code =
        typeof cause === 'object' && cause !== null && 'code' in cause
          ? String((cause as { code: unknown }).code)
          : ''
      toast({
        title:
          code === 'auth/wrong-password' || code === 'auth/invalid-credential'
            ? 'That password is not right'
            : 'Could not delete the account',
        description: cause instanceof Error ? cause.message : undefined,
        tone: 'danger',
      })
    } finally {
      setBusy(null)
    }
  }

  const loading = profile.loading || alarms.loading

  return (
    <div className="space-y-10">
      <PageHeader title="Settings" icon={<SettingsIcon size={20} />} description="Account, preferences, connections, and your data." />

      <div className="flex flex-wrap gap-2">
        {SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={section === item.id}
            onClick={() => setSection(item.id)}
            className={cn(
              'rounded-chip border px-3 py-1.5 text-sm font-medium transition-colors duration-fast',
              section === item.id
                ? 'border-accent bg-accent-subtle text-accent-text'
                : 'border-border bg-surface text-ink-muted hover:text-ink',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {profile.error ? (
        <div className="mb-4">
          <ErrorNote error={profile.error} what="your settings" />
        </div>
      ) : null}

      <section aria-labelledby="account" hidden={section !== 'account'}>
        <h2 id="account" className="mb-3 text-base font-medium text-ink">
          Account
        </h2>
        <Card className="divide-y divide-border">
          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
            <Field label="Display name" htmlFor="display-name" className="flex-1">
              <Input
                id="display-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Your name"
              />
            </Field>
            <Button onClick={saveName} disabled={busy === 'name' || name.trim() === (user.displayName ?? '')}>
              Save
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 p-4">
            <div>
              <p className="text-sm text-ink">Signed in as</p>
              <p className="text-sm text-ink-muted">{user.email}</p>
            </div>
            <Button
              variant="secondary"
              onClick={async () => {
                await signOutNow()
                router.replace('/login')
              }}
            >
              Sign out
            </Button>
          </div>
        </Card>
      </section>

      <section aria-labelledby="appearance" hidden={section !== 'appearance'}>
        <h2 id="appearance" className="mb-3 text-base font-medium text-ink">
          Appearance
        </h2>
        <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-ink">Theme</p>
            <p className="text-sm text-ink-muted">
              Follows your device unless you choose otherwise.
            </p>
          </div>
          <Segmented<ThemeMode>
            label="Theme"
            value={mode}
            onChange={(next) => {
              setMode(next)
              void updateProfileDoc({ theme: next }, 'Theme saved')
            }}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </Card>
      </section>

      <section aria-labelledby="connections" hidden={section !== 'connections'}>
        <h2 id="connections" className="mb-3 text-base font-medium text-ink">
          Connections
        </h2>
        <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink">Garmin</p>
            <p className="mt-0.5 text-sm leading-relaxed text-ink-muted">
              {garmin.item?.enabled
                ? `Connected · last sync ${lastSyncText(garmin.item.lastSyncAt)}${
                    garmin.item.lastImported ? ` · ${garmin.item.lastImported} new` : ''
                  }`
                : 'Connect your Personal API key in the Android app → Settings → Garmin. The key stays on the phone.'}
            </p>
            {garmin.item?.enabled ? (
              <p className="mt-1 text-xs text-ink-muted">
                {garmin.item.healthLastSyncAt
                  ? `Health · ${garmin.item.healthDays ?? 0} days synced`
                  : 'Health · waiting for the next sync'}
                {garmin.item.healthError ? ` · ${garmin.item.healthError}` : ''}
              </p>
            ) : null}
          </div>
          {garmin.item?.enabled ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={requestGarminSync}
              disabled={requesting}
            >
              {requesting ? 'Requesting…' : 'Sync now via phone'}
            </Button>
          ) : null}
        </Card>
      </section>

      <section aria-labelledby="term" hidden={section !== 'term'}>
        <h2 id="term" className="mb-3 text-base font-medium text-ink">
          Term
        </h2>
        <Card className="p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Name" htmlFor="term-name">
              <Input
                id="term-name"
                value={termName}
                onChange={(event) => setTermName(event.target.value)}
                placeholder="Semester 5"
              />
            </Field>
            <Field label="Starts" htmlFor="term-start">
              <Input
                id="term-start"
                type="date"
                value={termStart}
                onChange={(event) => setTermStart(event.target.value)}
              />
            </Field>
            <Field label="Ends" htmlFor="term-end">
              <Input
                id="term-end"
                type="date"
                value={termEnd}
                onChange={(event) => setTermEnd(event.target.value)}
              />
            </Field>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-ink-muted">
              {termState(meta) === 'before'
                ? 'The term has not started. Weekly classes are hidden on Today.'
                : termState(meta) === 'after'
                  ? 'The term has ended. Weekly classes are hidden on Today.'
                  : termState(meta) === 'active'
                    ? 'In term. Classes follow your weekly timetable.'
                    : 'No dates set. Classes always show.'}
            </p>
            <Button onClick={saveTerm} disabled={busy !== null}>
              Save term
            </Button>
          </div>

          <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-ink">Archive this term</p>
              <p className="text-sm text-ink-muted">
                Hide all subjects and tasks, and clear the weekly timetable. History is kept.
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={restoreArchived} disabled={busy === 'unarchive'}>
                Restore archived
              </Button>
              <Button variant="danger" onClick={archiveTerm} disabled={busy === 'archive'}>
                {busy === 'archive' ? 'Archiving…' : 'Archive term'}
              </Button>
            </div>
          </div>
        </Card>
      </section>

      <section aria-labelledby="alarms" hidden={section !== 'alarms'}>
        <h2 id="alarms" className="mb-3 text-base font-medium text-ink">
          Alarms
        </h2>
        <Card className="p-4">
          <p className="rounded-chip border border-border bg-canvas p-3 text-sm leading-relaxed text-ink-secondary">
            Alarms run on your Android phone, even offline or after a reboot. This browser has no
            background delivery — it only shows a banner while a tab is open.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="Title" htmlFor="alarm-title">
              <Input
                id="alarm-title"
                value={alarmTitle}
                onChange={(event) => setAlarmTitle(event.target.value)}
                placeholder="Wake up"
              />
            </Field>

            <Field label="Repeat" htmlFor="alarm-repeat">
              <Select
                id="alarm-repeat"
                value={alarmRecurrence}
                onChange={(event) =>
                  setAlarmRecurrence(event.target.value as 'daily' | 'weekly')
                }
              >
                <option value="daily">Every day</option>
                <option value="weekly">Every week</option>
              </Select>
            </Field>

            {alarmRecurrence === 'weekly' ? (
              <Field label="Day" htmlFor="alarm-day">
                <Select
                  id="alarm-day"
                  value={alarmDay}
                  onChange={(event) => setAlarmDay(event.target.value)}
                >
                  {DAY_LONG.map((label, index) => (
                    <option key={label} value={index + 1}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : null}

            <Field label="Time" htmlFor="alarm-time">
              <Input
                id="alarm-time"
                type="time"
                value={alarmTime}
                onChange={(event) => setAlarmTime(event.target.value)}
              />
            </Field>

            <Field label="Heads-up" htmlFor="alarm-lead">
              <Select
                id="alarm-lead"
                value={alarmLead}
                onChange={(event) => setAlarmLead(event.target.value)}
              >
                <option value="0">At the time</option>
                <option value="5">5 minutes before</option>
                <option value="10">10 minutes before</option>
                <option value="15">15 minutes before</option>
                <option value="30">30 minutes before</option>
              </Select>
            </Field>
          </div>

          <div className="mt-3">
            <Button onClick={addAlarm} disabled={busy === 'alarm'}>
              Add alarm
            </Button>
          </div>

          <div className="mt-6 border-t border-border pt-4">
            {loading ? (
              <Skeleton className="h-12 w-full" />
            ) : alarms.items.length === 0 ? (
              <p className="text-sm text-ink-muted">No alarms yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {alarms.items.map((alarm) => (
                  <li key={alarm.id} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{alarm.title}</p>
                      <p className="text-xs text-ink-muted">
                        {alarm.recurrence === 'weekly' ? `Weekly · ${DAY_LONG[(alarm.dayOfWeek ?? 1) - 1]}` : 'Daily'}
                        {alarm.timeMinutes != null ? ` · ${minutesToTimeInput(alarm.timeMinutes)}` : ''}
                        {alarm.leadMinutes > 0 ? ` · ${alarm.leadMinutes} min early` : ''}
                      </p>
                    </div>
                    {alarm.enabled ? (
                      <Badge tone="accent">On</Badge>
                    ) : (
                      <Badge tone="neutral">Off</Badge>
                    )}
                    <Button variant="ghost" size="sm" onClick={() => toggleAlarm(alarm)}>
                      {alarm.enabled ? 'Disable' : 'Enable'}
                    </Button>
                    <Button variant="ghost" size="sm" className="text-danger" onClick={() => deleteAlarm(alarm)}>
                      Delete
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </section>

      <section aria-labelledby="reminders" hidden={section !== 'appearance'}>
        <h2 id="reminders" className="mb-3 text-base font-medium text-ink">
          Reminder defaults
        </h2>
        <Card className="flex flex-col gap-3 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-ink">Class heads-up</p>
              <p className="text-sm text-ink-muted">
                How early a class reminder appears. Used on the web and for new phone alarms.
              </p>
            </div>
            <Select
              aria-label="Class reminder lead time"
              className="w-48"
              value={String(leadMinutes)}
              onChange={(event) =>
                void updateProfileDoc(
                  {
                    notifications: {
                      ...(meta.notifications ?? {
                        enabled: true,
                        sound: true,
                        vibrate: true,
                      }),
                      leadMinutes: Number(event.target.value),
                    },
                  },
                  'Reminder default saved',
                )
              }
            >
              <option value="0">At the time</option>
              <option value="5">5 minutes before</option>
              <option value="10">10 minutes before</option>
              <option value="15">15 minutes before</option>
              <option value="30">30 minutes before</option>
            </Select>
          </div>

          <div className="flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-ink">Browser notifications</p>
              <p className="text-sm text-ink-muted">
                Show a desktop notification while a PaulPlan tab is open. Phones still fire alarms.
              </p>
            </div>
            {meta.notifications?.browser && typeof Notification !== 'undefined' && Notification.permission === 'granted' ? (
              <Badge tone="success">Enabled</Badge>
            ) : (
              <Button variant="secondary" onClick={enableBrowserNotifications} disabled={busy !== null}>
                Enable
              </Button>
            )}
          </div>
        </Card>
      </section>

      <section aria-labelledby="timezone" hidden={section !== 'appearance'}>
        <h2 id="timezone" className="mb-3 text-base font-medium text-ink">
          Timezone
        </h2>
        <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-ink">{meta.timezone ?? 'UTC'}</p>
            <p className="text-sm text-ink-muted">
              This browser thinks you are in {detectedZone}.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => updateProfileDoc({ timezone: detectedZone }, 'Timezone updated')}
            disabled={busy !== null}
          >
            Use {detectedZone}
          </Button>
        </Card>
      </section>

      <section aria-labelledby="data" hidden={section !== 'data'}>
        <h2 id="data" className="mb-3 text-base font-medium text-ink">
          Your data
        </h2>
        <Card className="divide-y divide-border">
          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-ink">Back up everything</p>
              <p className="text-sm text-ink-muted">
                Subjects, classes, tasks, sessions, health, alarms and settings as JSON.
              </p>
            </div>
            <Button variant="secondary" onClick={exportData} disabled={busy === 'export'}>
              {busy === 'export' ? 'Preparing…' : 'Download JSON'}
            </Button>
          </div>

          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-ink">Restore a backup</p>
              <p className="text-sm text-ink-muted">
                Merge a PaulPlan JSON export into this account. Existing documents with the same id
                are replaced.
              </p>
            </div>
            <div>
              <input
                ref={restoreRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) void restoreData(file)
                }}
              />
              <Button
                variant="secondary"
                onClick={() => restoreRef.current?.click()}
                disabled={busy === 'restore'}
              >
                {busy === 'restore' ? 'Restoring…' : 'Choose file'}
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-ink">Delete account</p>
              <p className="text-sm text-ink-muted">
                Permanently delete your PaulPlan data and sign-in. This cannot be undone.
              </p>
            </div>
            <Button variant="danger" onClick={() => setDeleteOpen(true)}>
              Delete account
            </Button>
          </div>
        </Card>
      </section>

      <p className="text-xs leading-relaxed text-ink-muted">
        PaulPlan v0.1 · Firestore Spark plan · no server, no analytics.
      </p>

      <Dialog
        open={deleteOpen}
        onClose={() => {
          setDeleteOpen(false)
          setDeletePassword('')
        }}
        title="Delete your account?"
        description="Every subject, class, task, session and setting will be deleted. This cannot be undone."
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setDeleteOpen(false)
                setDeletePassword('')
              }}
              disabled={busy === 'delete'}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={deleteAccount}
              disabled={busy === 'delete' || deletePassword.length === 0}
            >
              {busy === 'delete' ? 'Deleting…' : 'Delete everything'}
            </Button>
          </>
        }
      >
        <Field label="Confirm your password" htmlFor="delete-password">
          <Input
            id="delete-password"
            type="password"
            autoComplete="current-password"
            value={deletePassword}
            onChange={(event) => setDeletePassword(event.target.value)}
          />
        </Field>
      </Dialog>
    </div>
  )
}
