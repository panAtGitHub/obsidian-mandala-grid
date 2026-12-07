import { describe, expect, it } from 'vitest';
import {
    buildWeekPlanBaseCells,
    getDefaultWeekAnchorDate,
    resolveWeekPlanContext,
    resolveWeekPlanCurrentCell,
    resolveWeekPlanStart,
} from 'src/mandala-display/logic/week-plan-context';

const frontmatter = `---
mandala: true
mandala_plan:
  enabled: true
  year: 2026
  daily_only_3x3: false
  slots:
    "1": one
    "2": two
    "3": three
    "4": four
    "5": five
    "6": six
    "7": seven
    "8": eight
---
`;

describe('week-plan-context', () => {
    it('uses Monday for the horizontal calendar only', () => {
        expect(resolveWeekPlanStart('calendar', 'sunday')).toBe('monday');
        expect(resolveWeekPlanStart('grid', 'sunday')).toBe('sunday');
    });

    it('uses today when anchor date is missing', () => {
        expect(
            getDefaultWeekAnchorDate(new Date('2026-03-18T08:00:00.000Z')),
        ).toBe('2026-03-18');

        const context = resolveWeekPlanContext({
            frontmatter,
            anchorDate: null,
            weekStart: 'monday',
            today: new Date('2026-03-18T08:00:00.000Z'),
        });

        expect(context.anchorDate).toBe('2026-03-18');
        expect(context.rows[0]?.date).toBe('2026-03-16');
    });

    it('maps week rows and section positions consistently', () => {
        const context = resolveWeekPlanContext({
            frontmatter,
            anchorDate: '2026-03-18',
            weekStart: 'monday',
        });

        expect(context.sectionForCell(0, 0)).toBe('75');
        expect(context.sectionForCell(0, 4)).toBe('75.4');
        expect(context.posForSection('75.4')).toEqual({ row: 0, col: 4 });
    });

    it.each([null, '2026-10-15'])(
        'opens a future plan in its first week with anchor %s',
        (anchorDate) => {
            const context = resolveWeekPlanContext({
                frontmatter: frontmatter.replace('year: 2026', 'year: 2027'),
                anchorDate,
                weekStart: 'monday',
                today: new Date(2026, 11, 7),
            });

            expect(context.anchorDate).toBe('2027-01-01');
            expect(
                context.rows.flatMap((row) => row.coreSection ?? []),
            ).toEqual(['1', '2', '3']);
        },
    );

    it('uses the same month and day in a past plan, including leap day', () => {
        expect(getDefaultWeekAnchorDate(new Date(2026, 11, 7), 2025)).toBe(
            '2025-12-07',
        );
        expect(getDefaultWeekAnchorDate(new Date(2028, 1, 29), 2027)).toBe(
            '2027-02-28',
        );
    });

    it('keeps cross-year rows as placeholders', () => {
        const context = resolveWeekPlanContext({
            frontmatter,
            anchorDate: '2026-12-31',
            weekStart: 'monday',
        });

        expect(context.rows[5]?.inPlanYear).toBe(false);
        expect(context.sectionForCell(5, 0)).toBeNull();
    });

    it('resolves current cell from active cell or section', () => {
        const context = resolveWeekPlanContext({
            frontmatter,
            anchorDate: '2026-03-18',
            weekStart: 'monday',
        });

        expect(
            resolveWeekPlanCurrentCell({
                activeCell: { row: 2, col: 1 },
                activeSection: '75.4',
                rows: context.rows,
            }),
        ).toEqual({ row: 2, col: 1 });

        expect(
            resolveWeekPlanCurrentCell({
                activeCell: null,
                activeSection: '75.4',
                rows: context.rows,
            }),
        ).toEqual({ row: 0, col: 4 });
    });

    it('builds base cells with placeholder state and node ids', () => {
        const context = resolveWeekPlanContext({
            frontmatter,
            anchorDate: '2026-03-18',
            weekStart: 'monday',
        });
        const cells = buildWeekPlanBaseCells({
            rows: context.rows,
            sectionIdMap: {
                '75': 'node-75',
                '75.1': 'node-75-1',
            },
        });

        expect(cells).toHaveLength(63);
        expect(cells[0]).toMatchObject({
            row: 0,
            col: 0,
            section: '75',
            nodeId: 'node-75',
            isPlaceholder: false,
            isCenterColumn: true,
        });
        expect(cells[1]).toMatchObject({
            row: 0,
            col: 1,
            section: '75.1',
            nodeId: 'node-75-1',
            isCenterColumn: false,
        });
    });

    it('reuses cached context for identical inputs and invalidates on key changes', () => {
        const first = resolveWeekPlanContext({
            frontmatter,
            anchorDate: '2026-03-18',
            weekStart: 'monday',
        });
        const second = resolveWeekPlanContext({
            frontmatter,
            anchorDate: '2026-03-18',
            weekStart: 'monday',
        });
        const shifted = resolveWeekPlanContext({
            frontmatter,
            anchorDate: '2026-03-19',
            weekStart: 'monday',
        });

        expect(second).toBe(first);
        expect(shifted).not.toBe(first);
    });
});

it('uses the local calendar day instead of UTC for the week anchor', () => {
    const localMidnight = new Date(2026, 9, 8, 0, 15);
    expect(getDefaultWeekAnchorDate(localMidnight)).toBe('2026-10-08');
});
