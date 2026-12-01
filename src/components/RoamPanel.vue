<script setup lang="ts">
import { computed } from 'vue'
import { useAppStore } from '@/stores/app'
import Icon from './Icon.vue'

const app = useAppStore()
const dims = computed(() => app.catalog?.dimensions ?? [])
const routeTitle = (routeId: string) => app.catalog?.routes.find(r => r.id === routeId)?.title ?? ''

/** 空结果时，提示去掉最后选的那个条件 */
const removable = computed(() => {
  const entries = Object.entries(app.settings.filters).filter(([, v]) => v)
  const last = entries[entries.length - 1]
  if (!last) return null
  const dim = dims.value.find(d => d.id === last[0])
  return dim ? { dim: dim.id, label: dim.options.find(o => o.value === last[1])?.label ?? last[1] } : null
})
</script>

<template>
  <section class="panel glass" aria-label="漫游">
    <header class="head">
      <h2>漫游</h2>
      <span class="count">匹配 {{ app.matched.length }} 处风景</span>
      <button v-if="app.activeFilterCount" type="button" class="link" @click="app.clearFilters()">清除筛选</button>
      <button type="button" class="icon-btn" aria-label="关闭面板（Esc）" @click="app.panel = null"><Icon name="close" /></button>
    </header>

    <div class="filters">
      <div v-for="d in dims" :key="d.id" class="row">
        <span class="label">{{ d.label }}</span>
        <div class="chips">
          <button
            v-for="o in d.options"
            :key="o.value"
            type="button"
            class="chip"
            :class="{ on: app.settings.filters[d.id] === o.value }"
            :aria-pressed="app.settings.filters[d.id] === o.value"
            @click="app.toggleFilter(d.id, o.value)"
          >
            {{ o.label }}
          </button>
        </div>
      </div>
    </div>

    <div class="results">
      <p v-if="app.matched.length === 0" class="empty">
        没有符合的风景<template v-if="removable">，
          <button type="button" class="link" @click="app.toggleFilter(removable.dim, app.settings.filters[removable.dim]!)">
            试试去掉「{{ removable.label }}」
          </button>
        </template>
      </p>
      <div v-else class="grid">
        <button
          v-for="s in app.matched"
          :key="s.id"
          type="button"
          class="tile"
          :class="{ current: s.id === app.scene?.id, locked: !app.isUnlocked(s) }"
          :disabled="!app.isUnlocked(s)"
          :title="app.isUnlocked(s) ? s.description : `在${routeTitle(s.unlock!.routeId)}中解锁`"
          @click="app.setScene(s.id, 'result')"
        >
          <img :src="s.poster" alt="" loading="lazy" />
          <span class="name">
            <Icon v-if="!app.isUnlocked(s)" name="lock" :size="14" />
            {{ app.isUnlocked(s) ? s.title : `在${routeTitle(s.unlock!.routeId)}中解锁` }}
          </span>
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.panel {
  position: fixed;
  top: 84px;
  right: 24px;
  bottom: 100px;
  width: 440px;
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
  padding: 18px 16px 8px 22px;
}
h2 {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 20px;
  font-weight: 600;
}
.count {
  color: var(--muted);
  font-size: 13px;
  margin-right: auto;
}
.filters {
  padding: 4px 22px 12px;
  display: grid;
  gap: 8px;
}
.row {
  display: flex;
  gap: 12px;
  align-items: baseline;
}
.label {
  flex: none;
  width: 32px;
  font-size: 13px;
  color: var(--muted);
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.results {
  flex: 1;
  overflow-y: auto;
  padding: 8px 22px 22px;
  border-top: 1px solid var(--border);
}
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.tile {
  position: relative;
  aspect-ratio: 16 / 9;
  border-radius: 12px;
  overflow: hidden;
  border: 2px solid transparent;
}
.tile.current {
  border-color: var(--accent);
}
.tile img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.tile.locked img {
  filter: blur(6px) brightness(0.5);
}
.tile.locked {
  cursor: not-allowed;
}
.name {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 16px 10px 6px;
  font-size: 13px;
  text-align: left;
  background: linear-gradient(transparent, rgba(0, 0, 0, 0.7));
}
.empty {
  color: var(--muted);
  font-size: 14px;
}
.link {
  color: var(--accent);
  font-size: 13px;
}
</style>
