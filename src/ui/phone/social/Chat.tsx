import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import type { Simulation } from '../../../sim/Simulation';
import type { TopicId } from '../../../content/dms';
import { TRAIT_NAMES } from '../../../content/industry';
import { DM, type Tone } from '../../../content/relations';
import { formatMoney } from '../../../sim/core/money';
import { MINUTES_PER_HOUR } from '../../../sim/core/time';
import { useSimEvents } from '../../hooks/useSim';
import { Icon } from '../../components/Icon';
import { usePhoneBack } from '../back';
import { when } from '../format';
import { Face, useDetailScroll } from '../industry/bits';
import { attempt, Bond, LineChoices } from './bits';

/** Minutes before their answer lands that you see them typing. */
const TYPING = 6;

const midSentence = (when: string) => when.replace(/^To/, 'to');

/** A conversation. You choose what to bring up, then one of a few written lines. */
export function Chat({ sim, personId, backTo, onBack, onProfile }: {
  sim: Simulation; personId: number; backTo: string; onBack: () => void; onProfile?: () => void;
}) {
  useSimEvents(sim, ['relationsChanged', 'minute', 'cashChanged']);
  usePhoneBack(backTo, onBack);
  const top = useDetailScroll();
  const [topic, setTopic] = useState<TopicId | null>(null);

  const p = sim.industry.person(personId);
  const c = sim.relations.find(personId);
  const { totalMinutes: now } = sim.state.clock;
  const chat = c?.chat ?? [];
  const answers = c?.ask ? sim.relations.answers(personId) : [];
  const topics = sim.relations.topics(personId);
  const lines = topic && topics.some((t) => t.id === topic && !t.blocked) ? sim.relations.lines(personId, topic) : [];
  const last = chat.at(-1);
  const coming = c?.coming ?? null;
  const typing = !!coming && coming.text !== null && (!last?.you || coming.at - now <= TYPING);

  useEffect(() => {
    if (c?.unread) sim.dispatch('readDm', { personId });
  }, [c?.unread]);

  // Go to the end, but never push the newest message (or the lines you're choosing from) off the top.
  useLayoutEffect(() => {
    const page = top.current;
    const body = page?.closest('.phone-body');
    const head = page?.querySelector('.dm-head');
    if (!page || !body || !head) return;
    const first = page.querySelector(lines.length > 0 ? '.dm-lines' : '.dm-log li:last-child');
    const room = first ? first.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - head.clientHeight - 10 : Infinity;
    body.scrollTop = Math.min(body.scrollHeight - body.clientHeight, room);
  }, [last?.at, last?.text, c?.ask, coming === null, typing, lines.length > 0]);

  if (!p) return <div class="app" ref={top}><p class="app-empty">This account is gone.</p></div>;

  const known = !!c?.known;
  const beef = sim.relations.level(personId) === 'beef';
  const giftBlocked = sim.relations.giftBlocker(personId);
  const shoutBlocked = sim.relations.shoutOutBlocker(personId);
  const who = (
    <>
      <Face person={p} size={34} />
      <span class="dm-head-main">
        <span class="dm-head-name">{p.name}</span>
        <span class="row-sub">{TRAIT_NAMES[p.trait]}</span>
      </span>
      <Bond sim={sim} personId={personId} />
    </>
  );

  return (
    <div class="dm-chat" ref={top}>
      {onProfile
        ? <button class="dm-head" aria-label={`${p.name}, open their page`} onClick={onProfile}>{who}</button>
        : <div class="dm-head">{who}</div>}

      {chat.length === 0 && <p class="app-empty">You have never talked. {p.fame > sim.relations.standing() + 25 ? 'A big name may leave you on read until more people know yours.' : 'Say hello and see what happens.'}</p>}
      <ol class="dm-log" aria-live="polite">
        {chat.map((line, i) => {
          const before = chat[i - 1];
          return (
            <li key={`${line.at}-${i}`} class={line.you ? 'you' : 'them'}>
              {(!before || line.at - before.at > 3 * MINUTES_PER_HOUR) && <span class="dm-time">{when(line.at, now)}</span>}
              <span class="dm-bubble"><span class="visually-hidden">{line.you ? 'You: ' : `${p.name}: `}</span>{line.text}</span>
              {line.mood && <span class={`dm-way ${line.mood}`}><Icon name={line.mood} />{line.mood === 'up' ? 'Went well' : 'Went badly'}</span>}
            </li>
          );
        })}
      </ol>
      {typing ? <p class="dm-status">{p.name} is writing</p>
        : last?.you && <p class="dm-status you">{c?.seen ? 'Seen' : coming ? 'Sent' : ''}</p>}

      {!p.active ? <p class="app-empty">{p.name} left music and doesn't answer anymore.</p> : answers.length > 0 ? (
        <>
          <LineChoices label="Your answer" options={answers} onPick={(choice) => attempt(sim, sim.dispatch('answerDm', { personId, choice }))} />
          <p class="dm-status you">Waits for your answer until {midSentence(sim.relations.when(c!.ask!.until))}</p>
        </>
      ) : topic && lines.length > 0 ? (
        <>
          <LineChoices label="What to write" options={lines} onPick={(tone) => {
            if (attempt(sim, sim.dispatch('sendDm', { personId, topic, tone: tone as Tone }))) setTopic(null);
          }} />
          <button class="link-button dm-other" onClick={() => setTopic(null)}>Something else</button>
        </>
      ) : topics.length > 0 && (
        <div class="dm-topics" role="group" aria-label={`What to bring up with ${p.name}`}>
          {topics.map((t) => (
            <button key={t.id} class="dm-topic" disabled={!!t.blocked} onClick={() => setTopic(t.id)}>
              {t.label}{t.blocked && <span class="dm-topic-note">{t.blocked}</span>}
            </button>
          ))}
          {known && !beef && (
            <button class="dm-topic" disabled={!!giftBlocked} onClick={() => attempt(sim, sim.dispatch('sendGift', { personId }))}>
              Send dinner<span class="dm-topic-note">{giftBlocked ?? formatMoney(DM.gift).replace('.00', '')}</span>
            </button>
          )}
          {known && !beef && (
            <button class="dm-topic" disabled={!!shoutBlocked} onClick={() => attempt(sim, sim.dispatch('shoutOut', { personId }))}>
              Shout-out<span class="dm-topic-note">{shoutBlocked ?? 'A post on Chirp'}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
