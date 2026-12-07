import { getSectionContent } from 'src/mandala-display/logic/day-plan-sections';
import { describe, expect, it } from 'vitest';

const base = `<!--section: 1-->\nold-center\n<!--section: 2-->\nother`;

describe('day-plan sections helpers', () => {
    it('reads section content', () => {
        expect(getSectionContent(base, '1')).toBe('old-center');
        expect(getSectionContent(base, '9')).toBeNull();
    });
});
