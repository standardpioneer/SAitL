import {css, html, LitElement, nothing} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import type {ZoomStatus} from '@df/types';
import {askForZoomCheck, loadZoomStatus} from '@df/state';
import './material-design-init.js';

/** How the Zoom import stands, and the button that runs it now. */
@customElement('df-zoom')
export class DfZoom extends LitElement {
  @state() declare private status: ZoomStatus | null;
  @state() declare private failed: string;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private seen = 0;

  constructor() {
    super();
    this.status = null;
    this.failed = '';
  }

  static override styles = css`
    :host { display: block; }
    .card {
      margin: 20px 0 8px; padding: 18px 20px; display: grid; gap: 12px; border-radius: 14px;
      background: var(--md-sys-color-surface-container, #e9eee7);
      border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
    }
    h2 { margin: 0; font-size: 1.15rem; color: var(--md-sys-color-primary, #174c3d); }
    p { margin: 0; font-size: 0.9rem; color: var(--md-sys-color-on-surface-variant, #4d5d54); }
    .error { color: var(--md-sys-color-error, #812f22); }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    void this.follow(loadZoomStatus());
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.timer);
  }

  private async follow(answer: Promise<ZoomStatus>): Promise<void> {
    clearTimeout(this.timer);
    try {
      this.status = await answer;
      this.failed = '';
    } catch (error) {
      this.failed = (error as Error).message;
    }
    const busy = this.status?.state === 'waiting' || this.status?.state === 'working';
    // The list of videos is read again as each recording arrives.
    if (this.status && this.status.imported !== this.seen) {
      this.seen = this.status.imported;
      if (this.seen) this.dispatchEvent(new Event('imported'));
    }
    if (busy && this.isConnected) this.timer = setTimeout(() => this.follow(loadZoomStatus()), 5000);
  }

  private last(status: ZoomStatus) {
    const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
    if (status.state === 'waiting') return html`<p role="status">A check is waiting to start. This can take two minutes.</p>`;
    if (status.state === 'working') {
      return html`<p role="status">Checking Zoom. ${count(status.imported, 'recording')} brought in so far.</p>`;
    }
    if (!status.checkedAt) return html`<p>Zoom has not been checked yet.</p>`;
    const when = new Date(status.checkedAt).toLocaleString();
    if (status.state === 'failed') {
      return html`<p class="error" role="alert">The check of ${when} failed. ${status.message}</p>`;
    }
    return html`<p>Last checked ${when}: ${count(status.imported, 'new recording')}
      brought in${status.cleared ? `, ${count(status.cleared, 'meeting')} removed from Zoom` : ''}.</p>`;
  }

  override render() {
    const status = this.status;
    return html`<section class="card">
      <h2>Zoom recordings</h2>
      <p>Cloud recordings from the last 7 days are brought into your videos, then transcribed and marked for
        editing like an upload.</p>
      ${this.failed ? html`<p class="error" role="alert">${this.failed}</p>` : nothing}
      ${!status ? nothing
        : !status.configured ? html`<p>Zoom is not set up for this app yet.</p>`
        : html`<p>Nightly check: <strong>${status.nightly ? 'on' : 'off'}</strong>. Removing stored meetings from
              Zoom: <strong>${status.deleting ? 'on' : 'off'}</strong>${status.deleting
                ? ' (they go to Zoom\'s trash, which keeps them 30 days)' : ''}.</p>
            ${this.last(status)}
            <div><md-filled-button ?disabled=${status.state === 'waiting' || status.state === 'working'}
              @click=${() => this.follow(askForZoomCheck())}>Check Zoom now</md-filled-button></div>`}
    </section>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'df-zoom': DfZoom;
  }
}
