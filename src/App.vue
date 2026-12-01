<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useAppStore } from '@/stores/app'
import { formatClock } from '@/core/timer'
import SceneStage from './components/SceneStage.vue'
import TopBar from './components/TopBar.vue'
import BottomBar from './components/BottomBar.vue'
import RoamPanel from './components/RoamPanel.vue'
import RoutePanel from './components/RoutePanel.vue'
import Overlays from './components/Overlays.vue'

const app = useAppStore()

// ---------- 鼠标静止 3 秒隐藏界面（有面板 / 浮层时不隐藏） ----------
const idle = ref(false)
let idleTimer = 0
const canHide = computed(() => !app.panel && !app.popover && !app.overlay)
function wake() {
  idle.value = false
  clearTimeout(idleTimer)
  idleTimer = window.setTimeout(() => {
    if (canHide.value) idle.value = true
    else wake()
  }, 3000)
}

// ---------- 点击空白处关闭底部浮层 ----------
function onPointerDown(e: PointerEvent) {
  if (app.popover && !(e.target as HTMLElement).closest('.pop-anchor')) app.popover = null
}

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void document.documentElement.requestFullscreen?.().catch(() => app.toast('当前浏览器不支持全屏'))
}

// ---------- 快捷键 ----------
function onKey(e: KeyboardEvent) {
  const target = e.target as HTMLElement
  if (target.matches('input, textarea')) return
  if (e.key === 'Escape') {
    if (app.popover) app.popover = null
    else if (app.overlay && ['notice', 'onboarding', 'enter'].includes(app.overlay.type)) app.overlay = null
    else if (!app.overlay) app.panel = null
    return
  }
  if (app.overlay || e.metaKey || e.ctrlKey || e.altKey) return
  const k = e.key.toLowerCase()
  if (k === ' ' && !target.closest('button')) {
    e.preventDefault()
    app.primaryAction()
  } else if (k === 'm') app.toggleMute()
  else if (k === 'r' && app.settings.mode === 'roam') app.stepScene(1)
  else if (e.key === 'ArrowRight') app.stepScene(1)
  else if (e.key === 'ArrowLeft') app.stepScene(-1)
  else if (k === '1') app.switchMode('roam')
  else if (k === '2') app.switchMode('route')
  else if (k === 'f') toggleFullscreen()
  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault()
    app.setVolume(app.settings.volume + (e.key === 'ArrowUp' ? 5 : -5))
    app.toast(`音量 ${app.settings.volume}%`)
  }
}

const events = ['mousemove', 'mousedown', 'keydown', 'wheel'] as const
onMounted(() => {
  void app.init()
  events.forEach(ev => addEventListener(ev, wake, { passive: true }))
  addEventListener('keydown', onKey)
  addEventListener('pointerdown', onPointerDown)
  wake()
})
onBeforeUnmount(() => {
  events.forEach(ev => removeEventListener(ev, wake))
  removeEventListener('keydown', onKey)
  removeEventListener('pointerdown', onPointerDown)
})

const showCapsule = computed(() => !app.soundOn && !app.overlay)
/** 老用户刷新后浏览器不允许自动出声，提示"继续听：xx" */
const capsuleText = computed(() => {
  if (!app.settings.hasSeenOnboarding) return '轻触入画 · 让声音响起'
  const ids = app.settings.mode === 'route' ? app.viewNode?.audio : app.scene?.audio
  const title = ids?.[0] && app.catalog?.sounds.find(s => s.id === ids[0])?.title
  return title ? `继续听：${title}` : '轻触入画 · 让声音响起'
})
/** 专注中界面隐藏后，右上角只留一个计时环（界面显示时底部栏已有计时，不重复） */
const showRing = computed(() => idle.value && app.session?.kind === 'focus')
</script>

<template>
  <div class="app" :class="{ idle }">
    <SceneStage :scene="app.scene" :quality="app.settings.quality" />

    <p v-if="app.loadError" class="error glass">{{ app.loadError }}</p>
    <template v-else-if="app.catalog">
      <div class="chrome">
        <TopBar />
        <Transition name="slide">
          <RoamPanel v-if="app.panel === 'roam' && app.settings.mode === 'roam'" />
          <RoutePanel v-else-if="app.panel === 'route' && app.settings.mode === 'route'" />
        </Transition>
        <!-- 声音开启后不再出现 -->
        <button v-if="showCapsule" type="button" class="capsule glass" @click="app.enableSound()">{{ capsuleText }}</button>
        <BottomBar @fullscreen="toggleFullscreen" />
      </div>
      <div class="ring glass" :class="{ on: showRing }" aria-hidden="true">
        {{ formatClock(app.remaining) }}
      </div>
      <Overlays />
    </template>

    <span class="ai-label">AI 生成</span>
    <div class="toast glass" :class="{ on: !!app.toastText }" role="status">{{ app.toastText }}</div>
  </div>
</template>

<style scoped>
.app.idle {
  cursor: none;
}
.chrome {
  transition: opacity 0.2s ease;
}
.app.idle .chrome {
  opacity: 0;
  pointer-events: none;
}
.capsule {
  position: fixed;
  left: 50%;
  bottom: 104px;
  transform: translateX(-50%);
  padding: 10px 22px;
  border-radius: 999px;
  color: var(--fg);
  z-index: 10;
}
.ring {
  position: fixed;
  top: 20px;
  right: 24px;
  padding: 10px 18px;
  border-radius: 999px;
  font-size: 20px;
  font-variant-numeric: tabular-nums;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.4s ease;
  z-index: 10;
}
.ring.on {
  opacity: 0.85;
}
.ai-label {
  position: fixed;
  left: 20px;
  bottom: 16px;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.45);
  z-index: 5;
  pointer-events: none;
}
.error {
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  padding: 16px 24px;
  border-radius: 14px;
}
.toast {
  position: fixed;
  left: 50%;
  top: 84px;
  transform: translate(-50%, -8px);
  padding: 8px 18px;
  border-radius: 999px;
  font-size: 14px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s, transform 0.2s;
  z-index: 30;
}
.toast.on {
  opacity: 1;
  transform: translate(-50%, 0);
}
.slide-enter-active,
.slide-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.slide-enter-from,
.slide-leave-to {
  opacity: 0;
  transform: translateX(16px);
}
</style>
