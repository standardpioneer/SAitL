import {afterEach, describe, expect, it, vi} from 'vitest';
import {askNightly, wanted, zoomCheck} from '../src/zoom';
import {file, meeting, standIn} from './zoom-stand-in';

const start = '2026-12-30T15:00:00Z';
const call = () => meeting('abc==', [
  file('gallery', 'MP4', start, 'gallery view', 'gallery_view'),
  file('screen', 'MP4', start, 'screen and speaker', 'shared_screen_with_speaker_view'),
  file('sound', 'M4A', start, 'sound only'),
  file('words', 'TRANSCRIPT', start, 'WEBVTT words', 'audio_transcript'),
]);

afterEach(() => vi.unstubAllGlobals());

describe('the Zoom import', () => {
  it('stores the screen view and transcript as a video ready to be transcribed, once', async () => {
    const app = standIn();
    app.zoom.meetings = [call()];
    await app.check();
    await app.check();
    const [video, ...others] = app.videos();
    expect(others).toEqual([]);
    expect(video).toMatchObject({topic: 'Deploying a page', status: 'ready', transcript_saved: 1, created_by: 'zoom'});
    expect(app.text(`requests/${video.id}/source`)).toBe('screen and speaker');
    expect(app.text(`requests/${video.id}/transcript`)).toBe('WEBVTT words');
    expect(app.zoom.deleted).toEqual([]);
    expect((await zoomCheck(app.bucket)).state).toBeNull();
  });

  it('removes a stored meeting from Zoom, to the trash, only when that is switched on', async () => {
    const app = standIn();
    app.zoom.meetings = [{...call(), uuid: '/ab//c=='}];
    await app.check();
    app.env.ZOOM_DELETE = 'on';
    await app.check();
    expect(app.zoom.deleted).toEqual([`/v2/meetings/${encodeURIComponent(encodeURIComponent('/ab//c=='))}/recordings?action=trash`]);
  });

  it('keeps each part of a recording that was stopped and started again', async () => {
    const app = standIn();
    app.zoom.meetings = [meeting('m', [file('one', 'MP4', start, 'first'), file('two', 'MP4', '2026-12-30T16:00:00Z', 'second')])];
    await app.check();
    expect(app.videos().map((video) => video.topic)).toEqual(['Deploying a page (part 1)', 'Deploying a page (part 2)']);
  });

  it('removes nothing from Zoom when a video did not arrive whole', async () => {
    const app = standIn();
    app.env.ZOOM_DELETE = 'on';
    app.zoom.meetings = [call()];
    app.zoom.short = 'screen';
    await expect(app.check()).rejects.toThrow(/arrived/);
    expect(app.videos()).toEqual([]);
    expect(app.zoom.deleted).toEqual([]);
  });

  it('leaves a meeting Zoom is still working on', () => {
    const busy = call();
    busy.recording_files[3].status = 'processing';
    expect(wanted(busy as never)).toBeNull();
  });

  it('asks once a night, in the small hours, when switched on', async () => {
    const app = standIn();
    const at = (time: string) => askNightly(app.env, app.bucket, new Date(time));
    await at('2026-12-31T10:00:00Z');
    expect((await zoomCheck(app.bucket)).state).toBeNull();
    app.env.ZOOM_NIGHTLY = 'on';
    await at('2026-12-31T08:00:00Z');
    expect((await zoomCheck(app.bucket)).state).toBeNull();
    await at('2026-12-31T09:00:00Z');
    expect((await zoomCheck(app.bucket)).state).toBe('waiting');
    await app.check();
    await at('2026-12-31T23:00:00Z');
    expect((await zoomCheck(app.bucket)).state).toBeNull();
  });
});
