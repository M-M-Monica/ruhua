<script setup lang="ts">
import { computed, ref } from 'vue'
import { useAppStore, type PopoverName } from '@/stores/app'
import { formatClock } from '@/core/timer'
import { neighbor } from '@/core/route'
import type { Quality } from '@/core/types'
import Icon from './Icon.vue'

const app = useAppStore()
const DURATIONS = [15, 25, 45, 60]
const QUALITIES: { value: Quality; label: string }[] = [
  { value: '1080', label: '1080P' },
  { value: '1440', label: '2K' }
]
const custom = ref<number | null>(null)

const focusing = computed(() => app.session?.kind === 'focus')
const isRoute = computed(() => app.settings.mode === 'route')
const progressRatio = computed(() => {
  const s = app.session
  return s ? 1 - app.remaining / (s.durationSec * 1000) : 0
})

const prevStation = computed(() =>
  app.route && app.routeProgress && app.viewNode ? neighbor(app.route, app.routeProgress, app.viewNode.id, -1) : null
)
const nextStation = computed(() =>
  app.route && app.routeProgress && app.viewNode ? neighbor(app.route, app.routeProgress, app.viewNode.id, 1) : null
)

function toggle(name: PopoverName) {
  app.popover = app.popover === name ? null : name
}

function applyCustom() {
  if (custom.value) app.setDuration(custom.value)
  app.popover = null
}
</script>

<template>
  <nav class="dock glass" aria-label="播放控制">
    <!-- 专注 -->
    <div class="grp">
      <button
        class="play"
        type="button"
        :aria-label="!app.session ? '开始专注（Space）' : app.running ? '暂停（Space）' : '继续（Space）'"
        @click="app.primaryAction()"
      >
        <Icon :name="app.running ? 'pause' : 'play'" :size="22" />
      </button>
      <div class="pop-anchor">
        <button class="time" type="button" :disabled="!!app.session" @click="toggle('focus')">
          {{ formatClock(app.remaining) }}<Icon v-if="!app.session" name="chevron" :size="14" />
        </button>
        <div v-if="app.popover === 'focus'" class="popover glass" role="dialog" aria-label="专注设置">
          <div class="pop-title">专注时长</div>
          <div class="chips">
            <button
              v-for="d in DURATIONS"
              :key="d"
              type="button"
              class="chip"
              :class="{ on: app.settings.durationMin === d }"
              @click="app.setDuration(d); app.popover = null"
            >
              {{ d }} 分钟
            </button>
          </div>
          <form class="custom" @submit.prevent="applyCustom">
            <input v-model.number="custom" type="number" min="5" max="180" placeholder="自定义 5–180" />
            <button type="submit" class="chip">确定</button>
          </form>
          <p v-if="isRoute && app.settings.durationMin < 15" class="hint">满 15 分钟的专注才能走到下一站</p>
        </div>
      </div>
      <template v-if="app.session">
        <div class="bar" aria-hidden="true"><i :style="{ width: `${progressRatio * 100}%` }" /></div>
        <button type="button" class="icon-btn" :aria-label="app.session.kind === 'break' ? '结束休息' : '提前结束'" @click="app.requestEnd()">
          <Icon name="stop" :size="18" />
        </button>
      </template>
    </div>

    <span class="sep" />

    <!-- 换景：漫游 / 路线 -->
    <div v-if="!isRoute" class="grp">
      <button type="button" class="icon-btn" aria-label="上一景（←）" @click="app.stepScene(-1)"><Icon name="prev" /></button>
      <button
        type="button"
        class="icon-btn"
        :aria-label="app.settings.shuffle ? '随机换景（点击改为顺序）' : '顺序换景（点击改为随机）'"
        :aria-pressed="app.settings.shuffle"
        @click="app.settings.shuffle = !app.settings.shuffle"
      >
        <Icon :name="app.settings.shuffle ? 'shuffle' : 'repeat'" />
      </button>
      <button type="button" class="icon-btn" aria-label="下一景（→）" @click="app.stepScene(1)"><Icon name="next" /></button>
    </div>
    <div v-else class="grp station">
      <button type="button" class="icon-btn" :disabled="!prevStation || focusing" aria-label="上一站" @click="app.stepScene(-1)">
        <Icon name="prev" />
      </button>
      <span class="station-name">{{ app.viewNode?.no }} {{ app.viewNode?.title }}</span>
      <button type="button" class="icon-btn" :disabled="!nextStation || focusing" aria-label="下一站" @click="app.stepScene(1)">
        <Icon name="next" />
      </button>
    </div>

    <span class="sep" />

    <!-- 声音 · 画质 · 全屏 -->
    <div class="grp">
      <div class="pop-anchor">
        <div class="sound">
          <button type="button" class="icon-btn" :aria-label="app.settings.muted || !app.soundOn ? '打开声音（M）' : '静音（M）'" @click="app.toggleMute()">
            <Icon :name="app.settings.muted || !app.soundOn ? 'mute' : 'volume'" />
          </button>
          <button type="button" class="icon-btn small" aria-label="音量设置" @click="toggle('sound')"><Icon name="chevron" :size="14" /></button>
        </div>
        <div v-if="app.popover === 'sound'" class="popover glass right" role="dialog" aria-label="音量">
          <div class="pop-title">总音量 {{ app.settings.volume }}%</div>
          <input
            type="range"
            min="0"
            max="100"
            :value="app.settings.volume"
            aria-label="总音量"
            @input="app.setVolume(+($event.target as HTMLInputElement).value)"
          />
          <p class="hint">声音跟随画面。混音和清醒 / 助眠预设后续加入。</p>
        </div>
      </div>
      <div class="pop-anchor">
        <button type="button" class="text-btn" @click="toggle('quality')">
          {{ QUALITIES.find(q => q.value === app.settings.quality)?.label }}
        </button>
        <div v-if="app.popover === 'quality'" class="popover glass right" role="dialog" aria-label="画质">
          <button
            v-for="q in QUALITIES"
            :key="q.value"
            type="button"
            class="chip block"
            :class="{ on: app.settings.quality === q.value }"
            @click="app.setQuality(q.value)"
          >
            {{ q.label }}
          </button>
        </div>
      </div>
      <button type="button" class="icon-btn" aria-label="全屏（F）" @click="$emit('fullscreen')"><Icon name="expand" /></button>
    </div>
  </nav>
