/**
 * 应用状态：把 core 里的纯函数和界面、存储、声音、埋点连起来。
 * 规则本身不写在这里，写在 src/core/ 里，并有单元测试。
 */
import { defineStore } from 'pinia'
import { computed, reactive, ref, watch } from 'vue'
import type { Catalog, Dimension, Quality, Route, Scene, Sound } from '@/core/types'
import * as timer from '@/core/timer'
import type { FocusSession } from '@/core/timer'
import {
  canStartFocus,
  chapterProgress,
  chooseBranch,
  completeNode,
  initialProgress,
  neighbor,
  type CompleteOutcome,
  type RouteProgress
} from '@/core/route'
import { addRecord, emptyProgress, realmLabel, realmOf, todayStats, type Progress, type RecordResult } from '@/core/progress'
import { isSceneUnlocked, matchScenes, pickRandom, type Filters } from '@/core/scenes'
import * as storage from '@/core/storage'
import { track } from '@/core/analytics'
import { audio } from '@/services/audio'

export type Mode = 'roam' | 'route'
export type PanelName = 'roam' | 'route'
export type PopoverName = 'focus' | 'sound' | 'quality'

export interface Settings {
  mode: Mode
  sceneId: string | null
  routeId: string
  filters: Filters
  shuffle: boolean
  volume: number
  muted: boolean
  durationMin: number
  quality: Quality
  hasSeenOnboarding: boolean
}

export type Overlay =
  | { type: 'onboarding' }
  | { type: 'enter'; nodeId: string }
  | { type: 'complete'; minutes: number; mode: Mode; nodeId?: string; outcome?: CompleteOutcome; realmUp?: string }
  | { type: 'choice'; forkId: string }
  | { type: 'confirmEnd'; minutes: number }
  | { type: 'resume'; remainingMs: number }
  | { type: 'notice'; title: string; text: string }

const SETTINGS_V = 1
const PROGRESS_V = 1
const SESSION_V = 1
const RECENT_LIMIT = 5

const defaultSettings = (): Settings => ({
  mode: 'roam',
  sceneId: null,
  routeId: 'night_train',
  filters: {},
  shuffle: true,
  volume: 60,
  muted: false,
  durationMin: 25,
  quality: '1080',
  hasSeenOnboarding: false
})

