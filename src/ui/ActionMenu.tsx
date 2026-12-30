import type { Session } from '../app/Session';
import { useBridge, useSimEvents } from './hooks/useSim';
import { Icon } from './components/Icon';

/** Choices for the object the player pressed E on. Number keys pick an option. */
export function ActionMenu({ session }: { session: Session }) {
  const { sim, bridge } = session;
  useBridge(bridge);
  useSimEvents(sim, ['fridgeChanged', 'needsChanged', 'hour', 'cashChanged', 'sessionsChanged', 'relationsChanged', 'businessChanged']);
  const objectId = bridge.actionsFor;
  if (!objectId) return null;
  const options = sim.actions.list(objectId);
  if (options.length === 0) return null; // whoever stood here has left

  return (
    <div class="action-menu chassis interactive" role="menu" aria-label={sim.actions.title(objectId)}>
      <div class="action-head">
        <h2 class="action-title">{sim.actions.title(objectId)}</h2>
        <button class="action-close" aria-label="Close" onClick={() => bridge.openActions(null)}><Icon name="close" /></button>
      </div>
      {options.map((o, i) => (
        <button
          key={o.id}
          class="action"
          role="menuitem"
          disabled={!!o.disabled}
          onClick={() => performAction(session, objectId, o.id)}
        >
          <span class="cap key-only">{i + 1}</span>
          <span class="action-text">
            <span class="action-label">{o.label}</span>
            <span class="action-detail">{o.disabled ?? o.detail ?? ''}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

export function performAction(session: Session, objectId: string, actionId: string): void {
  const result = session.sim.dispatch('performAction', { objectId, actionId });
  session.bridge.openActions(null);
  if (!result.ok) session.bridge.toast(result.error, 'bad');
}
