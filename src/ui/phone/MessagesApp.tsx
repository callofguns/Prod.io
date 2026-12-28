import { useState } from 'preact/hooks';
import type { Simulation } from '../../sim/Simulation';
import { useSimEvents } from '../hooks/useSim';
import { when } from './format';
import { usePhoneBack } from './back';
import type { Message } from '../../sim/core/state';

function MessagePage({ message, now, onBack }: { message: Message; now: number; onBack: () => void }) {
  usePhoneBack('all messages', onBack);
  return (
    <article class="message">
      <h3 class="message-subject">{message.subject}</h3>
      <p class="row-sub">{message.from}, {when(message.minute, now)}</p>
      <p class="message-body">{message.body}</p>
    </article>
  );
}

export function MessagesApp({ sim }: { sim: Simulation }) {
  useSimEvents(sim, ['messageReceived', 'inboxChanged', 'hour']);
  const [openId, setOpenId] = useState<number | null>(null);
  const { messages } = sim.state.inbox;
  const now = sim.state.clock.totalMinutes;
  const open = messages.find((m) => m.id === openId);

  if (open) return <MessagePage message={open} now={now} onBack={() => setOpenId(null)} />;

  if (messages.length === 0) return <div class="app"><p class="app-empty">No messages yet.</p></div>;

  return (
    <div class="app">
      <ul class="rows">
        {[...messages].reverse().map((m) => (
          <li key={m.id}>
            <button
              class={`row row-button ${m.read ? '' : 'unread'}`}
              onClick={() => {
                sim.dispatch('markMessageRead', { id: m.id });
                setOpenId(m.id);
              }}
            >
              <span class="unread-led" aria-label={m.read ? undefined : 'Unread'} />
              <span class="row-main">
                <span class="row-title">{m.from}</span>
                <span class="row-sub">{m.subject}</span>
              </span>
              <span class="row-time">{when(m.minute, now).replace(/, .*/, '')}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