export const useAppStore = defineStore('app', () => {
  // ---------- 状态 ----------
  const catalog = ref<Catalog | null>(null)
  const loadError = ref<string | null>(null)
  const settings = reactive<Settings>({ ...defaultSettings(), ...(storage.load<Partial<Settings>>('settings', SETTINGS_V) ?? {}) })
  const progress = ref<Progress>({ ...emptyProgress(), ...(storage.load<Progress>('progress', PROGRESS_V) ?? {}) })
  const session = ref<FocusSession | null>(storage.load<FocusSession>('session', SESSION_V))
  const now = ref(Date.now())
  const soundOn = ref(false)
  const overlay = ref<Overlay | null>(null)
  const panel = ref<PanelName | null>(null)
  const popover = ref<PopoverName | null>(null)
  const toastText = ref('')
  /** 路线模式下正在看的节点（默认是当前节点，可以回到已完成的节点重游） */
  const viewNodeId = ref<string | null>(null)
  const history: string[] = []
  const recent: string[] = []

  // ---------- 派生 ----------
  const sceneMap = computed(() => new Map((catalog.value?.scenes ?? []).map(s => [s.id, s])))
  const soundMap = computed(() => new Map((catalog.value?.sounds ?? []).map(s => [s.id, s])))
  const route = computed<Route | null>(() => catalog.value?.routes.find(r => r.id === settings.routeId) ?? null)
  const routeProgress = computed<RouteProgress | null>(() => (route.value ? progress.value.routes[route.value.id] ?? null : null))
  const viewNode = computed(() => {
    if (!route.value || !routeProgress.value) return null
    return route.value.nodes[viewNodeId.value ?? routeProgress.value.currentNodeId] ?? null
  })

  const scene = computed<Scene | null>(() => {
    const id = settings.mode === 'route' ? viewNode.value?.sceneId : settings.sceneId
    return (id && sceneMap.value.get(id)) || null
  })

  const unlockedScenes = computed(() => (catalog.value?.scenes ?? []).filter(s => isSceneUnlocked(s, progress.value)))
  const matched = computed(() => matchScenes(catalog.value?.scenes ?? [], settings.filters))
  const matchedUnlocked = computed(() => matched.value.filter(s => isSceneUnlocked(s, progress.value)))
  const activeFilterCount = computed(() => Object.values(settings.filters).filter(Boolean).length)

  const remaining = computed(() => (session.value ? timer.remainingMs(session.value, now.value) : settings.durationMin * 60000))
  const running = computed(() => session.value?.state === 'running')
  const realm = computed(() => (catalog.value ? realmOf(catalog.value.realms, progress.value.cultivationMinutes) : null))
  const realmText = computed(() =>
    realm.value ? realmLabel(realm.value, progress.value.cultivationMinutes, settings.mode === 'route' ? route.value : null) : ''
  )
  const today = computed(() => todayStats(progress.value.records, now.value))
  const chapter = computed(() => (route.value && routeProgress.value ? chapterProgress(route.value, routeProgress.value) : null))

  // ---------- 持久化 ----------
  let settingsTimer = 0
  watch(settings, () => {
    clearTimeout(settingsTimer)
    settingsTimer = window.setTimeout(() => storage.save('settings', SETTINGS_V, { ...settings }), 300)
  }, { deep: true })
  watch(progress, v => storage.save('progress', PROGRESS_V, v), { deep: true })
  watch(session, v => (v ? storage.save('session', SESSION_V, v) : storage.remove('session')), { deep: true })

  function flushAll() {
    storage.save('settings', SETTINGS_V, { ...settings })
    storage.save('progress', PROGRESS_V, progress.value)
    if (session.value) storage.save('session', SESSION_V, session.value)
  }

  // ---------- 初始化 ----------
  async function init() {
    try {
      const res = await fetch('catalog.json', { cache: 'no-cache' })
      if (!res.ok) throw new Error(`catalog ${res.status}`)
      catalog.value = (await res.json()) as Catalog
    } catch (e) {
      loadError.value = '内容加载失败，请刷新重试'
      track('error', { type: 'catalog', message: String(e) })
      return
    }
    for (const r of catalog.value.routes) {
      if (!progress.value.routes[r.id]) progress.value.routes[r.id] = initialProgress(r)
    }
    if (!catalog.value.routes.some(r => r.id === settings.routeId)) settings.routeId = catalog.value.routes[0]?.id ?? ''
    if (!settings.sceneId || !sceneMap.value.has(settings.sceneId) || !isSceneUnlocked(sceneMap.value.get(settings.sceneId)!, progress.value)) {
      settings.sceneId = pickRandom(unlockedScenes.value, null, [])?.id ?? null
    }
    if (!storage.isPersistent()) toast('当前浏览器不能保存数据，刷新后进度会丢失')

    recoverSession()
    setInterval(tick, 500)
    document.addEventListener('visibilitychange', tick)
    // 关闭页面时，把进行中的专注转为暂停，下次打开时询问是否继续
    addEventListener('pagehide', () => {
      if (session.value?.state === 'running' && !timer.isFinished(session.value, Date.now())) {
        session.value = timer.pause(session.value, Date.now(), 'closed')
      }
      flushAll()
    })

    track('page_view', { referrer: document.referrer || undefined, utm_source: new URLSearchParams(location.search).get('utm_source') })
    markViewed()
  }

  function recoverSession() {
    const s = session.value
    if (!s) return
    const t = Date.now()
    switch (timer.recover(s, t)) {
      case 'complete':
        finishSession()
        break
      case 'expired':
        endSession('expired')
        overlay.value = { type: 'notice', title: '上次专注已结束', text: `已记录 ${timer.elapsedMinutes(s, t)} 分钟` }
        break
      case 'prompt':
        overlay.value = { type: 'resume', remainingMs: timer.remainingMs(s, t) }
        break
      case 'restore':
        break
    }
  }

  // ---------- 计时循环 ----------
  function tick() {
    now.value = Date.now()
    const s = session.value
    if (!s) {
      document.title = scene.value ? `入画 · ${scene.value.title}` : '入画'
      return
    }
    if (timer.isFinished(s, now.value)) return finishSession()
    if (timer.pauseExpired(s, now.value)) {
      endSession('expired')
      overlay.value = { type: 'notice', title: '这次专注已结束', text: '暂停超过 30 分钟，已记录已专注的时间' }
      return
    }
    const where = s.mode === 'route' ? viewNode.value?.title : scene.value?.title
    document.title = `${s.state === 'paused' ? '⏸ ' : ''}${timer.formatClock(timer.remainingMs(s, now.value))} · ${where ?? '入画'}`
  }

  // ---------- 场景 ----------
  function setScene(id: string, source: 'random' | 'sequence' | 'result' | 'history') {
    if (id === settings.sceneId) return
    if (settings.sceneId) {
      history.push(settings.sceneId)
      recent.unshift(settings.sceneId)
      recent.splice(RECENT_LIMIT)
    }
    settings.sceneId = id
    markViewed()
    track('scene_view', { scene_id: id, source, mode: settings.mode })
  }

  function markViewed() {
    const id = scene.value?.id
    if (id && !progress.value.viewedSceneIds.includes(id)) progress.value.viewedSceneIds.push(id)
  }

  function stepScene(dir: -1 | 1) {
    if (settings.mode === 'route') return stepStation(dir)
    if (dir === -1) {
      const prev = history.pop()
      if (prev) {
        settings.sceneId = prev
        track('scene_view', { scene_id: prev, source: 'history', mode: 'roam' })
      }
      return
    }
    const pool = matchedUnlocked.value
    if (pool.length === 0) return toast('当前筛选下没有已解锁的风景')
    if (settings.shuffle) {
      const pick = pickRandom(pool, settings.sceneId, recent)
      if (pick) setScene(pick.id, 'random')
    } else {
      const i = pool.findIndex(s => s.id === settings.sceneId)
      setScene(pool[(i + 1) % pool.length].id, 'sequence')
    }
  }

  // ---------- 模式与筛选 ----------
  function switchMode(mode: Mode) {
    if (session.value?.kind === 'focus') return toast('专注进行中，结束后再切换')
    if (settings.mode === mode) {
      panel.value = panel.value === mode ? null : mode
      return
    }
    track('mode_switch', { from: settings.mode, to: mode })
    settings.mode = mode
    viewNodeId.value = null
    panel.value = mode
    markViewed()
  }

  function toggleFilter(dim: Dimension, value: string) {
    settings.filters = { ...settings.filters, [dim]: settings.filters[dim] === value ? undefined : value }
    track('scope_change', { type: 'filter', dimension: dim, value: settings.filters[dim] ?? 'none', result_count: matched.value.length })
  }

  function clearFilters() {
    settings.filters = {}
    track('scope_change', { type: 'clear' })
  }

  // ---------- 路线 ----------
  function viewNodeAt(nodeId: string) {
    const r = route.value
    const rp = routeProgress.value
    if (!r || !rp) return
    if (rp.pendingChoiceNodeId === nodeId) {
      overlay.value = { type: 'choice', forkId: nodeId }
      return
    }
    const node = r.nodes[nodeId]
    const isDone = rp.completedNodeIds.includes(nodeId)
    if (!isDone && nodeId !== rp.currentNodeId) return toast('完成上一站后解锁')
    if (session.value?.kind === 'focus') return toast('专注进行中，场景已锁定')
    viewNodeId.value = nodeId === rp.currentNodeId ? null : nodeId
    if (settings.mode !== 'route') settings.mode = 'route'
    overlay.value = { type: 'enter', nodeId: node.id }
  }

  function stepStation(dir: -1 | 1) {
    const r = route.value
    const rp = routeProgress.value
    const from = viewNode.value
    if (!r || !rp || !from || session.value?.kind === 'focus') return
    const to = neighbor(r, rp, from.id, dir)
    if (to) viewNodeId.value = to === rp.currentNodeId ? null : to
  }

  function chooseDirection(forkId: string, to: string) {
    const r = route.value
    const rp = routeProgress.value
    if (!r || !rp) return
    progress.value.routes[r.id] = chooseBranch(r, rp, forkId, to)
    track('route_choice', { route_id: r.id, node_id: forkId, option: to })
    viewNodeId.value = null
    overlay.value = { type: 'enter', nodeId: progress.value.routes[r.id].currentNodeId }
  }

  function deferChoice(forkId: string) {
    track('choice_defer', { route_id: route.value?.id, node_id: forkId })
    overlay.value = null
  }

  // ---------- 专注 ----------
  function startFocus() {
    if (session.value) return
    if (settings.mode === 'route') {
      const rp = routeProgress.value
      if (rp && !canStartFocus(rp)) {
        overlay.value = { type: 'choice', forkId: rp.pendingChoiceNodeId! }
        return
      }
    }
    const node = settings.mode === 'route' ? viewNode.value : null
    session.value = timer.createSession(
      {
        kind: 'focus',
        mode: settings.mode,
        sceneId: scene.value?.id ?? '',
        routeId: node ? route.value?.id : undefined,
        nodeId: node?.id,
        minutes: settings.durationMin
      },
      Date.now()
    )
    overlay.value = null
    panel.value = null
    popover.value = null
    track('focus_start', { duration: settings.durationMin, mode: settings.mode, route_id: session.value.routeId, node_id: session.value.nodeId })
    if (!soundOn.value) void enableSound()
  }

  function startBreak(minutes = 5) {
    session.value = timer.createSession({ kind: 'break', mode: settings.mode, sceneId: scene.value?.id ?? '', minutes }, Date.now())
    overlay.value = null
  }

  /** 底部 ▶ 按钮：开始 / 暂停 / 继续专注 */
  function primaryAction() {
    const s = session.value
    if (!s) return startFocus()
    const t = Date.now()
    if (s.state === 'running') {
      session.value = timer.pause(s, t)
      track('focus_pause', { reason: 'manual', elapsed_sec: Math.round(timer.elapsedMs(s, t) / 1000) })
    } else {
      session.value = timer.resume(s, t)
    }
  }

  function requestEnd() {
    const s = session.value
    if (!s) return
    if (s.kind === 'break') {
      session.value = null
      return
    }
    overlay.value = { type: 'confirmEnd', minutes: timer.elapsedMinutes(s, Date.now()) }
  }

  function confirmEnd() {
    endSession('abandon')
    overlay.value = null
  }

  function resumeAfterReload() {
    const s = session.value
    if (!s) return
    track('focus_resume_after_reload', { remaining_sec: Math.round(timer.remainingMs(s, Date.now()) / 1000) })
    session.value = timer.resume(s, Date.now())
    overlay.value = null
  }

  function endAfterReload() {
    const minutes = session.value ? timer.elapsedMinutes(session.value, Date.now()) : 0
    endSession('abandon')
    overlay.value = { type: 'notice', title: '已结束', text: `已记录 ${minutes} 分钟` }
  }

  function record(s: FocusSession, result: RecordResult, minutes: number) {
    const before = realm.value?.realm.id
    progress.value = addRecord(progress.value, {
      id: s.id,
      startedAt: s.startedAt,
      endedAt: Date.now(),
      minutes,
      durationMin: Math.round(s.durationSec / 60),
      result,
      mode: s.mode,
      routeId: s.routeId,
      nodeId: s.nodeId
    })
    const after = realm.value?.realm
    if (after && after.id !== before) {
      track('realm_up', { realm: after.id })
      return after.title
    }
    return undefined
  }

  /** 提前结束或超时：计入修为，不推进节点 */
  function endSession(result: 'abandon' | 'expired') {
    const s = session.value
    if (!s) return
    session.value = null
    if (s.kind === 'break') return
    const minutes = timer.elapsedMinutes(s, Date.now())
    record(s, result, minutes)
    track('focus_abandon', { elapsed_sec: Math.round(timer.elapsedMs(s, Date.now()) / 1000), reason: result === 'expired' ? 'timeout' : 'manual' })
    document.title = '入画'
  }

  /** 计时自然结束 */
  function finishSession() {
    const s = session.value
    if (!s) return
    session.value = null
    if (s.kind === 'break') {
      overlay.value = { type: 'notice', title: '休息结束', text: '可以继续了。' }
      document.title = '入画'
      return
    }
    const minutes = Math.round(s.durationSec / 60)
    const realmUp = record(s, 'complete', minutes)
    track('focus_complete', { duration: minutes, mode: s.mode, route_id: s.routeId, node_id: s.nodeId })

    let outcome: CompleteOutcome | undefined
    const r = s.routeId ? catalog.value?.routes.find(x => x.id === s.routeId) : null
    if (r && s.nodeId) {
      const res = completeNode(r, progress.value.routes[r.id], s.nodeId, minutes)
      progress.value.routes[r.id] = res.progress
      outcome = res.outcome
      if (outcome.kind === 'advanced' || outcome.kind === 'choice' || outcome.kind === 'chapter') {
        track('node_complete', { route_id: r.id, node_id: s.nodeId })
      }
      if (outcome.kind === 'chapter') track('chapter_complete', { route_id: r.id, badge: outcome.badge })
    }
    overlay.value = { type: 'complete', minutes, mode: s.mode, nodeId: s.nodeId, outcome, realmUp }
    document.title = document.hidden ? '✓ 专注完成' : '入画'
    playChime()
  }

  /** 完成卡片按钮 */
  function completeAction(action: 'next' | 'rest' | 'stay' | 'again' | 'choose') {
    const o = overlay.value
    track('complete_action', { action })
    if (action === 'choose' && o?.type === 'complete' && o.outcome?.kind === 'choice') {
      overlay.value = { type: 'choice', forkId: o.outcome.forkId }
      return
    }
    if (action === 'next') {
      viewNodeId.value = null
      overlay.value = viewNode.value ? { type: 'enter', nodeId: viewNode.value.id } : null
      return
    }
    if (action === 'rest') return startBreak(5)
    if (action === 'again') return startFocus()
    // stay：进度已经推进，画面留在刚完成的节点
    if (o?.type === 'complete' && o.nodeId && routeProgress.value?.currentNodeId !== o.nodeId) viewNodeId.value = o.nodeId
    overlay.value = null
  }

  function setDuration(min: number) {
    settings.durationMin = Math.min(180, Math.max(5, Math.round(min)))
  }

  // ---------- 声音 ----------
  function soundsFor(): Sound[] {
    const ids = settings.mode === 'route' ? viewNode.value?.audio : scene.value?.audio
    return (ids ?? []).map(id => soundMap.value.get(id)).filter((s): s is Sound => !!s)
  }

  async function enableSound() {
    try {
      await audio.start()
      audio.setVolume(settings.volume, settings.muted, 1.5)
      await audio.play(soundsFor())
      const first = !soundOn.value
      soundOn.value = true
      if (first) {
        track('audio_start', { scene_id: scene.value?.id })
        if (!settings.hasSeenOnboarding && !overlay.value && !session.value) {
          settings.hasSeenOnboarding = true
          overlay.value = { type: 'onboarding' }
        }
      }
    } catch (e) {
      toast('声音暂不可用')
      track('error', { type: 'audio', message: String(e) })
    }
  }

  function toggleMute() {
    if (!soundOn.value) return void enableSound()
    settings.muted = !settings.muted
  }

  function setVolume(v: number) {
    settings.volume = Math.min(100, Math.max(0, Math.round(v)))
    if (settings.volume > 0) settings.muted = false
  }

  watch(() => [settings.volume, settings.muted], () => audio.setVolume(settings.volume, settings.muted))
  watch(() => soundsFor().map(s => s.id).join(), () => {
    if (soundOn.value) void audio.play(soundsFor())
  })

  function playChime() {
    if (!soundOn.value || settings.muted) return
    try {
      const ctx = new AudioContext()
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = 660
      g.gain.setValueAtTime(0, ctx.currentTime)
      g.gain.linearRampToValueAtTime(0.15 * (settings.volume / 100), ctx.currentTime + 0.05)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 2)
      o.connect(g).connect(ctx.destination)
      o.start()
      o.stop(ctx.currentTime + 2)
      o.onended = () => void ctx.close()
    } catch {
      /* ignore */
    }
  }

  // ---------- 其它 ----------
  let toastTimer = 0
  function toast(text: string) {
    toastText.value = text
    clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => (toastText.value = ''), 2400)
  }

  function setQuality(q: Quality) {
    if (q !== settings.quality) track('quality_change', { from: settings.quality, to: q, reason: 'manual' })
    settings.quality = q
    popover.value = null
  }

  return {
    catalog, loadError, settings, progress, session, now, soundOn, overlay, panel, popover, toastText, viewNodeId,
    sceneMap, route, routeProgress, viewNode, scene, matched, activeFilterCount, remaining, running, realm, realmText,
    today, chapter,
    init, stepScene, setScene, switchMode, toggleFilter, clearFilters, viewNodeAt, chooseDirection, deferChoice,
    startFocus, primaryAction, requestEnd, confirmEnd, resumeAfterReload, endAfterReload, completeAction, setDuration,
    enableSound, toggleMute, setVolume, setQuality, toast,
    isUnlocked: (s: Scene) => isSceneUnlocked(s, progress.value)
  }
})
