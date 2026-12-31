import {css, html, LitElement, nothing} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import type {CutList, EditChoices, JobStatus, StepList, TimedTranscript, VideoVersion} from '@df/types';
import {askForTranscript, loadCutList, loadEditChoices, loadTimedTranscript, loadTranscribeStatus, loadLookStatus, loadSteps, loadVideoVersions,
  videoVersionUrl} from '@df/state';
import './df-transcript.js';
import './df-make-version.js';
import {clock} from './clock.js';
import './material-design-init.js';

/** One upload: how its transcribing is going, then its marked words and the videos made from them. */
@customElement('df-result')
export class DfResult extends LitElement {
  @property() declare requestId: string;
  @property() declare topic: string;
  @property() declare instructions: string;
  @state() declare private job: JobStatus | null;
  @state() declare private transcript: TimedTranscript | null;
  @state() declare private cuts: CutList | null;
  @state() declare private choices: EditChoices | null;
  @state() declare private versions: VideoVersion[];
  @state() declare private failed: string;
  @state() declare private steps: StepList | null;
  @state() declare private lookFailed: string;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor() {
    super();
    this.requestId = '';
    this.topic = '';
    this.instructions = '';
    this.job = null;
    this.transcript = null;
    this.cuts = null;
    this.choices = null;
    this.versions = [];
    this.failed = '';
    this.steps = null;
    this.lookFailed = '';
  }

  static override styles = css`
    :host { display: block; }
    .card {
      margin: 16px 0; padding: 18px 20px; display: grid; gap: 14px; border-radius: 14px;
      background: var(--md-sys-color-surface-container, #e9eee7);
      border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
    }
    h2 { margin: 0; font-size: 1.15rem; color: var(--md-sys-color-primary, #174c3d); }
    p { margin: 0; font-size: 0.9rem; color: var(--md-sys-color-on-surface-variant, #4d5d54); }
    video { width: 100%; border-radius: 10px; background: #000; }
  `;

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('requestId')) void this.load();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // While the words are awaited, keep looking.
    this.timer = setInterval(() => {
      if (this.job && !this.transcript) void this.load();
      else if (this.transcript && !this.steps && !this.lookFailed) void this.loadPicture();
    }, 4000);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearInterval(this.timer);
  }

  private async load(): Promise<void> {
    const id = this.requestId;
    try {
      const job = await loadTranscribeStatus(id);
      if (job.done) {
        const [transcript, cuts, choices, versions] = await Promise.all(
          [loadTimedTranscript(id), loadCutList(id), loadEditChoices(id), loadVideoVersions(id)]);
        if (id !== this.requestId) return;
        this.cuts = cuts;
        this.choices = choices;
        this.versions = versions;
        this.transcript = transcript;
        void this.loadPicture();
      }
      if (id !== this.requestId) return;
      this.job = job;
      this.failed = '';
    } catch (error) {
      this.failed = (error as Error).message;
    }
  }

  private async loadPicture(): Promise<void> {
    const id = this.requestId;
    try {
      const [steps, job] = await Promise.all([loadSteps(id), loadLookStatus(id)]);
      if (id !== this.requestId) return;
      this.steps = steps;
      this.lookFailed = job.state === 'failed' ? job.message : '';
    } catch {
      // Tried again shortly.
    }
  }

  override render() {
    const back = html`<md-text-button @click=${() => this.dispatchEvent(new Event('close'))}>
      Back to your videos</md-text-button>`;
    if (this.transcript) {
      return html`${back}<h2>${this.topic}</h2>
        ${this.videos()}
        <df-transcript .requestId=${this.requestId} .transcript=${this.transcript} .saved=${this.choices}
          .instructions=${this.instructions} @proposed=${this.reloadCuts}
          .steps=${this.steps} .lookFailed=${this.lookFailed}
          .cuts=${this.cuts ?? {sourceSeconds: this.transcript.sourceSeconds, cuts: [], judgmentCalls: [], words: []}}
        ></df-transcript>
        <df-make-version .requestId=${this.requestId} @made=${this.reloadVersions}></df-make-version>`;
    }
    return html`${back}<h2>${this.topic}</h2><section class="card">${this.waiting()}</section>`;
  }

  private waiting() {
    if (this.failed) return html`<p role="alert">Could not reach the app. ${this.failed}</p>`;
    if (!this.job) return html`<p role="status">Loading.</p>`;
    if (this.job.state === 'failed') {
      return html`<p role="alert">The words could not be transcribed. ${this.job.message}</p>
        <div><md-filled-button @click=${this.retry}>Try again</md-filled-button></div>`;
    }
    return html`<p role="status"><strong>${this.job.state === 'working'
        ? 'Transcribing your video and choosing what to leave out.' : 'Waiting to be transcribed.'}</strong>
        This takes a few minutes for an hour of video. You can leave this screen.</p>
      ${this.job.helperRunning ? nothing : html`<p role="alert">The helper on the Mac that transcribes is not
        running, so nothing will happen until it is started.</p>`}`;
  }

  private retry = async (): Promise<void> => {
    this.job = await askForTranscript(this.requestId);
  };

  private videos() {
    if (!this.versions.length) return nothing;
    return html`<section class="card">
      <h2>Your videos of this</h2>
      <p>A video stays as it was made. After changing the marks below, press "Make new version" at the foot
        of the screen.</p>
      ${[...this.versions].reverse().map((version) => html`<div>
        <p><strong>Version ${version.n}</strong> · ${clock(version.seconds)} · made
          ${new Date(version.createdAt).toLocaleString()}</p>
        <video controls preload="metadata" src=${videoVersionUrl(this.requestId, version.n)}></video>
      </div>`)}
    </section>`;
  }

  private reloadCuts = async (): Promise<void> => {
    this.cuts = await loadCutList(this.requestId);
  };

  private reloadVersions = async (): Promise<void> => {
    this.versions = await loadVideoVersions(this.requestId);
    // Making a video may have looked at more of the picture.
    await this.loadPicture();
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'df-result': DfResult;
  }
}
