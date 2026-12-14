import type { Shoe } from '@/types';

// Ranking needs only lightweight candidates; full cards are loaded once for
// the visible batch. Never share authenticated results across requests/users.
export async function hydrateBrowseSections<T extends { shoes: Shoe[] }>(
  sections: T[],
  load: (ids: string[]) => Promise<Shoe[]>,
): Promise<T[]> {
  const ids = Array.from(new Set(sections.flatMap(section => section.shoes.map(shoe => shoe.id))));
  if (!ids.length) return sections;
  const details = new Map((await load(ids)).map(shoe => [shoe.id, shoe]));
  return sections.map(section => ({
    ...section,
    // Preserve the ranking, and omit listings that became unavailable between
    // the candidate query and the live details query.
    shoes: section.shoes.flatMap(shoe => {
      const detail = details.get(shoe.id);
      return detail ? [detail] : [];
    }),
  }));
}
