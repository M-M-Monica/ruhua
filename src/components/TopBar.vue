<script setup lang="ts">
import { computed } from 'vue'
import { useAppStore } from '@/stores/app'
import Icon from './Icon.vue'

const app = useAppStore()

const location = computed(() => {
  if (app.settings.mode === 'route' && app.route && app.viewNode) {
    const pending = app.routeProgress?.pendingChoiceNodeId
    const ch = app.chapter ? ` · ${app.chapter.done}/${app.chapter.total}` : ''
    return `${app.route.title} · ${app.viewNode.no} ${app.viewNode.title}${pending ? ' · 待选择方向' : ch}`
  }
  return app.scene?.title ?? ''
})

const roamLabel = computed(() => (app.activeFilterCount ? `漫游 · ${app.matched.length}` : '漫游'))
const focusing = computed(() => app.session?.kind === 'focus')
const ringStyle = computed(() => ({ '--p': app.realm ? app.realm.ratio : 0 }))

function onLocationClick() {
  const pending = app.routeProgress?.pendingChoiceNodeId
  if (app.settings.mode === 'route' && pending) app.overlay = { type: 'choice', forkId: pending }
}
</script>

<template>
  <header class="topbar">
    <button class="glass brand" type="button" @click="onLocationClick">
      <span class="logo">入画</span>
      <span class="loc">{{ location }}</span>
    </button>

    <div v-if="focusing" class="glass focus-status" role="status">
      {{ app.session?.state === 'paused' ? '已暂停' : '专注中' }} · {{ app.viewNode && app.settings.mode === 'route' ? app.viewNode.title : app.scene?.title }}
    </div>
    <div v-else class="glass seg" role="tablist" aria-label="模式">
      <button
        type="button"
        role="tab"
        :aria-selected="app.settings.mode === 'roam'"
        :class="{ on: app.settings.mode === 'roam' }"
        @click="app.switchMode('roam')"
      >
        <Icon name="compass" :size="18" />{{ roamLabel }}
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="app.settings.mode === 'route'"
        :class="{ on: app.settings.mode === 'route' }"
        @click="app.switchMode('route')"
      >
        <Icon name="route" :size="18" />路线
      </button>
    </div>

    <div class="right">
      <!-- 头像菜单（档案 / 账户 / 设置）后续实现，这里先显示修为 -->
      <div class="glass avatar" :style="ringStyle" :title="app.realmText">
        <Icon name="user" :size="20" />
      </div>
    </div>
  </header>
</template>

<style scoped>
.topbar {
  position: fixed;
  top: 20px;
  left: 24px;
  right: 24px;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 16px;
  z-index: 10;
}
.brand {
  justify-self: start;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 18px;
  border-radius: 999px;
  color: var(--fg);
  max-width: 100%;
}
.logo {
  font-family: var(--font-serif);
  font-size: 18px;
}
.loc {
  color: var(--muted);
  font-size: 14px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.seg {
  display: flex;
  padding: 4px;
  border-radius: 999px;
}
.seg button {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 18px;
  border-radius: 999px;
  color: var(--muted);
}
.seg button.on {
  background: var(--accent-soft);
  color: var(--fg);
}
.focus-status {
  padding: 10px 18px;
  border-radius: 999px;
  color: var(--muted);
  font-size: 14px;
}
.right {
  justify-self: end;
  display: flex;
  align-items: center;
  gap: 12px;
}
.avatar {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  /* 外圈进度环：离下一境界还有多远 */
  background:
    radial-gradient(closest-side, var(--surface) 86%, transparent 88%),
    conic-gradient(var(--accent) calc(var(--p) * 1turn), rgba(255, 255, 255, 0.12) 0);
}
</style>
