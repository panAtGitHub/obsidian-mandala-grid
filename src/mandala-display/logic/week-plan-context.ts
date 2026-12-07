import {
    isIsoDate,
    mapWeekPlanRows,
    parseDayPlanFrontmatter,
    posOfSectionWeek7x9,
    sectionAtCellWeek7x9,
    type WeekPlanRow,
} from 'src/mandala-display/logic/day-plan';
import type { WeekStart } from 'src/mandala-settings/state/settings-type';
import type { WeekPlanLayout } from 'src/stores/view/view-state-type';

export type WeekPlanCellPosition = { row: number; col: number };
export type WeekPlanBaseCell = {
    row: number;
    col: number;
    section: string | null;
    nodeId: string | null;
    isPlaceholder: boolean;
    isCenterColumn: boolean;
    emptyLabel: string | null;
};

export type WeekPlanContext = {
    dayPlan: ReturnType<typeof parseDayPlanFrontmatter>;
    anchorDate: string;
    rows: WeekPlanRow[];
    sectionForCell: (row: number, col: number) => string | null;
    posForSection: (
        section: string | null | undefined,
    ) => WeekPlanCellPosition | null;
};

export const resolveWeekPlanStart = (
    layout: WeekPlanLayout,
    configuredWeekStart: WeekStart,
): WeekStart => (layout === 'calendar' ? 'monday' : configuredWeekStart);

type WeekPlanContextCacheEntry = {
    frontmatter: string;
    anchorDate: string | null | undefined;
    weekStart: WeekStart;
    todayKey: string | null;
    value: WeekPlanContext;
};

let cachedWeekPlanContext: WeekPlanContextCacheEntry | null = null;

export const getDefaultWeekAnchorDate = (
    today: Date = new Date(),
    planYear = today.getFullYear(),
) => {
    if (planYear > today.getFullYear()) return `${planYear}-01-01`;
    const month = today.getMonth() + 1;
    const day = Math.min(
        today.getDate(),
        new Date(Date.UTC(planYear, month, 0)).getUTCDate(),
    );
    return `${planYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

export const resolveWeekPlanContext = ({
    frontmatter,
    anchorDate,
    weekStart,
    today,
}: {
    frontmatter: string;
    anchorDate: string | null | undefined;
    weekStart: WeekStart;
    today?: Date;
}): WeekPlanContext => {
    const validAnchor = anchorDate && isIsoDate(anchorDate) ? anchorDate : null;
    const todayKey = validAnchor ? null : getDefaultWeekAnchorDate(today);
    if (
        cachedWeekPlanContext &&
        cachedWeekPlanContext.frontmatter === frontmatter &&
        cachedWeekPlanContext.anchorDate === anchorDate &&
        cachedWeekPlanContext.weekStart === weekStart &&
        cachedWeekPlanContext.todayKey === todayKey
    ) {
        return cachedWeekPlanContext.value;
    }

    const dayPlan = parseDayPlanFrontmatter(frontmatter);
    let resolvedAnchorDate =
        validAnchor ?? getDefaultWeekAnchorDate(today, dayPlan?.year);
    if (dayPlan && resolvedAnchorDate < `${dayPlan.year}-01-01`) {
        resolvedAnchorDate = `${dayPlan.year}-01-01`;
    } else if (dayPlan && resolvedAnchorDate > `${dayPlan.year}-12-31`) {
        resolvedAnchorDate = `${dayPlan.year}-12-31`;
    }
    const rows = dayPlan
        ? mapWeekPlanRows(dayPlan.year, resolvedAnchorDate, weekStart)
        : [];

    const value: WeekPlanContext = {
        dayPlan,
        anchorDate: resolvedAnchorDate,
        rows,
        sectionForCell: (row: number, col: number) =>
            sectionAtCellWeek7x9(row, col, rows),
        posForSection: (section: string | null | undefined) =>
            section ? posOfSectionWeek7x9(section, rows) : null,
    };
    cachedWeekPlanContext = {
        frontmatter,
        anchorDate,
        weekStart,
        todayKey,
        value,
    };
    return value;
};

export const resolveWeekPlanCurrentCell = ({
    activeCell,
    activeSection,
    rows,
}: {
    activeCell: WeekPlanCellPosition | null | undefined;
    activeSection: string | null | undefined;
    rows: WeekPlanRow[];
}): WeekPlanCellPosition => {
    if (activeCell) return activeCell;
    if (activeSection) {
        const pos = posOfSectionWeek7x9(activeSection, rows);
        if (pos) return pos;
    }
    return { row: 0, col: 0 };
};

export const buildWeekPlanBaseCells = ({
    rows,
    sectionIdMap,
}: {
    rows: WeekPlanRow[];
    sectionIdMap: Record<string, string | undefined>;
}): WeekPlanBaseCell[] => {
    const cells: WeekPlanBaseCell[] = [];
    for (let row = 0; row < 7; row += 1) {
        const rowModel = rows[row] ?? {
            date: '',
            coreSection: null,
            inPlanYear: false,
        };
        for (let col = 0; col < 9; col += 1) {
            const section = sectionAtCellWeek7x9(row, col, rows);
            const nodeId = section ? sectionIdMap[section] ?? null : null;
            cells.push({
                row,
                col,
                section,
                nodeId,
                isPlaceholder: !rowModel.inPlanYear,
                isCenterColumn: col === 0,
                emptyLabel: !rowModel.inPlanYear ? '超出本年' : null,
            });
        }
    }
    return cells;
};
