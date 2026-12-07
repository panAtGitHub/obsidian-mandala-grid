import {
    addDaysIsoDate,
    getStartOfWeekIsoDate,
    parseDayPlanFrontmatter,
} from 'src/mandala-display/logic/day-plan';
import { resolveWeekPlanStart } from 'src/mandala-display/logic/week-plan-context';
import { getMandalaWeekPlanLayout } from 'src/mandala-scenes/shared/scene-runtime';
import type { MandalaView } from 'src/view/view';
import { closeNodeEditor } from 'src/view/actions/keyboard-shortcuts/helpers/commands/commands/helpers/save-node-content';

export const setMandalaWeekAnchorDate = (view: MandalaView, date: string) => {
    if (view.viewStore.getValue().document.editing.activeNodeId) {
        closeNodeEditor(view);
    }
    view.viewStore.dispatch({
        type: 'view/mandala/week-anchor-date/set',
        payload: { date },
    });
    view.viewStore.dispatch({
        type: 'view/mandala/week-active-cell/set',
        payload: { cell: null },
    });
    view.materializeWeekPlanWorkingSet?.();
};

export const navigateMandalaWeek = (
    view: MandalaView,
    direction: 'prev' | 'next',
) => {
    const anchorDate = view.mandalaWeekAnchorDate;
    if (!anchorDate) return false;

    let nextDate = addDaysIsoDate(anchorDate, direction === 'prev' ? -7 : 7);
    if (nextDate.slice(0, 4) !== anchorDate.slice(0, 4)) {
        const plan = parseDayPlanFrontmatter(
            view.documentStore.getValue().file.frontmatter,
        );
        if (plan && nextDate.slice(0, 4) !== String(plan.year)) {
            const boundary = `${plan.year}-${direction === 'prev' ? '01-01' : '12-31'}`;
            const weekStart = resolveWeekPlanStart(
                getMandalaWeekPlanLayout(view.viewStore.getValue()),
                view.getEffectiveMandalaSettings().general.weekStart,
            );
            if (
                getStartOfWeekIsoDate(anchorDate, weekStart) ===
                getStartOfWeekIsoDate(boundary, weekStart)
            )
                return false;
            nextDate = boundary;
        }
    }
    setMandalaWeekAnchorDate(view, nextDate);
    return true;
};
