import { describe, it, expect } from 'vitest';
import { titleWithMember } from '../actionTitle';
import type { Member } from '../../../types';

const aarav: Member = { id: 'a', name: 'Aarav', ageGroup: 'child', sensitivities: [] };

describe('titleWithMember', () => {
  it('leaves household actions unchanged', () => {
    expect(titleWithMember('Run air purifier', null)).toBe('Run air purifier');
    expect(titleWithMember('Run air purifier', undefined)).toBe('Run air purifier');
  });

  it("prefixes a member action with the member's name", () => {
    expect(titleWithMember('Wear N95 mask during commute', aarav)).toBe(
      'Aarav: Wear N95 mask during commute',
    );
  });

  it('does not repeat a name the title already contains, in any case', () => {
    expect(titleWithMember("Move Aarav's cricket indoors", aarav)).toBe(
      "Move Aarav's cricket indoors",
    );
    expect(titleWithMember('aarav: exercise indoors', aarav)).toBe('aarav: exercise indoors');
  });
});
