// @vitest-environment happy-dom
/** The intents about what the transcript editor shows and lets you do. */
import {describe, expect, it, vi} from 'vitest';
import '../src/df-transcript';
import {intent} from './intents';

// The test page lacks this browser feature that the Material controls ask for.
vi.hoisted(() => {
  HTMLElement.prototype.attachInternals = () => ({form: null, labels: [], setFormValue() {}, setValidity() {}, states: new Set()}) as never;
});
vi.mock('@df/state', () => ({saveEditChoices: async () => {}}));

const say = (text: string, from: number, speaker: number) =>
  text.split(' ').map((word, i) => [from + i * 0.5, word, speaker] as [number, string, number]);

async function editor(words = [...say('um open the the settings', 0, 0), ...say('um like this', 10, 1), ...say('lunch was great', 20, 1)]) {
  const view: any = document.createElement('df-transcript');
  view.requestId = 'r';
  view.transcript = {sourceSeconds: 30, speakers: ['Dana', 'Sam'], words, pauses: []};
  view.cuts = {sourceSeconds: 30, judgmentCalls: [], words: [], cuts: [{from: 20, to: 30, why: 'chit-chat', what: 'Talk about lunch.'}]};
  document.body.replaceChildren(view);
  await view.updateComplete;
  const root: ShadowRoot = view.shadowRoot;
  const words$ = () => [...root.querySelectorAll<HTMLElement>('.w')];
  return {
    view, root,
    text: () => root.textContent!.replace(/\s+/g, ' '),
    removed: () => words$().filter((word) => word.classList.contains('out')).map((word) => word.textContent),
    async click(text: string) {
      const word = words$().find((entry) => entry.textContent === text)!;
      word.dispatchEvent(new PointerEvent('pointerdown', {button: 0, bubbles: true}));
      window.dispatchEvent(new PointerEvent('pointerup'));
      await view.updateComplete;
    },
    async tick(label: RegExp) {
      const box = [...root.querySelectorAll<HTMLInputElement>('input[type=checkbox]')]
        .find((entry) => label.test(entry.getAttribute('aria-label') ?? entry.parentElement!.textContent!))!;
      box.checked = !box.checked;
      box.dispatchEvent(new Event('change'));
      await view.updateComplete;
    },
  };
}

describe(intent('159d2805'), () => {
  it('offers ums and doubled words as removed by default', async () => {
    expect((await editor()).removed()).toEqual(expect.arrayContaining(['um', 'the']));
  });
  it('lets me raise and lower it by kind and word by word', async () => {
    const page = await editor();
    await page.tick(/"like"/);
    expect(page.removed()).toContain('like');
    await page.click('like');
    expect(page.removed()).not.toContain('like');
  });
  it('offers nervous repetition of a phrase', async () => {
    const page = await editor(say('we need to we need to click save', 0, 0));
    expect(page.removed()).toEqual(['we', 'need', 'to']);
  });
});

describe(intent('a277aa0d'), () => {
  it('removes a single word, and restores a whole block or one word of it', async () => {
    const page = await editor();
    await page.click('open');
    expect(page.removed()).toContain('open');
    await page.click('great');
    expect(page.removed()).not.toContain('great');
    expect(page.removed()).toContain('lunch');
    await page.tick(/Remove this block/);
    expect(page.removed()).not.toContain('lunch');
  });
});

describe(intent('18379053'), () => {
  it('shows each removed block with why and what, and strikes through its words', async () => {
    const page = await editor();
    expect(page.text()).toContain('chit-chat');
    expect(page.text()).toContain('Talk about lunch.');
    expect(page.removed()).toContain('lunch');
  });
});

describe(intent('ac369ced'), () => {
  it('counts each kind of throwaway word for each speaker', async () => {
    const page = await editor();
    // The simulated page loses the table's cell borders, so the three counts are read as one run of text.
    const row = page.text().match(/"um", "uh", "er", "ah", "hmm" ([\d ]+)/)![1];
    expect(row.replace(/ /g, '')).toBe('112');
  });
});

describe(intent('eaa69d81'), () => {
  it('lets me ask, in the editor, for the cuts to be changed to suit what I describe', async () => {
    const page = await editor();
    const buttons = [...page.root.querySelectorAll('button, md-filled-button, md-outlined-button')];
    expect(buttons.map((button) => button.textContent!.trim()).filter((text) => /cuts|apply/i.test(text))).not.toEqual([]);
  });
});

describe(intent('83e35c1f'), () => {
  it('says that the editor decides what is cut, and that describing is optional', async () => {
    expect((await editor()).text()).toMatch(/editor decides what is (cut|kept).*describe/i);
  });
});
