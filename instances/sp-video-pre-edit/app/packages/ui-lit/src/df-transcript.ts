import {css, html, LitElement, nothing} from 'lit';
import {customElement, property, state} from 'lit/decorators.js';
import type {CutList, EditChoices, StepList, TimedTranscript} from '@df/types';
import {askForCuts, loadProposeStatus, saveEditChoices} from '@df/state';
import {clock} from './clock.js';
import {blockKey, buildItems, heed, isOn, isRemoved, noChoices, paint, settled, silenced, unchecked, wordTypes, type Item, type WordType} from './marks.js';
import './material-design-init.js';

/** Items in a row that are in the same block, or between blocks. */
interface Section {
  block: number;
  start: number;
  end: number;
}

/** Every word of a video, marked with what would be removed. Nothing here changes the video. */
@customElement('df-transcript')
export class DfTranscript extends LitElement {
  @property() declare requestId: string;
  @property({attribute: false}) declare transcript: TimedTranscript;
  @property({attribute: false}) declare cuts: CutList;
  @property({attribute: false}) declare saved: EditChoices | null;
  @property() declare instructions: string;
  /** Null while the picture has not been looked at. */
  @property({attribute: false}) declare steps: StepList | null;
  @property() declare lookFailed: string;
  @state() declare private described: string;
  /** Whether new cuts are being made. */
  @state() declare private asking: boolean;
  @state() declare private askFailed: string;
  private poll: ReturnType<typeof setTimeout> | undefined;
  @state() declare private choices: EditChoices;
  @state() declare private status: string;
  /** Where a drag across words began and where it is now. */
  @state() declare private drag: {from: number; to: number} | null;
  private items: Item[] = [];
  private sections: Section[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private queue: Promise<void> = Promise.resolve();

  constructor() {
    super();
    this.requestId = '';
    this.saved = null;
    this.instructions = '';
    this.steps = null;
    this.lookFailed = '';
    this.described = '';
    this.asking = false;
    this.askFailed = '';
    this.choices = noChoices();
    this.status = '';
    this.drag = null;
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
    table { border-collapse: collapse; font-size: 0.9rem; }
    th, td { text-align: left; padding: 4px 14px 4px 0; border-bottom: 1px solid var(--md-sys-color-outline-variant, #c9d0c8); }
    input[type=checkbox] { width: 18px; height: 18px; }
    md-outlined-text-field { width: 100%; }
    .add { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .add input { padding: 8px 10px; font: inherit; }
    .section {
      padding: 10px 14px; border-radius: 10px; display: grid; gap: 8px; content-visibility: auto;
      contain-intrinsic-size: auto 200px;
      background: var(--md-sys-color-surface, #fff); border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
    }
    .head { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; justify-content: space-between; }
    .turn { line-height: 2; font-size: 0.95rem; }
    .who { font-weight: 600; margin-right: 6px; }
    .w { cursor: pointer; padding: 1px 2px; border-radius: 4px; }
    .w:hover { background: #dbe6df; }
    .marked { background: #eef1ec; }
    .out { text-decoration: line-through; color: #8a5a50; background: #f8e9e5; }
    .own { outline: 2px solid #7a5a00; }
    .sel { background: #cfe0f5; }
    .changed { background: #ffe58a; color: #3d2f00; }
    .shown { text-decoration: line-through underline; border-bottom: 3px solid #2b6cb0; }
    .words { user-select: none; }
    .turn button {
      font: inherit; font-size: 0.75rem; line-height: 1.4; margin-right: 8px; padding: 1px 8px; cursor: pointer;
      min-width: 4.5em; border-radius: 10px; border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
      background: transparent;
    }
    .turn button:hover { background: #dbe6df; }
    .silence { font-size: 0.8rem; font-style: italic; }
  `;

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('instructions')) this.described = this.instructions;
    if (changed.has('saved')) this.choices = this.saved ?? noChoices();
    if (changed.has('cuts') || changed.has('saved')) {
      const heeded = heed(this.choices, this.cuts.kinds ?? []);
      if (heeded !== this.choices) this.change(heeded);
    }
    if (changed.has('transcript') || changed.has('cuts') || changed.has('saved')) this.rebuild();
  }

  private rebuild(): void {
    this.items = buildItems(this.transcript, this.cuts.cuts, this.choices.custom);
    this.sections = [];
    this.items.forEach((item, i) => {
      const last = this.sections[this.sections.length - 1];
      if (last && last.block === item.block) last.end = i + 1;
      else this.sections.push({block: item.block, start: i, end: i + 1});
    });
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // Cuts asked for earlier may still be on their way.
    void this.follow(false);
  }

  private async follow(waited: boolean): Promise<void> {
    clearTimeout(this.poll);
    if (!this.requestId) await this.updateComplete;
    try {
      const job = await loadProposeStatus(this.requestId);
      this.asking = job.state === 'waiting' || job.state === 'working';
      this.askFailed = job.state === 'failed' ? job.message : '';
      if (this.asking) this.poll = setTimeout(() => this.follow(true), 3000);
      else if (waited && !this.askFailed) this.dispatchEvent(new Event('proposed'));
    } catch (error) {
      if (waited) this.poll = setTimeout(() => this.follow(true), 3000);
    }
  }

  private describe = async (): Promise<void> => {
    this.asking = true;
    this.askFailed = '';
    this.holdKeptBlocks();
    try {
      clearTimeout(this.timer);
      this.save();
      await this.queue;
      await askForCuts(this.requestId, this.described.trim());
      await this.follow(true);
    } catch (error) {
      this.asking = false;
      this.askFailed = (error as Error).message;
    }
  };

  /**
   * A choice about a block is by its place in the list, which new cuts change. A block you kept
   * becomes marks on its words, which new cuts cannot undo.
   */
  private holdKeptBlocks(): void {
    const switched = Object.fromEntries(Object.entries(this.choices.switched).filter(([key]) => !key.startsWith('block:')));
    const held = this.items.map((_, i) => i).filter((i) => {
      const block = this.items[i].block;
      return block >= 0 && this.choices.switched[blockKey(block)] === false && !this.choices.items[i];
    });
    // Only what this description changes is shown as changed.
    const choices = {...this.choices, switched, before: undefined};
    this.choices = {...choices, items: paint(this.items, choices, wordTypes(choices), held, false)};
  }

  /** Which words the last description added to or took from what is removed. */
  private changes(types: WordType[]): boolean[] {
    if (!this.cuts.previous) return this.items.map(() => false);
    const plain = (choices: EditChoices) => ({...choices, switched: Object.fromEntries(
      Object.entries(choices.switched).filter(([key]) => !key.startsWith('block:')))});
    const now = plain(this.choices);
    const then = plain({...this.choices, ...this.choices.before});
    const thenTypes = wordTypes(then);
    const before = buildItems(this.transcript, this.cuts.previous, then.custom);
    return this.items.map((item, i) => isRemoved(item, i, now, types) !== isRemoved(before[i], i, then, thenTypes));
  }

  /** What the picture adds: moments that stay on screen, without their sound, although their words go. */
  private picture(silent: [number, number][]) {
    if (!this.steps) {
      return html`<p role="status">${this.lookFailed
        ? `The picture could not be looked at, so a video may cut steps shown on screen. ${this.lookFailed}`
        : 'The picture is still being looked at for steps to keep. A video made now may cut some.'}</p>`;
    }
    const kept = this.steps.steps.filter((step) => silent.some(([a, b]) => step.from < b && step.to > a));
    const waiting = unchecked(this.transcript, this.cuts.cuts, this.choices, this.steps).length;
    const later = waiting
      ? html`<p role="status">${waiting} screen changes under your latest cuts have not been checked for steps.
          They are checked when you next make a video, which then takes longer.</p>`
      : '';
    const sections = html`<p>A whole section you remove goes entirely, picture and sound, and is not checked for steps.</p>`;
    if (!kept.length) return html`${sections}${later}<p>No step found on screen is affected by what is removed.</p>`;
    return html`${sections}${later}<details><summary>${kept.length} moments keep their picture without sound, as a step is shown
        on screen. Their words are <span class="shown">marked like this</span>.</summary>
      ${kept.map((step) => html`<p>${clock(Math.floor(step.from))} ${step.what}</p>`)}</details>`;
  }

  private description(changed: boolean[]) {
    const count = changed.filter(Boolean).length;
    return html`<section class="card">
      <h2>Special instructions</h2>
      <p>The transcript editor decides what is cut and what is kept, and you can change it directly. Or describe
        what you want here, and I'll set up the cuts for you. I won't always get it right, so check the editor,
        and keep adding suggestions until it's what you want.</p>
      <md-outlined-text-field type="textarea" rows="3" maxlength="2000" label="What to keep or drop"
        .value=${this.described} ?disabled=${this.asking}
        @input=${(event: Event) => { this.described = (event.target as HTMLInputElement).value; }}
      ></md-outlined-text-field>
      <div><md-filled-button ?disabled=${this.asking} @click=${this.describe}>Set up the cuts</md-filled-button></div>
      <p>This can change whole stretches, and a kind of word everywhere, as in "take out the likes". Words you
        marked yourself stay as you set them.</p>
      ${this.asking ? html`<p role="status"><strong>Setting up the cuts. This takes a minute or so.</strong></p>` : nothing}
      ${this.askFailed ? html`<p role="alert">The cuts were not changed. ${this.askFailed}</p>` : nothing}
      ${!this.asking && this.cuts.previous
        ? html`<p role="status">${count
            ? html`Your last instructions changed ${count} words and silences, shown <span class="changed">like this</span>.`
            : 'Your last instructions changed nothing that is marked.'}</p>`
        : nothing}
    </section>`;
  }

  override render() {
    const types = wordTypes(this.choices);
    const out = this.items.map((item, i) => isRemoved(item, i, this.choices, types));
    const removed = this.items.reduce((sum, item, i) => sum + (out[i] ? item.to - item.from : 0), 0);
    const total = this.transcript.sourceSeconds;
    const changed = this.changes(types);
    const silent = silenced(settled(this.items, out), this.steps?.steps ?? []);
    const shown = this.items.map((item, i) => out[i] && silent.some(([a, b]) => item.from < b && item.to > a));
    const held = silent.reduce((sum, [a, b]) => sum + b - a, 0);
    return html`
      <section class="card">
        <p><strong>${clock(total)} would become about ${clock(Math.round(total - removed + held))}.</strong>
          Your original is unchanged.</p>
        <p>These words were transcribed from your audio, so some will be wrong. Word times are approximate.
</p>
        ${this.picture(silent)}
        <p role="status">${this.status}</p>
      </section>
      ${this.description(changed)}
      ${this.reasons(types, out)}
      ${this.cuts.judgmentCalls.length
        ? html`<section class="card"><h2>Choices you may want to change</h2>
            ${this.cuts.judgmentCalls.map((call) => html`<p>${call}</p>`)}</section>`
        : nothing}
      <section class="card">
        <h2>Transcript</h2>
        <p>Struck through means it would be removed. Click any word to overrule that; click it again to undo.
          A gold outline is a word you decided yourself. To change several at once, drag across them; to drop a
          whole turn, use the button beside it.</p>
        ${this.sections.map((section) => this.section(section, types, out, changed, shown))}
      </section>
    `;
  }

  private reasons(types: WordType[], out: boolean[]) {
    const speakers = this.transcript.speakers;
    return html`<section class="card">
      <h2>Throwaway words and silences</h2>
      <p>Tick a kind to remove all of it. Counts are of what is said in the whole recording, by speaker.</p>
      <table>
        <tr><th>Remove</th><th>Kind</th>${speakers.map((name) => html`<th>${name}</th>`)}<th>All</th></tr>
        ${types.map((type) => {
          const found = this.items.filter((item) => item.types.includes(type.key));
          return html`<tr>
            <td><input type="checkbox" aria-label="Remove ${type.label}" .checked=${isOn(this.choices, type.key, types)}
              @change=${(event: Event) => this.turn(type.key, (event.target as HTMLInputElement).checked)}></td>
            <td>${type.label}</td>
            ${speakers.map((_, n) => html`<td>${type.key === 'pause' ? '' : found.filter((item) => item.speaker === n).length}</td>`)}
            <td>${found.length}</td>
          </tr>`;
        })}
      </table>
      <form class="add" @submit=${this.add}>
        <input name="phrase" maxlength="60" aria-label="Another word or phrase" placeholder="Another word or phrase">
        <md-outlined-button type="submit">Add</md-outlined-button>
      </form>
      <p>${out.filter(Boolean).length} of ${this.items.length} words and silences are now marked for removal.</p>
    </section>`;
  }

  private section({block, start, end}: Section, types: WordType[], out: boolean[], changed: boolean[], shown: boolean[]) {
    const cut = block >= 0 ? this.cuts.cuts[block] : null;
    const from = Math.floor(this.items[start].from);
    const to = Math.floor(this.items[end - 1].to);
    const turns: number[][] = [];
    let speaker = -2;
    for (let i = start; i < end; i++) {
      const next = this.items[i].speaker;
      if (!turns.length || (next >= 0 && next !== speaker)) turns.push([]);
      if (next >= 0) speaker = next;
      turns[turns.length - 1].push(i);
    }
    const words = () => html`<div class="words">${turns.map((turn) => {
      const first = turn.find((i) => this.items[i].speaker >= 0);
      const cut = turn.every((i) => this.choices.items[i] === 'cut');
      const at = clock(Math.floor(this.items[turn[0]].from));
      return html`<div class="turn">
        <button type="button" aria-label="${cut ? 'Undo the cut of' : 'Cut'} the turn at ${at}"
          @click=${() => this.turnAll(turn, !cut)}>${cut ? 'Undo' : 'Cut turn'}</button>
        <span class="who">${first === undefined ? '' : `${this.transcript.speakers[this.items[first].speaker]}:`}</span>
        ${turn.map((i) => {
          const item = this.items[i];
          return html`<span class="w ${item.pause ? 'silence' : ''} ${out[i] ? 'out' : item.types.length ? 'marked' : ''}
            ${this.choices.items[i] ? 'own' : ''} ${changed[i] ? 'changed' : ''} ${shown[i] ? 'shown' : ''} ${this.dragged(i) ? 'sel' : ''}" title="${clock(Math.floor(item.from))} ${item.types.join(', ')}"
            @pointerdown=${(event: PointerEvent) => this.press(event, i)}
            @pointerenter=${() => { if (this.drag) this.drag = {from: this.drag.from, to: i}; }}>${item.text}</span> `;
        })}
      </div>`;
    })}</div>`;
    if (!cut) return html`<div class="section"><strong>${clock(from)} to ${clock(to)}</strong>${words()}</div>`;
    const on = isOn(this.choices, blockKey(block), types);
    return html`<div class="section">
      <div class="head">
        <strong>${clock(from)} to ${clock(to)} · ${cut.why}</strong>
        <label><input type="checkbox" .checked=${on} ?disabled=${this.asking}
          @change=${(event: Event) => this.turn(blockKey(block), (event.target as HTMLInputElement).checked)}>
          Remove this block</label>
      </div>
      <p>${cut.what}</p>
      <details ?open=${!on || changed.slice(start, end).some(Boolean)}><summary>Show the words</summary>${words()}</details>
    </div>`;
  }

  private turn(key: string, on: boolean): void {
    this.change({switched: {...this.choices.switched, [key]: on}});
  }

  private flip(index: number): void {
    const items = {...this.choices.items};
    if (items[index]) delete items[index];
    else items[index] = isRemoved(this.items[index], index, this.choices, wordTypes(this.choices)) ? 'keep' : 'cut';
    this.change({items});
  }

  private dragged(index: number): boolean {
    if (!this.drag || this.drag.from === this.drag.to) return false;
    return index >= Math.min(this.drag.from, this.drag.to) && index <= Math.max(this.drag.from, this.drag.to);
  }

  private press(event: PointerEvent, index: number): void {
    if (event.button !== 0) return;
    event.preventDefault();
    (event.target as Element).releasePointerCapture?.(event.pointerId);
    this.drag = {from: index, to: index};
    window.addEventListener('pointerup', this.release);
    window.addEventListener('pointercancel', this.release);
  }

  /** One word is flipped. A drag does to all of them what a click on the first would have done. */
  private release = (event: PointerEvent): void => {
    window.removeEventListener('pointerup', this.release);
    window.removeEventListener('pointercancel', this.release);
    const drag = this.drag;
    this.drag = null;
    if (!drag || event.type === 'pointercancel') return;
    if (drag.from === drag.to) return this.flip(drag.from);
    const [a, b] = [Math.min(drag.from, drag.to), Math.max(drag.from, drag.to)];
    const indices = Array.from({length: b - a + 1}, (_, n) => a + n);
    const types = wordTypes(this.choices);
    this.turnAll(indices, !isRemoved(this.items[drag.from], drag.from, this.choices, types));
  };

  private turnAll(indices: number[], cut: boolean): void {
    this.change({items: paint(this.items, this.choices, wordTypes(this.choices), indices, cut)});
  }

  private add = (event: Event): void => {
    event.preventDefault();
    const input = (event.target as HTMLFormElement).elements.namedItem('phrase') as HTMLInputElement;
    const phrase = input.value.trim().toLowerCase();
    input.value = '';
    if (!phrase || this.choices.custom.includes(phrase)) return;
    this.change({custom: [...this.choices.custom, phrase]});
    this.rebuild();
    this.requestUpdate();
  };

  /** Saves shortly after the last change, one save at a time so an older one cannot win. */
  private change(part: Partial<EditChoices>): void {
    this.choices = {...this.choices, ...part};
    this.status = 'Saving your choices.';
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.save(), 500);
  }

  private save(): void {
    this.timer = undefined;
    const [id, choices] = [this.requestId, this.choices];
    this.queue = this.queue
      .then(() => saveEditChoices(id, choices))
      .then(() => { this.status = 'Your choices are saved.'; })
      .catch((error: Error) => { this.status = `Your last change was NOT saved. ${error.message}`; });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.poll);
    if (this.timer !== undefined) {
      clearTimeout(this.timer);
      this.save();
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'df-transcript': DfTranscript;
  }
}
