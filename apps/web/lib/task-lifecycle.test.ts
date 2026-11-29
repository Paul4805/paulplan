import { describe, expect, it } from 'vitest'

import { taskLifecycleAction } from './task-lifecycle'

const HOUR = 60 * 60 * 1000
const now = 1_800_000_000_000

describe('task lifecycle', () => {
  it('keeps a recently completed task visible', () => {
    expect(taskLifecycleAction(now - HOUR, false, now)).toBe('keep')
  })

  it('archives after 24 hours', () => {
    expect(taskLifecycleAction(now - 24 * HOUR, false, now)).toBe('archive')
    expect(taskLifecycleAction(now - 25 * HOUR, false, now)).toBe('archive')
  })

  it('does not archive twice', () => {
    expect(taskLifecycleAction(now - 25 * HOUR, true, now)).toBe('keep')
  })

  it('deletes after 30 days', () => {
    expect(taskLifecycleAction(now - 30 * 24 * HOUR, true, now)).toBe('delete')
    expect(taskLifecycleAction(now - 31 * 24 * HOUR, true, now)).toBe('delete')
  })

  it('ignores tasks that were never completed', () => {
    expect(taskLifecycleAction(null, true, now)).toBe('keep')
  })
})
