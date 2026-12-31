// @vitest-environment happy-dom
/** The intents about what the transcript editor shows and lets you do. */
import {describe, expect, it, vi} from 'vitest';
import '../src/df-transcript';
import {intent} from './intents';

// The test page lacks this browser feature that the Material controls ask for.
vi.hoisted(() => {
  HTMLElement.prototype.attachInternals = () => ({form: null, labels: [], setFormValue() {}, setValidity() {}, states: new Set()}) as never;
});
const asked = vi.hoisted(() => ({for: [] as string[], saved: [] as any[]}));
vi.mock('@df/state', () => ({
  saveEditChoices: async (_: string, choices: unknown) => { asked.saved.push(choices); },
  loadProposeStatus: async () => ({state: null, message: ''}),
  askForCuts: async (_: string, instructions: string) => { asked.for.push(instructions); },
}));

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
  const press = async (page: Awaited<ReturnType<typeof editor>>) => {
    const box: any = page.root.querySelector('md-outlined-text-field');
    box.value = 'keep the part about lunch';
    box.dispatchEvent(new Event('input'));
    page.root.querySelector<HTMLElement>('md-filled-button')!.click();
    await vi.waitFor(() => expect(asked.for).toContain('keep the part about lunch'));
  };
  it('lets me ask, in the editor, for the cuts to be changed to suit what I describe', async () => {
    await press(await editor());
  });
  it('keeps what I set by hand when it asks, including a block I kept', async () => {
    const page = await editor();
    await page.click('open');
    await page.tick(/Remove this block/);
    await press(page);
    const choices = asked.saved.at(-1);
    expect(Object.values(choices.items).sort()).toEqual(['cut', 'keep', 'keep', 'keep']);
    expect(choices.switched).toEqual({});
  });
  it('takes up, once, what I say about a kind of word, and highlights it', async () => {
    const page = await editor();
    page.view.cuts = {...page.view.cuts, previous: page.view.cuts.cuts, kinds: [{phrase: 'like', remove: true}]};
    await page.view.updateComplete;
    expect(page.removed()).toContain('like');
    expect([...page.root.querySelectorAll('.w.changed')].map((word) => word.textContent)).toEqual(['like']);
    await page.tick(/"like"/);
    page.view.cuts = {...page.view.cuts};
    await page.view.updateComplete;
    expect(page.removed()).not.toContain('like');
  });
  it('highlights what the last description changed', async () => {
    const page = await editor();
    page.view.cuts = {...page.view.cuts, cuts: [], previous: page.view.cuts.cuts};
    await page.view.updateComplete;
    expect([...page.root.querySelectorAll('.w.changed')].map((word) => word.textContent)).toEqual(['lunch', 'was', 'great']);
    expect(page.text()).toContain('changed 3 words');
  });
});

describe(intent('79784eb1'), () => {
  const greyed = (root: ShadowRoot) => [...root.querySelectorAll('.w.gone')].map((word) => word.textContent);

  it('says what takes the picture with it, and marks only that', async () => {
    const page = await editor();
    // The section about lunch is suggested for removal; the "um"s only go silent.
    expect(greyed(page.root)).toEqual(['lunch', 'was', 'great']);
    expect(page.removed()).toContain('um');
    expect(page.text()).toContain('the picture plays on');
    expect(page.text()).toContain('is cut, picture and sound');
  });
  it('counts only what is cut from the video as shortening it', async () => {
    const page = await editor();
    expect(page.text()).toContain('0:30 would become about 0:20');
    await page.tick(/Remove this block/);
    expect(page.text()).toContain('0:30 would become about 0:30');
    expect(greyed(page.root)).toEqual([]);
  });
});

describe(intent('83e35c1f'), () => {
  it('says that the editor decides what is cut, and that describing is optional', async () => {
    expect((await editor()).text()).toMatch(/editor decides what is (cut|kept).*describe/i);
  });
});
