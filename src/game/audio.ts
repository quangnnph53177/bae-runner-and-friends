type Cue = 'start' | 'jump' | 'gem' | 'shield' | 'tool' | 'crash'

const notes: Record<Cue, [number, number, number, OscillatorType]> = {
  start: [320, 740, 0.18, 'triangle'],
  jump: [240, 550, 0.13, 'triangle'],
  gem: [730, 1320, 0.16, 'sine'],
  shield: [480, 160, 0.24, 'triangle'],
  tool: [370, 830, 0.22, 'sine'],
  crash: [150, 36, 0.30, 'sawtooth'],
}

export class GameAudio {
  private context?: AudioContext
  enabled = true

  unlock() {
    if (!this.enabled || !window.AudioContext) return
    try {
      this.context ??= new AudioContext()
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
    } catch {
      // The game can run where audio is unavailable.
    }
  }

  play(cue: Cue) {
    const context = this.context
    if (!this.enabled || !context || context.state === 'closed') return
    const [start, end, duration, wave] = notes[cue]
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    const time = context.currentTime

    oscillator.type = wave
    oscillator.frequency.setValueAtTime(start, time)
    oscillator.frequency.exponentialRampToValueAtTime(end, time + duration)
    gain.gain.setValueAtTime(0.001, time)
    gain.gain.exponentialRampToValueAtTime(cue === 'crash' ? 0.045 : 0.11, time + 0.022)
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration)
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.addEventListener('ended', () => {
      oscillator.disconnect()
      gain.disconnect()
    }, { once: true })
    oscillator.start(time)
    oscillator.stop(time + duration)
  }

  dispose() {
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {})
    this.context = undefined
  }
}
