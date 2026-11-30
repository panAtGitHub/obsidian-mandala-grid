import { Platform } from 'obsidian';
import {
    findMandalaCustomLayout,
    layoutIdToOrientation,
    resolveDocumentMandalaLayoutId,
} from 'src/mandala-display/logic/grid-layout';
import { DEFAULT_NX9_ROWS_PER_PAGE } from 'src/mandala-settings/state/settings-type';
import type { PersistMandalaViewStateAction } from 'src/mandala-settings/state/settings-store-actions';
import type { Settings } from 'src/mandala-settings/state/settings-type';
import {
    getMandalaWeekAnchorDate,
    getMandalaWeekCalendarSlots,
    getMandalaWeekPlanLayout,
} from 'src/mandala-scenes/shared/scene-runtime';
import { canUseThreeByThreeThemeAsCenter } from 'src/mandala-scenes/view-3x3/subgrid-depth';
import type {
    FocusTarget,
    ViewState,
    WeekPlanLayout,
} from 'src/stores/view/view-state-type';
import {
    DEFAULT_WEEK_PLAN_CALENDAR_SLOTS,
    normalizeWeekPlanCalendarSlots,
} from 'src/stores/view/view-state-type';
import type { MandalaView } from 'src/view/view';

export type MandalaUiStateSnapshot = {
    subgridTheme: string;
    focusTarget: FocusTarget | null;
    weekAnchorDate: string | null;
    weekPlanLayout?: WeekPlanLayout;
    weekCalendarSlots?: number[];
};

export const captureMandalaUiState = (
    viewState: ViewState,
): MandalaUiStateSnapshot => ({
    subgridTheme: viewState.ui.mandala.subgridTheme ?? '1',
    focusTarget: viewState.ui.mandala.focusTarget,
    weekAnchorDate: getMandalaWeekAnchorDate(viewState),
    weekPlanLayout: getMandalaWeekPlanLayout(viewState),
    weekCalendarSlots: getMandalaWeekCalendarSlots(viewState),
});

export const getCurrentMandalaLayoutId = (
    view: MandalaView,
    settings = view.plugin.settings.getValue(),
) =>
    resolveDocumentMandalaLayoutId({
        path: view.getCurrentFilePath(),
        settings,
    });

export const ensureCurrentFileCustomLayoutAvailable = (
    view: MandalaView,
    path: string,
    settings = view.plugin.settings.getValue(),
) => {
    const persistedMandalaView = settings.documents[path]?.mandalaView;
    const layoutId = persistedMandalaView?.selectedLayoutId;
    const selectedCustomLayout = persistedMandalaView?.selectedCustomLayout;
    if (!layoutId?.startsWith('custom:') || !selectedCustomLayout) {
        return settings;
    }
    const customLayouts = settings.view.mandalaGridCustomLayouts ?? [];
    if (findMandalaCustomLayout(customLayouts, layoutId)) {
        return settings;
    }
    view.plugin.settings.dispatch({
        type: 'settings/view/mandala/add-custom-grid-layout',
        payload: {
            layout: selectedCustomLayout,
        },
    });
    return view.plugin.settings.getValue();
};

export const resolveInitialMandalaDetailSidebarVisible = (
    view: MandalaView,
    settings = view.plugin.settings.getValue(),
) => {
    const path = view.getCurrentFilePath();
    const persisted = path ? settings.documents[path]?.mandalaView : null;
    return Platform.isMobile
        ? persisted?.showDetailSidebarMobile ?? false
        : persisted?.showDetailSidebarDesktop ?? false;
};

export const syncCurrentMandalaDetailSidebarVisibility = (
    view: MandalaView,
    settings = view.plugin.settings.getValue(),
) => {
    const nextVisible = resolveInitialMandalaDetailSidebarVisible(
        view,
        settings,
    );
    if (
        view.viewStore.getValue().ui.mandala.showDetailSidebar === nextVisible
    ) {
        return;
    }
    view.viewStore.dispatch({
        type: 'view/mandala/detail-sidebar/set',
        payload: {
            open: nextVisible,
            persistInDocument: false,
        },
    });
};

