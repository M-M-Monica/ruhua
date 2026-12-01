<script setup lang="ts">
/**
 * 场景舞台：换景或切画质时，新画面在旧画面之上准备好再 2 秒淡入，然后移除旧画面（不白屏）。
 */
import { ref, watch } from 'vue'
import type { Quality, Scene } from '@/core/types'
import SceneLayer from './SceneLayer.vue'

const props = defineProps<{ scene: Scene | null; quality: Quality }>()

interface Layer {
  key: number
  scene: Scene
  quality: Quality
  shown: boolean
}
const layers = ref<Layer[]>([])
let seq = 0

watch(
  () => [props.scene?.id, props.quality] as const,
  () => {
    if (!props.scene) return
    layers.value.push({ key: ++seq, scene: props.scene, quality: props.quality, shown: false })
    if (layers.value.length > 3) layers.value.splice(0, layers.value.length - 3)
  },
  { immediate: true }
)

function onReady(key: number) {
  const layer = layers.value.find(l => l.key === key)
  if (!layer || layer.shown) return
  layer.shown = true
  window.setTimeout(() => {
    const idx = layers.value.findIndex(l => l.key === key)
    if (idx > 0) layers.value.splice(0, idx)
  }, 2100)
}
</script>

<template>
  <div class="stage" aria-hidden="true">
    <div v-for="l in layers" :key="l.key" class="fade" :class="{ shown: l.shown }">
      <SceneLayer :scene="l.scene" :quality="l.quality" @ready="onReady(l.key)" />
    </div>
    <div class="vignette" />
  </div>
</template>

<style scoped>
.stage {
  position: fixed;
  inset: 0;
  overflow: hidden;
  background: #0b0d14;
}
.fade {
  position: absolute;
  inset: 0;
  opacity: 0;
  transition: opacity 2s ease;
}
.fade.shown {
  opacity: 1;
}
.vignette {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    linear-gradient(to bottom, rgba(0, 0, 0, 0.35), transparent 18%),
    linear-gradient(to top, rgba(0, 0, 0, 0.45), transparent 25%);
}
@media (prefers-reduced-motion: reduce) {
  .fade {
    transition-duration: 0.3s;
  }
}
</style>
