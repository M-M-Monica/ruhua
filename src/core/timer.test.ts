import { describe, expect, it } from 'vitest'
import { createSession, elapsedMinutes, formatClock, isFinished, MAX_PAUSE_MS, pause, recover, remainingMs, resume } from './timer'

const MIN = 60_000
const base = { kind: 'focus' as const, mode: 'roam' as const, sceneId: 's1' }

describe('timer', () => {
  it('按时间戳计算剩余时间', () => {
    const s = createSession({ ...base, minutes: 25 }, 0)
    expect(remainingMs(s, 10 * MIN)).toBe(15 * MIN)
    expect(isFinished(s, 25 * MIN)).toBe(true)
    expect(remainingMs(s, 40 * MIN)).toBe(0)
  })

  it('暂停期间不计时', () => {
    let s = createSession({ ...base, minutes: 25 }, 0)
    s = pause(s, 10 * MIN)
    expect(remainingMs(s, 20 * MIN)).toBe(15 * MIN)
    s = resume(s, 20 * MIN)
    expect(remainingMs(s, 25 * MIN)).toBe(10 * MIN)
    expect(elapsedMinutes(s, 25 * MIN)).toBe(15)
  })

  it('关闭页面不到 30 分钟：询问是否继续', () => {
    const s = pause(createSession({ ...base, minutes: 25 }, 0), 5 * MIN, 'closed')
    expect(recover(s, 5 * MIN + MAX_PAUSE_MS - 1)).toBe('prompt')
  })

  it('关闭页面超过 30 分钟：自动结束', () => {
    const s = pause(createSession({ ...base, minutes: 25 }, 0), 5 * MIN, 'closed')
    expect(recover(s, 5 * MIN + MAX_PAUSE_MS + 1)).toBe('expired')
  })

  it('计时在运行中走完：直接完成', () => {
    const s = createSession({ ...base, minutes: 25 }, 0)
    expect(recover(s, 26 * MIN)).toBe('complete')
    expect(recover(s, 3 * MIN)).toBe('restore')
  })

  it('格式化时钟', () => {
    expect(formatClock(25 * MIN)).toBe('25:00')
    expect(formatClock(61_500)).toBe('01:02')
    expect(formatClock(-5)).toBe('00:00')
  })
})
