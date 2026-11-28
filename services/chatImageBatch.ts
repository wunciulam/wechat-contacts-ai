export const MAX_CHAT_IMAGES = 20;

export function appendChatImages<T>(
  current: T[],
  incoming: T[],
  limit = MAX_CHAT_IMAGES,
) {
  const available = Math.max(0, limit - current.length),
    accepted = incoming.slice(0, available);
  return {
    files: [...current, ...accepted],
    accepted: accepted.length,
    rejected: incoming.length - accepted.length,
  };
}
