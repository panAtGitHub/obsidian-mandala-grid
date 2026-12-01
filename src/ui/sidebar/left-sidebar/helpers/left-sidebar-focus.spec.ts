// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import {
    focusSidebarItem,
    moveSidebarFocus,
    reconcileSidebarFocus,
} from 'src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus';

const createList = () => {
    const list = document.createElement('div');
    for (const nodeId of ['one', 'two', 'three']) {
        const item = document.createElement('div');
        item.className = 'pinned-list-item';
        item.dataset.nodeId = nodeId;
        item.tabIndex = -1;
        list.appendChild(item);
    }
    document.body.appendChild(list);
    return list;
};

describe('left sidebar focus helpers', () => {
    it('moves within the rendered list and stops at its ends', () => {
        const list = createList();

        expect(moveSidebarFocus(list, 'two', -1)).toBe('one');
        expect(moveSidebarFocus(list, 'two', 1)).toBe('three');
        expect(moveSidebarFocus(list, 'one', -1)).toBe('one');
        expect(moveSidebarFocus(list, 'three', 1)).toBe('three');

        list.remove();
    });

    it('focuses the requested item without changing list data', () => {
        const list = createList();

        expect(focusSidebarItem(list, 'two')).toBe(true);
        expect(document.activeElement?.getAttribute('data-node-id')).toBe(
            'two',
        );
        expect(focusSidebarItem(list, 'missing')).toBe(false);

        list.remove();
    });

    it('keeps the current row or chooses its nearest surviving row', () => {
        expect(
            reconcileSidebarFocus(
                'two',
                ['one', 'two', 'three'],
                ['one', 'two', 'three'],
            ),
        ).toBe('two');
        expect(
            reconcileSidebarFocus(
                'two',
                ['one', 'two', 'three'],
                ['one', 'three'],
            ),
        ).toBe('three');
        expect(reconcileSidebarFocus('two', ['one', 'two'], [])).toBeNull();
    });
});
