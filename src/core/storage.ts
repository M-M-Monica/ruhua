/**
 * 本地存储：所有读写都经过这里。
 * - 每份数据带版本号，结构变了用 migrate 迁移，老用户进度不丢
 * - 隐私模式等 localStorage 不可用时，退回内存运行，不白屏
 */

const PREFIX = 'ruhua.'
const memory = new Map<string, string>()

function probe(): boolean {
  try {
    const k = `${PREFIX}__probe`
    localStorage.setItem(k, '1')
    localStorage.removeItem(k)
    return true
  } catch {
    return false
  }
}

let persistent: boolean | null = null
export function isPersistent(): boolean {
  if (persistent === null) persistent = typeof localStorage !== 'undefined' && probe()
  return persistent
}

function rawGet(key: string): string | null {
  if (isPersistent()) {
    try {
      return localStorage.getItem(PREFIX + key)
    } catch {
      /* fall through */
    }
  }
  return memory.get(key) ?? null
}

function rawSet(key: string, value: string | null) {
  if (isPersistent()) {
    try {
      if (value === null) localStorage.removeItem(PREFIX + key)
      else localStorage.setItem(PREFIX + key, value)
      return
    } catch {
      /* 存储已满等情况，退回内存 */
    }
  }
  if (value === null) memory.delete(key)
  else memory.set(key, value)
}

interface Envelope<T> {
  v: number
  data: T
  savedAt: number
}

/**
 * 读取数据。版本不一致时调用 migrate(旧版本号, 旧数据)，返回 null 表示放弃旧数据。
 * 数据损坏时返回 null，由调用方使用默认值。
 */
export function load<T>(key: string, version: number, migrate?: (fromVersion: number, data: unknown) => T | null): T | null {
  const raw = rawGet(key)
  if (!raw) return null
  try {
    const env = JSON.parse(raw) as Envelope<unknown>
    if (env.v === version) return env.data as T
    return migrate ? migrate(env.v, env.data) : null
  } catch {
    return null
  }
}

export function save<T>(key: string, version: number, data: T) {
  const env: Envelope<T> = { v: version, data, savedAt: Date.now() }
  rawSet(key, JSON.stringify(env))
}

export function remove(key: string) {
  rawSet(key, null)
}

/** 清除所有入画数据 */
export function clearAll() {
  memory.clear()
  if (!isPersistent()) return
  Object.keys(localStorage)
    .filter(k => k.startsWith(PREFIX))
    .forEach(k => localStorage.removeItem(k))
}

/** 匿名客户端 ID（不含任何个人信息），用于以后兑换码绑定设备、数据合并 */
export function clientId(): string {
  let id = load<string>('client', 1)
  if (!id) {
    id = `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
    save('client', 1, id)
  }
  return id
}
