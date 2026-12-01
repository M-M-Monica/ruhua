/**
 * 内容目录（public/catalog.json）的类型。
 * 新增场景、声音、路线节点只改 catalog.json，不改代码。
 */

export type Dimension = 'world' | 'light' | 'weather' | 'motion'
export type Quality = '1080' | '1440'

export interface Scene {
  id: string
  title: string
  description: string
  tags: Record<Dimension, string>
  /** 海报帧（先显示，视频就绪后淡入） */
  poster: string
  /** 各画质的循环视频；没有视频时只显示海报帧 */
  video?: Partial<Record<Quality, string>>
  dominantColor: string
  /** 推荐声音 id，第一个为主环境声 */
  audio: string[]
  /** 路线节点场景：完成该节点后才在漫游中解锁 */
  unlock?: { routeId: string; nodeId: string }
}

export interface Sound {
  id: string
  title: string
  /** 真实音频文件；为空时用 synth 合成噪音占位 */
  src?: string
  synth?: 'white' | 'pink' | 'brown'
}

export interface ChoiceOption {
  label: string
  desc: string
  to: string
  previewSceneId: string
}

export interface RouteNode {
  id: string
  /** 显示编号，如 "4N" */
  no: string
  title: string
  sceneId: string
  audio: string[]
  enterText: string
  completeText: string
  /** 专注时长达到多少分钟才推进 */
  minMinutes: number
  next?: string
  choice?: { prompt: string; options: ChoiceOption[] }
  badge?: string
}

export interface Route {
  id: string
  title: string
  chapterTitle: string
  startNodeId: string
  /** 各境界在本路线中的叫法，与 realms 一一对应 */
  levelNames: string[]
  /** 修为在本路线中的单位，如 "里程" */
  unitLabel: string
  nodes: Record<string, RouteNode>
}

export interface Realm {
  id: string
  title: string
  minMinutes: number
}

export interface DimensionDef {
  id: Dimension
  label: string
  options: { value: string; label: string }[]
}

export interface Catalog {
  version: number
  dimensions: DimensionDef[]
  scenes: Scene[]
  sounds: Sound[]
  routes: Route[]
  realms: Realm[]
}
