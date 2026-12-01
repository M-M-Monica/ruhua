/**
 * 专注计时（纯函数）。
 * 剩余时间 = 时长 − 已累计 − (现在 − 最近一次开始/继续的时间)。
 * 不依赖 setInterval 累加，切到后台、刷新页面都不会算错。
 */

export type SessionKind = 'focus' | 'break'
export type SessionState = 'running' | 'paused'
export type PauseReason = 'manual' | 'closed'

export interface FocusSession {
  id: string
  kind: SessionKind
  mode: 'roam' | 'route'
  sceneId: string
  routeId?: string
  nodeId?: string
  durationSec: number
  accumulatedMs: number
  state: SessionState
  lastResumeAt: number | null
  pausedAt: number | null
  pauseReason: PauseReason | null
  startedAt: number
}

/** 暂停或关闭页面超过 30 分钟，本次专注自动结束 */
export const MAX_PAUSE_MS = 30 * 60 * 1000

export function createSession(
  opts: Pick<FocusSession, 'kind' | 'mode' | 'sceneId' | 'routeId' | 'nodeId'> & { minutes: number },
  now: number
): FocusSession {
  return {
    id: `s_${now.toString(36)}`,
    kind: opts.kind,
    mode: opts.mode,
    sceneId: opts.sceneId,
    routeId: opts.routeId,
    nodeId: opts.nodeId,
    durationSec: Math.round(opts.minutes * 60),
    accumulatedMs: 0,
    state: 'running',
    lastResumeAt: now,
    pausedAt: null,
    pauseReason: null,
    startedAt: now
  }
}

export function elapsedMs(s: FocusSession, now: number): number {
  const live = s.state === 'running' && s.lastResumeAt != null ? Math.max(0, now - s.lastResumeAt) : 0
  return Math.min(s.durationSec * 1000, s.accumulatedMs + live)
}

export function remainingMs(s: FocusSession, now: number): number {
  return s.durationSec * 1000 - elapsedMs(s, now)
}

export function isFinished(s: FocusSession, now: number): boolean {
  return remainingMs(s, now) <= 0
}

/** 计入修为的分钟数（向下取整） */
export function elapsedMinutes(s: FocusSession, now: number): number {
  return Math.floor(elapsedMs(s, now) / 60000)
}

export function pause(s: FocusSession, now: number, reason: PauseReason = 'manual'): FocusSession {
  if (s.state !== 'running') return reason === 'closed' ? { ...s, pauseReason: 'closed' } : s
  return {
    ...s,
    accumulatedMs: elapsedMs(s, now),
    state: 'paused',
    lastResumeAt: null,
    pausedAt: now,
    pauseReason: reason
  }
}

export function resume(s: FocusSession, now: number): FocusSession {
  if (s.state === 'running') return s
  return { ...s, state: 'running', lastResumeAt: now, pausedAt: null, pauseReason: null }
}

export function pauseExpired(s: FocusSession, now: number): boolean {
  return s.state === 'paused' && s.pausedAt != null && now - s.pausedAt > MAX_PAUSE_MS
}

/**
 * 页面重新打开时如何处理上次的会话：
 * - complete：计时在页面开着时已经走完（例如后台标签页）
 * - expired：暂停或关闭超过 30 分钟，自动结束并记录
 * - prompt：关闭页面不到 30 分钟，询问"继续？"
 * - restore：直接恢复（手动暂停中 / 仍在计时）
 */
export type Recovery = 'complete' | 'expired' | 'prompt' | 'restore'

export function recover(s: FocusSession, now: number): Recovery {
  if (isFinished(s, now)) return 'complete'
  if (pauseExpired(s, now)) return 'expired'
  if (s.state === 'paused' && s.pauseReason === 'closed') return 'prompt'
  return 'restore'
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
