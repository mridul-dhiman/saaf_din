import type { Member } from '../../types';

/**
 * Prefixes a member-specific action's title with the member's name, unless the title
 * already names them. Gemini often gives two members the same title (e.g. one mask
 * action per commuter); this keeps the cards, and their checkbox labels, distinct.
 */
export function titleWithMember(title: string, member: Member | null | undefined): string {
  if (!member) return title;
  if (title.toLocaleLowerCase().includes(member.name.toLocaleLowerCase())) return title;
  return `${member.name}: ${title}`;
}
