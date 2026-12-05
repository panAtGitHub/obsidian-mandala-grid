// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';
import {
    focusSidebarItem,
    moveSidebarFocus,
    requestLeftSidebarFocus,
    reconcileSidebarFocus,
    resolveSavedSearchReturnSection,
    resolveSavedSearchScrollTop,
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

        expect(focusSidebarItem(list, 'two')?.dataset.nodeId).toBe('two');
        expect(document.activeElement?.getAttribute('data-node-id')).toBe(
            'two',
        );
        expect(focusSidebarItem(list, 'missing')).toBeNull();

        list.remove();
    });

    it('dispatches the requested focus intent', () => {
        const content = document.createElement('div');
        const view = { contentEl: content };
        const listener = vi.fn<[Event], void>();
        content.addEventListener(
            'mandala:left-sidebar-focus',
            listener as EventListener,
        );

        requestLeftSidebarFocus(view as never, 'return');

        expect(listener).toHaveBeenCalledOnce();
        expect((listener.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({
            intent: 'return',
        });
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

    it('returns the most recently browsed saved-search section when it survives', () => {
        expect(
            resolveSavedSearchReturnSection(
                { latest: '76', previous: '75' },
                ['75', '76', '77'],
                ['75', '76', '77'],
            ),
        ).toBe('76');
        expect(
            resolveSavedSearchReturnSection(
                { latest: '76', previous: '77' },
                ['75', '76', '77'],
                ['75', '77'],
            ),
        ).toBe('77');
    });

    it('uses the nearest surviving row in the old display order', () => {
        expect(
            resolveSavedSearchReturnSection(
                { latest: '76', previous: 'missing' },
                ['61', '75', '76', '77', '78'],
                ['61', '75', '77', '78'],
            ),
        ).toBe('75');
        expect(
            resolveSavedSearchReturnSection(
                { latest: '76', previous: 'missing' },
                ['78', '77', '76', '75', '61'],
                ['78', '77', '75', '61'],
            ),
        ).toBe('77');
    });

    it('keeps a previous return target across repeated result refreshes', () => {
        const history = { latest: '76', previous: 'missing' };
        const sections = ['75', '76', '77'];
        const nextSections = ['75', '77'];
        const target = resolveSavedSearchReturnSection(
            history,
            sections,
            nextSections,
        );

        expect(
            resolveSavedSearchReturnSection(
                history,
                nextSections,
                nextSections,
                target,
            ),
        ).toBe('75');
        expect(
            resolveSavedSearchReturnSection(
                { latest: '76', previous: 'missing' },
                ['75', '77'],
                ['75', '77'],
                '77',
            ),
        ).toBe('77');
    });

    it('returns no target for an empty list or missing history', () => {
        expect(
            resolveSavedSearchReturnSection(
                { latest: '76', previous: '75' },
                ['75', '76'],
                [],
            ),
        ).toBeNull();
        expect(
            resolveSavedSearchReturnSection(null, [], ['75', '76']),
        ).toBeNull();
    });

    it('keeps the visible anchor when the saved-search list is rebuilt', () => {
        expect(
            resolveSavedSearchScrollTop({
                currentScrollTop: 240,
                scrollHeight: 1200,
                clientHeight: 400,
                targetTop: 520,
                targetHeight: 96,
                anchorOffsetTop: 140,
            }),
        ).toBe(380);
    });

    it('reveals a surviving target without moving beyond the list', () => {
        expect(
            resolveSavedSearchScrollTop({
                currentScrollTop: 240,
                scrollHeight: 900,
                clientHeight: 400,
                targetTop: 80,
                targetHeight: 120,
            }),
        ).toBe(80);
        expect(
            resolveSavedSearchScrollTop({
                currentScrollTop: 240,
                scrollHeight: 500,
                clientHeight: 400,
                targetTop: 480,
                targetHeight: 80,
            }),
        ).toBe(100);
    });
});
