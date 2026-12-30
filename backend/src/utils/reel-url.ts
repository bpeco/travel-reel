/**
 * Drop what changes each time the same reel is shared (?igsh=..., ?dmpr=...), so a reel
 * that was already processed is found again instead of being downloaded and paid for twice.
 */
export function canonicalizeReelUrl(rawUrl: string): string {
  const { hostname, pathname } = new URL(rawUrl);

  const instagram = pathname.match(/^\/(reel|p)\/([^/]+)/i);
  if (instagram && hostname.endsWith('instagram.com')) {
    return `https://www.instagram.com/${instagram[1].toLowerCase()}/${instagram[2]}/`;
  }

  return `https://${hostname}${pathname}`;
}
