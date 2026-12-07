import type {
    SceneController,
    SceneRootContext,
    ThreeByThreeDayPlanSceneProjection,
} from 'src/mandala-scenes/shared/scene-projection';
import { buildThreeByThreeDayPlanSceneProjection } from 'src/mandala-scenes/view-3x3-day-plan/build-scene-projection';
import {
    focusThreeByThreeDayPlanTodayFromButton,
    resolveThreeByThreeDayPlanTodayTargetSection,
    syncThreeByThreeDayPlanSceneState,
} from 'src/mandala-scenes/view-3x3-day-plan/scene-state';
import {
    createThreeByThreeControllerCore,
    type ThreeByThreeControllerCore,
} from 'src/mandala-scenes/view-3x3/controller';
import { buildThreeByThreeDayPlanSceneProjectionProps } from 'src/mandala-scenes/view-3x3-day-plan/build-scene-projection';
import type { MandalaView } from 'src/view/view';
import type { DayPlanComparisonSide } from 'src/mandala-display/logic/day-plan-comparison';

export const createThreeByThreeDayPlanController = (
    view: MandalaView,
    core: ThreeByThreeControllerCore = createThreeByThreeControllerCore(view),
): SceneController => {
    const focusDayPlanToday = (
        event: MouseEvent,
        side?: DayPlanComparisonSide,
    ) => focusThreeByThreeDayPlanTodayFromButton(view, event, side);

    let cachedProjection: ThreeByThreeDayPlanSceneProjection | null = null;
    let cachedCells: ReturnType<
        ThreeByThreeControllerCore['resolveState']
    >['cells'] = [];
    let cachedTheme = '';
    let cachedThemeSnapshot: SceneRootContext['sceneThemeSnapshot'] | null =
        null;
    let cachedGridStyle: SceneRootContext['gridStyles']['threeByThree'] | null =
        null;
    let cachedAnimateSwap = false;
    let cachedShowNavButtons = false;
    let cachedHasOpenOverlayModal = false;
    let cachedDayPlanEnabled = false;
    let cachedShowTodayButton = false;
    let cachedTodayTarget: string | null = null;
    let cachedActiveCoreSection: string | null = null;
    let cachedSceneKeyId = '';
    let cachedCommittedSceneKeyId = '';
    let cachedComparisonKey = '';
    let cachedLeftCells: ReturnType<
        ThreeByThreeControllerCore['resolveState']
    >['cells'] = [];
    let cachedRightCells: ReturnType<
        ThreeByThreeControllerCore['resolveState']
    >['cells'] = [];

    return {
        resolveProjection: (context) => {
            const dayPlanTodayTargetSection = context.ui.dayPlanComparison
                ? context.dayPlanTodayNavigation.targetSection
                : syncThreeByThreeDayPlanSceneState({
                      view: context.view,
                      mode: context.sceneKey.viewKind,
                      subgridTheme: context.ui.subgridTheme,
                      documentState: context.documentState,
                      sectionToNodeId: context.sectionToNodeId,
                      sectionLookup: context.sectionLookup,
                      dayPlan: context.dayPlan,
                      dayPlanTodayNavigation: context.dayPlanTodayNavigation,
                  });
            const comparison = context.ui.dayPlanComparison;
            const { cells, theme } = core.resolveState(context);
            const resolveComparisonCells = (
                side: 'left' | 'right',
                comparisonTheme: string,
            ) =>
                core.resolveState({
                    ...context,
                    interactionSnapshot:
                        side === comparison?.focusedSide
                            ? context.interactionSnapshot
                            : {
                                  ...context.interactionSnapshot,
                                  activeNodeId: null,
                                  editingState: {
                                      activeNodeId: null,
                                      isInSidebar: false,
                                  },
                              },
                    ui: {
                        ...context.ui,
                        subgridTheme: comparisonTheme,
                    },
                });
            const comparisonCells = comparison
                ? {
                      left: resolveComparisonCells(
                          'left',
                          context.view.resolveDayPlanComparisonTheme(
                              comparison.leftDate,
                          ),
                      ),
                      right: resolveComparisonCells(
                          'right',
                          context.view.resolveDayPlanComparisonTheme(
                              comparison.rightDate,
                          ),
                      ),
                  }
                : null;
            const leftTheme = comparison
                ? context.view.resolveDayPlanComparisonTheme(
                      comparison.leftDate,
                  )
                : theme;
            const rightTheme = comparison
                ? context.view.resolveDayPlanComparisonTheme(
                      comparison.rightDate,
                  )
                : theme;
            const leftCells = comparisonCells?.left.cells ?? cells;
            const rightCells = comparisonCells?.right.cells ?? [];
            const comparisonKey = comparison
                ? `${comparison.leftDate}:${comparison.rightDate}:${comparison.mode}:${comparison.locked}:${comparison.focusedSide}`
                : '';
            const preparedTargetSection =
                resolveThreeByThreeDayPlanTodayTargetSection(
                    context.dayPlanTodayNavigation,
                );
            const nextSceneKeyId = `${context.sceneKey.viewKind}:${context.sceneKey.variant}`;
            const nextCommittedSceneKeyId = `${context.committedSceneKey.viewKind}:${context.committedSceneKey.variant}`;

            if (
                cachedProjection &&
                cachedSceneKeyId === nextSceneKeyId &&
                cachedCommittedSceneKeyId === nextCommittedSceneKeyId &&
                cachedCells === cells &&
                cachedTheme === theme &&
                cachedThemeSnapshot === context.sceneThemeSnapshot &&
                cachedGridStyle === context.gridStyles.threeByThree &&
                cachedAnimateSwap === context.ui.animateSwap &&
                cachedShowNavButtons ===
                    context.settings.show3x3SubgridNavButtons &&
                cachedHasOpenOverlayModal === context.ui.hasOpenOverlayModal &&
                cachedDayPlanEnabled === context.settings.dayPlanEnabled &&
                cachedShowTodayButton ===
                    context.settings.showDayPlanTodayButton &&
                cachedTodayTarget === preparedTargetSection &&
                cachedActiveCoreSection === context.ui.activeCoreSection &&
                cachedComparisonKey === comparisonKey &&
                cachedLeftCells === leftCells &&
                cachedRightCells === rightCells &&
                dayPlanTodayTargetSection === preparedTargetSection
            ) {
                return cachedProjection;
            }

            const props = buildThreeByThreeDayPlanSceneProjectionProps({
                cells: leftCells,
                gridStyle: context.gridStyles.threeByThree,
                themeSnapshot: context.sceneThemeSnapshot,
                theme,
                animateSwap: context.ui.animateSwap,
                show3x3SubgridNavButtons:
                    context.settings.show3x3SubgridNavButtons,
                hasOpenOverlayModal: context.ui.hasOpenOverlayModal,
                dayPlanEnabled: context.settings.dayPlanEnabled,
                showDayPlanTodayButton: context.settings.showDayPlanTodayButton,
                dayPlanTodayTargetSection: preparedTargetSection,
                activeCoreSection: context.ui.activeCoreSection,
                enterSubgridFromButton: core.enterSubgridFromButton,
                exitSubgridFromButton: core.exitSubgridFromButton,
                focusDayPlanTodayFromButton: focusDayPlanToday,
                onMobileCardDoubleClick: core.onMobileCardDoubleClick,
                getUpButtonLabel: core.getUpButtonLabel,
                getDownButtonLabel: core.getDownButtonLabel,
                dayPlanComparison: comparison
                    ? {
                          state: comparison,
                          left: {
                              date: comparison.leftDate,
                              theme: leftTheme,
                              cells: leftCells,
                          },
                          right: {
                              date: comparison.rightDate,
                              theme: rightTheme,
                              cells: rightCells,
                          },
                          onFocusSide: (side) =>
                              context.view.focusDayPlanComparisonSide(side),
                          onNavigate: (side, direction) =>
                              context.view.navigateDayPlanComparison(
                                  direction,
                                  side,
                              ),
                      }
                    : null,
            });
            cachedProjection = buildThreeByThreeDayPlanSceneProjection({
                sceneKey: context.sceneKey,
                committedSceneKey: context.committedSceneKey,
                preparedProps: props,
                committedProps: {
                    ...props,
                    layoutMeta: {
                        ...props.layoutMeta,
                        dayPlanTodayTargetSection,
                    },
                },
            });
            cachedSceneKeyId = nextSceneKeyId;
            cachedCommittedSceneKeyId = nextCommittedSceneKeyId;
            cachedCells = cells;
            cachedTheme = theme;
            cachedThemeSnapshot = context.sceneThemeSnapshot;
            cachedGridStyle = context.gridStyles.threeByThree;
            cachedAnimateSwap = context.ui.animateSwap;
            cachedShowNavButtons = context.settings.show3x3SubgridNavButtons;
            cachedHasOpenOverlayModal = context.ui.hasOpenOverlayModal;
            cachedDayPlanEnabled = context.settings.dayPlanEnabled;
            cachedShowTodayButton = context.settings.showDayPlanTodayButton;
            cachedTodayTarget = preparedTargetSection;
            cachedActiveCoreSection = context.ui.activeCoreSection;
            cachedComparisonKey = comparisonKey;
            cachedLeftCells = leftCells;
            cachedRightCells = rightCells;
            return cachedProjection;
        },
    };
};
