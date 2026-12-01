/**
 * 声音引擎（Web Audio）。
 * - AudioBufferSourceNode + loop：样本级无缝循环
 * - GainNode：淡入淡出和音量（iOS 不能用 JS 改 <audio> 的音量）
 * - 声音没有 src 时，合成白 / 粉红 / 棕噪音占位，方便没有素材时开发
 * - AudioContext 必须在用户点击后创建，所以由"轻触入画"触发 start()
 */
import type { Sound } from '@/core/types'

interface Layer {
  id: string
  source: AudioBufferSourceNode
  gain: GainNode
}

const LAYER_GAINS = [0.8, 0.45]
const MAX_BUFFERS = 4

class AudioEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private layers: Layer[] = []
  private buffers = new Map<string, AudioBuffer>()
  private playToken = 0

  get started() {
    return !!this.ctx
  }

  async start() {
    if (!this.ctx) {
      this.ctx = new AudioContext()
      this.master = this.ctx.createGain()
      this.master.gain.value = 0
      this.master.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume()
  }

  /** volume: 0–100 */
  setVolume(volume: number, muted: boolean, fadeSec = 0.3) {
    if (!this.ctx || !this.master) return
    const target = muted ? 0 : Math.pow(volume / 100, 2) // 平方曲线，听感更线性
    const t = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(t)
    this.master.gain.setValueAtTime(this.master.gain.value, t)
    this.master.gain.linearRampToValueAtTime(target, t + fadeSec)
  }

  /** 交叉淡化到新的一组声音（最多 2 层） */
  async play(sounds: Sound[], fadeSec = 1.5) {
    if (!this.ctx || !this.master) return
    const token = ++this.playToken
    const wanted = sounds.slice(0, LAYER_GAINS.length)
    if (wanted.map(s => s.id).join() === this.layers.map(l => l.id).join()) return

    const buffers = await Promise.all(wanted.map(s => this.bufferOf(s).catch(() => null)))
    if (token !== this.playToken) return // 期间又切换了，放弃这次

    const ctx = this.ctx
    const t = ctx.currentTime
    for (const old of this.layers) {
      old.gain.gain.cancelScheduledValues(t)
      old.gain.gain.setValueAtTime(old.gain.gain.value, t)
      old.gain.gain.linearRampToValueAtTime(0, t + fadeSec)
      old.source.stop(t + fadeSec + 0.05)
    }
    this.layers = []
    wanted.forEach((sound, i) => {
      const buffer = buffers[i]
      if (!buffer) return
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.loop = true
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(LAYER_GAINS[i], t + fadeSec)
      source.connect(gain).connect(this.master!)
      source.start(t, Math.random() * buffer.duration)
      this.layers.push({ id: sound.id, source, gain })
    })
  }

  private async bufferOf(sound: Sound): Promise<AudioBuffer> {
    const cached = this.buffers.get(sound.id)
    if (cached) return cached
    const ctx = this.ctx!
    let buffer: AudioBuffer
    if (sound.src) {
      const res = await fetch(sound.src)
      if (!res.ok) throw new Error(`audio ${res.status}`)
      buffer = await ctx.decodeAudioData(await res.arrayBuffer())
    } else {
      buffer = synthNoise(ctx, sound.synth ?? 'pink')
    }
    // 解码后的音频很占内存，只保留最近几条
    this.buffers.set(sound.id, buffer)
    while (this.buffers.size > MAX_BUFFERS) {
      const oldest = this.buffers.keys().next().value!
      if (this.layers.some(l => l.id === oldest)) break
      this.buffers.delete(oldest)
    }
    return buffer
  }
}

/** 合成一段可无缝循环的噪音：尾部 0.5 秒与开头交叉混合 */
function synthNoise(ctx: AudioContext, type: 'white' | 'pink' | 'brown', seconds = 10): AudioBuffer {
  const rate = ctx.sampleRate
  const fade = Math.floor(rate * 0.5)
  const len = Math.floor(rate * seconds)
  const buffer = ctx.createBuffer(2, len, rate)
  for (let ch = 0; ch < 2; ch++) {
    const raw = new Float32Array(len + fade)
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0
    for (let i = 0; i < raw.length; i++) {
      const w = Math.random() * 2 - 1
      if (type === 'white') raw[i] = w * 0.25
      else if (type === 'brown') {
        last = (last + 0.02 * w) / 1.02
        raw[i] = last * 3
      } else {
        b0 = 0.99886 * b0 + w * 0.0555179
        b1 = 0.99332 * b1 + w * 0.0750759
        b2 = 0.969 * b2 + w * 0.153852
        b3 = 0.8665 * b3 + w * 0.3104856
        b4 = 0.55 * b4 + w * 0.5329522
        b5 = -0.7616 * b5 - w * 0.016898
        raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.08
        b6 = w * 0.115926
      }
    }
    const out = buffer.getChannelData(ch)
    for (let i = 0; i < len; i++) out[i] = raw[i]
    for (let i = 0; i < fade; i++) {
      const k = i / fade
      out[i] = raw[i] * k + raw[len + i] * (1 - k)
    }
  }
  return buffer
}

export const audio = new AudioEngine()
