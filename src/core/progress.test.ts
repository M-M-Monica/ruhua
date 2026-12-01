import { describe, expect, it } from 'vitest'
import { activeDays, addRecord, emptyProgress, realmOf, todayStats, type FocusRecord } from './progress'
import { matchScenes, pickRandom } from './scenes'
import type { Realm, Scene } from './types'

const realms: Realm[] = [
  { id: 'a', title: '练气', minMinutes: 0 },
  { id: 'b', title: '筑基', minMinutes: 300 },
  { id: 'c', title: '金丹', minMinutes: 1200 }
]

const rec = (endedAt: number, minutes: number, result: FocusRecord['result'] = 'complete'): FocusRecord => ({
  id: String(endedAt), startedAt: endedAt - minutes * 60000, endedAt, minutes, durationMin: 25, result, mode: 'roam'
})

describe('修为与统计', () => {
  it('中断也按实际分钟计入，不扣分', () => {
    let p = emptyProgress()
    p = addRecord(p, rec(1, 25))
    p = addRecord(p, rec(2, 12, 'abandon'))
    expect(p.cultivationMinutes).toBe(37)
  })

  it('境界与到下一境界的进度', () => {
    expect(realmOf(realms, 150)).toMatchObject({ index: 0, ratio: 0.5 })
    expect(realmOf(realms, 300).realm.title).toBe('筑基')
    expect(realmOf(realms, 5000)).toMatchObject({ index: 2, next: null, ratio: 1 })
  })

  it('今日统计与累计天数', () => {
    const now = new Date(2026, 10, 30, 20).getTime()
    const yesterday = new Date(2026, 10, 29, 20).getTime()
    const records = [rec(now, 25), rec(now, 10, 'abandon'), rec(yesterday, 25)]
    expect(todayStats(records, now)).toEqual({ minutes: 35, completed: 1 })
    expect(activeDays(records)).toBe(2)
  })
})

describe('漫游', () => {
  const scene = (id: string, light: string): Scene => ({
    id, title: id, description: '', poster: '', dominantColor: '#000', audio: [],
    tags: { world: 'journey', light, weather: 'clear', motion: 'still' }
  })
  const scenes = [scene('a', 'night'), scene('b', 'night'), scene('c', 'day')]

  it('不同维度取交集', () => {
    expect(matchScenes(scenes, { light: 'night' }).map(s => s.id)).toEqual(['a', 'b'])
    expect(matchScenes(scenes, { light: 'night', world: 'chinese' })).toEqual([])
    expect(matchScenes(scenes, {})).toHaveLength(3)
  })

  it('随机换景不重复当前和最近的场景', () => {
    expect(pickRandom(scenes, 'a', ['b'], () => 0)?.id).toBe('c')
    expect(pickRandom([scenes[0]], 'a', [], () => 0)?.id).toBe('a')
    expect(pickRandom([], null, [])).toBeNull()
  })
})
