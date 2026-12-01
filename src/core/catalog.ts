/** 内容目录校验：在测试里跑一遍，避免节点引用了不存在的场景或声音 */
import type { Catalog } from './types'

export function validateCatalog(c: Catalog): string[] {
  const errors: string[] = []
  const sceneIds = new Set(c.scenes.map(s => s.id))
  const soundIds = new Set(c.sounds.map(s => s.id))
  const dimValues = new Map(c.dimensions.map(d => [d.id, new Set(d.options.map(o => o.value))]))

  const dup = (ids: string[], what: string) => {
    const seen = new Set<string>()
    for (const id of ids) {
      if (seen.has(id)) errors.push(`重复的${what} id：${id}`)
      seen.add(id)
    }
  }
  dup(c.scenes.map(s => s.id), '场景')
  dup(c.sounds.map(s => s.id), '声音')
  dup(c.routes.map(r => r.id), '路线')

  for (const s of c.scenes) {
    for (const [dim, values] of dimValues) {
      const v = s.tags[dim]
      if (!values.has(v)) errors.push(`场景 ${s.id} 的 ${dim}=${v} 不在可选值中`)
    }
    for (const a of s.audio) if (!soundIds.has(a)) errors.push(`场景 ${s.id} 引用了不存在的声音 ${a}`)
    if (s.unlock) {
      const route = c.routes.find(r => r.id === s.unlock!.routeId)
      if (!route?.nodes[s.unlock.nodeId]) errors.push(`场景 ${s.id} 的解锁节点不存在`)
    }
  }

  for (const s of c.sounds) {
    if (!s.src && !s.synth) errors.push(`声音 ${s.id} 既没有 src 也没有 synth`)
  }

  for (const r of c.routes) {
    if (!r.nodes[r.startNodeId]) errors.push(`路线 ${r.id} 的起点不存在`)
    if (r.levelNames.length < c.realms.length) errors.push(`路线 ${r.id} 的 levelNames 少于境界数`)
    for (const [key, n] of Object.entries(r.nodes)) {
      if (key !== n.id) errors.push(`路线 ${r.id} 节点 key ${key} 与 id ${n.id} 不一致`)
      if (!sceneIds.has(n.sceneId)) errors.push(`节点 ${r.id}/${n.id} 引用了不存在的场景 ${n.sceneId}`)
      for (const a of n.audio) if (!soundIds.has(a)) errors.push(`节点 ${r.id}/${n.id} 引用了不存在的声音 ${a}`)
      if (n.next && !r.nodes[n.next]) errors.push(`节点 ${r.id}/${n.id} 的 next 不存在`)
      if (n.next && n.choice) errors.push(`节点 ${r.id}/${n.id} 不能同时有 next 和 choice`)
      for (const o of n.choice?.options ?? []) {
        if (!r.nodes[o.to]) errors.push(`节点 ${r.id}/${n.id} 的分支 ${o.to} 不存在`)
        if (!sceneIds.has(o.previewSceneId)) errors.push(`节点 ${r.id}/${n.id} 的分支预览场景不存在`)
      }
    }
  }
  return errors
}
