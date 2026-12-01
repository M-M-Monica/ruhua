import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Catalog } from './types'
import { validateCatalog } from './catalog'
import {
  canStartFocus,
  chapterProgress,
  chooseBranch,
  completeNode,
  initialProgress,
  listOrder,
  neighbor,
  nodeStatus,
  pathOf,
  type RouteProgress
} from './route'

const catalog = JSON.parse(readFileSync(new URL('../../public/catalog.json', import.meta.url), 'utf8')) as Catalog
const train = catalog.routes.find(r => r.id === 'night_train')!

function run(p: RouteProgress, nodeId: string, minutes = 25) {
  return completeNode(train, p, nodeId, minutes)
}

describe('catalog.json', () => {
  it('没有错误引用', () => {
    expect(validateCatalog(catalog)).toEqual([])
  })
})

describe('夜行列车', () => {
  it('满 15 分钟才推进', () => {
    const p = initialProgress(train)
    expect(run(p, 'n1', 14).outcome).toEqual({ kind: 'too_short', minMinutes: 15 })
    const r = run(p, 'n1', 15)
    expect(r.outcome).toEqual({ kind: 'advanced', nextNodeId: 'n2' })
    expect(r.progress.currentNodeId).toBe('n2')
    expect(nodeStatus(r.progress, 'n1')).toBe('done')
  })

  it('重游已完成节点只计修为，不推进', () => {
    const p = run(initialProgress(train), 'n1').progress
    expect(run(p, 'n1').outcome).toEqual({ kind: 'replay' })
  })

  it('岔路完成后必须选方向才能继续', () => {
    let p = initialProgress(train)
    p = run(p, 'n1').progress
    p = run(p, 'n2').progress
    const r = run(p, 'n3')
    expect(r.outcome).toEqual({ kind: 'choice', forkId: 'n3' })
    expect(canStartFocus(r.progress)).toBe(false)
    expect(nodeStatus(r.progress, 'n3')).toBe('pending')

    p = chooseBranch(train, r.progress, 'n3', 'n4n')
    expect(canStartFocus(p)).toBe(true)
    expect(p.currentNodeId).toBe('n4n')
    expect(pathOf(train, p)).toEqual(['n1', 'n2', 'n3', 'n4n', 'n5n'])
  })

  it('走完一条分支获得站章，可以改走另一条，两边进度各自保留', () => {
    let p = initialProgress(train)
    for (const id of ['n1', 'n2', 'n3']) p = run(p, id).progress
    p = chooseBranch(train, p, 'n3', 'n4n')
    p = run(p, 'n4n').progress
    // 没走完北线就改走南线
    p = chooseBranch(train, p, 'n3', 'n4s')
    expect(p.currentNodeId).toBe('n4s')
    // 再切回北线，从未完成的 5N 继续
    p = chooseBranch(train, p, 'n3', 'n4n')
    expect(p.currentNodeId).toBe('n5n')
    const r = run(p, 'n5n')
    expect(r.outcome).toEqual({ kind: 'chapter', badge: '极光' })
    expect(r.progress.badges).toEqual(['极光'])
  })

  it('上一站 / 下一站只在已解锁节点之间移动', () => {
    let p = initialProgress(train)
    p = run(p, 'n1').progress
    expect(neighbor(train, p, 'n2', -1)).toBe('n1')
    expect(neighbor(train, p, 'n2', 1)).toBeNull()
  })

  it('面板顺序与章节进度', () => {
    expect(listOrder(train)).toEqual(['n1', 'n2', 'n3', 'n4n', 'n5n', 'n4s', 'n5s'])
    let p = initialProgress(train)
    p = run(p, 'n1').progress
    expect(chapterProgress(train, p)).toEqual({ done: 1, total: 5 })
  })
})
