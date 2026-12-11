import { useCallback, useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import {
  ArrowDown, ArrowUp, Bike, ChevronRight, Diamond, Gamepad2, House, Keyboard, Magnet, Pause, Play,
  RotateCcw, Settings2, Shield, ShieldOff, ShoppingBag, Timer, Trophy, Volume2, VolumeX, Wrench, Zap,
} from 'lucide-react'
import { cleanNickname, createRun, defaultProfile, equipRide, equipTool, NICKNAME_LIMIT, readProfile, recordRun, STORAGE_KEY, unlockItem, writeProfile, type Profile } from '../data/profile'
import { Engine, type Snapshot } from '../game/engine'
import { rides } from '../game/rides'
import { tools } from '../game/tools'
import { GarageDialog, ScoresDialog, SettingsDialog, StoreDialog } from './Dialogs'

const gameName = 'Bae Runner and Friends'
const intro: Snapshot = {
  phase: 'home', stats: { score: 0, gems: 0, seconds: 0 }, route: '', ride: 'foot', shield: false,
  tool: null, toolStatus: 'ready', toolRemaining: 0,
}
const formatScore = (value: number) => String(value).padStart(5, '0')
const compactEnergy = new Intl.NumberFormat(undefined, { notation: 'compact' })
type Panel = 'garage' | 'scores' | 'settings' | 'store'

function elapsedTime(seconds: number) {
  const wholeSeconds = Math.floor(seconds)
  return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, '0')}`
}

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const arena = useRef<HTMLElement>(null)
  const action = useRef<HTMLButtonElement>(null)
  const engine = useRef<Engine>(null)
  const [profile, setProfile] = useState(readProfile)
  const profileRef = useRef(profile)
  const runName = useRef(profile.settings.nickname)
  const unsaved = useRef(false)
  const [firstName, setFirstName] = useState('')
  const [snapshot, setSnapshot] = useState(intro)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [newRecord, setNewRecord] = useState(false)
  const [storageFailed, setStorageFailed] = useState(false)
  const [canvasUnavailable, setCanvasUnavailable] = useState(false)
  const { phase, stats, route, ride, shield, tool, toolStatus, toolRemaining } = snapshot
  const { energy, equipped, equippedTool } = profile.garage
  const ToolIcon = tool === 'magnet' ? Magnet : Timer
  const bestScore = profile.leaderboard[0]?.score ?? 0

  function persist(update: (current: Profile) => Profile): Promise<Profile> {
    function commit() {
      const current = unsaved.current ? profileRef.current : readProfile()
      const next = update(current)
      if (next !== current) {
        unsaved.current = !writeProfile(next)
        setStorageFailed(unsaved.current)
      }
      profileRef.current = next
      setProfile(next)
      return next
    }

    return navigator.locks?.request(STORAGE_KEY, commit) ?? Promise.resolve(commit())
  }

  const startRun = useCallback(() => {
    const current = profileRef.current
    if (!current.hasName) return
    runName.current = current.settings.nickname
    engine.current?.start(current.garage.equipped, current.garage.equippedTool)
  }, [])

  useEffect(() => {
    if (!canvas.current) return
    let game: Engine
    try {
      game = new Engine(canvas.current, setSnapshot, (result) => {
        const run = createRun(result, runName.current)
        void persist((current) => {
          setNewRecord(run.score > (current.leaderboard[0]?.score ?? 0))
          return recordRun(current, run)
        })
      })
    } catch {
      setCanvasUnavailable(true)
      return
    }
    engine.current = game
    game.setSound(profileRef.current.settings.sound)

    function pauseWhenHidden() {
      if (document.hidden) game.pause()
    }

    function pauseOnBlur() {
      game.pause()
    }

    function syncStorage(event: StorageEvent) {
      if (unsaved.current || (event.key !== STORAGE_KEY && event.key !== null)) return
      const next = readProfile()
      profileRef.current = next
      setProfile(next)
      setStorageFailed(false)
      game.setSound(next.settings.sound)
    }

    document.addEventListener('visibilitychange', pauseWhenHidden)
    window.addEventListener('storage', syncStorage)
    window.addEventListener('blur', pauseOnBlur)
    return () => {
      engine.current = null
      document.removeEventListener('visibilitychange', pauseWhenHidden)
      window.removeEventListener('storage', syncStorage)
      window.removeEventListener('blur', pauseOnBlur)
      game.dispose()
    }
  }, [])

  useEffect(() => {
    engine.current?.setRide(profile.garage.equipped)
  }, [profile.garage.equipped])

  useEffect(() => {
    if (panel) return
    if (phase === 'running') arena.current?.focus({ preventScroll: true })
    if (phase === 'paused' || phase === 'over') action.current?.focus({ preventScroll: true })
  }, [phase, panel])

  useEffect(() => {
    function keyDown(event: KeyboardEvent) {
      if (panel || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return
      const { code, target } = event
      if (target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable)) return
      const onButton = target instanceof HTMLElement && target.closest('button') !== null
      if (code === 'Space' && onButton) return
      const game = engine.current
      if (!game) return

      if (code === 'KeyP' || code === 'Escape') {
        if (event.repeat) return
        if (phase === 'running') game.pause()
        else if (phase === 'paused') game.resume()
        return
      }
      if (code === 'KeyE' && phase === 'running') {
        if (!event.repeat) game.activateTool()
        return
      }
      if (code === 'Space' || (code === 'ArrowUp' && phase === 'running')) {
        event.preventDefault()
        if (event.repeat) return
        if (phase === 'running') game.jump()
        else if (phase === 'paused') game.resume()
        else startRun()
      } else if (code === 'ArrowDown' && phase === 'running') {
        event.preventDefault()
        game.slide(true)
      }
    }

    function keyUp(event: KeyboardEvent) {
      if (event.code === 'ArrowDown') engine.current?.slide(false)
    }

    window.addEventListener('keydown', keyDown)
    window.addEventListener('keyup', keyUp)
    return () => {
      window.removeEventListener('keydown', keyDown)
      window.removeEventListener('keyup', keyUp)
    }
  }, [phase, panel, startRun])

  function open(next: Panel) {
    engine.current?.pause()
    setPanel(next)
  }

  async function toggleSound() {
    const next = await persist((current) => ({ ...current, settings: { ...current.settings, sound: !current.settings.sound } }))
    engine.current?.setSound(next.settings.sound, true)
  }

  function saveName(nickname: string) {
    return persist((current) => ({ ...current, hasName: true, settings: { ...current.settings, nickname } }))
  }

  async function submitFirstName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nickname = cleanNickname(firstName, '')
    if (!nickname) return
    await saveName(nickname)
    setFirstName('')
  }

  function slideStart(event: PointerEvent<HTMLButtonElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    engine.current?.slide(true)
  }

  return (
    <div className="shell mx-auto w-full">
      <header className="masthead flex items-center justify-between gap-3">
        <button className="brand flex items-center gap-3" type="button" onClick={() => engine.current?.goHome()} aria-label={`${gameName} home`}>
          <span className="brand-icon"><Zap size={21} strokeWidth={2.5} /></span>
          <span className="brand-text">Bae Runner <span>and Friends</span></span>
        </button>
        <nav className="flex items-center gap-2 sm:gap-3" aria-label="Game menu">
          <button className="nav-button" type="button" onClick={() => open('garage')} aria-label="Garage"><Bike size={18} /><span>Garage</span></button>
          <button className="nav-button" type="button" onClick={() => open('scores')} aria-label="Leaderboard"><Trophy size={17} /><span>Leaderboard</span></button>
          <button className="nav-button" type="button" onClick={() => open('settings')} aria-label="Settings"><Settings2 size={18} /><span>Settings</span></button>
          <button className="icon-button" type="button" onClick={toggleSound} aria-label="Sound effects" aria-pressed={profile.settings.sound} title={profile.settings.sound ? 'Mute sound' : 'Enable sound'}>
            {profile.settings.sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
        </nav>
      </header>

      <main>
        <div className="stage-top flex items-center justify-between gap-3">
          <div className="stage-label"><Gamepad2 size={17} /> <span>{phase === 'home' ? 'Endless Run' : route}</span></div>
          <div className="stage-summary">
            <div className="stage-best"><Trophy size={15} /> <span>Best score</span> <strong>{formatScore(bestScore)}</strong></div>
            <button className="secondary-button store-entry" type="button" onClick={() => open('store')} aria-label={`Open Store with ${energy.toLocaleString()} Energy`}>
              <ShoppingBag size={16} aria-hidden="true" /><span>Store</span><span className="store-entry-balance"><Diamond size={13} aria-hidden="true" />{compactEnergy.format(energy)}</span>
            </button>
          </div>
        </div>

        <section ref={arena} className={`arena arena--${phase}`} aria-label="Game arena" tabIndex={-1}>
          <canvas ref={canvas} className="game-canvas" aria-hidden="true" />
          {phase === 'home' ? (
            <div className="hero">
              <div className="hero-content">
                <h1><span>Bae Runner</span><span>and Friends</span></h1>
                <p>Race across rooftops and skybridges. Collect Energy to unlock vehicles and tools.</p>
                {profile.hasName ? (
                  <>
                    <div className="hero-profile">
                      <button type="button" onClick={() => open('settings')} aria-label="Change runner name">{profile.settings.nickname}</button>
                      <span>{rides[equipped].name}</span>
                      {equippedTool && <span>{tools[equippedTool].name}</span>}
                    </div>
                    {!canvasUnavailable && (
                      <div className="hero-actions flex flex-wrap items-center gap-4">
                        <button className="primary-button" type="button" onClick={startRun}><Play size={18} fill="currentColor" /> Start run <ChevronRight size={16} /></button>
                        <span className="key-prompt">Press <kbd>Space</kbd></span>
                      </div>
                    )}
                  </>
                ) : (
                  <form className="name-form" onSubmit={submitFirstName}>
                    <label htmlFor="first-name">Runner name</label>
                    <div className="name-actions">
                      <input id="first-name" autoComplete="nickname" spellCheck={false} required value={firstName} onChange={(event) => setFirstName(Array.from(event.target.value).slice(0, NICKNAME_LIMIT).join(''))} />
                      <button className="primary-button" type="submit" disabled={!cleanNickname(firstName, '')}>Save name <ChevronRight size={16} /></button>
                    </div>
                  </form>
                )}
                {canvasUnavailable && <p role="alert">Canvas 2D is unavailable in this browser.</p>}
              </div>
            </div>
          ) : (
            <div className="hud flex items-start justify-between gap-2">
              <div className="hud-stats flex gap-2 sm:gap-3">
                <div className="stat"><span>Score</span><strong data-testid="run-score">{formatScore(stats.score)}</strong></div>
                <div className="stat stat-gems"><span>Energy</span><strong data-testid="run-energy"><Diamond size={15} /> {stats.gems}</strong></div>
                {ride === 'bike' && (
                  <div className={shield ? 'shield-chip' : 'shield-chip shield-chip--spent'} role="img" aria-label={shield ? 'Shield ready' : 'Shield used'} title={shield ? 'Shield ready' : 'Shield used'}>
                    {shield ? <Shield size={17} /> : <ShieldOff size={17} />}
                  </div>
                )}
              </div>
              {phase === 'running' && <button className="icon-button hud-pause" type="button" aria-label="Pause game" onClick={() => engine.current?.pause()}><Pause size={19} /></button>}
            </div>
          )}

          {phase === 'running' && (
            <div className="touch-controls" aria-label="Touch controls">
              <button type="button" className="touch-button" aria-label="Jump" onPointerDown={() => engine.current?.jump()} onClick={(event) => { if (!event.detail) engine.current?.jump() }}><ArrowUp size={20} /> Jump</button>
              <button type="button" className="touch-button" aria-label="Slide" onPointerDown={slideStart} onPointerUp={() => engine.current?.slide(false)} onLostPointerCapture={() => engine.current?.slide(false)} onPointerCancel={() => engine.current?.slide(false)} onKeyDown={(event) => { if (event.code === 'Space' || event.code === 'Enter') engine.current?.slide(true) }} onKeyUp={(event) => { if (event.code === 'Space' || event.code === 'Enter') engine.current?.slide(false) }} onBlur={() => engine.current?.slide(false)}><ArrowDown size={20} /> Slide</button>
            </div>
          )}

          {phase === 'running' && tool && (
            <button className="secondary-button run-tool" type="button" data-status={toolStatus} disabled={toolStatus !== 'ready'}
              onClick={() => engine.current?.activateTool()}
              aria-label={toolStatus === 'ready' ? `Use ${tools[tool].name}` : `${tools[tool].name} ${toolStatus === 'active' ? 'active' : 'used'}`}>
              <ToolIcon size={18} aria-hidden="true" />
              {toolStatus === 'ready' ? <><span className="run-tool-label">{tools[tool].name}</span><kbd>E</kbd></> : (
                <span>{toolStatus === 'active' ? `${Math.ceil(toolRemaining)}s` : 'Used'}</span>
              )}
            </button>
          )}

          {phase === 'paused' && (
            <div className="game-overlay">
              <div className="game-card">
                <span className="feature-icon game-card-icon"><Pause size={23} /></span>
                <p className="stage-brand">{gameName}</p>
                <h2>Run paused</h2>
                <button ref={action} type="button" className="primary-button justify-center" onClick={() => engine.current?.resume()}><Play size={17} fill="currentColor" /> Resume run</button>
                <div className="card-actions">
                  <button type="button" className="secondary-button" onClick={startRun}><RotateCcw size={15} /> Restart</button>
                  <button type="button" className="secondary-button" onClick={() => engine.current?.goHome()}><House size={15} /> Home</button>
                </div>
              </div>
            </div>
          )}

          {phase === 'over' && (
            <div className="game-overlay">
              <div className="game-card">
                <span className="feature-icon game-card-icon"><Zap size={23} /></span>
                <p className="stage-brand">{gameName}</p>
                <h2>Game over</h2>
                {newRecord && <p className="record-label"><Trophy size={14} /> New best score</p>}
                <dl className="finish-stats">
                  <div><dt>Score</dt><dd>{stats.score.toLocaleString()}</dd></div>
                  <div><dt>Energy</dt><dd className="finish-energy">+{stats.gems}</dd></div>
                  <div><dt>Time</dt><dd>{elapsedTime(stats.seconds)}</dd></div>
                </dl>
                <button ref={action} type="button" className="primary-button justify-center" onClick={startRun}><RotateCcw size={17} /> Run again</button>
                <div className="card-actions card-actions--finish">
                  <button type="button" className="secondary-button" onClick={() => open('scores')}><Trophy size={15} /> Scores</button>
                  <button type="button" className="secondary-button" onClick={() => open('store')}><ShoppingBag size={15} /> Store</button>
                  <button type="button" className="secondary-button" onClick={() => engine.current?.goHome()}><House size={15} /> Home</button>
                </div>
              </div>
            </div>
          )}
        </section>

        <section className="controls" aria-labelledby="controls-title">
          <h2 id="controls-title"><Keyboard size={17} /> Controls</h2>
          <div className="control-grid grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            <div className="control"><span className="feature-icon"><ArrowUp size={19} /></span><div><strong>Jump</strong><span className="desktop-keys"><kbd>Space</kbd><kbd aria-label="Arrow Up">↑</kbd></span><span className="mobile-keys">Tap Jump</span></div></div>
            <div className="control"><span className="feature-icon"><ArrowDown size={19} /></span><div><strong>Slide</strong><span className="desktop-keys"><kbd aria-label="Arrow Down">↓</kbd> Hold</span><span className="mobile-keys">Hold Slide</span></div></div>
            <div className="control"><span className="feature-icon"><Pause size={18} /></span><div><strong>Pause</strong><span className="desktop-keys"><kbd>Esc</kbd><kbd>P</kbd></span><span className="mobile-keys">Tap Pause</span></div></div>
            <div className="control"><span className="feature-icon"><Wrench size={18} /></span><div><strong>Use tool</strong><span className="desktop-keys"><kbd>E</kbd></span><span className="mobile-keys">Tap tool icon</span></div></div>
          </div>
        </section>

        {storageFailed && <p className="storage-message" role="status">This browser could not save your changes. They are available until you close or reload the page.</p>}
      </main>

      {panel === 'scores' && <ScoresDialog profile={profile} onClose={() => setPanel(null)} />}
      {panel === 'store' && (
        <StoreDialog garage={profile.garage} onClose={() => setPanel(null)} onGarage={() => setPanel('garage')}
          onUnlock={(item) => { void persist((current) => unlockItem(current, item)) }} />
      )}
      {panel === 'garage' && (
        <GarageDialog garage={profile.garage} onClose={() => setPanel(null)} onStore={() => setPanel('store')}
          onEquipRide={(ride) => { void persist((current) => equipRide(current, ride)) }}
          onEquipTool={(tool) => { void persist((current) => equipTool(current, tool)) }} />
      )}
      {panel === 'settings' && <SettingsDialog
        profile={profile}
        onClose={() => setPanel(null)}
        onSave={async (nickname) => {
          await saveName(nickname)
          setPanel(null)
        }}
        onSound={toggleSound}
        onReset={async () => {
          const next = await persist(defaultProfile)
          engine.current?.goHome()
          engine.current?.setSound(next.settings.sound)
          setPanel(null)
        }}
      />}
    </div>
  )
}
