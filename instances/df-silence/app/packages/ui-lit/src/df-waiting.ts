import {SignalWatcher} from '@lit-labs/signals';
import {css, html, LitElement, nothing} from 'lit';
import {customElement} from 'lit/decorators.js';
import {loadRuns, runState, waitedFor, waitingRuns} from '@df/state';
import './material-design-init.js';

/** Says on every tab what is waiting for the person. It asks, and never answers for them. */
@customElement('df-waiting')
export class DfWaiting extends SignalWatcher(LitElement) {
  private timer?: ReturnType<typeof setInterval>;
  private pageTitle = '';

  static override styles = css`
    :host { display: block; }
    .notice {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
      margin: 16px 0 0; padding: 12px 16px; border-radius: 10px; max-width: 46rem;
      background: #fbeedd; border-left: 4px solid #9d442f; color: #3d2a12;
    }
    p { margin: 0; }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    this.pageTitle = document.title;
    void loadRuns();
    // So that the time shown stays true while the page is left open.
    this.timer = setInterval(() => this.requestUpdate(), 15_000);
  }

  override disconnectedCallback(): void {
    clearInterval(this.timer);
    document.title = this.pageTitle;
    super.disconnectedCallback();
  }

  override updated(): void {
    const count = waitingRuns(runState.get().runs).length;
    document.title = count ? `(${count} waiting) ${this.pageTitle}` : this.pageTitle;
  }

  override render() {
    const waiting = waitingRuns(runState.get().runs);
    const oldest = waiting[0];
    if (!oldest) return nothing;
    return html`<div class="notice" role="status">
      <p><strong>${waiting.length === 1 ? 'A sentence is' : `${waiting.length} sentences are`} waiting for you.</strong>
        ${waiting.length === 1 ? 'It has' : 'The oldest has'} waited ${waitedFor(oldest.updatedAt)}.
        Nothing happens to ${waiting.length === 1 ? 'it' : 'them'} until you answer.</p>
      <md-filled-button @click=${() => this.dispatchEvent(new CustomEvent('df-waiting-open',
        {detail: {id: oldest.id}, bubbles: true, composed: true}))}>Answer it now</md-filled-button>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'df-waiting': DfWaiting;
  }
}
