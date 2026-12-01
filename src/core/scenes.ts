/** 漫游：筛选与随机换景（纯函数） */
import type { Dimension, Scene } from './types'
import type { Progress } from './progress'

export type Filters = Partial<Record<Dimension, string>>

export function matchScenes(scenes: Scene[], filters: Filters): Scene[] {
  const active = Object.entries(filters).filter(([, v]) => v) as [Dimension, string][]
  return scenes.filter(s => active.every(([dim, v]) => s.tags[dim] === v))
}

/** 路线节点场景：完成该节点后才在漫游中解锁 */
export function isSceneUnlocked(scene: Scene, progress: Progress): boolean {
  if (!scene.unlock) return true
  const rp = progress.routes[scene.unlock.routeId]
  return !!rp && rp.completedNodeIds.includes(scene.unlock.nodeId)
}

/**
 * 从候选中随机挑一个，尽量避开当前和最近看过的场景。
 * 候选太少时放宽限制，至少不和当前场景重复。
 */
export function pickRandom(
  pool: Scene[],
  currentId: string | null,
  recentIds: string[],
  rng: () => number = Math.random
): Scene | null {
  if (pool.length === 0) return null
  const fresh = pool.filter(s => s.id !== currentId && !recentIds.includes(s.id))
  const notCurrent = pool.filter(s => s.id !== currentId)
  const candidates = fresh.length ? fresh : notCurrent.length ? notCurrent : pool
  return candidates[Math.floor(rng() * candidates.length)]
}
