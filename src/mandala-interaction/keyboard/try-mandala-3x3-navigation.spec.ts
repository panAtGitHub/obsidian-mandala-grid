import { describe, expect, it, vi } from 'vitest';
import { getMandalaLayoutById } from 'src/mandala-display/logic/mandala-grid';
import { tryMandala3x3Navigation } from 'src/mandala-interaction/keyboard/try-mandala-3x3-navigation';
import type { DayPlanComparisonState } from 'src/stores/view/view-state-type';

const layoutId = 'builtin:left-to-right';
const layout = getMandalaLayoutById(layoutId, []);
const leftEdgeSlot = layout.themeGrid[1][0]!;
const rightEdgeSlot = layout.themeGrid[1][2]!;

const createView = (activeSection: string) => {
    let activeNodeId = `node:${activeSection}`;
    const comparison: DayPlanComparisonState = {
        leftDate: '2026-12-06',
        rightDate: '2026-12-07',
        mode: 'free',
        locked: false,
        focusedSide: 'left',
    };
    const focusDayPlanComparisonSide = vi.fn();
    const dispatch = vi.fn(
        (action: { type: string; payload?: { id: string } }) => {
            if (
                action.type === 'view/set-active-node/mouse-silent' &&
                action.payload
            ) {
                activeNodeId = action.payload.id;
            }
        },
    );
    const section_id: Record<string, string> = {};
    const id_section: Record<string, string> = {};
    for (const theme of ['340', '341']) {
        for (const section of [
            theme,
            ...Array.from({ length: 8 }, (_, index) => `${theme}.${index + 1}`),
        ]) {
            const nodeId = `node:${section}`;
            section_id[section] = nodeId;
            id_section[nodeId] = section;
        }
    }

    return {
        view: {
            mandalaMode: '3x3',
            dayPlanComparison: comparison,
            documentStore: {
                getValue: () => ({ sections: { section_id, id_section } }),
            },
            viewStore: {
                getValue: () => ({
                    document: {
                        activeNode: activeNodeId,
                        selectedNodes: new Set<string>(),
                    },
                    ui: { mandala: { subgridTheme: '340' } },
                }),
                dispatch,
            },
            plugin: {
                settings: {
                    getValue: () => ({
                        view: { mandalaGridCustomLayouts: [] },
                    }),
                },
            },
            getCurrentMandalaLayoutId: () => layoutId,
            resolveDayPlanComparisonTheme: (date: string) =>
                date.endsWith('06') ? '340' : '341',
            focusDayPlanComparisonSide,
        } as never,
        dispatch,
        focusDayPlanComparisonSide,
        setFocusedSide: (side: 'left' | 'right') => {
            comparison.focusedSide = side;
        },
        getActiveNodeId: () => activeNodeId,
    };
};

describe('tryMandala3x3Navigation in day-plan comparison', () => {
    it('moves right from the left grid into the right grid', () => {
        const activeSection = `340.${rightEdgeSlot}`;
        const host = createView(activeSection);

        expect(tryMandala3x3Navigation(host.view, 'right')).toBe(true);

        expect(host.focusDayPlanComparisonSide).toHaveBeenCalledWith('right');
        expect(host.getActiveNodeId()).toBe(`node:341.${leftEdgeSlot}`);
    });

    it('moves left from the right grid into the left grid', () => {
        const activeSection = `341.${leftEdgeSlot}`;
        const host = createView(activeSection);
        host.setFocusedSide('right');

        expect(tryMandala3x3Navigation(host.view, 'left')).toBe(true);

        expect(host.focusDayPlanComparisonSide).toHaveBeenCalledWith('left');
        expect(host.getActiveNodeId()).toBe(`node:340.${rightEdgeSlot}`);
    });

    it('updates the date focus when the active node is already in the other grid', () => {
        const activeSection = `341.${leftEdgeSlot}`;
        const host = createView(activeSection);

        expect(tryMandala3x3Navigation(host.view, 'right')).toBe(true);

        expect(host.focusDayPlanComparisonSide).toHaveBeenCalledWith('right');
        expect(host.getActiveNodeId()).toBe('node:341');
    });
});
