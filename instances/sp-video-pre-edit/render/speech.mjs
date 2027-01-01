/**
 * What turns a speech model's answer into a transcript, the same on the Mac and in the cloud.
 * Nothing here needs more than plain JavaScript, so a Worker can use it too.
 */

/** Showing the model some hesitations makes it far more likely to write them down. */
export const PROMPT = "Um, uh, so, like, you know, I- I mean, er, ah, hmm, we- we're, uh, yeah.";

const round = (seconds) => Math.round(seconds * 100) / 100;

/** Speaker names and when they spoke, from a Zoom or other WebVTT transcript. */
export function cuesFrom(text) {
  const time = '(\\d\\d):(\\d\\d):(\\d\\d)[.,](\\d+)';
  const cue = new RegExp(`${time} --> ${time}.*\\n([\\s\\S]*)`);
  return text.replace(/\r/g, '').split('\n\n').flatMap((block) => {
    const match = block.match(cue);
    if (!match) return [];
    const at = (i) => Number(match[i]) * 3600 + Number(match[i + 1]) * 60 + Number(match[i + 2]) + Number(`0.${match[i + 3]}`);
    const named = match[9].match(/^([^:\n]{1,60}):\s/);
    return named ? [{from: at(1), to: at(5), name: named[1].split(' ')[0]}] : [];
  });
}

/** The silences that ffmpeg's silencedetect filter reported. */
export function silencesFrom(report, sourceSeconds) {
  const marks = [...report.matchAll(/silence_(?:start|end): (-?[0-9.]+)/g)].map((match) => Math.max(0, Number(match[1])));
  return marks.flatMap((from, i) => (i % 2 ? [] : [[from, marks[i + 1] ?? sourceSeconds]]));
}

/** A "thank you" with no other speech within this many seconds was made up by the model in a quiet stretch. */
const ALONE = 3;

/** A speech model hearing near silence tends to write "Thank you." that nobody said. */
export function unsaid(spoken) {
  const plain = (word) => word.text.toLowerCase().replace(/[^a-z]/g, '');
  // Every "thank you", as the positions of its two words.
  const starts = spoken.flatMap((word, i) =>
    plain(word) === 'thank' && spoken[i + 1] && plain(spoken[i + 1]) === 'you' ? [i] : []);
  const thanks = new Set(starts.flatMap((i) => [i, i + 1]));
  const other = spoken.filter((_, i) => !thanks.has(i));
  const near = (i) => other.some(({at}) => Math.abs(at - spoken[i].at) < ALONE);
  // The two words stay or go together.
  const madeUp = new Set(starts.filter((i) => !near(i) && !near(i + 1)).flatMap((i) => [i, i + 1]));
  return spoken.filter((_, i) => !madeUp.has(i));
}

export function assemble({sourceSeconds, cues, spoken, silences}) {
  const speakers = [...new Set(cues.map((cue) => cue.name))].sort();
  const distance = (cue, at) => Math.max(cue.from - at, at - cue.to, 0);
  const who = (at) => cues.length
    ? speakers.indexOf(cues.reduce((best, cue) => (distance(cue, at) < distance(best, at) ? cue : best)).name)
    : 0;
  return {
    sourceSeconds,
    speakers: speakers.length ? speakers : ['Speaker'],
    words: unsaid(spoken.filter((word) => word.text.trim())).map(({at, text}) => [round(at), text.trim(), who(at)]),
    pauses: silences.map(([from, to]) => [round(from), round(to)]),
  };
}

/** A speech model can get stuck, saying one word or phrase over and over. */
export function ranAway(words, seconds) {
  if (words.length > Math.max(20, seconds * 4.5)) return true;
  if (words.length <= 40) return false;
  const counts = new Map();
  for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
  return Math.max(...counts.values()) > words.length * 0.3;
}