export const createNewFileMandalaViewStateAction = (
    path: string,
    settings: Settings,
): PersistMandalaViewStateAction => ({
    type: 'settings/documents/persist-mandala-view-state',
    payload: {
        path,
        gridOrientation: settings.view.mandalaGridOrientation,
        selectedLayoutId: null,
        lastActiveSection: null,
        subgridTheme: null,
        showDetailSidebarDesktop: false,
        showDetailSidebarMobile: false,
    },
});

export const persistCurrentMandalaViewState = (
    view: MandalaView,
    options?: {
        overrides?: {
            selectedLayoutId?: string | null;
            nx9RowsPerPage?: number;
        };
        explicitPath?: string;
    },
) => {
    const path = options?.explicitPath ?? view.getCurrentFilePath();
    if (!path) return;

    const viewState = view.viewStore.getValue();
    const documentState = view.documentStore.getValue();
    if (!documentState.meta.isMandala) return;

    const settings = view.plugin.settings.getValue();
    const activeNodeId = viewState.document.activeNode;
    const lastActiveSection =
        documentState.sections.id_section[activeNodeId] ?? null;
    const subgridTheme = viewState.ui.mandala.subgridTheme ?? null;
    const selectedLayoutId =
        options?.overrides?.selectedLayoutId ??
        resolveDocumentMandalaLayoutId({
            path,
            settings,
        });
    const selectedCustomLayout = selectedLayoutId?.startsWith('custom:')
        ? findMandalaCustomLayout(
              settings.view.mandalaGridCustomLayouts ?? [],
              selectedLayoutId,
          )
        : null;
    const gridOrientation = layoutIdToOrientation(selectedLayoutId);
    const currentMandalaViewState = settings.documents[path]?.mandalaView;
    const nx9RowsPerPage =
        options?.overrides?.nx9RowsPerPage ??
        currentMandalaViewState?.nx9RowsPerPage ??
        DEFAULT_NX9_ROWS_PER_PAGE;
    const showDetailSidebar = viewState.ui.mandala.showDetailSidebar;
    const currentDesktopSidebarVisibility =
        currentMandalaViewState?.showDetailSidebarDesktop ?? null;
    const currentMobileSidebarVisibility =
        currentMandalaViewState?.showDetailSidebarMobile ?? null;
    const nextDesktopSidebarVisibility = Platform.isMobile
        ? currentDesktopSidebarVisibility
        : showDetailSidebar;
    const nextMobileSidebarVisibility = Platform.isMobile
        ? showDetailSidebar
        : currentMobileSidebarVisibility;
    const shouldPersistWeekPlanState = view.canUseWeekPlanMode();
    const weekPlanLayout = shouldPersistWeekPlanState
        ? getMandalaWeekPlanLayout(viewState)
        : undefined;
    const weekCalendarSlots = shouldPersistWeekPlanState
        ? getMandalaWeekCalendarSlots(viewState)
        : undefined;
    const currentWeekCalendarSlots = normalizeWeekPlanCalendarSlots(
        currentMandalaViewState?.weekCalendarSlots ??
            DEFAULT_WEEK_PLAN_CALENDAR_SLOTS,
    );
    const weekPlanStateChanged =
        shouldPersistWeekPlanState &&
        ((currentMandalaViewState?.weekPlanLayout ?? 'grid') !==
            weekPlanLayout ||
            JSON.stringify(currentWeekCalendarSlots) !==
                JSON.stringify(weekCalendarSlots));

    if (
        (currentMandalaViewState?.selectedLayoutId ?? null) ===
            selectedLayoutId &&
        JSON.stringify(
            currentMandalaViewState?.selectedCustomLayout ?? null,
        ) === JSON.stringify(selectedCustomLayout ?? null) &&
        currentMandalaViewState?.gridOrientation === gridOrientation &&
        (currentMandalaViewState?.lastActiveSection ?? null) ===
            lastActiveSection &&
        (currentMandalaViewState?.subgridTheme ?? null) === subgridTheme &&
        (currentMandalaViewState?.nx9RowsPerPage ??
            DEFAULT_NX9_ROWS_PER_PAGE) === nx9RowsPerPage &&
        currentDesktopSidebarVisibility === nextDesktopSidebarVisibility &&
        currentMobileSidebarVisibility === nextMobileSidebarVisibility &&
        !weekPlanStateChanged
    ) {
        return;
    }

    view.plugin.settings.dispatch({
        type: 'settings/documents/persist-mandala-view-state',
        payload: {
            path,
            gridOrientation,
            selectedLayoutId,
            selectedCustomLayout: selectedCustomLayout ?? null,
            lastActiveSection,
            subgridTheme,
            nx9RowsPerPage,
            showDetailSidebarDesktop: nextDesktopSidebarVisibility,
            showDetailSidebarMobile: nextMobileSidebarVisibility,
            ...(weekPlanLayout ? { weekPlanLayout } : {}),
            ...(weekCalendarSlots ? { weekCalendarSlots } : {}),
        },
    });
};

