/** A copy of the active intents, taken from the app. Copy them again when they change. */
import list from './intents.json';

/** The title of the tests for the intent whose ID starts so. */
export function intent(start: string): string {
  const found = list.intents.find((entry) => entry.id.startsWith(start));
  if (!found) throw new Error(`No active intent starts with ${start}`);
  return `[${start}] ${found.statement}`;
}

export const statements = list.intents.map((entry) => entry.statement);
export const ids = list.intents.map((entry) => entry.id.slice(0, 8));
