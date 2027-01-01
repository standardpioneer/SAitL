import {afterEach, describe, expect, it, vi} from 'vitest';
import '../df-zoom';

// The test page lacks this browser feature that the Material controls ask for.
vi.hoisted(() => {
  HTMLElement.prototype.attachInternals = () => ({form: null, labels: [], setFormValue() {}, setValidity() {}, states: new Set()}) as never;
});
afterEach(() => vi.unstubAllGlobals());

async function shown(status: object) {
  const sent: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_: string, init: RequestInit = {}) => {
    sent.push(init.method ?? 'GET');
    return Response.json({state: null, message: '', checkedAt: null, imported: 0, cleared: 0,
      configured: true, nightly: false, deleting: false, ...status});
  }));
  const view = document.createElement('df-zoom');
  document.body.replaceChildren(view);
  await new Promise((resolve) => setTimeout(resolve, 20));
  const root = view.shadowRoot!;
  return {sent, root, text: () => root.textContent!.replace(/\s+/g, ' ')};
}

describe('the Zoom card', () => {
  it('says what is switched off, and checks when asked', async () => {
    const card = await shown({});
    expect(card.text()).toContain('Nightly check: off');
    expect(card.text()).toContain('Removing stored meetings from Zoom: off');
    card.root.querySelector<HTMLElement>('md-filled-button')!.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(card.sent).toEqual(['GET', 'POST']);
  });
  it('says why the last check failed', async () => {
    const card = await shown({state: 'failed', message: 'Zoom answered 401', checkedAt: '2026-12-31T09:00:00Z'});
    expect(card.text()).toContain('failed. Zoom answered 401');
  });
  it('offers no button while Zoom is not set up', async () => {
    const card = await shown({configured: false});
    expect(card.text()).toContain('not set up');
    expect(card.root.querySelector('md-filled-button')).toBeNull();
  });
});
