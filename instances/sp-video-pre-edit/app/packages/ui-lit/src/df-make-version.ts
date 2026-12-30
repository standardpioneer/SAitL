import {css, html, LitElement, nothing} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import type {JobStatus} from '@df/types';
import {askForVersion, loadRenderStatus} from '@df/state';
import './material-design-init.js';

/** Asks for a new video from the marks as they stand, and says how that is going. */
@customElement('df-make-version')
export class DfMakeVersion extends LitElement {
  @property() declare requestId: string;
  @state() declare private status: JobStatus | null;
  @state() declare private failed: string;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor() {
    super();
    this.requestId = '';
    this.status = null;
    this.failed = '';
  }

  static override styles = css`
    :host { display: block; position: sticky; bottom: 0; z-index: 2; }
    .bar {
      display: flex; flex-wrap: wrap; gap: 12px; align-items: center; padding: 12px 20px; border-radius: 14px 14px 0 0;
      background: var(--md-sys-color-surface-container, #e9eee7); box-shadow: 0 -2px 10px #0002;
    }
    p { margin: 0; font-size: 0.9rem; flex: 1; min-width: 200px; }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    void this.check();
    this.timer = setInterval(() => void this.check(), 4000);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearInterval(this.timer);
  }

  private async check(): Promise<void> {
    try {
      const before = this.status?.state;
      this.status = await loadRenderStatus(this.requestId);
      this.failed = '';
      if ((before === 'waiting' || before === 'working') && !this.status.state) {
        this.dispatchEvent(new Event('made'));
      }
    } catch (error) {
      this.failed = (error as Error).message;
    }
  }

  private ask = async (): Promise<void> => {
    try {
      this.status = await askForVersion(this.requestId);
      this.failed = '';
    } catch (error) {
      this.failed = (error as Error).message;
    }
  };

  private words(): string {
    const {state, message, helperRunning} = this.status ?? {state: null, message: '', helperRunning: true};
    if (this.failed) return `Could not reach the app. ${this.failed}`;
    const stopped = helperRunning ? '' : ' The helper on the Mac that renders is not running, so nothing will happen '
      + 'until it is started.';
    if (state === 'waiting') return `Your new version is waiting to be rendered.${stopped}`;
    if (state === 'working') return `Rendering your new version. This takes a minute or two on the Mac, and about ten times as long in Cloudflare.${stopped}`;
    if (state === 'failed') return `The last version was not made. ${message}`;
    return `Makes a new video from your marks as they are now. Earlier versions are kept.${stopped}`;
  }

  override render() {
    const busy = this.status?.state === 'waiting' || this.status?.state === 'working';
    return html`<div class="bar">
      <md-filled-button ?disabled=${busy || !this.status} @click=${this.ask}>Make new version</md-filled-button>
      <p role="status">${this.words() || nothing}</p>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'df-make-version': DfMakeVersion;
  }
}
