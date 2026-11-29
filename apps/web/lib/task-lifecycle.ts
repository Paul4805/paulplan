import { increment, serverTimestamp, setDoc, Timestamp, doc, getDoc } from 'firebase/firestore'

import { fetchAll, patchDoc, removeDoc, userPath } from './db'
import { db } from './firebase'
import type { Task } from './types'

const HOUR_MS = 60 * 60 * 1000
const ARCHIVE_AFTER_MS = 24 * HOUR_MS
const DELETE_AFTER_MS = 30 * 24 * HOUR_MS

export type TaskLifecycleAction = 'keep' | 'archive' | 'delete'

export function taskLifecycleAction(
  completedAt: number | null,
  archived: boolean,
  now = Date.now(),
): TaskLifecycleAction {
  if (completedAt === null) return 'keep'
  const age = now - completedAt
  if (age >= DELETE_AFTER_MS) return 'delete'
  if (age >= ARCHIVE_AFTER_MS && !archived) return 'archive'
  return 'keep'
}

function statsPath(uid: string): string {
  return userPath(uid, 'meta/taskStats')
}

/** Creates the all-time completed counter once, seeded from existing done tasks. */
export async function ensureTaskStats(uid: string): Promise<number> {
  const statsRef = doc(db(), statsPath(uid))
  const snapshot = await getDoc(statsRef)
  if (snapshot.exists()) {
    return Number(snapshot.data().totalCompleted ?? 0)
  }

  const tasks = await fetchAll<Task>(userPath(uid, 'tasks'))
  const count = tasks.filter((task) => task.status === 'done').length
  await setDoc(
    statsRef,
    { totalCompleted: count, updatedAt: serverTimestamp() },
    { merge: true },
  )
  return count
}

export async function adjustTaskStats(uid: string, delta: number): Promise<void> {
  if (delta === 0) return
  await ensureTaskStats(uid)
  await setDoc(
    doc(db(), statsPath(uid)),
    { totalCompleted: increment(delta), updatedAt: serverTimestamp() },
    { merge: true },
  )
}

/**
 * Changes a task's status while keeping the all-time completed counter honest.
 * Reopening a task clears its archive flags so it becomes visible again.
 */
export async function changeTaskStatus(
  uid: string,
  task: Task,
  status: Task['status'],
  extra: Record<string, unknown> = {},
): Promise<void> {
  if (status !== task.status) await ensureTaskStats(uid)

  await patchDoc(userPath(uid, 'tasks'), task.id, {
    status,
    completedAt: status === 'done' ? Timestamp.now() : null,
    archived: false,
    archivedAt: null,
    ...extra,
  })

  if (status === task.status) return
  if (status === 'done') {
    await adjustTaskStats(uid, 1)
  } else if (task.status === 'done') {
    await adjustTaskStats(uid, -1)
  }
}

/**
 * Archives done tasks after 24h and deletes them after 30 days. Runs on load
 * and hourly while a tab is open; Firestore queues the writes offline.
 */
export async function runTaskMaintenance(uid: string): Promise<void> {
  await ensureTaskStats(uid)

  const path = userPath(uid, 'tasks')
  const tasks = await fetchAll<Task>(path)
  const now = Date.now()

  for (const task of tasks) {
    if (task.status !== 'done' || !task.completedAt) continue

    const action = taskLifecycleAction(task.completedAt.toMillis(), Boolean(task.archived), now)
    if (action === 'archive') {
      await patchDoc(path, task.id, {
        archived: true,
        archivedAt: Timestamp.now(),
      })
    } else if (action === 'delete') {
      if (task.alarmId) {
        await removeDoc(userPath(uid, 'alarms'), task.alarmId).catch(() => undefined)
      }
      await removeDoc(path, task.id)
    }
  }
}
