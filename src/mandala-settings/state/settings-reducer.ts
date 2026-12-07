import {
    DEFAULT_NX9_ROWS_PER_PAGE,
    DocumentPreferences,
    MandalaCustomLayout,
    MandalaSectionColorAssignments,
    Settings,
} from './settings-type';
import { changeZoomLevel } from 'src/mandala-settings/state/reducers/change-zoom-level';
import { CommandName } from 'src/lang/hotkey-groups';
import { toggleEditorState } from 'src/mandala-settings/state/reducers/toggle-editor-state';
import { setHotkeyAsBlank } from 'src/mandala-settings/state/reducers/set-hotkey-as-blank';
import { SettingsActions } from 'src/mandala-settings/state/settings-store-actions';
import { Platform } from 'obsidian';
import { normalizeInterfaceLanguage } from 'src/lang/interface-language';
import { normalizeContextMenuCopyLinkVisibility } from 'src/mandala-settings/state/helpers/context-menu-copy-link-visibility';
import { compareSectionIds } from 'src/mandala-document/engine/section-utils';
import {
    layoutIdToOrientation,
    normalizeCustomMandalaPattern,
    normalizeMandalaCustomLayouts,
} from 'src/mandala-display/logic/grid-layout';
import { normalizeWeekPlanCalendarSlots } from 'src/stores/view/view-state-type';
import {
    getSavedSearchKey,
    normalizeSavedSearch,
    normalizeSavedSearches,
} from './saved-searches';

type SettingsActionHandler = (store: Settings, action: SettingsActions) => void;

const normalizeSectionIds = (sections: string[]) =>
    Array.from(new Set(sections)).sort(compareSectionIds);

const normalizeSectionIdsFromUnknown = (value: unknown) => {
    if (!Array.isArray(value)) return [];
    const sections = value as unknown[];
    return normalizeSectionIds(
        sections
            .map((section) =>
                typeof section === 'number' ? String(section) : section,
            )
            .filter(
                (section): section is string => typeof section === 'string',
            ),
    );
};

const normalizeSectionColorAssignments = (
    value: unknown,
): MandalaSectionColorAssignments => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return {};
    }
    const result: MandalaSectionColorAssignments = {};
    for (const [key, sections] of Object.entries(value)) {
        const normalized = normalizeSectionIdsFromUnknown(sections);
        if (normalized.length > 0) {
            result[key] = normalized;
        }
    }
    return result;
};

export const createDefaultDocumentPreferences = (): DocumentPreferences => ({
    viewType: 'mandala-grid',
    activeSection: null,
    outline: null,
    mandalaView: {
        gridOrientation: null,
        selectedLayoutId: null,
        selectedCustomLayout: null,
        lastActiveSection: null,
        subgridTheme: null,
        nx9RowsPerPage: DEFAULT_NX9_ROWS_PER_PAGE,
        showDetailSidebarDesktop: null,
        showDetailSidebarMobile: null,
        pinnedSections: [],
        sectionColors: {},
        savedSearches: [],
    },
});

const getOrCreateDocumentPreferences = (store: Settings, path: string) => {
    if (!store.documents[path]) {
        store.documents[path] = createDefaultDocumentPreferences();
    }
    return store.documents[path];
};

const getOrCreateMandalaViewPreferences = (
    preferences: DocumentPreferences,
) => {
    if (
        !preferences.mandalaView ||
        typeof preferences.mandalaView !== 'object'
    ) {
        preferences.mandalaView = {
            gridOrientation: null,
            selectedLayoutId: null,
            selectedCustomLayout: null,
            lastActiveSection: null,
            subgridTheme: null,
            nx9RowsPerPage: DEFAULT_NX9_ROWS_PER_PAGE,
            showDetailSidebarDesktop: null,
            showDetailSidebarMobile: null,
            pinnedSections: [],
            sectionColors: {},
            savedSearches: [],
        };
    }
    if (preferences.mandalaView.selectedCustomLayout === undefined) {
        preferences.mandalaView.selectedCustomLayout = null;
    }
    if (
        !Number.isInteger(preferences.mandalaView.nx9RowsPerPage) ||
        preferences.mandalaView.nx9RowsPerPage < 1
    ) {
        preferences.mandalaView.nx9RowsPerPage = DEFAULT_NX9_ROWS_PER_PAGE;
    }
    return preferences.mandalaView;
};

const sameSections = (a: string[], b: string[]) =>
    a.length === b.length && a.every((value, index) => value === b[index]);

