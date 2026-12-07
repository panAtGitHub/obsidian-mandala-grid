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
    const next = addDaysIsoDate(baseDate, 7);
    const candidates =
        focusedSide === 'left'
            ? [
                  {
                      leftDate: baseDate,
                      rightDate: next,
                      focusedSide: 'left' as const,
                  },
                  {
                      leftDate: previous,
                      rightDate: baseDate,
                      focusedSide: 'right' as const,
                  },
              ]
            : [
                  {
                      leftDate: previous,
                      rightDate: baseDate,
                      focusedSide: 'right' as const,
                  },
                  {
                      leftDate: baseDate,
                      rightDate: next,
                      focusedSide: 'left' as const,
                  },
              ];
    for (const candidate of candidates) {
        if (
            isDateInYear(candidate.leftDate, year) &&
            isDateInYear(candidate.rightDate, year)
        ) {
            return candidate;
        }
    }
    return { leftDate: baseDate, rightDate: baseDate, focusedSide };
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
    const { day } = dateParts(baseDate);
    const previous = shiftMonth(baseDate, -1);
    const next = shiftMonth(baseDate, 1);
    const candidates =
        focusedSide === 'left'
            ? [
                  {
                      leftDate: baseDate,
                      rightDate: dateForYearMonthDay(year, next.month, day),
                      focusedSide: 'left' as const,
                      valid: next.year === year,
                  },
                  {
                      leftDate: dateForYearMonthDay(year, previous.month, day),
                      rightDate: baseDate,
                      focusedSide: 'right' as const,
                      valid: previous.year === year,
                  },
              ]
            : [
                  {
                      leftDate: dateForYearMonthDay(year, previous.month, day),
                      rightDate: baseDate,
                      focusedSide: 'right' as const,
                      valid: previous.year === year,
                  },
                  {
                      leftDate: baseDate,
                      rightDate: dateForYearMonthDay(year, next.month, day),
                      focusedSide: 'left' as const,
                      valid: next.year === year,
                  },
              ];
    for (const candidate of candidates) {
        if (candidate.valid) {
            return {
                leftDate: candidate.leftDate,
                rightDate: candidate.rightDate,
                focusedSide: candidate.focusedSide,
            };
        }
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
    if (nextLeft.year !== year || nextRight.year !== year) return null;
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

const differenceInDays = (from: string, to: string) => {
    const fromParts = dateParts(from);
    const toParts = dateParts(to);
    const fromTime = Date.UTC(
        fromParts.year,
        fromParts.month - 1,
        fromParts.day,
    );
    const toTime = Date.UTC(toParts.year, toParts.month - 1, toParts.day);
    return Math.round((toTime - fromTime) / 86400000);
};

export const navigateDayPlanComparisonToDate = (
    state: DayPlanComparisonState,
    year: number,
    targetDate: string,
): DayPlanComparisonState => {
    if (!isDateInYear(targetDate, year)) return state;
    const baseDate =
        state.focusedSide === 'left' ? state.leftDate : state.rightDate;

    if (!state.locked) {
        return state.focusedSide === 'left'
            ? { ...state, leftDate: targetDate }
            : { ...state, rightDate: targetDate };
    }

    if (state.mode === 'free') {
        const delta = differenceInDays(baseDate, targetDate);
        const leftDate = addDaysIsoDate(state.leftDate, delta);
        const rightDate = addDaysIsoDate(state.rightDate, delta);
        if (!isDateInYear(leftDate, year) || !isDateInYear(rightDate, year)) {
            return state;
        }
        return { ...state, leftDate, rightDate };
    }

    const pair =
        state.mode === 'week'
            ? pairForWeek(targetDate, year, state.focusedSide)
            : pairForMonth(targetDate, year, state.focusedSide);
    return { ...state, ...pair };
};

export const setDayPlanComparisonFocusedSide = (
    state: DayPlanComparisonState,
    focusedSide: DayPlanComparisonSide,
) => ({ ...state, focusedSide });

export const toggleDayPlanComparisonLock = (state: DayPlanComparisonState) => ({
    ...state,
    locked: !state.locked,
});
