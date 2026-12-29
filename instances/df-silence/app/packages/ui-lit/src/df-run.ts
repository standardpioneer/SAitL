import {SignalWatcher} from '@lit-labs/signals';
import {css, html, LitElement, nothing} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import type {Run} from '@df/types';
import {decideRun, loadRuns, retryRun, runState, startRun, workflowState} from '@df/state';
import './material-design-init.js';

/** What the workflow record says about itself, for someone who has never seen it. */
interface About {
  title?: string;
  purpose?: string;
  steps?: string[];
}

/** One practice process from a note to an approved sentence. */
@customElement('df-run')
export class DfRun extends SignalWatcher(LitElement) {
  /** The run on screen; null shows the start. Undefined until the person has chosen. */
  @state() declare private shownId: string | null | undefined;
  @state() declare private note: string;
  @state() declare private comment: string;

  constructor() {
    super();
    this.shownId = undefined;
    this.note = '';
    this.comment = '';
  }

  static override styles = css`
    :host { display: block; }
    .card {
      margin: 20px 0 8px; padding: 18px 20px; display: grid; gap: 14px; border-radius: 14px; max-width: 46rem;
      background: var(--md-sys-color-surface-container, #e9eee7);
      border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
    }
    h2 { margin: 0; font-size: 1.2rem; color: var(--md-sys-color-primary, #174c3d); }
    h3 { margin: 0 0 6px; font-size: 0.75rem; text-transform: uppercase; color: #9d442f; }
    p { margin: 0; overflow-wrap: anywhere; }
    .quiet { font-size: 0.85rem; color: var(--md-sys-color-on-surface-variant, #4d5d54); }
    .sentence, .panel {
      padding: 12px 14px; border-radius: 10px; background: var(--md-sys-color-surface, #fff);
      border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
    }
    .sentence { font-size: 1.15rem; }
    .note { white-space: pre-wrap; font-size: 0.85rem; margin-top: 8px; }
    .error {
      padding: 10px 12px; background: #f8e9e5; border-left: 3px solid var(--md-sys-color-error, #812f22);
      color: var(--md-sys-color-error, #812f22);
    }
    ul, ol { margin: 0; padding-left: 20px; display: grid; gap: 4px; font-size: 0.9rem; overflow-wrap: anywhere; }
    md-outlined-text-field { width: 100%; resize: vertical; }
    .ways { display: grid; gap: 10px; }
    .ways h3 { margin: 4px 0 0; }
    .point { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 0.9rem; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    void loadRuns();
  }

  /** Puts a waiting run on screen, when the reminder asks for it. */
  show(id: string): void {
    this.shownId = id;
  }

  /** A run still waiting for the person comes first, so that leaving does not lose it. */
  private shown(runs: Run[]): Run | undefined {
    if (this.shownId !== undefined) return runs.find((run) => run.id === this.shownId);
    return runs.find((run) => run.status === 'review' || run.status === 'stuck' || run.status === 'failed');
  }

  override render() {
    const {runs, busy, error} = runState.get();
    const about = (workflowState.get().latest?.record ?? {}) as About;
    const run = this.shown(runs);
    return html`<section class="card">
      <h2>${about.title ?? 'Run'}</h2>
      ${error ? html`<p class="error" role="alert">${error}</p>` : nothing}
      ${busy
        ? html`<p role="status"><strong>Writing and checking your sentence.</strong> This can take a minute. Nothing is sent or published.</p>
            <md-linear-progress indeterminate></md-linear-progress>`
        : run ? this.run(run) : this.start(about, runs)}
    </section>`;
  }

  private start(about: About, runs: Run[]) {
    const done = runs.filter((run) => run.status === 'done');
    const open = runs.filter((run) => run.status !== 'done' && run.status !== 'dropped');
    return html`
      ${about.purpose ? html`<p>${about.purpose}</p>` : nothing}
      ${about.steps ? html`<ol>${about.steps.map((step) => html`<li>${step}</li>`)}</ol>` : nothing}
      <md-outlined-text-field type="textarea" rows="8" maxlength="4000" label="Your note" .value=${this.note}
        @input=${(event: Event) => (this.note = (event.target as HTMLTextAreaElement).value)}></md-outlined-text-field>
      <div class="actions">
        <md-filled-button @click=${this.begin}>Write my sentence</md-filled-button>
      </div>
      ${open.length
        ? html`<div><h3>Not finished</h3>${open.map((run) => html`<md-text-button
            @click=${() => (this.shownId = run.id)}>${run.note.slice(0, 40)}</md-text-button>`)}</div>`
        : nothing}
      ${done.length
        ? html`<div><h3>Sentences you approved</h3>
            <ul>${done.map((run) => html`<li>${run.drafts.at(-1)?.sentence}</li>`)}</ul></div>`
        : nothing}
    `;
  }

  private run(run: Run) {
    const draft = run.drafts.at(-1);
    const again = html`<md-text-button @click=${this.startAnother}>Start another note</md-text-button>`;
    const drop = html`<md-text-button @click=${() => this.decide(run, 'drop')}>Drop it</md-text-button>`;
    const note = html`<details><summary>Your note</summary><p class="note">${run.note}</p></details>`;
    if (run.status === 'failed' || run.status === 'working') {
      return html`<p><strong>Your note is saved, but no sentence was finished.</strong>
          ${run.status === 'working' ? 'It may still be running. Wait a minute, then try again.' : 'The model or its check did not answer properly.'}</p>
        ${run.advice ? html`<p class="quiet">What you asked is kept: ${run.advice}</p>` : nothing}
        ${note}
        <div class="actions">
          <md-filled-button @click=${() => retryRun(run.id)}>Try again</md-filled-button>${drop}${again}
        </div>`;
    }
    if (run.status === 'dropped') {
      return html`<p><strong>Dropped.</strong> There is no sentence for this note.</p>${note}<div class="actions">${again}</div>`;
    }
    if (run.status === 'done') {
      return html`<p><strong>Done. You approved this sentence${draft?.overruled ? ', over the check\'s objection' : ''}.</strong></p>
        <p class="sentence">${draft?.sentence}</p>
        <p class="quiet">It is kept here. Nothing was sent or published.</p>
        ${this.history(run)}${note}
        <div class="actions">${again}</div>`;
    }
    const stuck = run.status === 'stuck';
    return html`
      <p><strong>${stuck
        ? draft?.drafter === 'you' ? 'Your sentence did not pass the check.' : 'It could not write a sentence that passes.'
        : 'Is this sentence true to your note?'}</strong>
        ${stuck ? this.mayOverrule(run)
          ? 'A model did the check, and it can be wrong. If you judge the sentence true, approve it anyway.'
          : 'It breaks a counted limit, so it cannot be approved. Choose another way below, or drop it.' : 'Nothing is done until you approve it.'}</p>
      <p class="sentence">${draft?.sentence}</p>
      <p class="quiet">${draft?.words} words, of at most 25.</p>
      ${stuck ? html`<div><h3>What is wrong</h3><ul>${draft?.problems.map((item) => html`<li>${item}</li>`)}</ul></div>` : nothing}
      ${note}${this.history(run)}
      ${!stuck || this.mayOverrule(run) ? html`<div class="actions">
        <md-filled-button @click=${() => this.decide(run, 'approve')}>${stuck ? 'Approve anyway' : 'Approve'}</md-filled-button>
      </div>` : nothing}
      ${this.otherWays(run)}
      <div class="actions">${drop}${again}</div>`;
  }

  /** The counted limits, as the server applies them. */
  private mayOverrule(run: Run): boolean {
    const draft = run.drafts.at(-1);
    return !!draft && draft.words <= 25 && !draft.problems.includes('not exactly one sentence');
  }

  /** Every way on from here. Each can be used with only what is on the screen. */
  private otherWays(run: Run) {
    const draft = run.drafts.at(-1)!;
    const ask = (advice: string) => this.decide(run, 'change', advice);
    return html`<div class="panel ways">
      <h3>Not right? Press one, and a new sentence is written</h3>
      <div class="actions">
        <md-outlined-button @click=${() => ask('Write it a different way.')}>Try a different sentence</md-outlined-button>
        <md-outlined-button @click=${() => ask('Make it shorter.')}>Make it shorter</md-outlined-button>
      </div>
      ${draft.leftOut.length ? html`<p class="quiet">Or put back something that was left out:</p>
        ${draft.leftOut.map((point) => html`<div class="point"><span>${point}</span>
          <md-text-button @click=${() => ask(`Keep everything this sentence says, "${draft.sentence}" and also include: ${point}`)}>Include it</md-text-button></div>`)}` : nothing}
      <h3>Or in your own words</h3>
      <p class="quiet">Type what you want, such as “lead with the date”, or type the whole sentence yourself.
        A sentence of your own must be one sentence, at most 25 words, and say nothing your note does not.</p>
      <md-outlined-text-field type="textarea" rows="2" maxlength="500" label="What you want" .value=${this.comment}
        @input=${(event: Event) => (this.comment = (event.target as HTMLTextAreaElement).value)}></md-outlined-text-field>
      <div class="actions">
        <md-outlined-button @click=${() => this.decide(run, 'change')}>Write a new one from this</md-outlined-button>
        <md-outlined-button @click=${() => this.decide(run, 'own')}>Use these words as the sentence</md-outlined-button>
      </div>
    </div>`;
  }

  private history(run: Run) {
    return html`<details><summary>What happened (${run.drafts.length} ${run.drafts.length === 1 ? 'draft' : 'drafts'})</summary>
      <ol>${run.drafts.map((draft) => html`<li>${draft.advice ? html`<em>You asked: ${draft.advice}.</em> ` : nothing}
        ${draft.sentence} <span class="quiet">${draft.problems.length ? `Failed: ${draft.problems.join('; ')}` : 'Passed the check.'}</span></li>`)}</ol>
    </details>`;
  }

  private begin = async (): Promise<void> => {
    const before = runState.get().runs[0]?.id;
    await startRun(this.note);
    const latest = runState.get().runs[0];
    if (latest && latest.id !== before) {
      this.note = '';
      this.shownId = latest.id;
    }
  };

  private async decide(run: Run, action: 'approve' | 'change' | 'own' | 'drop', advice?: string): Promise<void> {
    this.shownId = run.id;
    // A pressed choice leaves what was typed where it is.
    if ((await decideRun(run.id, action, advice ?? this.comment)) && !advice) this.comment = '';
  }

  private startAnother = (): void => {
    this.comment = '';
    this.shownId = null;
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'df-run': DfRun;
  }
}
