/**
 * 修为、境界与统计（纯函数）。
 * 修为全局只累计一份；各路线只是换一种叫法显示。
 * 除了汇总数字，还保存每次专注的记录，以后做账号同步时可以按记录合并。
 */
import type { Realm, Route } from './types'
import type { RouteProgress } from './route'

export type RecordResult = 'complete' | 'abandon' | 'expired'

export interface FocusRecord {
  id: string
  startedAt: number
  endedAt: number
  minutes: number
  durationMin: number
  result: RecordResult
  mode: 'roam' | 'route'
  routeId?: string
  nodeId?: string
}

export interface Progress {
  cultivationMinutes: number
  routes: Record<string, RouteProgress>
  records: FocusRecord[]
  viewedSceneIds: string[]
}

const MAX_RECORDS = 2000

export function emptyProgress(): Progress {
  return { cultivationMinutes: 0, routes: {}, records: [], viewedSceneIds: [] }
}

export function addRecord(p: Progress, rec: FocusRecord): Progress {
  const records = [...p.records, rec].slice(-MAX_RECORDS)
  return { ...p, cultivationMinutes: p.cultivationMinutes + Math.max(0, rec.minutes), records }
}

export function dayKey(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function todayStats(records: FocusRecord[], now: number): { minutes: number; completed: number } {
  const key = dayKey(now)
  let minutes = 0
  let completed = 0
  for (const r of records) {
    if (dayKey(r.endedAt) !== key) continue
    minutes += r.minutes
    if (r.result === 'complete') completed++
  }
  return { minutes, completed }
}

/** 累计专注天数（不做连续打卡） */
export function activeDays(records: FocusRecord[]): number {
  return new Set(records.filter(r => r.minutes > 0).map(r => dayKey(r.endedAt))).size
}

export interface RealmInfo {
  index: number
  realm: Realm
  next: Realm | null
  /** 到下一境界的进度 0–1 */
  ratio: number
}

export function realmOf(realms: Realm[], minutes: number): RealmInfo {
  const sorted = [...realms].sort((a, b) => a.minMinutes - b.minMinutes)
  let index = 0
  sorted.forEach((r, i) => {
    if (minutes >= r.minMinutes) index = i
  })
  const realm = sorted[index]
  const next = sorted[index + 1] ?? null
  const ratio = next ? (minutes - realm.minMinutes) / (next.minMinutes - realm.minMinutes) : 1
  return { index, realm, next, ratio: Math.min(1, Math.max(0, ratio)) }
}

/** 按路线叫法显示，例如"旅人 · 425 里程"；不在路线时显示境界 */
export function realmLabel(info: RealmInfo, minutes: number, route?: Route | null): string {
  if (route) return `${route.levelNames[info.index] ?? info.realm.title} · ${minutes} ${route.unitLabel}`
  return `${info.realm.title} · ${minutes} 修为`
}
