import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Bike, CarFront, Check, Diamond, Footprints, History, Magnet, Settings2, ShoppingBag, Timer, Trophy, Volume2, VolumeX, Wrench, X, Zap } from 'lucide-react'
import { cleanNickname, NICKNAME_LIMIT, type Profile, type StoreItemId } from '../data/profile'
import { loadRideArt } from '../game/ride-art'
import { renderRidePreview } from '../game/render'
import { rideGroups, rides, type RideId } from '../game/rides'
import { toolIds, tools, type ToolId } from '../game/tools'

type DialogProps = { title: string; icon: ReactNode; onClose: () => void; children: ReactNode; className?: string }

function Dialog({ title, icon, onClose, children, className = '' }: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = dialogRef.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className={`dialog ${className}`}
      aria-labelledby="dialog-title"
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
    >
      <div className="dialog-body">
        <header className="dialog-header flex items-center justify-between gap-4">
          <div className="flex items-center gap-3"><span className="feature-icon">{icon}</span><h2 id="dialog-title">{title}</h2></div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close dialog" autoFocus><X size={19} /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

const dates = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

const rideIcons: Partial<Record<RideId, typeof Bike>> = {
  foot: Footprints,
  skateboard: Zap,
  streetBoard: Zap,
  longboard: Zap,
  driftCoupe: CarFront,
  rallyBuggy: CarFront,
}
const toolIcons = { magnet: Magnet, slowmo: Timer }

function RidePreview({ ride }: { ride: RideId }) {
  const preview = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const context = preview.current?.getContext('2d')
    if (!context) return
    renderRidePreview(context, ride)
    let active = true
    void loadRideArt(ride)?.then(() => {
      if (active) renderRidePreview(context, ride)
    })
    return () => { active = false }
  }, [ride])
  return <canvas ref={preview} width={300} height={134} data-ride={ride} aria-hidden="true" />
}

type StoreCardProps = {
  name: string; detail: string; cost: number; owned: boolean; energy: number
  preview: ReactNode; onUnlock: () => void
}

function StoreCard({ name, detail, cost, owned, energy, preview, onUnlock }: StoreCardProps) {
  const missing = Math.max(0, cost - energy)
  return (
    <li className="store-card">
      <div className="store-preview" aria-hidden="true">{preview}</div>
      <div className="store-card-body">
        <h4>{name}</h4>
        <p>{detail}</p>
        <div className="store-card-action">
          {owned ? <span className="store-owned"><Check size={16} aria-hidden="true" /> Owned</span> : (
            <>
              <span className="store-price"><Diamond size={15} aria-hidden="true" /> {cost} <span className="sr-only">Energy</span></span>
              <button className="secondary-button" type="button" disabled={missing > 0} onClick={onUnlock} aria-label={`Unlock ${name} for ${cost} Energy`}>Unlock</button>
            </>
          )}
        </div>
        {!owned && missing > 0 && <p className="store-shortfall">Need {missing} more Energy</p>}
      </div>
    </li>
  )
}

type StoreProps = {
  garage: Profile['garage']; onClose: () => void; onGarage: () => void; onUnlock: (item: StoreItemId) => void
}

export function StoreDialog({ garage, onClose, onGarage, onUnlock }: StoreProps) {
  const [section, setSection] = useState<'vehicles' | 'tools'>('vehicles')
  return (
    <Dialog title="Energy Store" icon={<ShoppingBag size={19} />} className="store-dialog" onClose={onClose}>
      <div className="store-toolbar">
        <div className="store-balance"><span>Available Energy</span><strong aria-live="polite"><Diamond size={17} aria-hidden="true" /> {garage.energy.toLocaleString()}</strong></div>
        <button className="secondary-button" type="button" onClick={onGarage}><Bike size={16} aria-hidden="true" /> Garage</button>
      </div>
      <div className="segments store-sections" role="group" aria-label="Store sections">
        <button type="button" className="segment" aria-pressed={section === 'vehicles'} onClick={() => setSection('vehicles')}><Bike size={16} aria-hidden="true" /> Vehicles</button>
        <button type="button" className="segment" aria-pressed={section === 'tools'} onClick={() => setSection('tools')}><Wrench size={16} aria-hidden="true" /> Tools</button>
      </div>
      {section === 'vehicles' ? rideGroups.map(({ title, rides: groupRides }) => (
        <section className="store-section" key={title} aria-label={title}>
          <h3>{title}</h3>
          <ul className="store-grid">
            {groupRides.map((id) => (
              <StoreCard key={id} {...rides[id]} owned={garage.owned.includes(id)} energy={garage.energy}
                preview={<RidePreview ride={id} />} onUnlock={() => onUnlock(id)} />
            ))}
          </ul>
        </section>
      )) : (
        <ul className="store-grid store-section" aria-label="Tools">
          {toolIds.map((id) => {
            const Icon = toolIcons[id]
            return (
              <StoreCard key={id} {...tools[id]} owned={garage.ownedTools.includes(id)} energy={garage.energy}
                preview={<Icon className={`store-tool-art store-tool-art--${id}`} size={48} strokeWidth={1.6} />} onUnlock={() => onUnlock(id)} />
            )
          })}
        </ul>
      )}
    </Dialog>
  )
}

type GearOptionProps = { name: string; detail: string; icon: ReactNode; equipped: boolean; onEquip: () => void }

