import {SignalWatcher} from '@lit-labs/signals';
import {css, html, LitElement, nothing} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import type {EditRequest} from '@df/types';
import {createEditRequest, editRequestState, loadEditRequests, removeEditRequest, resumeEditRequest} from '@df/state';
import './df-result.js';
import './df-zoom.js';
import './material-design-init.js';

// Zoom saves its transcript as ".transcript"; inside, it is the same as .vtt.
const transcriptTypes = '.transcript,.vtt,.srt,.txt';
const size = (bytes: number) => bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${(bytes / 1e6).toFixed(1)} MB`;
const fileFrom = (event: Event): File | null => (event.target as HTMLInputElement).files?.[0] ?? null;

/** Where a recording is handed over to be edited. Loading the list is left to the app. */
@customElement('df-run')
export class DfRun extends SignalWatcher(LitElement) {
  @state() declare private video: File | null;
  @state() declare private transcript: File | null;
  @state() declare private topic: string;
  @state() declare private instructions: string;
  @state() declare private removing: string | null;
  @state() declare private example: EditRequest | null;
  private again: File | null = null;

  constructor() {
    super();
    this.video = null;
    this.transcript = null;
    this.topic = '';
    this.instructions = '';
    this.removing = null;
    this.example = null;
  }

  static override styles = css`
    :host { display: block; }
    .card {
      margin: 20px 0 8px; padding: 18px 20px; display: grid; gap: 16px; border-radius: 14px;
      background: var(--md-sys-color-surface-container, #e9eee7);
      border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
    }
    h2 { margin: 0; font-size: 1.15rem; color: var(--md-sys-color-primary, #174c3d); }
    p { margin: 0; font-size: 0.9rem; color: var(--md-sys-color-on-surface-variant, #4d5d54); }
    form { display: grid; gap: 18px; }
    .field { display: grid; gap: 6px; }
    .field strong { font-size: 0.95rem; }
    md-outlined-text-field { width: 100%; }
    .error {
      padding: 10px 12px; font-size: 0.9rem; background: #f8e9e5;
      border-left: 3px solid var(--md-sys-color-error, #812f22); color: var(--md-sys-color-error, #812f22);
    }
    .item, .progress {
      display: grid; gap: 8px; padding: 12px 14px; border-radius: 10px; overflow-wrap: anywhere;
      background: var(--md-sys-color-surface, #fff); border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
    }
    progress { width: 100%; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  `;

  private readonly warnBeforeLeaving = (event: BeforeUnloadEvent): void => {
    if (editRequestState.get().sending) event.preventDefault();
  };

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('beforeunload', this.warnBeforeLeaving);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('beforeunload', this.warnBeforeLeaving);
  }

  override render() {
    const {items, sending, error} = editRequestState.get();
    const missing = [this.video ? '' : 'choose a video', this.topic.trim() ? '' : 'name the demo topic']
      .filter(Boolean);
    return html`
      ${this.example
        ? html`<df-result .requestId=${this.example.id} .topic=${this.example.topic}
            .instructions=${this.example.instructions ?? ''}
            @close=${() => { this.example = null; void loadEditRequests(); }}></df-result>`
        : nothing}
      <div ?hidden=${Boolean(this.example)}>
      <section class="card">
        <div>
          <h2>Edit a demo video</h2>
          <p>Give a raw recording with a demo in it. The aim is a shorter video that keeps only what
            teaches a bootcamp student the task.</p>
          <p>Once uploaded, its words are transcribed, by your Mac if its helper is running and otherwise in
            Cloudflare. Claude, an AI, then reads them with your topic and instructions and marks what to leave
            out. You change the marks, then make the video.</p>
        </div>
        ${error ? html`<p class="error" role="alert">${error}</p>` : nothing}
        <form @submit=${this.submit}>
          <label class="field">
            <strong>1. The video</strong>
            <p>The raw recording, such as a Zoom meeting. It is kept as it is and never changed.</p>
            <input id="video" type="file" accept="video/*" ?disabled=${Boolean(sending)}
              @change=${(event: Event) => { this.video = fileFrom(event); }}>
          </label>
          <div class="field">
            <strong>2. The demo topic</strong>
            <p>Which demo to keep, in your own words. A meeting may hold more than one, and a lot besides.</p>
            <md-outlined-text-field id="topic" label="Demo topic" maxlength="300" .value=${this.topic}
              ?disabled=${Boolean(sending)}
              @input=${(event: Event) => { this.topic = (event.target as HTMLInputElement).value; }}
            ></md-outlined-text-field>
          </div>
          <label class="field">
            <strong>3. A transcript (optional)</strong>
            <p>If it is a Zoom recording, choose the file ending in .transcript with the same date as
              the video. A .vtt file works too. The .timeline file is not needed. Skip this if you have
              none.</p>
            <input id="transcript" type="file" accept=${transcriptTypes} ?disabled=${Boolean(sending)}
              @change=${(event: Event) => { this.transcript = fileFrom(event); }}>
          </label>
          <div class="field">
            <strong>4. Special instructions (optional)</strong>
            <p>Anything that would help the edit. For example: "the demo does not start until after the 14 minute
              mark", or "keep the part where the build fails".</p>
            <md-outlined-text-field id="include" type="textarea" rows="3" label="Special instructions" maxlength="2000"
              .value=${this.instructions} ?disabled=${Boolean(sending)}
              @input=${(event: Event) => { this.instructions = (event.target as HTMLInputElement).value; }}
            ></md-outlined-text-field>
          </div>
          ${sending
            ? html`<div class="progress" role="status">
                <progress max=${sending.totalBytes} value=${sending.sentBytes}></progress>
                <p>Uploading: ${size(sending.sentBytes)} of ${size(sending.totalBytes)}. Keep this page open.
                  If it stops, you can carry on from where it got to.</p>
              </div>`
            : html`<div class="actions">
                <md-filled-button type="submit" ?disabled=${missing.length > 0}>Upload</md-filled-button>
                ${missing.length ? html`<p>To upload, ${missing.join(' and ')}.</p>` : nothing}
              </div>`}
        </form>
      </section>
      <df-zoom @imported=${() => void loadEditRequests()}></df-zoom>
      ${items.length
        ? html`<section class="card">
            <h2>Your videos</h2>
            ${items.filter((item) => item.id !== sending?.id).map((item) => this.item(item, Boolean(sending)))}
          </section>`
        : nothing}
      </div>
    `;
  }

  private item(item: EditRequest, busy: boolean) {
    const percent = Math.min(99, Math.floor((item.sentParts.length * item.partSize * 100) / item.videoSize));
    const transcript = !item.transcriptName ? 'No transcript'
      : item.transcriptSaved ? `Transcript: ${item.transcriptName}`
      : `Transcript not saved: ${item.transcriptName}`;
    return html`<div class="item">
      <strong>${item.topic}</strong>
      ${item.zoomStart ? html`<p><strong>From Zoom.</strong> Meeting of ${new Date(item.zoomStart).toLocaleString()}.</p>` : nothing}
      <p>${item.videoName} (${size(item.videoSize)}). ${transcript}. Added ${new Date(item.createdAt).toLocaleString()}.</p>
      ${item.instructions ? html`<p>Special instructions: ${item.instructions}</p>` : nothing}
      ${item.status === 'ready'
        ? html`<p><strong>Uploaded.</strong></p>`
        : html`<p><strong>Upload not finished</strong> (about ${percent}% arrived). To carry on, choose
              ${item.videoName} again.</p>
            ${item.transcriptName && !item.transcriptSaved
              ? html`<p>First choose the transcript again, or leave it out:</p>
                  <input type="file" accept=${transcriptTypes} aria-label="Choose the transcript again"
                    ?disabled=${busy} @change=${(event: Event) => { this.again = fileFrom(event); }}>
                  <p>Then the video:</p>`
              : nothing}
            <input type="file" accept="video/*" aria-label="Choose ${item.videoName} to carry on"
              ?disabled=${busy} @change=${(event: Event) => this.resume(item, event)}>`}
      <div class="actions">
        ${item.status === 'ready'
          ? html`<md-outlined-button @click=${() => { this.example = item; window.scrollTo(0, 0); }}>
              See the cuts</md-outlined-button>`
          : nothing}
        ${this.removing === item.id
          ? html`<p>Delete this upload and its files? This cannot be undone.</p>
              <md-filled-button @click=${() => this.discard(item.id)}>Delete</md-filled-button>
              <md-text-button @click=${() => { this.removing = null; }}>Keep it</md-text-button>`
          : html`<md-text-button ?disabled=${busy} @click=${() => { this.removing = item.id; }}>Remove</md-text-button>`}
      </div>
    </div>`;
  }

  private submit = async (event: Event): Promise<void> => {
    event.preventDefault();
    if (!this.video || !this.topic.trim() || editRequestState.get().sending) return;
    const before = editRequestState.get().items.length;
    const done = await createEditRequest({
      video: this.video,
      transcript: this.transcript,
      topic: this.topic.trim(),
      instructions: this.instructions.trim(),
    });
    // After a failure the request is in the list, holding what was typed.
    if (done || editRequestState.get().items.length > before) this.reset();
  };

  private reset(): void {
    this.video = this.transcript = null;
    this.topic = this.instructions = '';
    for (const input of this.renderRoot.querySelectorAll<HTMLInputElement>('form input[type=file]')) input.value = '';
  }

  private async resume(item: EditRequest, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const video = input.files?.[0];
    if (!video) return;
    await resumeEditRequest(item.id, video, this.again);
    this.again = null;
    input.value = '';
  }

  private async discard(id: string): Promise<void> {
    this.removing = null;
    await removeEditRequest(id);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'df-run': DfRun;
  }
}
