import {css, html, LitElement, nothing} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import type {Run, RunItem, RunProblem} from '@df/types';
import {resolveBackendUrl} from '@df/state';
import './material-design-init.js';

/** What went wrong, and what to do about it, in words for the person. */
const PROBLEMS: Record<string, string> = {
  'model-call-failed': 'The model could not be reached. Your recipe is saved. Press "Try again".',
  'model-reply-unreadable': 'The model answered with something unreadable. Your recipe is saved. Press "Try again".',
  'no-ingredients-found': 'No ingredients were found. Press "Change the recipe or guests" and put each ingredient on its own line.',
  'models-not-configured': 'This copy of the app has no model to read recipes with.',
  'invalid-recipe': 'Paste a recipe of up to 6000 characters.',
  'invalid-guests': 'Guests must be a whole number from 1 to 1000.',
  'invalid-servings': 'Servings must be a whole number from 1 to 1000.',
  'invalid-amount': 'Type the amount as a number, such as 2, 1.5, 1 1/2 or 2-3.',
  'amount-needed': 'Type how much the line asks for. If it gives no amount, press "The line gives no amount".',
  'invalid-name': 'Say what the ingredient is.',
  'not-shopping': 'This shopping has already ended. Reload the page.',
  'run-changed': 'This list changed elsewhere. Reload the page.',
  unauthorized: 'You are not signed in as an approved user. Reload the page.',
};

/** Where the person uses the process: give a recipe, check the list, approve it. */
@customElement('df-run')
export class DfRun extends LitElement {
  @state() declare private run: Run | null;
  @state() declare private editing: boolean;
  @state() declare private busy: string;
  @state() declare private error: string;

  constructor() {
    super();
    this.run = null;
    this.editing = false;
    this.busy = '';
    this.error = '';
  }

  static override styles = css`
    :host { display: block; }
    .card {
      margin: 20px 0 8px; padding: 18px 20px; display: grid; gap: 14px; border-radius: 14px;
      background: var(--md-sys-color-surface-container, #e9eee7);
      border: 1px solid var(--md-sys-color-outline-variant, #c9d0c8);
    }
    h2, h3 { margin: 0; color: var(--md-sys-color-primary, #174c3d); }
    h2 { font-size: 1.15rem; }
    h3 { font-size: 1rem; }
    p { margin: 0; font-size: 0.9rem; }
    form, .problem { display: grid; gap: 10px; }
    .problem, table { background: var(--md-sys-color-surface, #fff); border-radius: 10px; }
    .problem { padding: 12px; border: 1px solid var(--md-sys-color-error, #812f22); }
    .row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    .error { padding: 10px 12px; background: #f8e9e5; color: var(--md-sys-color-error, #812f22); border-left: 3px solid; }
    table { width: 100%; border-collapse: collapse; font-size: 0.95rem; }
    th, td { text-align: left; vertical-align: top; padding: 8px 10px; border-bottom: 1px solid #e0e4de; }
    td small { display: block; color: #6a776f; }
    blockquote { margin: 0; font-style: italic; }
    .item { display: grid; gap: 8px; padding: 12px; border-radius: 10px; background: var(--md-sys-color-surface, #fff); }
    .item small { display: block; color: #6a776f; }
  `;

  async load(): Promise<void> {
    await this.send('runs/latest', undefined, 'Loading…');
  }

