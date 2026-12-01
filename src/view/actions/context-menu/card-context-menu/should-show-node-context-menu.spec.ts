import { describe, expect, it } from 'vitest';
import { shouldShowNodeContextMenu } from 'src/view/actions/context-menu/card-context-menu/should-show-node-context-menu';

const createTarget = (matches: string[]) =>
    ({
        hasClass: (name: string) => matches.includes(`.${name}`),
        closest: (selector: string) =>
            matches.includes(selector) ? { selector } : null,
    }) as unknown as HTMLElement;

describe('shouldShowNodeContextMenu', () => {
    it('returns true for pinned list items in the left sidebar', () => {
        const target = createTarget([
            '.pinned-list .pinned-list-item',
            '.pinned-list-item',
        ]);

        expect(
            shouldShowNodeContextMenu({ target } as unknown as MouseEvent),
        ).toBe(true);
    });

    it('does not treat saved-search cards as pinned list items', () => {
        const target = createTarget(['.saved-search-list .pinned-list-item']);

        expect(
            shouldShowNodeContextMenu({ target } as unknown as MouseEvent),
        ).toBe(false);
    });

    it('returns true for mandala cards and simple cells', () => {
        const cardTarget = createTarget(['.mandala-card']);
        const cellTarget = createTarget(['.simple-cell[data-node-id]']);

        expect(
            shouldShowNodeContextMenu({
                target: cardTarget,
            } as unknown as MouseEvent),
        ).toBe(true);
        expect(
            shouldShowNodeContextMenu({
                target: cellTarget,
            } as unknown as MouseEvent),
        ).toBe(true);
    });
});
