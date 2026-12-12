import { BarChart3, Bot, MessageSquare, CalendarClock, Clapperboard, Library, Film, HardDrive, Home, Lightbulb, Puzzle, Settings, Tv } from 'lucide-react'
import type { Channel } from '@shared/contracts'

export type View = 'home' | 'ideas' | 'new' | 'production' | 'library' | 'agents' | 'calendar' | 'stats' | 'assistant' | 'channels' | 'skills' | 'settings'

const NAV: { id: View; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Accueil', icon: Home },
  { id: 'ideas', label: 'Idées', icon: Lightbulb },
  { id: 'new', label: 'Nouvelle vidéo', icon: Clapperboard },
  { id: 'production', label: 'Production', icon: Film },
  { id: 'library', label: 'Bibliothèque', icon: Library },
  { id: 'agents', label: 'Agents', icon: Bot },
  { id: 'calendar', label: 'Calendrier', icon: CalendarClock },
  { id: 'stats', label: 'Statistiques', icon: BarChart3 },
  { id: 'assistant', label: 'Assistant', icon: MessageSquare },
  { id: 'channels', label: 'Chaînes', icon: Tv },
  { id: 'skills', label: 'Skills', icon: Puzzle },
  { id: 'settings', label: 'Réglages', icon: Settings }
]

interface Props {
  view: View
  onView: (v: View) => void
  channels: Channel[]
  current: Channel | null
  onSelectChannel: (id: string) => void
  dataDir: string | null
  hasVideo: boolean
}

/** Entrée du sélecteur qui mène à la page Chaînes (bouton « Nouvelle chaîne »). */
const NEW_CHANNEL = '__nouvelle__'

export function Sidebar({ view, onView, channels, current, onSelectChannel, dataDir, hasVideo }: Props) {
  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-line bg-surface max-[1180px]:w-16">
      <div className="p-4 max-[1180px]:p-2">
        <p className="mb-3 text-lg font-semibold tracking-tight max-[1180px]:sr-only">StudioFlow</p>
        <label className="flex flex-col gap-1 max-[1180px]:sr-only">
          <span className="text-xs text-muted">Chaîne</span>
          <select
            aria-label="Chaîne active"
            className="rounded-[9px] border border-line bg-bg px-2 py-1.5 text-sm"
            value={current?.id ?? ''}
            onChange={(e) => (e.target.value === NEW_CHANNEL ? onView('channels') : onSelectChannel(e.target.value))}
          >
            {channels.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            <option value={NEW_CHANNEL}>+ Nouvelle chaîne…</option>
          </select>
        </label>
      </div>
      <nav aria-label="Navigation principale" className="flex flex-1 flex-col gap-1 px-2">
        {NAV.filter((n) => n.id !== 'production' || hasVideo).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => onView(id)}
            aria-current={view === id ? 'page' : undefined}
            title={label}
            className={`flex items-center gap-3 rounded-[9px] px-3 py-2 text-left text-sm transition-colors duration-150 ${
              view === id ? 'bg-primary/25 text-fg' : 'text-muted hover:bg-bg hover:text-fg'
            }`}
          >
            <Icon size={18} aria-hidden />
            <span className="max-[1180px]:sr-only">{label}</span>
          </button>
        ))}
      </nav>
      <footer className="border-t border-line p-4 text-xs text-muted max-[1180px]:p-2" title={dataDir ?? ''}>
        <p className="flex items-center gap-2">
          <HardDrive size={16} aria-hidden />
          <span className="max-[1180px]:sr-only">Local · rien n’est publié</span>
        </p>
      </footer>
    </aside>
  )
}
