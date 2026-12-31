import { useState } from 'preact/hooks';
import type { Simulation } from '../../sim/Simulation';
import { BRANDS } from '../../content/brands';
import { formatClock, toCalendar } from '../../sim/core/time';
import { useSimEvents } from '../hooks/useSim';
import { Icon } from '../components/Icon';
import { LcdText } from '../components/Lcd';
import { appIcon } from './appIcons';
import { PhoneBackContext, type PhoneBack } from './back';
import { PlayerFace } from './industry/bits';
import { BankApp } from './BankApp';
import { MessagesApp } from './MessagesApp';
import { DashBiteApp } from './DashBiteApp';
import { ProfileApp } from './ProfileApp';
import { BeatHubApp } from './beathub/BeatHubApp';
import { InstaSnapApp } from './InstaSnapApp';
import { ViewTubeApp } from './ViewTubeApp';
import { LoopVaultApp } from './LoopVaultApp';
import { MapsApp } from './MapsApp';
import { StreamlyApp } from './industry/StreamlyApp';
import { BeeMiApp } from './beemi/BeeMiApp';
import { ChirpApp } from './industry/ChirpApp';
import { SignHereApp } from './signhere/SignHereApp';
import { TopFloorApp } from './topfloor/TopFloorApp';
import type { EmpireTab } from './topfloor/parts';
import { RoomBossApp } from './roomboss/RoomBossApp';

export type AppId = 'home' | 'bank' | 'messages' | 'dashbite' | 'profile' | 'beathub' | 'instasnap' | 'viewtube' | 'loopvault' | 'maps' | 'streamly' | 'chirp' | 'beemi' | 'roomboss' | 'signhere' | 'topfloor';

const APPS: { id: Exclude<AppId, 'home'>; name: string }[] = [
  { id: 'beathub', name: BRANDS.beatStore },
  { id: 'beemi', name: BRANDS.royalties },
  { id: 'roomboss', name: BRANDS.studioApp },
  { id: 'signhere', name: BRANDS.labelApp },
  { id: 'topfloor', name: BRANDS.empireApp },
  { id: 'instasnap', name: BRANDS.social },
  { id: 'viewtube', name: BRANDS.video },
  { id: 'streamly', name: BRANDS.streaming },
  { id: 'chirp', name: BRANDS.microblog },
  { id: 'loopvault', name: BRANDS.loopStore },
  { id: 'maps', name: BRANDS.maps },
  { id: 'bank', name: 'Bank' },
  { id: 'dashbite', name: BRANDS.delivery },
  { id: 'profile', name: 'Profile' },
  { id: 'messages', name: 'Messages' },
];

interface Props {
  sim: Simulation;
  app: AppId;
  /** The tab TopFloor opens on. */
  empireTab?: EmpireTab;
  onOpenApp: (app: AppId) => void;
  onClose: () => void;
  onError: (message: string) => void;
}

export function Phone({ sim, app, empireTab = 'group', onOpenApp, onClose, onError }: Props) {
  useSimEvents(sim, ['minute', 'inboxChanged', 'offersChanged', 'catalogChanged', 'relationsChanged', 'businessChanged', 'labelChanged', 'empireChanged']);
  const t = toCalendar(sim.state.clock.totalMinutes);
  const unread = sim.messages.unreadCount();
  const badges: Partial<Record<AppId, number>> = { messages: unread, beathub: sim.beathub.waiting(), beemi: sim.state.catalog.unseen, instasnap: sim.relations.unread(), chirp: sim.beef.yourTurn() ? 1 : 0, roomboss: sim.bookings.waitingForYou() + (sim.property.site() ? sim.state.business.broken.length : 0), signhere: sim.label.roster().filter((r) => r.contract.issue).length + sim.label.vault().length, topfloor: sim.empire.active() ? sim.empire.alerts().filter((a) => a.unit !== 'label' && a.unit !== 'studio').length : 0 };
  const current = APPS.find((a) => a.id === app);
  const [back, setBack] = useState<PhoneBack | null>(null);

  return (
    <aside class="phone interactive" aria-label="Phone">
      <div class="phone-screen">
        <div class="phone-status">
          <span>{BRANDS.carrier}</span>
          <span class="phone-clock"><LcdText text={formatClock(t)} /></span>
        </div>
        <header class="phone-bar">
          {current ? (
            <>
              <button class="app-back" aria-label={`Back to ${back?.to ?? 'home screen'}`} onClick={() => (back ? back.run() : onOpenApp('home'))}><Icon name="back" /></button>
              <h2 class="phone-title">{current.name}</h2>
            </>
          ) : (
            <h2 class="phone-title">{t.weekday} {t.month} {t.date}</h2>
          )}
        </header>
        <PhoneBackContext.Provider value={setBack}>
        <div class="phone-body">
          {app === 'home' && (
            <div class="home-grid">
              {APPS.map((a) => (
                <button key={a.id} data-tut={`app-${a.id}`} class="app-icon" onClick={() => onOpenApp(a.id)}>
                  <span class="app-tile">
                    {appIcon(a.id) ? <img src={appIcon(a.id)!} alt="" /> : <PlayerFace look={sim.state.player.look} size={48} />}
                    {(badges[a.id] ?? 0) > 0 && <span class="app-badge">{badges[a.id]}</span>}
                  </span>
                  {a.name}
                </button>
              ))}
            </div>
          )}
          {app === 'bank' && <BankApp sim={sim} onError={onError} />}
          {app === 'dashbite' && <DashBiteApp sim={sim} onError={onError} />}
          {app === 'profile' && <ProfileApp sim={sim} />}
          {app === 'beathub' && <BeatHubApp sim={sim} onError={onError} onClose={onClose} />}
          {app === 'beemi' && <BeeMiApp sim={sim} onError={onError} />}
          {app === 'roomboss' && <RoomBossApp sim={sim} onError={onError} onClose={onClose} />}
          {app === 'signhere' && <SignHereApp sim={sim} onError={onError} />}
          {app === 'topfloor' && <TopFloorApp key={empireTab} sim={sim} start={empireTab} onOpenApp={onOpenApp} onError={onError} />}
          {app === 'messages' && <MessagesApp sim={sim} />}
          {app === 'instasnap' && <InstaSnapApp sim={sim} onError={onError} />}
          {app === 'viewtube' && <ViewTubeApp sim={sim} onError={onError} />}
          {app === 'streamly' && <StreamlyApp sim={sim} />}
          {app === 'chirp' && <ChirpApp sim={sim} />}
          {app === 'loopvault' && <LoopVaultApp sim={sim} onError={onError} />}
          {app === 'maps' && <MapsApp sim={sim} onError={onError} onClose={onClose} />}
        </div>
        </PhoneBackContext.Provider>
      </div>
      <button class="phone-home" aria-label="Close phone (P)" title="Close phone (P)" onClick={onClose} />
    </aside>
  );
}
