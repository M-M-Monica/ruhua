/**
 * 埋点：业务代码只调用 track(事件名, 属性)，具体发到哪个统计服务由环境变量决定。
 * - 开发时默认 console：在浏览器控制台看到每个事件
 * - VITE_ANALYTICS=umami：Umami（推荐，支持自定义事件、漏斗、留存报表）
 * - VITE_ANALYTICS=baidu：百度统计（事件属性会被压缩成 label 字符串）
 */

export type EventProps = Record<string, string | number | boolean | undefined | null>

type Provider = 'console' | 'umami' | 'baidu' | 'none'

declare global {
  interface Window {
    umami?: { track: (name: string, data?: Record<string, unknown>) => void }
    _hmt?: unknown[][]
  }
}

const provider: Provider = (import.meta.env.VITE_ANALYTICS as Provider | undefined) ?? 'console'
const queue: [string, EventProps][] = []
let ready = provider === 'console' || provider === 'none'

function clean(props: EventProps): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {}
  for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== null) out[k] = v
  return out
}

function send(name: string, props: EventProps) {
  const data = clean(props)
  switch (provider) {
    case 'console':
      console.info('[track]', name, data)
      break
    case 'umami':
      window.umami?.track(name, data)
      break
    case 'baidu':
      // _trackEvent: 类别, 操作, 标签
      window._hmt?.push(['_trackEvent', 'ruhua', name, JSON.stringify(data).slice(0, 200)])
      break
  }
}

function loadScript(src: string, attrs: Record<string, string> = {}, onload?: () => void) {
  const s = document.createElement('script')
  s.async = true
  s.src = src
  Object.entries(attrs).forEach(([k, v]) => s.setAttribute(k, v))
  if (onload) s.onload = onload
  document.head.appendChild(s)
}

function flush() {
  ready = true
  while (queue.length) {
    const [n, p] = queue.shift()!
    send(n, p)
  }
}

export function initAnalytics() {
  if (provider === 'umami') {
    const src = import.meta.env.VITE_UMAMI_SRC
    const id = import.meta.env.VITE_UMAMI_WEBSITE_ID
    if (!src || !id) return console.warn('[track] 缺少 VITE_UMAMI_SRC / VITE_UMAMI_WEBSITE_ID')
    loadScript(src, { 'data-website-id': id }, flush)
  } else if (provider === 'baidu') {
    const id = import.meta.env.VITE_BAIDU_ID
    if (!id) return console.warn('[track] 缺少 VITE_BAIDU_ID')
    window._hmt = window._hmt ?? []
    loadScript(`https://hm.baidu.com/hm.js?${id}`)
    flush() // 百度统计的 _hmt 是队列，脚本加载前 push 也会被处理
  }
}

export function track(name: string, props: EventProps = {}) {
  if (provider === 'none') return
  if (!ready) queue.push([name, props])
  else send(name, props)
}