  private async send(path: string, body?: object, busy = 'Saving…'): Promise<boolean> {
    this.busy = busy;
    this.error = '';
    try {
      const response = await fetch(resolveBackendUrl(`/api/${path}`), {
        credentials: 'include',
        ...(body ? {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)} : {}),
      });
      const payload = (await response.json().catch(() => null)) as {run?: Run | null; error?: string} | null;
      if (!response.ok || !payload) throw new Error(payload?.error ?? `${response.status}`);
      // A dropped run is over, so the screen goes back to the start.
      this.run = payload.run && payload.run.status !== 'dropped' ? payload.run : null;
      return true;
    } catch (error) {
      const code = (error as Error).message;
      this.error = PROBLEMS[code] ?? `Something went wrong (${code}). Reload the page and try again.`;
      return false;
    } finally {
      this.busy = '';
    }
  }

  private make(): Promise<boolean> {
    return this.send(`runs/${this.run!.id}/make`, {}, 'Reading your recipe. This can take up to a minute…');
  }

  private value(name: string, root: ParentNode = this.renderRoot): string {
    return (root.querySelector(`[name="${name}"]`) as unknown as {value: string} | null)?.value.trim() ?? '';
  }

  private async start(event: Event): Promise<void> {
    event.preventDefault();
    const body = {recipe: this.value('recipe'), guests: this.value('guests'), servings: this.value('servings')};
    // Saved first, so that nothing typed is lost if reading it fails.
    if (!(await this.send('runs', body))) return;
    this.editing = false;
    await this.make();
  }

  override render() {
    const run = this.run;
    return html`<section class="card">
      <div>
        <h2>Shopping list for your guests</h2>
        <p>Give a recipe and the number of guests. You get a list scaled to them, to check and approve.</p>
      </div>
      ${this.error ? html`<p class="error" role="alert">${this.error}</p>` : nothing}
      ${this.busy ? html`<p role="status">${this.busy}</p><md-linear-progress indeterminate></md-linear-progress>` : nothing}
      <!-- Kept on screen while a mark is saved, so that the place in a long list is not lost. -->
      ${this.busy && this.busy !== 'Saving…' ? nothing : !run || this.editing ? this.form(run) : this.step(run)}
    </section>`;
  }

  private form(run: Run | null) {
    return html`<form @submit=${this.start}>
      <md-outlined-text-field type="textarea" rows="10" name="recipe" label="Recipe: one ingredient per line"
        .value=${run?.recipe ?? ''}></md-outlined-text-field>
      <div class="row">
        <md-outlined-text-field type="number" name="guests" label="Guests" .value=${String(run?.guests ?? '')}></md-outlined-text-field>
        <md-outlined-text-field type="number" name="servings" label="Recipe serves (optional)" .value=${String(run?.servings ?? '')}></md-outlined-text-field>
      </div>
      <p>Leave "Recipe serves" empty if the recipe says it. If it does not, you will be asked.</p>
      <div class="row">
        <md-filled-button type="button" @click=${this.start}>Make the list</md-filled-button>
        ${this.editing ? html`<md-text-button type="button" @click=${() => (this.editing = false)}>Cancel</md-text-button>` : nothing}
      </div>
    </form>`;
  }

  private step(run: Run) {
    const change = html`<md-text-button @click=${() => (this.editing = true)}>Change the recipe or guests</md-text-button>`;
    const drop = html`<md-text-button @click=${() => this.send(`runs/${run.id}/drop`, {})}>Drop it</md-text-button>`;
    if (run.status === 'saved') {
      return html`<p>Your recipe is saved, but there is no list yet.</p>
        <div class="row"><md-filled-button @click=${() => this.make()}>Try again</md-filled-button>${change}${drop}</div>`;
    }
    if (run.status === 'needs-servings') {
      return html`<h3>How many does this recipe serve?</h3>
        <p>The recipe does not say, and the amounts cannot be scaled without it. A guess is fine: it is your recipe.</p>
        <div class="row">
          <md-outlined-text-field type="number" name="serves" label="Serves"></md-outlined-text-field>
          <md-filled-button @click=${() => this.send(`runs/${run.id}/servings`, {servings: this.value('serves')})}>Scale the list</md-filled-button>
        </div>
        <div class="row">${change}${drop}</div>`;
    }
    if (run.status === 'approved') return this.shopping(run);
    if (run.status === 'done' || run.status === 'stopped') return this.ended(run);
    const factor = `For ${run.guests} guests, from a recipe that serves ${run.servings}.`;
    if (run.status === 'fix') {
      return html`<h3>${run.problems.length === 1 ? 'One line needs' : `${run.problems.length} lines need`} you</h3>
        <p>The list cannot be approved until each is settled. ${factor}</p>
        ${run.problems.map((problem, index) => this.problem(run, problem, index))}
        <div class="row">${change}${drop}</div>`;
    }
    return html`<h3>Check the list, then approve it</h3>
      <p>${factor} Amounts are not rounded up to shop sizes: buy at least what is shown.</p>
      <table>
        <thead><tr><th>Buy</th><th>Ingredient, and the recipe's line</th></tr></thead>
        <tbody>${run.items!.map((item) => html`<tr>
          <td>${item.scaled ? `${item.scaled} ${item.unit}` : 'No amount given'}</td>
          <td>${item.name}<small>${item.line}</small></td>
        </tr>`)}</tbody>
      </table>
      <div class="row">
        <md-filled-button @click=${() => this.send(`runs/${run.id}/approve`, {})}>Approve the list and start shopping</md-filled-button>
        ${change}${drop}
      </div>`;
  }

  private shopping(run: Run) {
    const items = run.items!.map((item, index) => ({item, index}));
    const wanted = items.filter(({item}) => !item.done);
    const got = items.filter(({item}) => item.done);
    const shop = run.shop ?? 1;
    return html`<h3>Shop ${shop}: ${wanted.length} to get</h3>
      <p>${shop > 1 ? 'You were short of these. Try another shop for them. ' : ''}Mark each as you go; marks are saved.
        If shop sizes make an amount hard to judge, press "Got enough" once you have at least what is shown.</p>
      ${wanted.map(({item, index}) => this.item(run, item, index))}
      <p>When you leave, whatever you are still short of stays on the list, including anything not marked.</p>
      <div class="row">
        <md-filled-button @click=${() => this.send(`runs/${run.id}/leave`, {})}>Done at this shop</md-filled-button>
        <md-text-button @click=${() => this.send(`runs/${run.id}/stop`, {})}>Stop shopping altogether</md-text-button>
      </div>
      ${got.length ? html`<h3>Already got</h3>
        ${got.map(({item, index}) => html`<div class="row"><span>${item.name}</span>
          <md-text-button @click=${() => this.mark(run, index, 'again')}>Put back on the list</md-text-button></div>`)}` : nothing}`;
  }

  private mark(run: Run, item: number, got: string, amount = '') {
    return this.send(`runs/${run.id}/mark`, {item, got, amount});
  }

  private item(run: Run, item: RunItem, index: number) {
    const got = item.mark?.got;
    const amount = `${item.need ?? ''} ${item.need ? item.unit : ''}`.trim();
    const choice = (value: string, label: string) => got === value
      ? html`<md-filled-button aria-pressed="true" @click=${() => this.mark(run, index, '')}>${label}</md-filled-button>`
      : html`<md-outlined-button aria-pressed="false" @click=${() => this.mark(run, index, value)}>${label}</md-outlined-button>`;
    return html`<div class="item">
      <p><strong>${amount ? `${amount} ` : ''}${item.name}</strong><small>Recipe: ${item.line}</small></p>
      <div class="row">${choice('enough', 'Got enough')}${choice('none', 'Got none')}</div>
      ${item.amount ? html`<div class="row">
        <md-outlined-text-field name="some" label=${item.unit ? `Or only got (${item.unit})` : 'Or only got'}
          .value=${item.mark?.amount?.join('-') ?? ''}></md-outlined-text-field>
        <md-outlined-button @click=${(event: Event) =>
          this.mark(run, index, 'some', this.value('some', (event.target as HTMLElement).closest('.item')!))}>Got some</md-outlined-button>
        ${got === 'some' ? html`<span>Marked: got ${item.mark!.amount!.join('-')}</span>` : nothing}
      </div>` : nothing}
    </div>`;
  }

  private ended(run: Run) {
    const short = run.items!.filter((item) => !item.done);
    return html`<h3>${run.status === 'done' ? 'You have everything' : `Partly done: ${short.length} still short`}</h3>
      <p>${run.status === 'done'
        ? `Enough of all ${run.items!.length} ingredients, from ${run.shop === 1 ? 'one shop' : `${run.shop} shops`}.`
        : 'You stopped shopping. This is what is missing:'}</p>
      ${short.length ? html`<ul>${short.map((item) => html`<li>${item.need ? `${item.need} ${item.unit} ` : ''}${item.name}</li>`)}</ul>` : nothing}
      <div class="row"><md-filled-button @click=${() => (this.run = null)}>Start another recipe</md-filled-button></div>`;
  }

  private problem(run: Run, problem: RunProblem, index: number) {
    const item = problem.item === undefined ? undefined : run.items![problem.item];
    const settle = (event: Event, action: string) => {
      const box = (event.target as HTMLElement).closest('.problem')!;
      return this.send(`runs/${run.id}/fix`, {problem: index, action, amount: this.value('amount', box), name: this.value('name', box)});
    };
    return html`<div class="problem" data-line=${problem.line}>
      <p>${item ? `How much "${item.name}" does this line of the recipe ask for?` : 'This line may be missing from the list.'}</p>
      <blockquote>${problem.line}</blockquote>
      <div class="row">
        ${item ? nothing : html`<md-outlined-text-field name="name" label="Ingredient"></md-outlined-text-field>`}
        <md-outlined-text-field name="amount" label=${item ? 'Amount in the recipe' : 'Amount, if any'}></md-outlined-text-field>
      </div>
      <p>Type the recipe's own amount, not the scaled one: 2, 1.5, 1 1/2 or 2-3. Leave out the unit.</p>
      <div class="row">
        <md-filled-tonal-button @click=${(event: Event) => settle(event, item ? 'set' : 'add')}>${item ? 'Use this amount' : 'Add it'}</md-filled-tonal-button>
        ${item ? html`<md-text-button @click=${(event: Event) => settle(event, 'none')}>The line gives no amount</md-text-button>` : nothing}
        <md-text-button @click=${(event: Event) => settle(event, item ? 'remove' : 'ignore')}>${item ? 'Not an ingredient: take it off' : 'Not an ingredient'}</md-text-button>
      </div>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'df-run': DfRun;
  }
}
