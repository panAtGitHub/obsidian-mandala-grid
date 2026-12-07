import { addDaysIsoDate, isIsoDate } from 'src/mandala-display/logic/day-plan';

export type DayPlanComparisonMode = 'free' | 'week' | 'month';
export type DayPlanComparisonSide = 'left' | 'right';
export type DayPlanComparisonDirection = 'prev' | 'next';

export type DayPlanComparisonState = {
    leftDate: string;
    rightDate: string;
    mode: DayPlanComparisonMode;
    locked: boolean;
    focusedSide: DayPlanComparisonSide;
};

const isoDateForYearMonthDay = (year: number, month: number, day: number) =>
    `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

const daysInMonth = (year: number, month: number) =>
    new Date(Date.UTC(year, month, 0)).getUTCDate();

const clampDay = (year: number, month: number, day: number) =>
    Math.min(day, daysInMonth(year, month));

const dateForYearMonthDay = (year: number, month: number, day: number) =>
    isoDateForYearMonthDay(year, month, clampDay(year, month, day));

const dateParts = (value: string) => {
    const [year, month, day] = value.split('-').map(Number);
    return { year, month, day };
};

const isDateInYear = (value: string, year: number) =>
    isIsoDate(value) && Number(value.slice(0, 4)) === year;

const firstDateOfYear = (year: number) => `${year}-01-01`;

const shiftWithinYear = (
    value: string,
    direction: DayPlanComparisonDirection,
) => {
    const next = addDaysIsoDate(value, direction === 'next' ? 1 : -1);
    return next.slice(0, 4) === value.slice(0, 4) ? next : null;
};

const resolvePlanDate = (year: number, today: Date) =>
    dateForYearMonthDay(year, today.getMonth() + 1, today.getDate());

export const createInitialDayPlanComparison = (
    year: number,
    today: Date = new Date(),
): DayPlanComparisonState => {
    const rightDate = resolvePlanDate(year, today);
    const leftDate =
        rightDate === firstDateOfYear(year)
            ? dateForYearMonthDay(year, 1, 1)
            : addDaysIsoDate(rightDate, -1);
    const actualRightDate =
        rightDate === firstDateOfYear(year)
            ? dateForYearMonthDay(year, 1, 2)
            : rightDate;
    return {
        leftDate,
        rightDate: actualRightDate,
        mode: 'free',
        locked: false,
        focusedSide: rightDate === firstDateOfYear(year) ? 'left' : 'right',
    };
};

const pairForWeek = (
    baseDate: string,
    year: number,
    focusedSide: DayPlanComparisonSide,
) => {
    const previous = addDaysIsoDate(baseDate, -7);
    if (isDateInYear(previous, year)) {
        return {
            leftDate: previous,
            rightDate: baseDate,
            focusedSide: 'right' as const,
        };
    }
    const next = addDaysIsoDate(baseDate, 7);
    if (isDateInYear(next, year)) {
        return {
            leftDate: baseDate,
            rightDate: next,
            focusedSide: 'left' as const,
        };
    }
    return focusedSide === 'left'
        ? { leftDate: baseDate, rightDate: baseDate, focusedSide }
        : { leftDate: baseDate, rightDate: baseDate, focusedSide };
};

const shiftMonth = (value: string, delta: number) => {
    const { year, month } = dateParts(value);
    const index = year * 12 + month - 1 + delta;
    const nextYear = Math.floor(index / 12);
    const nextMonth = (index % 12) + 1;
    return { year: nextYear, month: nextMonth };
};

const pairForMonth = (
    baseDate: string,
    year: number,
    focusedSide: DayPlanComparisonSide,
) => {
    const { month, day } = dateParts(baseDate);
    const previous = shiftMonth(baseDate, -1);
    if (month > 1) {
        return {
            leftDate: dateForYearMonthDay(year, previous.month, day),
            rightDate: baseDate,
            focusedSide: 'right' as const,
        };
    }
    const next = shiftMonth(baseDate, 1);
    if (next.year === year) {
        return {
            leftDate: baseDate,
            rightDate: dateForYearMonthDay(year, next.month, day),
            focusedSide: 'left' as const,
        };
    }
    return { leftDate: baseDate, rightDate: baseDate, focusedSide };
};

const isWeekPair = (state: DayPlanComparisonState) =>
    addDaysIsoDate(state.leftDate, 7) === state.rightDate;

const monthPairInfo = (state: DayPlanComparisonState, year: number) => {
    const left = dateParts(state.leftDate);
    const right = dateParts(state.rightDate);
    if (right.year !== left.year || right.month !== left.month + 1) {
        return null;
    }
    if (left.year !== year || right.year !== year) return null;
    const sequence = Math.max(left.day, right.day);
    if (
        dateForYearMonthDay(left.year, left.month, sequence) !==
            state.leftDate ||
        dateForYearMonthDay(right.year, right.month, sequence) !==
            state.rightDate
    ) {
        return null;
    }
    return { left, right, sequence };
};

const moveMonthPair = (
    state: DayPlanComparisonState,
    year: number,
    direction: DayPlanComparisonDirection,
) => {
    const info = monthPairInfo(state, year);
    if (!info) return null;
    const maxSequence = Math.max(
        daysInMonth(info.left.year, info.left.month),
        daysInMonth(info.right.year, info.right.month),
    );
    if (direction === 'next' && info.sequence < maxSequence) {
        const sequence = info.sequence + 1;
        return {
            ...state,
            leftDate: dateForYearMonthDay(year, info.left.month, sequence),
            rightDate: dateForYearMonthDay(year, info.right.month, sequence),
        };
    }
    if (direction === 'prev' && info.sequence > 1) {
        const sequence = info.sequence - 1;
        return {
            ...state,
            leftDate: dateForYearMonthDay(year, info.left.month, sequence),
            rightDate: dateForYearMonthDay(year, info.right.month, sequence),
        };
    }
    const delta = direction === 'next' ? 1 : -1;
    const nextLeft = shiftMonth(state.leftDate, delta);
    const nextRight = shiftMonth(state.rightDate, delta);
    if (nextLeft.year !== year || nextRight.year !== year) return state;
    const nextSequence =
        direction === 'next'
            ? 1
            : Math.max(
                  daysInMonth(nextLeft.year, nextLeft.month),
                  daysInMonth(nextRight.year, nextRight.month),
              );
    return {
        ...state,
        leftDate: dateForYearMonthDay(
            nextLeft.year,
            nextLeft.month,
            nextSequence,
        ),
        rightDate: dateForYearMonthDay(
            nextRight.year,
            nextRight.month,
            nextSequence,
        ),
    };
};

const normalizeBeforeLockedMove = (
    state: DayPlanComparisonState,
    year: number,
) => {
    if (state.mode === 'free') return state;
    const aligned =
        state.mode === 'week'
            ? isWeekPair(state)
            : monthPairInfo(state, year) !== null;
    if (aligned) return state;
    const baseDate =
        state.focusedSide === 'left' ? state.leftDate : state.rightDate;
    const pair =
        state.mode === 'week'
            ? pairForWeek(baseDate, year, state.focusedSide)
            : pairForMonth(baseDate, year, state.focusedSide);
    return { ...state, ...pair };
};

export const setDayPlanComparisonMode = (
    state: DayPlanComparisonState,
    year: number,
    mode: DayPlanComparisonMode,
): DayPlanComparisonState => {
    if (mode === 'free') return { ...state, mode };
    const baseDate =
        state.focusedSide === 'left' ? state.leftDate : state.rightDate;
    const pair =
        mode === 'week'
            ? pairForWeek(baseDate, year, state.focusedSide)
            : pairForMonth(baseDate, year, state.focusedSide);
    return { ...state, ...pair, mode };
};

export const navigateDayPlanComparison = (
    state: DayPlanComparisonState,
    year: number,
    direction: DayPlanComparisonDirection,
): DayPlanComparisonState => {
    const normalized = state.locked
        ? normalizeBeforeLockedMove(state, year)
        : state;
    if (!normalized.locked || normalized.mode === 'free') {
        if (!normalized.locked) {
            const side = normalized.focusedSide;
            const current =
                side === 'left' ? normalized.leftDate : normalized.rightDate;
            const next = shiftWithinYear(current, direction);
            if (!next) return state;
            return side === 'left'
                ? { ...normalized, leftDate: next }
                : { ...normalized, rightDate: next };
        }
        const leftDate = shiftWithinYear(normalized.leftDate, direction);
        const rightDate = shiftWithinYear(normalized.rightDate, direction);
        if (!leftDate || !rightDate) return state;
        return { ...normalized, leftDate, rightDate };
    }
    if (normalized.mode === 'week') {
        const leftDate = shiftWithinYear(normalized.leftDate, direction);
        const rightDate = shiftWithinYear(normalized.rightDate, direction);
        if (!leftDate || !rightDate) return state;
        return { ...normalized, leftDate, rightDate };
    }
    return moveMonthPair(normalized, year, direction) ?? state;
};

export const setDayPlanComparisonFocusedSide = (
    state: DayPlanComparisonState,
    focusedSide: DayPlanComparisonSide,
) => ({ ...state, focusedSide });

export const toggleDayPlanComparisonLock = (state: DayPlanComparisonState) => ({
    ...state,
    locked: !state.locked,
});
