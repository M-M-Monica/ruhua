<script setup lang="ts">
/**
 * 居中浮层：首次引导、进入节点、专注完成、岔路选择、提前结束确认、刷新恢复、通知。
 * 同一时间只显示一个（由 store.overlay 决定）。
 */
import { computed } from 'vue'
import { useAppStore } from '@/stores/app'
import { formatClock } from '@/core/timer'

const app = useAppStore()
const o = computed(() => app.overlay)

const node = (id?: string) => (id && app.route ? app.route.nodes[id] : null)

const complete = computed(() => {
  const v = o.value
  if (v?.type !== 'complete') return null
  const done = node(v.nodeId)
  const outcome = v.outcome
  const next = outcome?.kind === 'advanced' ? node(outcome.nextNodeId) : null
  return { ...v, done, next }
})

const choice = computed(() => {
  const v = o.value
  if (v?.type !== 'choice') return null
  const fork = node(v.forkId)
  if (!fork?.choice) return null
  return {
    forkId: v.forkId,
    prompt: fork.choice.prompt,
    options: fork.choice.options.map(opt => ({ ...opt, scene: app.sceneMap.get(opt.previewSceneId), first: node(opt.to) }))
  }
})

function startRoute() {
  app.overlay = null
  app.switchMode('route')
  app.panel = null
  const id = app.routeProgress?.currentNodeId
  if (id) app.viewNodeAt(id)
}
</script>

