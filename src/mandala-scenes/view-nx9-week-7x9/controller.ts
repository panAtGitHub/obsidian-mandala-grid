import type {
    Nx9WeekSceneProjection,
    SceneController,
    SceneRootContext,
} from 'src/mandala-scenes/shared/scene-projection';
import { buildNx9WeekSceneProjection } from 'src/mandala-scenes/view-nx9-week-7x9/build-scene-projection';
import { createNx9WeekRuntime } from 'src/mandala-scenes/view-nx9-week-7x9/runtime';
import { setActiveCellNx9Week7x9 } from 'src/mandala-scenes/view-nx9-week-7x9/set-active-cell';

const syncWeekSceneState = (context: SceneRootContext) => {
    const anchorDate = context.weekContext.anchorDate;
    if (context.ui.weekAnchorDate !== anchorDate) {
        context.view.viewStore.dispatch({
            type: 'view/mandala/week-anchor-date/set',
            payload: { date: anchorDate },
        });
    }

    const section = context.idToSection[context.ui.activeNodeId ?? ''];
    const pos = context.weekContext.posForSection(section);
    const activeCell =
        context.ui.weekPlanLayout === 'calendar'
            ? context.view.mandalaActiveCellWeek7x9
            : context.view.mandalaActiveCellNx9;
    const cell = activeCell
        ? {
              row: activeCell.row,
              col: activeCell.col,
              page: 0,
          }
        : null;

    if (
        context.ui.weekPlanLayout === 'calendar' &&
        cell &&
        !context.ui.weekCalendarSlots.includes(cell.col)
    ) {
        setActiveCellNx9Week7x9(context.view, null);
        return;
    }

    if (
        context.ui.weekPlanLayout === 'calendar' &&
        pos &&
        !context.ui.weekCalendarSlots.includes(pos.col)
    ) {
        return;
    }

    if (!section) {
        if (cell) {
            setActiveCellNx9Week7x9(context.view, null);
        }
        return;
    }

    if (cell) {
        const mapped = context.weekContext.sectionForCell(cell.row, cell.col);
        if (!mapped || mapped !== section) {
            setActiveCellNx9Week7x9(
                context.view,
                pos
                    ? {
                          row: pos.row,
                          col: pos.col,
                          page: 0,
                      }
                    : null,
            );
        }
        return;
    }

    if (pos) {
        setActiveCellNx9Week7x9(context.view, {
            row: pos.row,
            col: pos.col,
            page: 0,
        });
    }
};

export const createNx9WeekController = (): SceneController => {
    const runtime = createNx9WeekRuntime();
    let cachedProjection: Nx9WeekSceneProjection | null = null;
    let cachedDescriptors:
        | Nx9WeekSceneProjection['props']['output']['descriptors']
        | null = null;
    let cachedThemeSnapshot: SceneRootContext['sceneThemeSnapshot'] | null =
        null;
    let cachedDisplaySnapshot: SceneRootContext['displaySnapshot'] | null =
        null;
    let cachedGridStyle: SceneRootContext['gridStyles']['week'] | null = null;
    let cachedWeekPlanLayout: SceneRootContext['ui']['weekPlanLayout'] | null =
        null;
    let cachedWeekCalendarSlots: number[] | null = null;
    let cachedSceneKeyId = '';

    return {
        resolveProjection: (context) => {
            syncWeekSceneState(context);

            const descriptors = runtime.resolveCells({
                weekContext: context.weekContext,
                sectionIdMap: context.documentState.sections.section_id,
                gridStyle: context.gridStyles.week,
                displaySnapshot: context.displaySnapshot,
                interactionSnapshot: context.interactionSnapshot,
                activeCell: context.ui.nx9ActiveCell,
                layout: context.ui.weekPlanLayout,
                calendarSlots: context.ui.weekCalendarSlots,
            });
            const nextSceneKeyId = `${context.sceneKey.viewKind}:${context.sceneKey.variant}`;

            if (
                cachedProjection &&
                cachedSceneKeyId === nextSceneKeyId &&
                cachedDescriptors === descriptors &&
                cachedThemeSnapshot === context.sceneThemeSnapshot &&
                cachedDisplaySnapshot === context.displaySnapshot &&
                cachedGridStyle === context.gridStyles.week &&
                cachedWeekPlanLayout === context.ui.weekPlanLayout &&
                cachedWeekCalendarSlots === context.ui.weekCalendarSlots
            ) {
                return cachedProjection;
            }

            cachedProjection = buildNx9WeekSceneProjection(context.sceneKey, {
                layoutKind: 'nx9-week-7x9',
                output: {
                    descriptors,
                },
                layoutMeta: {
                    displaySnapshot: context.displaySnapshot,
                    gridStyle: context.gridStyles.week,
                    themeSnapshot: context.sceneThemeSnapshot,
                    weekContext: context.weekContext,
                    layout: context.ui.weekPlanLayout,
                    calendarSlots: context.ui.weekCalendarSlots,
                },
            });
            cachedSceneKeyId = nextSceneKeyId;
            cachedDescriptors = descriptors;
            cachedThemeSnapshot = context.sceneThemeSnapshot;
            cachedDisplaySnapshot = context.displaySnapshot;
            cachedGridStyle = context.gridStyles.week;
            cachedWeekPlanLayout = context.ui.weekPlanLayout;
            cachedWeekCalendarSlots = context.ui.weekCalendarSlots;
            return cachedProjection;
        },
    };
};
