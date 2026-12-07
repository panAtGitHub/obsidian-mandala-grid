import { MandalaView } from 'src/view/view';
import { AllDirections } from 'src/mandala-document/state/document-store-actions';
import {
    getMandalaLayoutById,
    posOfSection3x3,
} from 'src/mandala-display/logic/mandala-grid';

const deltas: Record<AllDirections, { dr: number; dc: number }> = {
    up: { dr: -1, dc: 0 },
    down: { dr: 1, dc: 0 },
    left: { dr: 0, dc: -1 },
    right: { dr: 0, dc: 1 },
};

export const tryMandala3x3Navigation = (
    view: MandalaView,
    direction: AllDirections,
    options?: { extendSelection?: boolean },
) => {
    const docState = view.documentStore.getValue();
    if (view.mandalaMode !== '3x3') return false;

    const activeNodeId = view.viewStore.getValue().document.activeNode;
    const activeSectionRaw = docState.sections.id_section[activeNodeId];
    if (!activeSectionRaw) return false;

    const subgridTheme = view.viewStore.getValue().ui.mandala.subgridTheme;
    const selectedLayoutId = view.getCurrentMandalaLayoutId();
    const customLayouts =
        view.plugin.settings.getValue().view.mandalaGridCustomLayouts ?? [];
    const { slotPositions, themeGrid } = getMandalaLayoutById(
        selectedLayoutId,
        customLayouts,
    );
    const comparison = view.dayPlanComparison;

    if (comparison) {
        const themes = [
            view.resolveDayPlanComparisonTheme(comparison.leftDate),
            view.resolveDayPlanComparisonTheme(comparison.rightDate),
        ];
        const focusedPanel = comparison.focusedSide === 'left' ? 0 : 1;
        let panel = focusedPanel;
        const resolvePosition = (theme: string) => {
            if (activeSectionRaw === theme) return { row: 1, col: 1 };
            if (!activeSectionRaw.startsWith(`${theme}.`)) return null;
            const suffix = activeSectionRaw.slice(theme.length + 1);
            if (suffix.includes('.')) return null;
            return slotPositions[suffix] ?? null;
        };
        let pos = resolvePosition(themes[panel]);
        if (!pos) {
            const otherPanel = panel === 0 ? 1 : 0;
            const otherPos = resolvePosition(themes[otherPanel]);
            if (otherPos) {
                panel = otherPanel;
                pos = otherPos;
            }
        }
        // A panel can be focused before one of its cards becomes active.
        // Start that panel's keyboard navigation from its center cell.
        if (!pos) pos = { row: 1, col: 1 };

        const { dr, dc } = deltas[direction];
        const nextRow = pos.row + dr;
        const nextGlobalCol = panel * 3 + pos.col + dc;
        if (
            nextRow < 0 ||
            nextRow > 2 ||
            nextGlobalCol < 0 ||
            nextGlobalCol > 5
        ) {
            return true;
        }

        const nextPanel = Math.floor(nextGlobalCol / 3);
        const nextCol = nextGlobalCol % 3;
        const nextTheme = themes[nextPanel];
        const nextSection = (() => {
            if (nextRow === 1 && nextCol === 1) return nextTheme;
            const slot = themeGrid[nextRow]?.[nextCol] ?? null;
            return slot ? `${nextTheme}.${slot}` : null;
        })();
        if (!nextSection) return true;

        const nextNodeId = docState.sections.section_id[nextSection];
        if (!nextNodeId) return true;

        if (nextPanel !== focusedPanel) {
            view.focusDayPlanComparisonSide(nextPanel === 0 ? 'left' : 'right');
        }
        if (options?.extendSelection) {
            const selected = new Set(
                view.viewStore.getValue().document.selectedNodes,
            );
            selected.add(activeNodeId);
            selected.add(nextNodeId);
            view.viewStore.dispatch({
                type: 'view/selection/set-selection',
                payload: { ids: Array.from(selected) },
            });
        }

        view.viewStore.dispatch({
            type: 'view/set-active-node/mouse-silent',
            payload: { id: nextNodeId },
        });
        return true;
    }

    const theme = subgridTheme ?? '1';

    const pos = (() => {
        if (activeSectionRaw === theme) return { row: 1, col: 1 };
        if (activeSectionRaw.startsWith(`${theme}.`)) {
            const suffix = activeSectionRaw.slice(theme.length + 1);
            if (suffix.includes('.')) return null;
            return slotPositions[suffix] ?? null;
        }
        return posOfSection3x3(
            activeSectionRaw,
            selectedLayoutId,
            customLayouts,
        );
    })();
    if (!pos) return false;

    const { dr, dc } = deltas[direction];
    const nextRow = pos.row + dr;
    const nextCol = pos.col + dc;

    const nextSection = (() => {
        if (nextRow === 1 && nextCol === 1) return theme;
        const slot = themeGrid[nextRow]?.[nextCol] ?? null;
        return slot ? `${theme}.${slot}` : null;
    })();

    if (!nextSection) return true;

    const nextNodeId = docState.sections.section_id[nextSection];
    if (!nextNodeId) return true;

    if (options?.extendSelection) {
        const selected = new Set(
            view.viewStore.getValue().document.selectedNodes,
        );
        selected.add(activeNodeId);
        selected.add(nextNodeId);
        view.viewStore.dispatch({
            type: 'view/selection/set-selection',
            payload: { ids: Array.from(selected) },
        });
    }

    view.viewStore.dispatch({
        type: 'view/set-active-node/mouse-silent',
        payload: { id: nextNodeId },
    });
    return true;
};