<template>
  <div v-if="o" class="backdrop" @click.self="o.type === 'notice' || o.type === 'onboarding' ? (app.overlay = null) : undefined">
    <!-- 首次引导 -->
    <div v-if="o.type === 'onboarding'" class="card glass" role="dialog" aria-modal="true">
      <h2>选一条路，专注一次，看看下一处风景</h2>
      <div class="actions">
        <button type="button" class="btn primary" @click="startRoute">踏上旅途</button>
        <button type="button" class="btn" @click="app.overlay = null">先随便看看</button>
      </div>
    </div>

    <!-- 进入节点 -->
    <div v-else-if="o.type === 'enter' && node(o.nodeId)" class="card glass" role="dialog" aria-modal="true">
      <p class="eyebrow">{{ app.route?.title }} · {{ node(o.nodeId)!.no }}</p>
      <h2>{{ node(o.nodeId)!.title }}</h2>
      <p class="quote">{{ node(o.nodeId)!.enterText }}</p>
      <p v-if="app.routeProgress?.completedNodeIds.includes(o.nodeId) && app.routeProgress.currentNodeId !== o.nodeId" class="hint">
        这一站已经走过，再专注一次只计修为。
      </p>
      <div class="actions">
        <button type="button" class="btn primary" @click="app.startFocus()">开始专注 · {{ app.settings.durationMin }} 分钟</button>
        <button type="button" class="btn" @click="app.overlay = null">先歇一会儿</button>
      </div>
    </div>

    <!-- 专注完成 -->
    <div v-else-if="complete" class="card glass wide" role="dialog" aria-modal="true">
      <p class="eyebrow">专注完成</p>
      <p class="quote">{{ complete.done?.completeText ?? '这一段时间，是你自己走完的。' }}</p>
      <div class="stats">
        <div><b>{{ complete.minutes }}</b><span>分钟</span></div>
        <div><b>+{{ complete.minutes }}</b><span>修为</span></div>
        <div><b>{{ app.today.minutes }}</b><span>今日累计 · {{ app.today.completed }} 次</span></div>
      </div>
      <p v-if="complete.realmUp" class="realm-up">你已踏入{{ complete.realmUp }}</p>

      <template v-if="complete.outcome?.kind === 'advanced'">
        <p class="route-line">已完成 {{ complete.done?.no }} {{ complete.done?.title }} → 下一站 {{ complete.next?.no }} {{ complete.next?.title }}</p>
        <div class="actions">
          <button type="button" class="btn primary" @click="app.completeAction('next')">前往下一站</button>
          <button type="button" class="btn" @click="app.completeAction('rest')">小憩 5 分钟</button>
          <button type="button" class="btn ghost" @click="app.completeAction('stay')">留在本景</button>
        </div>
      </template>
      <template v-else-if="complete.outcome?.kind === 'choice'">
        <p class="route-line">已完成 {{ complete.done?.no }} {{ complete.done?.title }}，前方是岔路</p>
        <div class="actions">
          <button type="button" class="btn primary" @click="app.completeAction('choose')">选择方向</button>
        </div>
      </template>
      <template v-else-if="complete.outcome?.kind === 'chapter'">
        <p class="route-line">{{ app.route?.chapterTitle }} 完成<template v-if="complete.outcome.badge"> · 获得站章「{{ complete.outcome.badge }}」</template></p>
        <div class="actions">
          <button type="button" class="btn primary" @click="app.completeAction('stay'); app.panel = 'route'">去另一条岔路看看</button>
          <button type="button" class="btn ghost" @click="app.completeAction('stay')">留在本景</button>
        </div>
      </template>
      <template v-else>
        <p v-if="complete.outcome?.kind === 'too_short'" class="route-line">满 {{ complete.outcome.minMinutes }} 分钟的专注才能走到下一站</p>
        <p v-else-if="complete.outcome?.kind === 'replay'" class="route-line">这一站已经走过，本次计入修为</p>
        <div class="actions">
          <button type="button" class="btn primary" @click="app.completeAction('again')">再专注一次</button>
          <button type="button" class="btn" @click="app.completeAction('rest')">小憩 5 分钟</button>
          <button type="button" class="btn ghost" @click="app.completeAction('stay')">关闭</button>
        </div>
      </template>
    </div>

    <!-- 岔路选择 -->
    <div v-else-if="choice" class="card glass wider" role="dialog" aria-modal="true">
      <p class="eyebrow">岔路</p>
      <h2>{{ choice.prompt }}</h2>
      <div class="options">
        <button v-for="opt in choice.options" :key="opt.to" type="button" class="option" @click="app.chooseDirection(choice.forkId, opt.to)">
          <img v-if="opt.scene" :src="opt.scene.poster" alt="" />
          <b>{{ opt.label }}</b>
          <span>{{ opt.desc }}</span>
        </button>
      </div>
      <div class="actions">
        <button type="button" class="btn ghost" @click="app.deferChoice(choice.forkId)">稍后再选</button>
      </div>
      <p class="hint">选择后前往下一站，不会自动开始计时。</p>
    </div>

    <!-- 提前结束 -->
    <div v-else-if="o.type === 'confirmEnd'" class="card glass" role="alertdialog" aria-modal="true">
      <h2>提前结束这次专注？</h2>
      <p class="quote">
        本次已专注 {{ o.minutes }} 分钟，会计入修为<template v-if="app.session?.mode === 'route'">，但不会走到下一站</template>。
      </p>
      <div class="actions">
        <button type="button" class="btn primary" @click="app.overlay = null">继续专注</button>
        <button type="button" class="btn" @click="app.confirmEnd()">结束</button>
      </div>
    </div>

    <!-- 刷新后恢复 -->
    <div v-else-if="o.type === 'resume'" class="card glass" role="alertdialog" aria-modal="true">
      <h2>上次的专注还剩 {{ formatClock(o.remainingMs) }}，继续？</h2>
      <div class="actions">
        <button type="button" class="btn primary" @click="app.resumeAfterReload()">继续</button>
        <button type="button" class="btn" @click="app.endAfterReload()">结束并记录</button>
      </div>
    </div>

    <!-- 通知 -->
    <div v-else-if="o.type === 'notice'" class="card glass" role="dialog" aria-modal="true">
      <h2>{{ o.title }}</h2>
      <p class="quote">{{ o.text }}</p>
      <div class="actions">
        <button type="button" class="btn primary" @click="app.overlay = null">好</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(5, 6, 12, 0.25);
  z-index: 20;
}
.card {
  width: min(460px, calc(100vw - 48px));
  padding: 28px 32px;
  border-radius: 22px;
  text-align: center;
  display: grid;
  gap: 14px;
}
.card.wide {
  width: min(560px, calc(100vw - 48px));
}
.card.wider {
  width: min(680px, calc(100vw - 48px));
}
h2 {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 22px;
  font-weight: 600;
}
.eyebrow {
  margin: 0;
  font-size: 13px;
  color: var(--accent);
}
.quote {
  margin: 0;
  color: var(--fg);
  opacity: 0.85;
  line-height: 1.7;
}
.hint {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}
.stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}
.stats div {
  display: grid;
  gap: 2px;
  padding: 12px 8px;
  border-radius: 12px;
  background: rgba(0, 0, 0, 0.2);
}
.stats b {
  font-size: 22px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.stats span {
  font-size: 12px;
  color: var(--muted);
}
.realm-up,
.route-line {
  margin: 0;
  font-size: 14px;
  color: var(--accent);
}
.actions {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 4px;
}
.options {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
.option {
  display: grid;
  gap: 6px;
  padding: 10px 10px 14px;
  border-radius: 16px;
  border: 1px solid var(--border);
  background: rgba(0, 0, 0, 0.18);
  text-align: left;
  transition: border-color 0.2s;
}
.option:hover,
.option:focus-visible {
  border-color: var(--accent);
}
.option img {
  width: 100%;
  aspect-ratio: 16 / 9;
  object-fit: cover;
  border-radius: 10px;
}
.option b {
  font-weight: 500;
  font-size: 16px;
  padding: 0 4px;
}
.option span {
  font-size: 13px;
  color: var(--muted);
  padding: 0 4px;
}
</style>
