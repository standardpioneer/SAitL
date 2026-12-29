import {SignalWatcher} from '@lit-labs/signals';
import {css, html, LitElement, nothing} from 'lit';
import {customElement} from 'lit/decorators.js';
import {
  acceptProposal, discardProposal, intentState, redesignState, requestProposal, workflowState,
  type ProposedChange,
} from '@df/state';
import {intentDrift} from './workflow-view.js';
import './material-design-init.js';

/** Says on every tab that the workflow is behind the intents, and lets the person bring it up to date. */
@customElement('df-redesign')
export class DfRedesign extends SignalWatcher(LitElement) {
  static override styles = css`
    :host { display: block; }
    .notice {
      display: grid; gap: 10px; margin: 16px 0 0; padding: 12px 16px; border-radius: 10px; max-width: 46rem;
      background: #e6eef8; border-left: 4px solid #2c5282; color: #1a2b45;
    }
    p, ul { margin: 0; overflow-wrap: anywhere; }
    ul { padding-left: 20px; display: grid; gap: 10px; }
    .warn { color: #812f22; }
    .quiet { font-size: 0.85rem; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; }
  `;

  override render() {
    const record = workflowState.get().latest?.record;
    const intents = intentState.get();
    if (!record || intents.version === null) return nothing;
    const drift = intentDrift(record, intents.items);
    if (!drift.added.length && !drift.changed.length && !drift.retired.length) return nothing;
    const {proposal, busy, error} = redesignState.get();
    // A proposal made before the latest change to the intents is of no use.
    const current = proposal?.intentVersion === intents.version ? proposal : null;
    return html`<div class="notice" role="status">
      <p><strong>Your intents changed, so new sentences are paused.</strong>
        The workflow has not taken up the change yet. You can still approve or drop what is waiting.</p>
      ${error ? html`<p class="warn" role="alert">${error}</p>` : nothing}
      ${busy
        ? html`<p>Working out what changes...</p><md-linear-progress indeterminate></md-linear-progress>`
        : current ? this.proposed(current.changes)
        : html`<div class="actions">
            <md-filled-button @click=${requestProposal}>Show what would change</md-filled-button></div>`}
    </div>`;
  }

  private proposed(changes: ProposedChange[]) {
    return html`
      <ul>${changes.map((change) => html`<li>
        <p><strong>${change.kind === 'added' ? 'Added' : change.kind === 'changed' ? 'Changed' : 'Retired'}:</strong> ${change.statement}</p>
        ${change.steps.length ? html`<p class="quiet">${change.kind === 'retired' ? 'No longer used at' : 'Applies at'}: ${change.steps.join(', ')}</p>` : nothing}
        ${change.does ? html`<p class="quiet">Those steps will also: ${change.does}</p>` : nothing}
        ${change.needsNewStep ? html`<p class="warn">This may need a new step, which the app cannot add. Accepting only adds the line above to existing steps.</p>` : nothing}
        ${change.clashes.map((clash) => html`<p class="warn">May clash with “${clash.with}” ${clash.why}</p>`)}
      </li>`)}</ul>
      <p class="quiet">No steps are added or removed, so the flow chart keeps its shape; the Workflow tab lists
        the new line under each step. The app still counts words and sentences itself: more than 25 words,
        or more than one sentence, always fails.</p>
      <div class="actions">
        <md-filled-button @click=${acceptProposal}>Accept</md-filled-button>
        <md-text-button @click=${discardProposal}>Not now</md-text-button>
      </div>
      <p class="quiet">Not what you meant? Change or retire the intent on the Admin tab, then look again.</p>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'df-redesign': DfRedesign;
  }
}
