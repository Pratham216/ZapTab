/**
 * Pulls a room code out of a join link. Handles the app scheme
 * (zaptab://join/ABC123) and web invite links (https://<site>/join/ABC123).
 */
export function parseJoinCode(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = url.match(/(?:^zaptab:\/\/|\/)join\/([a-zA-Z0-9]{4,10})(?:[/?#]|$)/i);
  return match ? match[1].toUpperCase() : null;
}
