import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { initAnalytics, track } from './core/analytics'
import './style.css'

initAnalytics()

// 前端错误上报，重点关注视频 / 音频加载失败
addEventListener('error', e => track('error', { type: 'js', message: e.message }))
addEventListener('unhandledrejection', e => track('error', { type: 'promise', message: String(e.reason) }))

createApp(App).use(createPinia()).mount('#app')
