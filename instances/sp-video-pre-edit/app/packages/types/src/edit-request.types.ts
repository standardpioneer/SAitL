export interface EditRequest {
  id: string;
  topic: string;
  instructions: string | null;
  videoName: string;
  videoSize: number;
  transcriptName: string | null;
  transcriptSaved: boolean;
  status: 'uploading' | 'ready';
  partSize: number;
  /** The parts of the video that have arrived, so that an upload can carry on. */
  sentParts: number[];
  createdAt: string;
  /** When the Zoom meeting it came from began; null for an upload. */
  zoomStart?: string | null;
}

export interface ZoomStatus {
  state: 'waiting' | 'working' | 'failed' | null;
  message: string;
  checkedAt: string | null;
  imported: number;
  cleared: number;
  configured: boolean;
  nightly: boolean;
  deleting: boolean;
}

export interface EditRequestInput {
  topic: string;
  instructions: string;
  video: File;
  transcript: File | null;
}

export interface Cut {
  /** Seconds into the source video. */
  from: number;
  to: number;
  why: string;
  what: string;
  /** The picture stays, so no time is saved. */
  soundOnly?: boolean;
}

/** What is to be taken out of one video, and why. */
export interface CutList {
  sourceSeconds: number;
  cuts: Cut[];
  /** Choices a person might well make differently. */
  judgmentCalls: string[];
  words: {speaker: string; um: number; youKnow: number; repeats: number}[];
  /** The stretches this list replaced, when it was made again to suit a description. */
  previous?: Cut[];
  /** What a description said about words wherever they are said. */
  kinds?: WordKind[];
}

export interface WordKind {
  phrase: string;
  remove: boolean;
}

/** Every word of a video with when it starts, and the silences. Times are in seconds. */
export interface TimedTranscript {
  sourceSeconds: number;
  speakers: string[];
  /** Start, the word, and which speaker. */
  words: [number, string, number][];
  /** Silences: from and to. */
  pauses: [number, number][];
}

/** What a person has decided about the marks. It is kept apart from the marks, so it always wins. */
export interface EditChoices {
  /** A reason for removal turned on or off, where that differs from how it starts. */
  switched: Record<string, boolean>;
  /** Single words or pauses, by position. */
  items: Record<string, 'keep' | 'cut'>;
  /** Throwaway words or phrases the person added. */
  custom: string[];
  note: string;
  /** What has been taken up from descriptions, by phrase. */
  heard?: Record<string, boolean>;
  /** How words were set before the last description, to show what it changed. */
  before?: {switched: Record<string, boolean>; custom: string[]};
}

export interface VideoVersion {
  n: number;
  seconds: number;
  bytes: number;
  createdAt: string;
}

/** How a job for the helper on the Mac is going. */
export interface JobStatus {
  /** Null when nothing is asked for or under way. */
  state: 'waiting' | 'working' | 'failed' | null;
  message: string;
  helperRunning: boolean;
  /** For transcribing only: whether the words are there. */
  done?: boolean;
}

export interface EditRequestState {
  items: EditRequest[];
  /** Null when nothing is being sent. */
  sending: {id: string | null; sentBytes: number; totalBytes: number} | null;
  error: string | null;
}
