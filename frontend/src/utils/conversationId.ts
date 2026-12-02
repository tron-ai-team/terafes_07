export function createConversationId(prefix: string): string {
  if (typeof crypto.randomUUID === 'function') {
    return prefix + '-' + crypto.randomUUID();
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const suffix = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return prefix + '-' + suffix;
}