export const getPersistedMandalaWeekPlanState = (
    view: MandalaView,
    path = view.getCurrentFilePath(),
    settings = view.plugin.settings.getValue(),
): Pick<MandalaUiStateSnapshot, 'weekPlanLayout' | 'weekCalendarSlots'> => {
    if (!path || !view.canUseWeekPlanMode()) return {};
    const persisted = settings.documents[path]?.mandalaView;
    return {
        weekPlanLayout:
            persisted?.weekPlanLayout === 'grid' ||
            persisted?.weekPlanLayout === 'calendar'
                ? persisted.weekPlanLayout
                : undefined,
        weekCalendarSlots: Array.isArray(persisted?.weekCalendarSlots)
            ? normalizeWeekPlanCalendarSlots(persisted.weekCalendarSlots)
            : undefined,
    };
};

export const restoreMandalaUiState = (
    view: MandalaView,
    nextState: MandalaUiStateSnapshot | undefined,
    fallbackSubgridTheme = '1',
) => {
    const requestedSubgridTheme =
        nextState?.subgridTheme ?? fallbackSubgridTheme;
    const subgridTheme = canUseThreeByThreeThemeAsCenter(
        view,
        requestedSubgridTheme,
    )
        ? requestedSubgridTheme
        : '1';
    const focusTarget = nextState?.focusTarget ?? null;
    const weekAnchorDate = nextState?.weekAnchorDate ?? null;

    view.viewStore.dispatch({
        type: 'view/mandala/subgrid/enter',
        payload: { theme: subgridTheme },
    });
    view.viewStore.dispatch({
        type: 'view/mandala/week-anchor-date/set',
        payload: { date: weekAnchorDate },
    });
    restoreMandalaWeekPlanState(view, nextState);
    view.viewStore.dispatch({
        type: 'view/mandala/focus-target/set',
        payload: { focusTarget },
    });
    view.viewStore.dispatch({
        type: 'view/mandala/swap/cancel',
    });

    return {
        focusTarget,
    };
};

export const restoreMandalaWeekPlanState = (
    view: MandalaView,
    nextState:
        | Pick<MandalaUiStateSnapshot, 'weekPlanLayout' | 'weekCalendarSlots'>
        | undefined,
) => {
    if (nextState?.weekPlanLayout) {
        view.viewStore.dispatch({
            type: 'view/mandala/week-layout/set',
            payload: { layout: nextState.weekPlanLayout },
        });
    }
    if (nextState?.weekCalendarSlots) {
        view.viewStore.dispatch({
            type: 'view/mandala/week-calendar-slots/set',
            payload: { slots: nextState.weekCalendarSlots },
        });
    }
};