</template>

<style scoped>
.dock {
  position: fixed;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 14px 8px 8px;
  border-radius: 999px;
  z-index: 10;
}
.grp {
  display: flex;
  align-items: center;
  gap: 4px;
}
.sep {
  width: 1px;
  height: 24px;
  background: var(--border);
}
.play {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--accent);
  color: #1a1408;
}
.time {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 10px;
  font-size: 20px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em;
  color: var(--fg);
}
.time:disabled {
  cursor: default;
}
.bar {
  width: 80px;
  height: 3px;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.15);
  overflow: hidden;
}
.bar i {
  display: block;
  height: 100%;
  background: var(--accent);
}
.station-name {
  min-width: 96px;
  text-align: center;
  font-size: 14px;
  color: var(--fg);
}
.sound {
  display: flex;
  align-items: center;
}
.icon-btn.small {
  width: 24px;
}
.text-btn {
  padding: 6px 10px;
  font-size: 13px;
  color: var(--muted);
}
.pop-anchor {
  position: relative;
}
.popover {
  position: absolute;
  bottom: calc(100% + 18px);
  left: 0;
  min-width: 240px;
  padding: 16px;
  border-radius: 16px;
  display: grid;
  gap: 12px;
}
.popover.right {
  left: auto;
  right: 0;
  min-width: 200px;
}
.pop-title {
  font-size: 13px;
  color: var(--muted);
}
.chips {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
}
.custom {
  display: flex;
  gap: 8px;
}
.custom input {
  flex: 1;
  min-width: 0;
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: rgba(0, 0, 0, 0.2);
  color: var(--fg);
}
.block {
  width: 100%;
}
.hint {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}
input[type='range'] {
  width: 100%;
  accent-color: var(--accent);
}
</style>
