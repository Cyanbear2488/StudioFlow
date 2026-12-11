import { useCallback, useEffect, useState } from 'react'
import type { AppState, Channel, Idea } from '@shared/contracts'
import type { Video } from '@shared/production'
import type { AppErrorInfo } from '@shared/result'
import { call, errorInfo } from './api'
import { Sidebar, type View } from './components/Sidebar'
import { ErrorBox } from './components/ui'
import { ChannelsView } from './views/ChannelsView'
import { AgentsView } from './views/AgentsView'
import { CalendarView } from './views/CalendarView'
import { LibraryView } from './views/LibraryView'
import { StatsView } from './views/StatsView'
import { AssistantView } from './views/AssistantView'
import { HomeView } from './views/HomeView'
import { IdeasView } from './views/IdeasView'
import { NewVideoView } from './views/NewVideoView'
import { ProductionView } from './views/ProductionView'
import { SettingsView } from './views/SettingsView'
import { SkillsView } from './views/SkillsView'
import { WelcomeView } from './views/WelcomeView'

const CURRENT_KEY = 'studioflow.currentChannel'
const VIDEO_KEY = 'studioflow.currentVideo'

export function App() {
  const [state, setState] = useState<AppState | null>(null)
  const [channels, setChannels] = useState<Channel[]>([])
  const [currentId, setCurrentId] = useState<string | null>(() => localStorage.getItem(CURRENT_KEY))
  const [videoId, setVideoId] = useState<string | null>(() => localStorage.getItem(VIDEO_KEY))
  const [view, setView] = useState<View>(() => (localStorage.getItem(VIDEO_KEY) ? 'production' : 'home'))
  const openVideo = (id: string) => {
    setVideoId(id)
    localStorage.setItem(VIDEO_KEY, id)
    setView('production')
  }
  const [error, setError] = useState<AppErrorInfo | null>(null)
  const [fromIdea, setFromIdea] = useState<Idea | null>(null)
  const [template, setTemplate] = useState<Video | null>(null)
  const goTo = (v: View) => {
    if (v === 'new') {
      setFromIdea(null)
      setTemplate(null)
    }
    setView(v)
  }

  const reload = useCallback(async () => {
    try {
      const s = await call('app:getState')
      setState(s)
      if (s.configured) setChannels(await call('channels:list'))
    } catch (e) {
      setError(errorInfo(e))
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const current = channels.find((c) => c.id === currentId) ?? channels[0] ?? null

  const selectChannel = (id: string) => {
    setCurrentId(id)
    localStorage.setItem(CURRENT_KEY, id)
  }

  if (!state) return <div className="p-8 text-muted">Chargement…</div>

  if (!state.configured || channels.length === 0)
    return (
      <WelcomeView
        state={state}
        onDone={async (channel) => {
          selectChannel(channel.id)
          setView('home')
          await reload()
        }}
        onStateChange={setState}
      />
    )

  return (
    <div className="flex h-full">
      <Sidebar view={view} onView={goTo} hasVideo={videoId !== null} channels={channels} current={current} onSelectChannel={selectChannel} dataDir={state.dataDir} />
      <main className="min-w-0 flex-1 overflow-y-auto px-8 py-8">
        <ErrorBox error={error} />
        {current && view === 'home' && <HomeView channel={current} onCreate={() => goTo('new')} onOpenVideo={openVideo} />}
        {current && view === 'ideas' && (
          <IdeasView
            key={current.id}
            channel={current}
            onProduce={(idea) => {
              setFromIdea(idea)
              setTemplate(null)
              setView('new')
            }}
          />
        )}
        {current && view === 'new' && <NewVideoView
            key={template?.id ?? fromIdea?.id ?? 'libre'}
            channel={current}
            onStarted={openVideo}
            fromIdea={fromIdea?.channelId === current.id ? fromIdea : null}
            template={template?.channelId === current.id ? template : null}
          />}
        {view === 'production' && videoId && <ProductionView key={videoId} videoId={videoId} onOpen={openVideo} />}
        {view === 'channels' && (
          <ChannelsView
            channels={channels}
            current={current}
            onChanged={async (selectId) => {
              if (selectId) selectChannel(selectId)
              await reload()
            }}
          />
        )}
        {current && view === 'agents' && <AgentsView key={current.id} channel={current} onOpenVideo={openVideo} />}
        {current && view === 'calendar' && <CalendarView key={current.id} channel={current} onOpenVideo={openVideo} />}
        {view === 'library' && (
          <LibraryView
            channels={channels}
            current={current}
            onOpenVideo={openVideo}
            onDuplicate={(video) => {
              selectChannel(video.channelId)
              setFromIdea(null)
              setTemplate(video)
              setView('new')
            }}
          />
        )}
        {current && view === 'stats' && <StatsView key={current.id} channel={current} />}
        {current && view === 'assistant' && <AssistantView key={current.id} channel={current} onNavigate={goTo} />}
        {view === 'skills' && <SkillsView />}
        {view === 'settings' && <SettingsView state={state} />}
      </main>
    </div>
  )
}
