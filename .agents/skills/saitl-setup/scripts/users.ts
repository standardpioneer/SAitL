/** Domains kept for examples and tests, where nobody can receive a sign-in code. */
const reservedDomain = /@(.+\.)?(example\.(com|net|org)|example|test|invalid|localhost)$/i;

/** A published instance admits only approved users, so one with placeholders only admits nobody. */
export function approvedUsersWarning(approvedUsers: string[]): string | undefined {
  if (approvedUsers.some((email) => !reservedDomain.test(email))) return undefined;
  return `WARNING: no real person can sign in. The only approved users are placeholders ` +
    `(${approvedUsers.join(', ')}).\nPut real email addresses in app/companion.users.json before publishing.`;
}
