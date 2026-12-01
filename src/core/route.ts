/**
 * 路线推进（纯函数）：节点状态、推进、岔路选择、上一站/下一站。
 * 路线是有向图：普通节点用 next 指向下一站，岔路节点用 choice.options[].to 分叉。
 */
import type { Route } from './types'

export interface RouteProgress {
  currentNodeId: string
  completedNodeIds: string[]
  /** 岔路选择：forkNodeId -> 选择的分支起点 */
  choices: Record<string, string>
  /** 岔路已完成但还没选方向 */
  pendingChoiceNodeId: string | null
  badges: string[]
}

export type NodeStatus = 'done' | 'current' | 'pending' | 'locked'

export type CompleteOutcome =
  | { kind: 'too_short'; minMinutes: number }
  | { kind: 'replay' }
  | { kind: 'advanced'; nextNodeId: string }
  | { kind: 'choice'; forkId: string }
  | { kind: 'chapter'; badge?: string }

export function initialProgress(route: Route): RouteProgress {
  return {
    currentNodeId: route.startNodeId,
    completedNodeIds: [],
    choices: {},
    pendingChoiceNodeId: null,
    badges: []
  }
}

/** 从 start 沿 next / 已选择的分支往下走，得到一条链 */
export function chainFrom(route: Route, start: string, choices: Record<string, string>): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  let id: string | undefined = start
  while (id && !seen.has(id) && route.nodes[id]) {
    seen.add(id)
    out.push(id)
    const node: Route['nodes'][string] = route.nodes[id]
    id = node.choice ? choices[id] : node.next
  }
  return out
}

/** 用户当前所走的路径（未选方向时停在岔路口） */
export function pathOf(route: Route, p: RouteProgress): string[] {
  return chainFrom(route, route.startNodeId, p.choices)
}

/** 路线面板的展示顺序：主干 → 岔路 → 各分支依次展开 */
export function listOrder(route: Route): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const walk = (start: string | undefined) => {
    let id = start
    while (id && !seen.has(id) && route.nodes[id]) {
      seen.add(id)
      out.push(id)
      const node = route.nodes[id]
      if (node.choice) {
        node.choice.options.forEach(o => walk(o.to))
        return
      }
      id = node.next
    }
  }
  walk(route.startNodeId)
  return out
}

export function nodeStatus(p: RouteProgress, nodeId: string): NodeStatus {
  if (p.pendingChoiceNodeId === nodeId) return 'pending'
  if (!p.pendingChoiceNodeId && p.currentNodeId === nodeId) return 'current'
  if (p.completedNodeIds.includes(nodeId)) return 'done'
  return 'locked'
}

/** 可以前往（重游或继续）的节点 */
export function isVisitable(p: RouteProgress, nodeId: string): boolean {
  return nodeStatus(p, nodeId) !== 'locked'
}

/** 没选方向之前不能开始下一次专注 */
export function canStartFocus(p: RouteProgress): boolean {
  return !p.pendingChoiceNodeId
}

export function firstIncomplete(route: Route, p: RouteProgress, from: string): string {
  const chain = chainFrom(route, from, p.choices)
  return chain.find(id => !p.completedNodeIds.includes(id)) ?? chain[chain.length - 1]
}

/**
 * 一次专注结束后尝试推进。
 * 只有在"当前节点"上、并且时长 ≥ minMinutes 才推进；其它情况只计修为。
 */
export function completeNode(
  route: Route,
  p: RouteProgress,
  nodeId: string,
  minutes: number
): { progress: RouteProgress; outcome: CompleteOutcome } {
  const node = route.nodes[nodeId]
  if (!node) throw new Error(`unknown node ${nodeId}`)
  if (minutes < node.minMinutes) return { progress: p, outcome: { kind: 'too_short', minMinutes: node.minMinutes } }
  if (nodeId !== p.currentNodeId || p.pendingChoiceNodeId) return { progress: p, outcome: { kind: 'replay' } }

  const completedNodeIds = p.completedNodeIds.includes(nodeId) ? p.completedNodeIds : [...p.completedNodeIds, nodeId]

  if (node.choice) {
    return {
      progress: { ...p, completedNodeIds, pendingChoiceNodeId: nodeId },
      outcome: { kind: 'choice', forkId: nodeId }
    }
  }
  if (node.next) {
    return {
      progress: { ...p, completedNodeIds, currentNodeId: node.next },
      outcome: { kind: 'advanced', nextNodeId: node.next }
    }
  }
  const badges = node.badge && !p.badges.includes(node.badge) ? [...p.badges, node.badge] : p.badges
  return { progress: { ...p, completedNodeIds, badges }, outcome: { kind: 'chapter', badge: node.badge } }
}

/**
 * 选择（或改走）岔路方向。两条分支的进度各自保留：
 * 改走另一条时，从那条分支第一个未完成的节点继续。
 */
export function chooseBranch(route: Route, p: RouteProgress, forkId: string, to: string): RouteProgress {
  const fork = route.nodes[forkId]
  if (!fork?.choice?.options.some(o => o.to === to)) throw new Error(`invalid branch ${forkId} -> ${to}`)
  if (!p.completedNodeIds.includes(forkId)) throw new Error(`fork ${forkId} not completed`)
  const next: RouteProgress = { ...p, choices: { ...p.choices, [forkId]: to }, pendingChoiceNodeId: null }
  return { ...next, currentNodeId: firstIncomplete(route, next, to) }
}

/** 路线模式下的"上一站 / 下一站"：只在当前路径上已解锁的节点之间移动 */
export function neighbor(route: Route, p: RouteProgress, fromNodeId: string, dir: -1 | 1): string | null {
  const visitable = pathOf(route, p).filter(id => isVisitable(p, id))
  const i = visitable.indexOf(fromNodeId)
  if (i < 0) return null
  return visitable[i + dir] ?? null
}

/** 本章进度：当前路径上已完成数 / 路径总长（按完整走到终点计算） */
export function chapterProgress(route: Route, p: RouteProgress): { done: number; total: number } {
  const total = chainFrom(route, route.startNodeId, fillChoices(route, p.choices)).length
  const done = pathOf(route, p).filter(id => p.completedNodeIds.includes(id)).length
  return { done, total }
}

/** 未选择的岔路默认取第一个选项，用于估算总长度 */
function fillChoices(route: Route, choices: Record<string, string>): Record<string, string> {
  const filled = { ...choices }
  for (const node of Object.values(route.nodes)) {
    if (node.choice && !filled[node.id]) filled[node.id] = node.choice.options[0].to
  }
  return filled
}
