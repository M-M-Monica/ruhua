<script setup lang="ts">
/**
 * 一层场景画面：先显示海报帧，视频能播放后淡入。
 * 卸载时清空 video.src 释放解码器内存；页面隐藏时暂停视频解码（声音不受影响）。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { Quality, Scene } from '@/core/types'

const props = defineProps<{ scene: Scene; quality: Quality }>()
const emit = defineEmits<{ ready: [] }>()

const video = ref<HTMLVideoElement | null>(null)
const videoReady = ref(false)
const src = computed(() => props.scene.video?.[props.quality] ?? props.scene.video?.['1080'] ?? null)

function onVisibility() {
  const v = video.value
  if (!v) return
  if (document.hidden) v.pause()
  else void v.play().catch(() => {})
}

onMounted(() => document.addEventListener('visibilitychange', onVisibility))
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisibility)
  const v = video.value
  if (v) {
    v.pause()
    v.removeAttribute('src')
    v.load()
  }
})
</script>

<template>
  <div class="scene-layer" :style="{ backgroundColor: scene.dominantColor }">
    <img class="media" :src="scene.poster" :alt="scene.description" draggable="false" @load="emit('ready')" @error="emit('ready')" />
    <video
      v-if="src"
      ref="video"
      class="media video"
      :class="{ on: videoReady }"
      :src="src"
      :poster="scene.poster"
      muted
      loop
      autoplay
      playsinline
      preload="auto"
      @canplay="videoReady = true"
    />
  </div>
</template>

<style scoped>
.scene-layer {
  position: absolute;
  inset: 0;
}
.media {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  user-select: none;
}
.video {
  opacity: 0;
  transition: opacity 0.8s ease;
}
.video.on {
  opacity: 1;
}
</style>
