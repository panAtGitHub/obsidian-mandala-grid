import { describe, expect, test, vi } from 'vitest';
import { defaultViewState } from 'src/stores/view/default-view-state';
import { viewReducer } from 'src/stores/view/view-reducer';
import { MandalaGridDocument } from 'src/mandala-document/state/document-state-type';

vi.mock('obsidian', () => ({
    Platform: {
        isMobile: false,
    },
}));

describe('viewReducer', () => {
    test('keeps left-sidebar mode and selections in the pane state', () => {
        const state = defaultViewState('3x3');

        viewReducer(
            state,
            {
                type: 'view/left-sidebar/set-mode',
                payload: { mode: 'search' },
            },
            {} as MandalaGridDocument,
        );
        viewReducer(
            state,
            {
                type: 'view/left-sidebar/set-card-display',
                payload: { display: 'full' },
            },
            {} as MandalaGridDocument,
        );
        viewReducer(
            state,
            {
                type: 'view/left-sidebar/set-search-key',
                payload: { key: '⭕' },
            },
            {} as MandalaGridDocument,
        );
        viewReducer(
            state,
            {
                type: 'view/left-sidebar/set-pinned-sort-mode',
                payload: { mode: 'colored' },
            },
            {} as MandalaGridDocument,
        );

        expect(state.ui.leftSidebarMode).toBe('search');
        expect(state.ui.leftSidebarCardDisplay).toBe('full');
        expect(state.ui.leftSidebarSearchKey).toBe('⭕');
        expect(state.ui.leftSidebarPinnedSortMode).toBe('colored');
    });

    test('stores mandala mode in view-local state', () => {
        const state = defaultViewState('3x3');

        viewReducer(
            state,
            {
                type: 'view/mandala/mode/set',
                payload: { mode: 'nx9' },
            },
            {} as MandalaGridDocument,
        );

        expect(state.ui.mandala.mode).toBe('nx9');
    });

    test('stores detail sidebar visibility in view-local state', () => {
        const state = defaultViewState('3x3', false);

        viewReducer(
            state,
            {
                type: 'view/mandala/detail-sidebar/set',
                payload: { open: true },
            },
            {} as MandalaGridDocument,
        );

        expect(state.ui.mandala.showDetailSidebar).toBe(true);
    });

    test('skips redundant 9x9 and week cell updates', () => {
        const state = defaultViewState('3x3');
        state.ui.mandala.sceneState.nineByNine.activeCell = { row: 1, col: 2 };
        state.ui.mandala.sceneState.nx9.weekPlan.activeCell = {
            row: 3,
            col: 4,
        };
        const previousMandalaState = state.ui.mandala;

        viewReducer(
            state,
            {
                type: 'view/mandala/active-cell/set',
                payload: { cell: { row: 1, col: 2 } },
            },
            {} as MandalaGridDocument,
        );
        viewReducer(
            state,
            {
                type: 'view/mandala/week-active-cell/set',
                payload: { cell: { row: 3, col: 4 } },
            },
            {} as MandalaGridDocument,
        );

        expect(state.ui.mandala).toBe(previousMandalaState);
        expect(state.ui.mandala.focusTarget).toBeNull();
    });

    test('skips redundant nx9 active cell updates', () => {
        const state = defaultViewState('3x3');
        state.ui.mandala.sceneState.nx9.activeCell = {
            row: 5,
            col: 6,
            page: 2,
        };
        const previousMandalaState = state.ui.mandala;

        viewReducer(
            state,
            {
                type: 'view/mandala/nx9-active-cell/set',
                payload: { cell: { row: 5, col: 6, page: 2 } },
            },
            {} as MandalaGridDocument,
        );

        expect(state.ui.mandala).toBe(previousMandalaState);
        expect(state.ui.mandala.focusTarget).toBeNull();
    });

    test('stores week calendar layout and normalized rows', () => {
        const state = defaultViewState('nx9');

        viewReducer(
            state,
            {
                type: 'view/mandala/week-layout/set',
                payload: { layout: 'calendar' },
            },
            {} as MandalaGridDocument,
        );
        viewReducer(
            state,
            {
                type: 'view/mandala/week-calendar-slots/set',
                payload: { slots: [4, 2, 4, 9, -1] },
            },
            {} as MandalaGridDocument,
        );

        expect(state.ui.mandala.sceneState.nx9.weekPlan.layout).toBe(
            'calendar',
        );
        expect(state.ui.mandala.sceneState.nx9.weekPlan.calendarSlots).toEqual([
            2, 4,
        ]);
    });

    test('keeps the calendar cell focus when its card becomes active', () => {
        const state = defaultViewState('nx9');
        state.ui.mandala.sceneState.nx9.weekPlan.layout = 'calendar';
        state.ui.mandala.sceneState.nx9.weekPlan.activeCell = {
            row: 1,
            col: 4,
        };

        viewReducer(
            state,
            {
                type: 'view/set-active-node/mouse',
                payload: { id: 'node-1' },
            },
            {
                columns: [],
            } as unknown as MandalaGridDocument,
        );

        expect(state.ui.mandala.sceneState.nx9.weekPlan.activeCell).toEqual({
            row: 1,
            col: 4,
        });
    });
});