function GearOption({ name, detail, icon, equipped, onEquip }: GearOptionProps) {
  return (
    <li className="ride-option" data-equipped={equipped}>
      <span className="feature-icon" aria-hidden="true">{icon}</span>
      <div className="ride-info"><h4>{name}</h4><p>{detail}</p></div>
      {equipped ? <span className="ride-equipped">Equipped</span> : (
        <button className="secondary-button" type="button" onClick={onEquip} aria-label={`Equip ${name}`}>Equip</button>
      )}
    </li>
  )
}

type GarageProps = {
  garage: Profile['garage']; onClose: () => void; onStore: () => void
  onEquipRide: (ride: RideId) => void; onEquipTool: (tool: ToolId | null) => void
}

export function GarageDialog({ garage, onClose, onStore, onEquipRide, onEquipTool }: GarageProps) {
  return (
    <Dialog title="Garage" icon={<Bike size={19} />} onClose={onClose}>
      <p className="dialog-caption">Take one vehicle and one tool into your next run.</p>
      <h3 className="gear-heading">Vehicle</h3>
      <ul className="ride-list">
        {garage.owned.map((id) => {
          const Icon = rideIcons[id] ?? Bike
          return <GearOption key={id} {...rides[id]} icon={<Icon size={19} />} equipped={garage.equipped === id} onEquip={() => onEquipRide(id)} />
        })}
      </ul>
      <h3 className="gear-heading">Tool</h3>
      <ul className="ride-list">
        <GearOption name="No tool" detail="Keep this slot empty." icon={<Wrench size={19} />} equipped={garage.equippedTool === null} onEquip={() => onEquipTool(null)} />
        {garage.ownedTools.map((id) => {
          const Icon = toolIcons[id]
          return <GearOption key={id} {...tools[id]} icon={<Icon size={19} />} equipped={garage.equippedTool === id} onEquip={() => onEquipTool(id)} />
        })}
      </ul>
      <button className="secondary-button garage-store" type="button" onClick={onStore}><ShoppingBag size={16} aria-hidden="true" /> Open Store</button>
    </Dialog>
  )
}

export function ScoresDialog({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const [view, setView] = useState<'leaderboard' | 'history'>('leaderboard')
  const ranking = view === 'leaderboard'
  const runs = profile[view]

  return (
    <Dialog title="Scores" icon={<Trophy size={19} />} onClose={onClose}>
      <div className="segments" role="group" aria-label="Score view">
        <button className="segment" type="button" aria-pressed={ranking} onClick={() => setView('leaderboard')}><Trophy size={16} /> Leaderboard</button>
        <button className="segment" type="button" aria-pressed={!ranking} onClick={() => setView('history')}><History size={16} /> Run history</button>
      </div>
      <p className="dialog-caption">{ranking ? 'Top 10 runs on this device' : 'Your latest 30 completed runs'}</p>
      {runs.length === 0 ? (
        <div className="empty-state"><Trophy size={26} /><p>Complete a run to post your first score.</p></div>
      ) : (
        <div className="score-scroll">
          <table className="score-table">
            <caption className="sr-only">{ranking ? 'Leaderboard' : 'Run history'}</caption>
            <thead><tr><th scope="col">{ranking ? 'Rank' : 'Date'}</th><th scope="col">Runner</th><th scope="col">Score</th></tr></thead>
            <tbody>
              {runs.map((run, index) => (
                <tr key={run.id}>
                  <td className={ranking && index === 0 ? 'cyan-text' : undefined}>{ranking ? String(index + 1).padStart(2, '0') : dates.format(run.endedAt)}</td>
                  <td className="runner-name">{run.nickname}</td>
                  <td>{run.score.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Dialog>
  )
}

type SettingsProps = { profile: Profile; onClose: () => void; onSave: (nickname: string) => void; onSound: () => void; onReset: () => void }

export function SettingsDialog({ profile, onClose, onSave, onSound, onReset }: SettingsProps) {
  const [nickname, setNickname] = useState(profile.settings.nickname)
  const [confirmReset, setConfirmReset] = useState(false)

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSave(cleanNickname(nickname))
  }

  return (
    <Dialog title="Settings" icon={<Settings2 size={19} />} onClose={onClose}>
      <form onSubmit={save} className="settings-form">
        <label htmlFor="nickname">Runner nickname</label>
        <input id="nickname" autoComplete="off" spellCheck={false} value={nickname} onChange={(event) => setNickname(Array.from(event.target.value).slice(0, NICKNAME_LIMIT).join(''))} aria-describedby="nickname-hint" />
        <p className="field-hint" id="nickname-hint">Shown beside the scores from your next runs.</p>
        <div className="setting-row flex items-center justify-between gap-4">
          <div><h3>Sound effects</h3><p>Jump, collect, and crash sounds</p></div>
          <button type="button" className="sound-toggle" role="switch" aria-label="Sound effects" aria-checked={profile.settings.sound} onClick={onSound}>
            {profile.settings.sound ? <Volume2 size={17} /> : <VolumeX size={17} />}{profile.settings.sound ? 'On' : 'Off'}
          </button>
        </div>
        <button className="primary-button justify-center" type="submit" disabled={confirmReset}>Save settings</button>
      </form>
      <div className="reset-section">
        {confirmReset ? (
          <>
            <p>Clear your name, scores, Energy, and unlocked gear on this device?</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="secondary-button" type="button" onClick={() => setConfirmReset(false)}>Cancel</button>
              <button className="danger-button" type="button" onClick={onReset}>Reset all data</button>
            </div>
          </>
        ) : <button className="reset-link" type="button" onClick={() => setConfirmReset(true)}>Reset local data</button>}
      </div>
    </Dialog>
  )
}
