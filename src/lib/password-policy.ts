/** Matches the account service's minimum without imposing character classes. */
export const MIN_PASSWORD_LENGTH = 6;

export function acceptsNewPassword(password: string): boolean {
  return password.length >= MIN_PASSWORD_LENGTH;
}
