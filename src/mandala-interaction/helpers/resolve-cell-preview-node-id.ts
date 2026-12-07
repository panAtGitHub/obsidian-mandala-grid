import type { MandalaSceneVariant } from 'src/mandala-display/logic/mandala-profile';
import { getSectionCore } from 'src/mandala-display/logic/mandala-topology';
import { resolveNx9Context } from 'src/mandala-scenes/view-nx9/context';
import { sectionAtCell9x9 } from 'src/mandala-display/logic/mandala-grid';
import { resolveWeekPlanContext } from 'src/mandala-display/logic/week-plan-context';
import {
    daysInYear,
    parseDayPlanFrontmatter,
} from 'src/mandala-display/logic/day-plan';
import type { Content } from 'src/mandala-document/state/document-state-type';
import type { WeekPlanLayout } from 'src/stores/view/view-state-type';

type CustomLayout = {
    id: string;
    name: string;
    pattern: string;
};

export type ResolveCellPreviewNodeIdArgs = {
    mode: '3x3' | '9x9' | 'nx9';
    variant: MandalaSceneVariant;
    activeNodeId: string;
    activeNodeSection: string | null;
    activeCell9x9: { row: number; col: number } | null;
    activeCellNx9: { row: number; col: number; page?: number } | null;
    activeCellWeek7x9: { row: number; col: number } | null;
    sectionIdMap: Record<string, string | undefined>;
    documentContent: Content;
    nx9RowsPerPage: number;
    selectedLayoutId: string;
    customLayouts: CustomLayout[];
    frontmatter: string;
    weekAnchorDate: string | null;
    weekStart: 'monday' | 'sunday';
    weekPlanLayout?: WeekPlanLayout;
    weekCalendarSlots?: readonly number[];
};

export const resolveCellPreviewNodeId = (
    args: ResolveCellPreviewNodeIdArgs,
) => {
    const {
        mode,
        variant,
        activeNodeId,
        activeNodeSection,
        activeCell9x9,
        activeCellNx9,
        activeCellWeek7x9,
        sectionIdMap,
        documentContent,
        nx9RowsPerPage,
        selectedLayoutId,
        customLayouts,
        frontmatter,
        weekAnchorDate,
        weekStart,
        weekPlanLayout = 'grid',
        weekCalendarSlots,
    } = args;

    if (mode === '3x3') {
        return activeNodeId || null;
    }

    if (mode === '9x9' && activeCell9x9) {
        const baseTheme = getSectionCore(activeNodeSection) ?? '1';
        const section = sectionAtCell9x9(
            activeCell9x9.row,
            activeCell9x9.col,
            selectedLayoutId,
            baseTheme,
            customLayouts,
        );
        const nodeId = section ? sectionIdMap[section] : null;
        return nodeId || activeNodeId || null;
    }

    if (mode === 'nx9' && variant !== 'week-7x9' && activeCellNx9) {
        const context = resolveNx9Context({
            sectionIdMap,
            documentContent,
            rowsPerPage: nx9RowsPerPage,
            activeSection: activeNodeSection,
            activeCell: activeCellNx9,
            dayPlanDays: (() => {
                const dayPlan = parseDayPlanFrontmatter(frontmatter);
                return dayPlan?.year ? daysInYear(dayPlan.year) : undefined;
            })(),
        });
        const section = context.sectionForCell(
            activeCellNx9.row,
            activeCellNx9.col,
            activeCellNx9.page,
        );
        const nodeId = section ? sectionIdMap[section] : null;
        return nodeId || activeNodeId || null;
    }

    if (mode === 'nx9' && variant === 'week-7x9' && activeCellNx9) {
        if (
            weekPlanLayout === 'calendar' &&
            weekCalendarSlots &&
            !weekCalendarSlots.includes(activeCellNx9.col)
        ) {
            return null;
        }
        const weekContext = resolveWeekPlanContext({
            frontmatter,
            anchorDate: weekAnchorDate,
            weekStart,
        });
        const section = weekContext.sectionForCell(
            activeCellNx9.row,
            activeCellNx9.col,
        );
        const nodeId = section ? sectionIdMap[section] : null;
        return weekPlanLayout === 'calendar'
            ? nodeId || null
            : nodeId || activeNodeId || null;
    }

    if (mode === 'nx9' && variant === 'week-7x9' && activeCellWeek7x9) {
        if (
            weekPlanLayout === 'calendar' &&
            weekCalendarSlots &&
            !weekCalendarSlots.includes(activeCellWeek7x9.col)
        ) {
            return null;
        }
        const weekContext = resolveWeekPlanContext({
            frontmatter,
            anchorDate: weekAnchorDate,
            weekStart,
        });
        const section = weekContext.sectionForCell(
            activeCellWeek7x9.row,
            activeCellWeek7x9.col,
        );
        const nodeId = section ? sectionIdMap[section] : null;
        return weekPlanLayout === 'calendar'
            ? nodeId || null
            : nodeId || activeNodeId || null;
    }

    if (
        mode === 'nx9' &&
        variant === 'week-7x9' &&
        weekPlanLayout === 'calendar'
    ) {
        return null;
    }
    return activeNodeId || null;
};
