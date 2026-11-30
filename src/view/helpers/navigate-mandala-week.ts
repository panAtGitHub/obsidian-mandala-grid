import { addDaysIsoDate } from 'src/mandala-display/logic/day-plan';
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

    setMandalaWeekAnchorDate(
        view,
        addDaysIsoDate(anchorDate, direction === 'prev' ? -7 : 7),
    );
    return true;
};
