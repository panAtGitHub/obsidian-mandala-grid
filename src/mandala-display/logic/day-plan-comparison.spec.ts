import { describe, expect, it } from 'vitest';
import {
    createInitialDayPlanComparison,
    navigateDayPlanComparison,
    setDayPlanComparisonMode,
    type DayPlanComparisonState,
} from 'src/mandala-display/logic/day-plan-comparison';

const locked = (state: DayPlanComparisonState): DayPlanComparisonState => ({
    ...state,
    locked: true,
});

describe('day-plan comparison', () => {
    it('initializes an older year from the local month and day', () => {
        expect(
            createInitialDayPlanComparison(2025, new Date(2026, 11, 7)),
        ).toMatchObject({
            leftDate: '2025-12-06',
            rightDate: '2025-12-07',
            mode: 'free',
            locked: false,
            focusedSide: 'right',
        });
        expect(
            createInitialDayPlanComparison(2025, new Date(2024, 1, 29)),
        ).toMatchObject({
            leftDate: '2025-02-27',
            rightDate: '2025-02-28',
        });
    });

    it('keeps both dates in the year at January 1', () => {
        expect(
            createInitialDayPlanComparison(2026, new Date(2026, 0, 1)),
        ).toMatchObject({
            leftDate: '2026-01-01',
            rightDate: '2026-01-02',
            focusedSide: 'left',
        });
    });

    it('pairs the focused date by week and month', () => {
        const initial = createInitialDayPlanComparison(
            2026,
            new Date(2026, 11, 7),
        );
        expect(setDayPlanComparisonMode(initial, 2026, 'week')).toMatchObject({
            leftDate: '2026-11-30',
            rightDate: '2026-12-07',
        });
        expect(setDayPlanComparisonMode(initial, 2026, 'month')).toMatchObject({
            leftDate: '2026-11-07',
            rightDate: '2026-12-07',
        });
    });

    it('walks the long month after a short month and reverses', () => {
        let state = locked({
            leftDate: '2026-02-28',
            rightDate: '2026-03-28',
            mode: 'month',
            locked: false,
            focusedSide: 'right',
        });
        for (const rightDate of ['2026-03-29', '2026-03-30', '2026-03-31']) {
            state = navigateDayPlanComparison(state, 2026, 'next');
            expect(state.rightDate).toBe(rightDate);
        }
        state = navigateDayPlanComparison(state, 2026, 'next');
        expect(state).toMatchObject({
            leftDate: '2026-03-01',
            rightDate: '2026-04-01',
        });
        state = navigateDayPlanComparison(state, 2026, 'prev');
        expect(state).toMatchObject({
            leftDate: '2026-02-28',
            rightDate: '2026-03-31',
        });
    });

    it('does not move past the current plan year', () => {
        const state = locked({
            leftDate: '2026-11-30',
            rightDate: '2026-12-31',
            mode: 'month',
            locked: false,
            focusedSide: 'right',
        });
        expect(navigateDayPlanComparison(state, 2026, 'next')).toEqual(state);
    });
});
