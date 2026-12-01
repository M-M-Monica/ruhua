<script setup lang="ts">
import { computed } from 'vue'
import { useAppStore } from '@/stores/app'
import { listOrder, nodeStatus, type NodeStatus } from '@/core/route'
import Icon from './Icon.vue'

const app = useAppStore()

const STATUS_TEXT: Record<NodeStatus, string> = {
  done: '已完成',
  current: '当前节点',
  pending: '待选择方向',
  locked: '未解锁'
}

const rows = computed(() => {
  const r = app.route
  const p = app.routeProgress
  if (!r || !p) return []
  return listOrder(r).map(id => {
    const node = r.nodes[id]
    const scene = app.sceneMap.get(node.sceneId)
    const chosen = node.choice ? p.choices[id] : undefined
    const chosenLabel = node.choice?.options.find(o => o.to === chosen)?.label
    return { node, scene, status: nodeStatus(p, id), chosenLabel, viewing: app.viewNode?.id === id }
  })
})

/** 已选过方向的岔路，可以改走另一条（两条分支进度各自保留） */
const forks = computed(() => {
  const r = app.route
  const p = app.routeProgress
  if (!r || !p) return []
  return Object.values(r.nodes).filter(n => n.choice && p.completedNodeIds.includes(n.id) && p.choices[n.id])
})
</script>

<template>
  <section class="panel glass" aria-label="路线">
    <header class="head">
      <h2>{{ app.route?.title }}</h2>
      <span class="count">{{ app.route?.chapterTitle }}<template v-if="app.chapter"> · {{ app.chapter.done }}/{{ app.chapter.total }}</template></span>
      <button type="button" class="icon-btn" aria-label="关闭面板（Esc）" @click="app.panel = null"><Icon name="close" /></button>
    </header>
    <p class="realm">{{ app.realmText }}</p>

    <ol class="nodes">
      <li v-for="row in rows" :key="row.node.id">
        <button
          type="button"
          class="node"
          :class="[row.status, { viewing: row.viewing }]"
          :disabled="row.status === 'locked'"
          @click="app.viewNodeAt(row.node.id)"
        >
          <span class="dot">
            <Icon v-if="row.status === 'done'" name="check" :size="14" />
            <Icon v-else-if="row.status === 'locked'" name="lock" :size="14" />
            <Icon v-else-if="row.node.choice" name="branch" :size="14" />
            <template v-else>{{ row.node.no }}</template>
          </span>
          <span class="body">
            <span class="title">{{ row.node.no }} {{ row.node.title }}</span>
            <span class="desc">{{ row.status === 'locked' ? '完成上一站后解锁' : row.scene?.description }}</span>
          </span>
          <span class="status">{{ row.chosenLabel ? `已选 ${row.chosenLabel}` : STATUS_TEXT[row.status] }}</span>
        </button>
      </li>
    </ol>

    <footer v-for="f in forks" :key="f.id" class="switch">
      <span>{{ f.title }}：</span>
      <button
        v-for="o in f.choice!.options.filter(o => o.to !== app.routeProgress!.choices[f.id])"
        :key="o.to"
        type="button"
        class="chip"
        :disabled="app.session?.kind === 'focus'"
        @click="app.chooseDirection(f.id, o.to)"
      >
        改走 {{ o.label }}
      </button>
    </footer>
  </section>
</template>

<style scoped>
.panel {
  position: fixed;
  top: 84px;
  right: 24px;
  bottom: 100px;
  width: 400px;
  border-radius: 20px;
  display: flex;
  flex-direction: column;
  z-index: 9;
  overflow: hidden;
}
.head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 18px 16px 0 22px;
}
h2 {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 20px;
  font-weight: 600;
}
.count {
  margin-right: auto;
  color: var(--muted);
  font-size: 13px;
}
.realm {
  margin: 4px 22px 8px;
  font-size: 13px;
  color: var(--accent);
}
.nodes {
  list-style: none;
  margin: 0;
  padding: 4px 12px 12px;
  overflow-y: auto;
  flex: 1;
}
.node {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px;
  border-radius: 12px;
  text-align: left;
}
.node.viewing {
  background: rgba(255, 255, 255, 0.08);
}
.node.locked {
  opacity: 0.45;
  cursor: not-allowed;
}
.dot {
  flex: none;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 12px;
  border: 1px solid var(--border);
}
.done .dot {
  background: rgba(110, 200, 160, 0.2);
  color: #8fe0bd;
  border-color: transparent;
}
.current .dot,
.pending .dot {
  background: var(--accent);
  color: #1a1408;
  border-color: transparent;
}
.body {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: 2px;
}
.title {
  font-size: 15px;
}
.desc {
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.status {
  flex: none;
  font-size: 12px;
  color: var(--muted);
}
.current .status,
.pending .status {
  color: var(--accent);
}
.switch {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 22px 18px;
  border-top: 1px solid var(--border);
  font-size: 13px;
  color: var(--muted);
}
</style>