const settingsHandlers: Record<string, SettingsActionHandler> = {
    'settings/documents/delete-document-preferences': (store, action) => {
        if (action.type !== 'settings/documents/delete-document-preferences')
            return;
        delete store.documents[action.payload.path];
    },
    'settings/documents/set-view-type': (store, action) => {
        if (action.type !== 'settings/documents/set-view-type') return;
        const preferences = getOrCreateDocumentPreferences(
            store,
            action.payload.path,
        );
        preferences.viewType = action.payload.type;
    },
    'settings/document/persist-active-section': (store, action) => {
        if (action.type !== 'settings/document/persist-active-section') return;
        const preferences = getOrCreateDocumentPreferences(
            store,
            action.payload.path,
        );
        preferences.activeSection = action.payload.sectionNumber;
    },
    'settings/documents/persist-mandala-view-state': (store, action) => {
        if (action.type !== 'settings/documents/persist-mandala-view-state')
            return;
        const preferences = getOrCreateDocumentPreferences(
            store,
            action.payload.path,
        );
        const mandalaView = getOrCreateMandalaViewPreferences(preferences);
        mandalaView.gridOrientation = action.payload.gridOrientation;
        mandalaView.selectedLayoutId = action.payload.selectedLayoutId;
        mandalaView.selectedCustomLayout =
            action.payload.selectedCustomLayout ?? null;
        mandalaView.lastActiveSection = action.payload.lastActiveSection;
        mandalaView.subgridTheme = action.payload.subgridTheme;
        if ('showDetailSidebarDesktop' in action.payload) {
            mandalaView.showDetailSidebarDesktop =
                action.payload.showDetailSidebarDesktop ?? null;
        }
        if ('showDetailSidebarMobile' in action.payload) {
            mandalaView.showDetailSidebarMobile =
                action.payload.showDetailSidebarMobile ?? null;
        }
        const nx9RowsPerPage = action.payload.nx9RowsPerPage;
        if (
            typeof nx9RowsPerPage === 'number' &&
            Number.isInteger(nx9RowsPerPage) &&
            nx9RowsPerPage >= 1
        ) {
            mandalaView.nx9RowsPerPage = nx9RowsPerPage;
        }
        if (
            action.payload.weekPlanLayout === 'grid' ||
            action.payload.weekPlanLayout === 'calendar'
        ) {
            mandalaView.weekPlanLayout = action.payload.weekPlanLayout;
        }
        if (Array.isArray(action.payload.weekCalendarSlots)) {
            mandalaView.weekCalendarSlots = normalizeWeekPlanCalendarSlots(
                action.payload.weekCalendarSlots,
            );
        }
    },
    'settings/documents/persist-day-plan-comparison': (store, action) => {
        if (action.type !== 'settings/documents/persist-day-plan-comparison')
            return;
        const { path, mode, locked } = action.payload;
        const preferences = getOrCreateMandalaViewPreferences(
            getOrCreateDocumentPreferences(store, path),
        );
        if (mode !== undefined) preferences.dayPlanComparisonMode = mode;
        if (locked !== undefined) preferences.dayPlanComparisonLocked = locked;
    },
    'settings/documents/persist-mandala-pinned-sections': (store, action) => {
        if (
            action.type !== 'settings/documents/persist-mandala-pinned-sections'
        ) {
            return;
        }
        const preferences = getOrCreateDocumentPreferences(
            store,
            action.payload.path,
        );
        const normalized = normalizeSectionIds(action.payload.sections);
        const mandalaView = getOrCreateMandalaViewPreferences(preferences);
        const current = normalizeSectionIdsFromUnknown(
            mandalaView.pinnedSections,
        );
        if (sameSections(current, normalized)) return;
        mandalaView.pinnedSections = normalized;
    },
    'settings/documents/persist-mandala-section-colors': (store, action) => {
        if (action.type !== 'settings/documents/persist-mandala-section-colors')
            return;
        const preferences = getOrCreateDocumentPreferences(
            store,
            action.payload.path,
        );
        const normalized = normalizeSectionColorAssignments(action.payload.map);
        const mandalaView = getOrCreateMandalaViewPreferences(preferences);
        const current = normalizeSectionColorAssignments(
            mandalaView.sectionColors,
        );
        if (JSON.stringify(current) === JSON.stringify(normalized)) return;
        mandalaView.sectionColors = normalized;
    },
    'settings/documents/add-saved-search': (store, action) => {
        if (action.type !== 'settings/documents/add-saved-search') return;
        const search = normalizeSavedSearch(action.payload.search);
        if (!search) return;
        const preferences = getOrCreateDocumentPreferences(
            store,
            action.payload.path,
        );
        const mandalaView = getOrCreateMandalaViewPreferences(preferences);
        const searches = normalizeSavedSearches(mandalaView.savedSearches);
        if (
            searches.some(
                (item) =>
                    getSavedSearchKey(item.query) ===
                    getSavedSearchKey(search.query),
            )
        ) {
            return;
        }
        mandalaView.savedSearches = [...searches, search];
    },
    'settings/documents/remove-saved-search': (store, action) => {
        if (action.type !== 'settings/documents/remove-saved-search') return;
        const preferences = getOrCreateDocumentPreferences(
            store,
            action.payload.path,
        );
        const mandalaView = getOrCreateMandalaViewPreferences(preferences);
        const key = getSavedSearchKey(action.payload.query);
        mandalaView.savedSearches = normalizeSavedSearches(
            mandalaView.savedSearches,
        ).filter((item) => getSavedSearchKey(item.query) !== key);
    },
    'settings/documents/update-document-path': (store, action) => {
        if (action.type !== 'settings/documents/update-document-path') return;
        const preferences = store.documents[action.payload.oldPath];
        delete store.documents[action.payload.oldPath];
        store.documents[action.payload.newPath] = preferences;
    },
    'settings/hotkeys/update-custom-hotkeys': (store, action) => {
        if (action.type !== 'settings/hotkeys/update-custom-hotkeys') return;
        store.hotkeys.customHotkeys = action.payload.customHotkeys;
    },
    'settings/view/theme/set-font-size': (store, action) => {
        if (action.type !== 'settings/view/theme/set-font-size') return;
        store.view.fontSize = action.payload.fontSize;
    },
    'settings/view/theme/set-h1-font-size': (store, action) => {
        if (action.type !== 'settings/view/theme/set-h1-font-size') return;
        store.view.h1FontSize_em = action.payload.fontSize_em;
    },
    'settings/view/font-size/set-3x3-desktop': (store, action) => {
        if (action.type !== 'settings/view/font-size/set-3x3-desktop') return;
        store.view.mandalaFontSize3x3Desktop = action.payload.fontSize;
    },
    'settings/view/font-size/set-3x3-mobile': (store, action) => {
        if (action.type !== 'settings/view/font-size/set-3x3-mobile') return;
        store.view.mandalaFontSize3x3Mobile = action.payload.fontSize;
    },
    'settings/view/font-size/set-9x9-desktop': (store, action) => {
        if (action.type !== 'settings/view/font-size/set-9x9-desktop') return;
        store.view.mandalaFontSize9x9Desktop = action.payload.fontSize;
    },
    'settings/view/font-size/set-9x9-mobile': (store, action) => {
        if (action.type !== 'settings/view/font-size/set-9x9-mobile') return;
        store.view.mandalaFontSize9x9Mobile = action.payload.fontSize;
    },
    'settings/view/font-size/set-7x9-desktop': (store, action) => {
        if (action.type !== 'settings/view/font-size/set-7x9-desktop') return;
        store.view.mandalaFontSize7x9Desktop = action.payload.fontSize;
    },
    'settings/view/font-size/set-7x9-mobile': (store, action) => {
        if (action.type !== 'settings/view/font-size/set-7x9-mobile') return;
        store.view.mandalaFontSize7x9Mobile = action.payload.fontSize;
    },
    'settings/view/font-size/set-sidebar-desktop': (store, action) => {
        if (action.type !== 'settings/view/font-size/set-sidebar-desktop')
            return;
        store.view.mandalaFontSizeSidebarDesktop = action.payload.fontSize;
    },
    'settings/view/font-size/set-sidebar-mobile': (store, action) => {
        if (action.type !== 'settings/view/font-size/set-sidebar-mobile')
            return;
        store.view.mandalaFontSizeSidebarMobile = action.payload.fontSize;
    },
    'settings/view/font-size/set-cell-preview-desktop': (store, action) => {
        if (action.type !== 'settings/view/font-size/set-cell-preview-desktop')
            return;
        store.view.mandalaCellPreviewFontSizeDesktop = action.payload.fontSize;
    },
    'settings/view/font-size/set-cell-preview-mobile': (store, action) => {
        if (action.type !== 'settings/view/font-size/set-cell-preview-mobile')
            return;
        store.view.mandalaCellPreviewFontSizeMobile = action.payload.fontSize;
    },
    'settings/view/theme/set-container-bg-color': (store, action) => {
        if (action.type !== 'settings/view/theme/set-container-bg-color')
            return;
        store.view.theme.containerBg = action.payload.backgroundColor;
    },
    'settings/view/theme/set-active-branch-bg-color': (store, action) => {
        if (action.type !== 'settings/view/theme/set-active-branch-bg-color')
            return;
        store.view.theme.activeBranchBg = action.payload.backgroundColor;
    },
    'settings/view/layout/set-card-width': (store, action) => {
        if (action.type !== 'settings/view/layout/set-card-width') return;
        store.view.cardWidth = action.payload.width;
    },
    'settings/view/layout/set-min-card-height': (store, action) => {
        if (action.type !== 'settings/view/layout/set-min-card-height') return;
        store.view.minimumCardHeight = action.payload.height;
    },
    'settings/view/layout/set-limit-card-height': (store, action) => {
        if (action.type !== 'settings/view/layout/set-limit-card-height')
            return;
        store.view.limitPreviewHeight = action.payload.limit;
    },
    'settings/documents/remove-stale-documents': (store, action) => {
        if (action.type !== 'settings/documents/remove-stale-documents') return;
        store.documents = { ...action.payload.documents };
    },
    'settings/view/set-zoom-level': (store, action) => {
        if (action.type !== 'settings/view/set-zoom-level') return;
        changeZoomLevel(store, action.payload);
    },
    'view/left-sidebar/toggle': (store, action) => {
        if (action.type !== 'view/left-sidebar/toggle') return;
        store.view.showLeftSidebar = !store.view.showLeftSidebar;
    },
    'settings/view/toggle-horizontal-scrolling-mode': (store, action) => {
        if (action.type !== 'settings/view/toggle-horizontal-scrolling-mode')
            return;
        store.view.scrolling.centerActiveNodeH =
            !store.view.scrolling.centerActiveNodeH;
        store.view.scrolling = {
            ...store.view.scrolling,
        };
    },
    'settings/view/toggle-vertical-scrolling-mode': (store, action) => {
        if (action.type !== 'settings/view/toggle-vertical-scrolling-mode')
            return;
        store.view.scrolling.centerActiveNodeV =
            !store.view.scrolling.centerActiveNodeV;
        store.view.scrolling = {
            ...store.view.scrolling,
        };
    },
    'settings/view/layout/set-cards-gap': (store, action) => {
        if (action.type !== 'settings/view/layout/set-cards-gap') return;
        store.view.cardsGap = action.payload.gap;
    },
    'view/left-sidebar/set-width': (store, action) => {
        if (action.type !== 'view/left-sidebar/set-width') return;
        if (action.payload.width > 0) {
            store.view.leftSidebarWidth = action.payload.width;
        }
    },
    'view/left-sidebar/set-active-tab': (store, action) => {
        if (action.type !== 'view/left-sidebar/set-active-tab') return;
        store.view.leftSidebarActiveTab = 'pinned-cards';
    },
    'view/modes/gap-between-cards/toggle': (store, action) => {
        if (action.type !== 'view/modes/gap-between-cards/toggle') return;
        store.view.applyGapBetweenCards = !store.view.applyGapBetweenCards;
    },
    'settings/view/mandala/toggle-mode': (store, action) => {
        if (action.type !== 'settings/view/mandala/toggle-mode') return;
        const canUse9x9 = store.view.enable9x9View ?? true;
        const canUseNx9 = store.view.enableNx9View ?? true;
        store.view.mandalaMode =
            store.view.mandalaMode === '3x3'
                ? canUse9x9
                    ? '9x9'
                    : canUseNx9
                      ? 'nx9'
                      : '3x3'
                : store.view.mandalaMode === '9x9'
                  ? canUseNx9
                      ? 'nx9'
                      : '3x3'
                  : store.view.mandalaMode === 'nx9'
                    ? '3x3'
                    : '3x3';
    },
    'settings/view/mandala/set-mode': (store, action) => {
        if (action.type !== 'settings/view/mandala/set-mode') return;
        store.view.mandalaMode = action.payload.mode;
    },
    'view/mandala-detail-sidebar/set-width': (store, action) => {
        if (action.type !== 'view/mandala-detail-sidebar/set-width') return;
        if (action.payload.width > 0) {
            store.view.mandalaDetailSidebarWidth = action.payload.width;
        }
    },
    'settings/view/theme/set-inactive-node-opacity': (store, action) => {
        if (action.type !== 'settings/view/theme/set-inactive-node-opacity')
            return;
        store.view.theme.inactiveNodeOpacity = action.payload.opacity;
    },
    'settings/view/theme/set-active-branch-color': (store, action) => {
        if (action.type !== 'settings/view/theme/set-active-branch-color')
            return;
        if (action.payload.color) {
            store.view.theme.activeBranchColor = action.payload.color;
        } else {
            delete store.view.theme.activeBranchColor;
        }
    },
    'settings/hotkeys/set-custom-hotkey': (store, action) => {
        if (action.type !== 'settings/hotkeys/set-custom-hotkey') return;
        const customHotkey =
            store.hotkeys.customHotkeys[action.payload.command];
        if (!customHotkey) {
            store.hotkeys.customHotkeys[action.payload.command] = {
                [action.payload.type]: action.payload.hotkey,
            };
            return;
        }
        customHotkey[action.payload.type] = {
            ...customHotkey[action.payload.type],
            ...action.payload.hotkey,
        };
        store.hotkeys.customHotkeys = { ...store.hotkeys.customHotkeys };
    },
    'settings/hotkeys/reset-custom-hotkey': (store, action) => {
        if (action.type !== 'settings/hotkeys/reset-custom-hotkey') return;
        const customHotkey =
            store.hotkeys.customHotkeys[action.payload.command];
        if (customHotkey) {
            delete customHotkey[action.payload.type];
        }
        store.hotkeys.customHotkeys = { ...store.hotkeys.customHotkeys };
    },
    'settings/hotkeys/apply-preset': (store, action) => {
        if (action.type !== 'settings/hotkeys/apply-preset') return;
        const preset = action.payload.preset;
        for (const command of Object.keys(preset) as CommandName[]) {
            const customHotkeys = preset[command];
            if (!customHotkeys) continue;
            const hotkeys = store.hotkeys.customHotkeys[command] ?? {};
            if (customHotkeys.primary) {
                hotkeys.primary = customHotkeys.primary;
            }
            if (customHotkeys.secondary) {
                hotkeys.secondary = customHotkeys.secondary;
            }
            store.hotkeys.customHotkeys[command] = hotkeys;
        }
        store.hotkeys.customHotkeys = {
            ...store.hotkeys.customHotkeys,
        };
    },
    'settings/hotkeys/reset-all': (store, action) => {
        if (action.type !== 'settings/hotkeys/reset-all') return;
        store.hotkeys.customHotkeys = {};
    },
    'settings/hotkeys/toggle-editor-state': (store, action) => {
        if (action.type !== 'settings/hotkeys/toggle-editor-state') return;
        toggleEditorState(store, action);
    },
    'settings/hotkeys/set-blank': (store, action) => {
        if (action.type !== 'settings/hotkeys/set-blank') return;
        setHotkeyAsBlank(store, action);
    },
    'settings/view/set-mandala-embed-debug': (store, action) => {
        if (action.type !== 'settings/view/set-mandala-embed-debug') return;
        store.view.mandalaEmbedDebug = action.payload.enabled;
    },
    'settings/view/vertical-toolbar/set-hidden-button': (store, action) => {
        if (action.type !== 'settings/view/vertical-toolbar/set-hidden-button')
            return;
        if (action.payload.hide) {
            store.view.hiddenVerticalToolbarButtons = Array.from(
                new Set([
                    ...store.view.hiddenVerticalToolbarButtons,
                    action.payload.id,
                ]),
            );
            return;
        }
        store.view.hiddenVerticalToolbarButtons =
            store.view.hiddenVerticalToolbarButtons.filter(
                (b) => b !== action.payload.id,
            );
    },
    'settings/view/toggle-hidden-card-info': (store, action) => {
        if (action.type !== 'settings/view/toggle-hidden-card-info') return;
        store.view.showHiddenCardInfo = !store.view.showHiddenCardInfo;
    },
    'settings/view/detail-sidebar/set-preview-mode': (store, action) => {
        if (action.type !== 'settings/view/detail-sidebar/set-preview-mode')
            return;
        if (Platform.isMobile) {
            store.view.detailSidebarPreviewModeMobile = action.payload.mode;
            return;
        }
        store.view.detailSidebarPreviewModeDesktop = action.payload.mode;
    },
    'settings/view/toggle-3x3-subgrid-nav-buttons-desktop': (store, action) => {
        if (
            action.type !==
            'settings/view/toggle-3x3-subgrid-nav-buttons-desktop'
        ) {
            return;
        }
        store.view.show3x3SubgridNavButtonsDesktop = !(
            store.view.show3x3SubgridNavButtonsDesktop ?? true
        );
    },
    'settings/view/toggle-3x3-subgrid-nav-buttons-mobile': (store, action) => {
        if (
            action.type !==
            'settings/view/toggle-3x3-subgrid-nav-buttons-mobile'
        ) {
            return;
        }
        store.view.show3x3SubgridNavButtonsMobile = !(
            store.view.show3x3SubgridNavButtonsMobile ?? true
        );
    },
    'settings/view/toggle-9x9-parallel-nav-buttons-desktop': (
        store,
        action,
    ) => {
        if (
            action.type !==
            'settings/view/toggle-9x9-parallel-nav-buttons-desktop'
        ) {
            return;
        }
        store.view.show9x9ParallelNavButtonsDesktop = !(
            store.view.show9x9ParallelNavButtonsDesktop ?? true
        );
    },
    'settings/view/toggle-9x9-parallel-nav-buttons-mobile': (store, action) => {
        if (
            action.type !==
            'settings/view/toggle-9x9-parallel-nav-buttons-mobile'
        ) {
            return;
        }
        store.view.show9x9ParallelNavButtonsMobile = !(
            store.view.show9x9ParallelNavButtonsMobile ?? true
        );
    },
    'settings/view/toggle-day-plan-today-button-desktop': (store, action) => {
        if (
            action.type !== 'settings/view/toggle-day-plan-today-button-desktop'
        ) {
            return;
        }
        store.view.showDayPlanTodayButtonDesktop = !(
            store.view.showDayPlanTodayButtonDesktop ?? true
        );
    },
    'settings/view/toggle-day-plan-today-button-mobile': (store, action) => {
        if (
            action.type !== 'settings/view/toggle-day-plan-today-button-mobile'
        ) {
            return;
        }
        store.view.showDayPlanTodayButtonMobile = !(
            store.view.showDayPlanTodayButtonMobile ?? true
        );
    },
    'settings/view/toggle-cell-quick-preview-dialog-desktop': (
        store,
        action,
    ) => {
        if (
            action.type !==
            'settings/view/toggle-cell-quick-preview-dialog-desktop'
        ) {
            return;
        }
        store.view.showCellQuickPreviewDialogDesktop = !(
            store.view.showCellQuickPreviewDialogDesktop ?? true
        );
    },
    'settings/view/toggle-cell-quick-preview-dialog-mobile': (
        store,
        action,
    ) => {
        if (
            action.type !==
            'settings/view/toggle-cell-quick-preview-dialog-mobile'
        ) {
            return;
        }
        store.view.showCellQuickPreviewDialogMobile = !(
            store.view.showCellQuickPreviewDialogMobile ?? false
        );
    },
    'settings/view/context-menu-copy-link/set-visibility': (store, action) => {
        if (
            action.type !==
            'settings/view/context-menu-copy-link/set-visibility'
        ) {
            return;
        }
        if (Platform.isMobile) {
            const current = normalizeContextMenuCopyLinkVisibility(
                store.view.contextMenuCopyLinkVisibilityMobile,
            );
            store.view.contextMenuCopyLinkVisibilityMobile = {
                ...current,
                [action.payload.variant]: action.payload.visible,
            };
            return;
        }
        const current = normalizeContextMenuCopyLinkVisibility(
            store.view.contextMenuCopyLinkVisibilityDesktop,
        );
        store.view.contextMenuCopyLinkVisibilityDesktop = {
            ...current,
            [action.payload.variant]: action.payload.visible,
        };
    },
    'settings/general/set-interface-language': (store, action) => {
        if (action.type !== 'settings/general/set-interface-language') return;
        store.general.interfaceLanguage = normalizeInterfaceLanguage(
            action.payload.language,
        );
    },
    'settings/general/set-link-pane-type': (store, action) => {
        if (action.type !== 'settings/general/set-link-pane-type') return;
        store.general.linkPaneType = action.payload.position;
    },
    'settings/general/set-mandala-templates-file-path': (store, action) => {
        if (action.type !== 'settings/general/set-mandala-templates-file-path')
            return;
        store.general.mandalaTemplatesFilePath = action.payload.path;
    },
    'settings/view/set-mobile-edit-font-size-offset': (store, action) => {
        if (action.type !== 'settings/view/set-mobile-edit-font-size-offset')
            return;
        store.view.mobileEditFontSizeOffset = action.payload.offset;
    },
    'settings/view/toggle-9x9-title-only': (store, action) => {
        if (action.type !== 'settings/view/toggle-9x9-title-only') return;
        store.view.show9x9TitleOnly = !store.view.show9x9TitleOnly;
    },
    'settings/view/toggle-square-layout': (store, action) => {
        if (action.type !== 'settings/view/toggle-square-layout') return;
        store.view.squareLayout = !store.view.squareLayout;
    },
    'settings/view/set-core-section-max': (store, action) => {
        if (action.type !== 'settings/view/set-core-section-max') return;
        store.view.coreSectionMax = action.payload.max;
    },
    'settings/view/set-subgrid-max-depth': (store, action) => {
        if (action.type !== 'settings/view/set-subgrid-max-depth') return;
        store.view.subgridMaxDepth = action.payload.depth;
    },
    'settings/view/toggle-cell-format-preset': (store, action) => {
        if (action.type !== 'settings/view/toggle-cell-format-preset') return;
        store.view.enableCellFormatPreset = !store.view.enableCellFormatPreset;
    },
    'settings/view/set-new-file-cell-format': (store, action) => {
        if (action.type !== 'settings/view/set-new-file-cell-format') return;
        store.view.newFileCellFormat = {
            enabled: action.payload.config.enabled,
            levels: Object.fromEntries(
                Object.entries(action.payload.config.levels).map(
                    ([depth, rule]) => [depth, { ...rule }],
                ),
            ),
            deeper: { ...action.payload.config.deeper },
        };
    },
    'settings/view/toggle-9x9-view': (store, action) => {
        if (action.type !== 'settings/view/toggle-9x9-view') return;
        store.view.enable9x9View = !(store.view.enable9x9View ?? true);
    },
    'settings/view/toggle-nx9-view': (store, action) => {
        if (action.type !== 'settings/view/toggle-nx9-view') return;
        store.view.enableNx9View = !(store.view.enableNx9View ?? true);
    },
    'settings/view/toggle-white-theme': (store, action) => {
        if (action.type !== 'settings/view/toggle-white-theme') return;
        store.view.whiteThemeMode = !store.view.whiteThemeMode;
    },
    'settings/view/mandala/set-grid-orientation': (store, action) => {
        if (action.type !== 'settings/view/mandala/set-grid-orientation')
            return;
        store.view.mandalaGridOrientation = action.payload.orientation;
        if (action.payload.orientation === 'left-to-right') {
            store.view.mandalaGridSelectedLayoutId = 'builtin:left-to-right';
        } else if (action.payload.orientation === 'south-start') {
            store.view.mandalaGridSelectedLayoutId = 'builtin:south-start';
        } else if (action.payload.orientation === 'clockwise') {
            store.view.mandalaGridSelectedLayoutId = 'builtin:clockwise';
        }
    },
    'settings/view/mandala/select-grid-layout': (store, action) => {
        if (action.type !== 'settings/view/mandala/select-grid-layout') return;
        store.view.mandalaGridSelectedLayoutId = action.payload.layoutId;
        store.view.mandalaGridOrientation = layoutIdToOrientation(
            action.payload.layoutId,
        );
    },
    'settings/view/mandala/add-custom-grid-layout': (store, action) => {
        if (action.type !== 'settings/view/mandala/add-custom-grid-layout')
            return;
        const currentLayouts = normalizeMandalaCustomLayouts(
            store.view.mandalaGridCustomLayouts,
        );
        const nextLayout: MandalaCustomLayout = {
            id: action.payload.layout.id,
            name: action.payload.layout.name.trim() || '未命名布局',
            pattern: normalizeCustomMandalaPattern(
                action.payload.layout.pattern,
            ),
        };
        store.view.mandalaGridCustomLayouts = [...currentLayouts, nextLayout];
    },
    'settings/view/mandala/create-custom-grid-layout': (store, action) => {
        if (action.type !== 'settings/view/mandala/create-custom-grid-layout')
            return;
        const currentLayouts = normalizeMandalaCustomLayouts(
            store.view.mandalaGridCustomLayouts,
        );
        const nextLayout: MandalaCustomLayout = {
            id: action.payload.layout.id,
            name: action.payload.layout.name.trim() || '未命名布局',
            pattern: normalizeCustomMandalaPattern(
                action.payload.layout.pattern,
            ),
        };
        store.view.mandalaGridCustomLayouts = [...currentLayouts, nextLayout];
    },
    'settings/view/mandala/update-custom-grid-layout': (store, action) => {
        if (action.type !== 'settings/view/mandala/update-custom-grid-layout')
            return;
        store.view.mandalaGridCustomLayouts = normalizeMandalaCustomLayouts(
            store.view.mandalaGridCustomLayouts,
        ).map((layout) =>
            layout.id === action.payload.id
                ? {
                      ...layout,
                      name: action.payload.name.trim() || '未命名布局',
                      pattern: normalizeCustomMandalaPattern(
                          action.payload.pattern,
                      ),
                  }
                : layout,
        );
    },
    'settings/view/mandala/delete-custom-grid-layout': (store, action) => {
        if (action.type !== 'settings/view/mandala/delete-custom-grid-layout')
            return;
        store.view.mandalaGridCustomLayouts = normalizeMandalaCustomLayouts(
            store.view.mandalaGridCustomLayouts,
        ).filter((layout) => layout.id !== action.payload.id);
        if (store.view.mandalaGridSelectedLayoutId === action.payload.id) {
            store.view.mandalaGridSelectedLayoutId = 'builtin:left-to-right';
            store.view.mandalaGridOrientation = 'left-to-right';
        }
    },
    'settings/view/mandala/toggle-a4-mode': (store, action) => {
        if (action.type !== 'settings/view/mandala/toggle-a4-mode') return;
        store.view.mandalaA4Mode = !store.view.mandalaA4Mode;
    },
    'settings/view/mandala/set-a4-orientation': (store, action) => {
        if (action.type !== 'settings/view/mandala/set-a4-orientation') return;
        store.view.mandalaA4Orientation = action.payload.orientation;
    },
    'settings/view/mandala/set-background-mode': (store, action) => {
        if (action.type !== 'settings/view/mandala/set-background-mode') return;
        store.view.mandalaBackgroundMode = action.payload.mode;
    },
    'settings/view/mandala/set-border-opacity': (store, action) => {
        if (action.type !== 'settings/view/mandala/set-border-opacity') return;
        store.view.mandalaGridBorderOpacity = action.payload.opacity;
    },
    'settings/view/mandala/set-grid-highlight-color': (store, action) => {
        if (action.type !== 'settings/view/mandala/set-grid-highlight-color') {
            return;
        }
        if (action.payload.color) {
            store.view.mandalaGridHighlightColor = action.payload.color;
        } else {
            delete store.view.mandalaGridHighlightColor;
        }
    },
    'settings/view/mandala/set-grid-highlight-width': (store, action) => {
        if (action.type !== 'settings/view/mandala/set-grid-highlight-width') {
            return;
        }
        store.view.mandalaGridHighlightWidth = action.payload.width;
    },
    'settings/view/mandala/set-color-indicator-opacity': (store, action) => {
        if (action.type !== 'settings/view/mandala/set-color-indicator-opacity')
            return;
        store.view.mandalaColorIndicatorOpacity = action.payload.opacity;
    },
    'settings/view/mandala/set-section-color-opacity': (store, action) => {
        if (action.type !== 'settings/view/mandala/set-section-color-opacity')
            return;
        store.view.mandalaSectionColorOpacity = action.payload.opacity;
    },
    'settings/view/mandala/set-last-export-preset': (store, action) => {
        if (action.type !== 'settings/view/mandala/set-last-export-preset')
            return;
        store.view.lastExportPreset = action.payload.preset;
    },
    'settings/general/set-day-plan-enabled': (store, action) => {
        if (action.type !== 'settings/general/set-day-plan-enabled') return;
        store.general.dayPlanEnabled = action.payload.enabled;
    },
    'settings/general/set-week-plan-enabled': (store, action) => {
        if (action.type !== 'settings/general/set-week-plan-enabled') return;
        store.general.weekPlanEnabled = action.payload.enabled;
    },
    'settings/general/set-week-plan-compact-mode': (store, action) => {
        if (action.type !== 'settings/general/set-week-plan-compact-mode')
            return;
        store.general.weekPlanCompactMode = action.payload.enabled;
    },
    'settings/general/set-week-start': (store, action) => {
        if (action.type !== 'settings/general/set-week-start') return;
        store.general.weekStart = action.payload.weekStart;
    },
    'settings/general/set-day-plan-date-heading-format': (store, action) => {
        if (
            action.type !== 'settings/general/set-day-plan-date-heading-format'
        ) {
            return;
        }
        store.general.dayPlanDateHeadingFormat = action.payload.format;
    },
    'settings/general/set-day-plan-date-heading-custom-template': (
        store,
        action,
    ) => {
        if (
            action.type !==
            'settings/general/set-day-plan-date-heading-custom-template'
        ) {
            return;
        }
        store.general.dayPlanDateHeadingCustomTemplate =
            action.payload.template;
    },
};

const updateState = (store: Settings, action: SettingsActions) => {
    const handler = settingsHandlers[action.type];
    if (handler) {
        handler(store, action);
    }
};

export const settingsReducer = (
    store: Settings,
    action: SettingsActions,
): Settings => {
    updateState(store, action);
    return store;
};
