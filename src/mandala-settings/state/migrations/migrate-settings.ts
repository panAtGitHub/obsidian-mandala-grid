import { DEFAULT_MANDALA_GRID_HIGHLIGHT_WIDTH } from 'src/mandala-settings/state/default-settings';
import { normalizeInterfaceLanguage } from 'src/lang/interface-language';
import {
    DEFAULT_MANDALA_CELL_PREVIEW_FONT_SIZE_DESKTOP,
    DEFAULT_MANDALA_CELL_PREVIEW_FONT_SIZE_MOBILE,
} from 'src/mandala-settings/state/default-settings';
import { Settings_0_5_4 } from 'src/mandala-settings/state/migrations/old-settings-type';
import {
    DEFAULT_NX9_ROWS_PER_PAGE,
    MandalaCustomLayout,
    MandalaGridOrientation,
    Settings,
} from 'src/mandala-settings/state/settings-type';
import {
    BUILTIN_MANDALA_LAYOUT_IDS,
    layoutIdToOrientation,
    legacyOrientationToLayoutId,
    normalizeMandalaCustomLayouts,
    resolveMandalaLayoutId,
} from 'src/mandala-display/logic/grid-layout';
import { normalizeWeekPlanCalendarSlots } from 'src/stores/view/view-state-type';
import { normalizeSavedSearches } from 'src/mandala-settings/state/saved-searches';

const VALID_GRID_ORIENTATIONS = new Set([
    'clockwise',
    'south-start',
    'left-to-right',
    'custom',
]);

const isMandalaGridOrientation = (
    value: unknown,
): value is MandalaGridOrientation =>
    typeof value === 'string' && VALID_GRID_ORIENTATIONS.has(value);

const normalizeSectionIds = (sections: unknown) => {
    if (!Array.isArray(sections)) return [];
    const values = (sections as unknown[])
        .map((section) =>
            typeof section === 'number' ? String(section) : section,
        )
        .filter((section): section is string => typeof section === 'string');
    return Array.from(new Set(values));
};

const normalizeSectionColors = (value: unknown) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const result: Record<string, string[]> = {};
    for (const [key, sections] of Object.entries(value)) {
        const normalized = normalizeSectionIds(sections);
        if (normalized.length > 0) {
            result[key] = normalized;
        }
    }
    return result;
};

const createDefaultMandalaView = () => ({
    gridOrientation: null as MandalaGridOrientation | null,
    selectedLayoutId: null as string | null,
    selectedCustomLayout: null as MandalaCustomLayout | null,
    lastActiveSection: null as string | null,
    subgridTheme: null as string | null,
    nx9RowsPerPage: DEFAULT_NX9_ROWS_PER_PAGE,
    showDetailSidebarDesktop: null as boolean | null,
    showDetailSidebarMobile: null as boolean | null,
    pinnedSections: [] as string[],
    sectionColors: {} as Record<string, string[]>,
    savedSearches: [],
});

const normalizeDocumentSelectedLayoutId = (
    value: unknown,
    legacyOrientation: MandalaGridOrientation | null,
    customLayouts: Settings['view']['mandalaGridCustomLayouts'],
) => {
    if (typeof value === 'string' && value.trim().length > 0) {
        return resolveMandalaLayoutId(value, customLayouts);
    }
    const legacyLayoutId = legacyOrientationToLayoutId(legacyOrientation);
    return legacyLayoutId ?? null;
};

const normalizeSelectedCustomLayout = (
    value: unknown,
    selectedLayoutId: string | null,
): MandalaCustomLayout | null => {
    if (!selectedLayoutId?.startsWith('custom:')) return null;
    if (!value || typeof value !== 'object' || Array.isArray(value))
        return null;
    const raw = value as Record<string, unknown>;
    const id =
        typeof raw.id === 'string' && raw.id.trim().length > 0
            ? raw.id.trim()
            : selectedLayoutId;
    if (id !== selectedLayoutId) return null;
    const name =
        typeof raw.name === 'string' && raw.name.trim().length > 0
            ? raw.name.trim()
            : '未命名布局';
    return {
        id,
        name,
        pattern:
            normalizeMandalaCustomLayouts([raw])[0]?.pattern ?? '123405678',
    };
};

export const migrateSettings = (settings: Settings | Settings_0_5_4) => {
    const general = (settings as Settings).general;
    general.interfaceLanguage = normalizeInterfaceLanguage(
        general.interfaceLanguage,
    );
    const settingsViewRecord = settings.view as Record<string, unknown>;
    const normalizedCustomLayouts = normalizeMandalaCustomLayouts(
        settingsViewRecord.mandalaGridCustomLayouts,
    );
    for (const [path, pref] of Object.entries(settings.documents)) {
        if (typeof pref === 'boolean') {
            settings.documents[path] = {
                viewType: 'mandala-grid',
                activeSection: null,
                outline: null,
                mandalaView: createDefaultMandalaView(),
            };
        } else if (pref && typeof pref === 'object') {
            const legacyPref = pref as Settings['documents'][string] & {
                documentFormat?: unknown;
                pinnedSections?: unknown;
                mandalaView?: unknown;
            };
            delete legacyPref.documentFormat;
            legacyPref.outline = null;
            delete legacyPref.pinnedSections;

            const mandalaViewRaw =
                legacyPref.mandalaView &&
                typeof legacyPref.mandalaView === 'object' &&
                !Array.isArray(legacyPref.mandalaView)
                    ? (legacyPref.mandalaView as Record<string, unknown>)
                    : null;
            if (!mandalaViewRaw) {
                legacyPref.mandalaView = createDefaultMandalaView();
            } else {
                const rawLegacyOrientation =
                    typeof mandalaViewRaw.gridOrientation === 'string'
                        ? mandalaViewRaw.gridOrientation
                        : null;
                const legacyOrientation = isMandalaGridOrientation(
                    mandalaViewRaw.gridOrientation,
                )
                    ? mandalaViewRaw.gridOrientation
                    : rawLegacyOrientation === 'bottom-to-top'
                      ? 'left-to-right'
                      : null;
                const selectedLayoutId = normalizeDocumentSelectedLayoutId(
                    mandalaViewRaw.selectedLayoutId,
                    legacyOrientation,
                    normalizedCustomLayouts,
                );
                const { dayPlanComparisonMode, dayPlanComparisonLocked } =
                    mandalaViewRaw;
                legacyPref.mandalaView = {
                    gridOrientation: selectedLayoutId
                        ? layoutIdToOrientation(selectedLayoutId)
                        : legacyOrientation,
                    selectedLayoutId,
                    selectedCustomLayout: normalizeSelectedCustomLayout(
                        mandalaViewRaw.selectedCustomLayout,
                        selectedLayoutId,
                    ),
                    lastActiveSection:
                        typeof mandalaViewRaw.lastActiveSection === 'string'
                            ? mandalaViewRaw.lastActiveSection
                            : null,
                    subgridTheme:
                        typeof mandalaViewRaw.subgridTheme === 'string'
                            ? mandalaViewRaw.subgridTheme
                            : null,
                    ...(mandalaViewRaw.weekPlanLayout === 'grid' ||
                    mandalaViewRaw.weekPlanLayout === 'calendar'
                        ? { weekPlanLayout: mandalaViewRaw.weekPlanLayout }
                        : {}),
                    ...(Array.isArray(mandalaViewRaw.weekCalendarSlots)
                        ? {
                              weekCalendarSlots: normalizeWeekPlanCalendarSlots(
                                  mandalaViewRaw.weekCalendarSlots.filter(
                                      (slot): slot is number =>
                                          typeof slot === 'number',
                                  ),
                              ),
                          }
                        : {}),
                    ...(dayPlanComparisonMode === 'free' ||
                    dayPlanComparisonMode === 'week' ||
                    dayPlanComparisonMode === 'month'
                        ? { dayPlanComparisonMode }
                        : {}),
                    ...(typeof dayPlanComparisonLocked === 'boolean'
                        ? { dayPlanComparisonLocked }
                        : {}),
                    nx9RowsPerPage:
                        typeof mandalaViewRaw.nx9RowsPerPage === 'number' &&
                        Number.isInteger(mandalaViewRaw.nx9RowsPerPage) &&
                        mandalaViewRaw.nx9RowsPerPage >= 1
                            ? mandalaViewRaw.nx9RowsPerPage
                            : DEFAULT_NX9_ROWS_PER_PAGE,
                    showDetailSidebarDesktop:
                        typeof mandalaViewRaw.showDetailSidebarDesktop ===
                        'boolean'
                            ? mandalaViewRaw.showDetailSidebarDesktop
                            : null,
                    showDetailSidebarMobile:
                        typeof mandalaViewRaw.showDetailSidebarMobile ===
                        'boolean'
                            ? mandalaViewRaw.showDetailSidebarMobile
                            : null,
                    pinnedSections: normalizeSectionIds(
                        mandalaViewRaw.pinnedSections,
                    ),
                    sectionColors: normalizeSectionColors(
                        mandalaViewRaw.sectionColors,
                    ),
                    savedSearches: normalizeSavedSearches(
                        mandalaViewRaw.savedSearches,
                    ),
                };
            }
        }
    }

    if ('backup' in settings) {
        const settingsWithBackup = settings as unknown as Settings & {
            backup?: unknown;
        };
        delete settingsWithBackup.backup;
    }
    const settingsWithLegacyRoot = settings as unknown as Settings & {
        styleRules?: unknown;
    };
    delete settingsWithLegacyRoot.styleRules;

    const viewSettings = settings.view as {
        showMandalaDetailSidebar?: boolean;
        showMandalaDetailSidebarDesktop?: boolean;
        showMandalaDetailSidebarMobile?: boolean;
        detailSidebarPreviewMode?: unknown;
        detailSidebarPreviewModeDesktop?: 'rendered' | 'source';
        detailSidebarPreviewModeMobile?: 'rendered' | 'source';
        maintainEditMode?: unknown;
        mandalaA4Mode?: boolean;
        mandalaA4Orientation?: 'portrait' | 'landscape';
        mandalaBackgroundMode?: 'none' | 'custom' | 'gray';
        mandalaGridBorderOpacity?: number;
        mandalaGridHighlightColor?: unknown;
        mandalaGridHighlightWidth?: number;
        mandalaGridOrientation?: MandalaGridOrientation;
        mandalaGridSelectedLayoutId?: unknown;
        mandalaGridCustomLayouts?: unknown;
        mandalaShowSectionColors?: boolean;
        mandalaSectionColorOpacity?: number;
        mandalaColorIndicatorOpacity?: number;
        mandalaFontSize7x9Desktop?: number;
        mandalaFontSize7x9Mobile?: number;
        mandalaCellPreviewFontSizeDesktop?: number;
        mandalaCellPreviewFontSizeMobile?: number;
        mandalaGrayBackground?: boolean;
        show3x3SubgridNavButtons?: boolean;
        show9x9ParallelNavButtons?: boolean;
        show3x3SubgridNavButtonsDesktop?: boolean;
        show3x3SubgridNavButtonsMobile?: boolean;
        show9x9ParallelNavButtonsDesktop?: boolean;
        show9x9ParallelNavButtonsMobile?: boolean;
        showCellQuickPreviewDialogDesktop?: boolean;
        showCellQuickPreviewDialogMobile?: boolean;
        leftSidebarActiveTab?: unknown;
    };
    if (typeof viewSettings.showMandalaDetailSidebar === 'boolean') {
        viewSettings.showMandalaDetailSidebarDesktop =
            viewSettings.showMandalaDetailSidebar;
        viewSettings.showMandalaDetailSidebarMobile =
            viewSettings.showMandalaDetailSidebar;
        delete viewSettings.showMandalaDetailSidebar;
    }
    if ('detailSidebarPreviewMode' in viewSettings) {
        delete viewSettings.detailSidebarPreviewMode;
    }
    if ('maintainEditMode' in viewSettings) {
        delete viewSettings.maintainEditMode;
    }
    if (viewSettings.mandalaA4Mode === undefined) {
        viewSettings.mandalaA4Mode = false;
    }
    if (viewSettings.mandalaA4Orientation === undefined) {
        viewSettings.mandalaA4Orientation = 'landscape';
    }
    if (viewSettings.mandalaBackgroundMode === undefined) {
        if (viewSettings.mandalaShowSectionColors) {
            viewSettings.mandalaBackgroundMode = 'custom';
        } else if (viewSettings.mandalaGrayBackground) {
            viewSettings.mandalaBackgroundMode = 'gray';
        } else {
            viewSettings.mandalaBackgroundMode = 'none';
        }
    }
    if (viewSettings.mandalaGridBorderOpacity === undefined) {
        viewSettings.mandalaGridBorderOpacity = 100;
    }
    if (typeof viewSettings.mandalaGridHighlightColor !== 'string') {
        delete viewSettings.mandalaGridHighlightColor;
    }
    if (viewSettings.mandalaGridHighlightWidth === undefined) {
        viewSettings.mandalaGridHighlightWidth =
            DEFAULT_MANDALA_GRID_HIGHLIGHT_WIDTH;
    }
    if (viewSettings.mandalaGridOrientation === undefined) {
        viewSettings.mandalaGridOrientation = 'left-to-right';
    }
    const normalizedViewCustomLayouts = normalizeMandalaCustomLayouts(
        viewSettings.mandalaGridCustomLayouts,
    );
    viewSettings.mandalaGridCustomLayouts = normalizedViewCustomLayouts;
    const legacyViewLayoutId =
        legacyOrientationToLayoutId(viewSettings.mandalaGridOrientation) ??
        BUILTIN_MANDALA_LAYOUT_IDS['left-to-right'];
    const selectedLayoutId =
        typeof viewSettings.mandalaGridSelectedLayoutId === 'string'
            ? resolveMandalaLayoutId(
                  viewSettings.mandalaGridSelectedLayoutId,
                  normalizedViewCustomLayouts,
              )
            : resolveMandalaLayoutId(
                  legacyViewLayoutId,
                  normalizedViewCustomLayouts,
              );
    viewSettings.mandalaGridSelectedLayoutId = selectedLayoutId;
    viewSettings.mandalaGridOrientation =
        layoutIdToOrientation(selectedLayoutId);
    if (viewSettings.mandalaSectionColorOpacity === undefined) {
        viewSettings.mandalaSectionColorOpacity = 100;
    }
    if (viewSettings.mandalaColorIndicatorOpacity === undefined) {
        viewSettings.mandalaColorIndicatorOpacity = 100;
    }
    const generalSettings = (settings as Settings).general as {
        defaultDocumentFormat?: unknown;
        weekPlanEnabled?: unknown;
        weekPlanCompactMode?: unknown;
        weekStart?: unknown;
        dayPlanDateHeadingFormat?: unknown;
        dayPlanDateHeadingCustomTemplate?: unknown;
        dayPlanDateHeadingApplyMode?: unknown;
    };
    delete generalSettings.defaultDocumentFormat;
    if (typeof generalSettings.weekPlanEnabled !== 'boolean') {
        generalSettings.weekPlanEnabled = true;
    }
    if (typeof generalSettings.weekPlanCompactMode !== 'boolean') {
        generalSettings.weekPlanCompactMode = true;
    }
    if (
        generalSettings.weekStart !== 'monday' &&
        generalSettings.weekStart !== 'sunday'
    ) {
        generalSettings.weekStart = 'monday';
    }
    if (
        generalSettings.dayPlanDateHeadingFormat !== 'date-only' &&
        generalSettings.dayPlanDateHeadingFormat !== 'zh-short' &&
        generalSettings.dayPlanDateHeadingFormat !== 'zh-full' &&
        generalSettings.dayPlanDateHeadingFormat !== 'en-short' &&
        generalSettings.dayPlanDateHeadingFormat !== 'custom'
    ) {
        generalSettings.dayPlanDateHeadingFormat = 'zh-short';
    }
    if (typeof generalSettings.dayPlanDateHeadingCustomTemplate !== 'string') {
        generalSettings.dayPlanDateHeadingCustomTemplate = '## {date} {cn}';
    }
    delete generalSettings.dayPlanDateHeadingApplyMode;
    if (typeof viewSettings.mandalaFontSize7x9Desktop !== 'number') {
        viewSettings.mandalaFontSize7x9Desktop = 11;
    }
    if (typeof viewSettings.mandalaFontSize7x9Mobile !== 'number') {
        viewSettings.mandalaFontSize7x9Mobile = 10;
    }
    if (typeof viewSettings.mandalaCellPreviewFontSizeDesktop !== 'number') {
        viewSettings.mandalaCellPreviewFontSizeDesktop =
            DEFAULT_MANDALA_CELL_PREVIEW_FONT_SIZE_DESKTOP;
    }
    if (typeof viewSettings.mandalaCellPreviewFontSizeMobile !== 'number') {
        viewSettings.mandalaCellPreviewFontSizeMobile =
            DEFAULT_MANDALA_CELL_PREVIEW_FONT_SIZE_MOBILE;
    }
    if (typeof viewSettings.showCellQuickPreviewDialogDesktop !== 'boolean') {
        viewSettings.showCellQuickPreviewDialogDesktop = true;
    }
    if (typeof viewSettings.showCellQuickPreviewDialogMobile !== 'boolean') {
        viewSettings.showCellQuickPreviewDialogMobile = false;
    }

    // Legacy compatibility: split old shared toggle flags into desktop/mobile.
    if (typeof viewSettings.show3x3SubgridNavButtons === 'boolean') {
        if (viewSettings.show3x3SubgridNavButtonsDesktop === undefined) {
            viewSettings.show3x3SubgridNavButtonsDesktop =
                viewSettings.show3x3SubgridNavButtons;
        }
        if (viewSettings.show3x3SubgridNavButtonsMobile === undefined) {
            viewSettings.show3x3SubgridNavButtonsMobile =
                viewSettings.show3x3SubgridNavButtons;
        }
        delete viewSettings.show3x3SubgridNavButtons;
    }
    if (typeof viewSettings.show9x9ParallelNavButtons === 'boolean') {
        if (viewSettings.show9x9ParallelNavButtonsDesktop === undefined) {
            viewSettings.show9x9ParallelNavButtonsDesktop =
                viewSettings.show9x9ParallelNavButtons;
        }
        if (viewSettings.show9x9ParallelNavButtonsMobile === undefined) {
            viewSettings.show9x9ParallelNavButtonsMobile =
                viewSettings.show9x9ParallelNavButtons;
        }
        delete viewSettings.show9x9ParallelNavButtons;
    }
    if (viewSettings.leftSidebarActiveTab !== 'pinned-cards') {
        viewSettings.leftSidebarActiveTab = 'pinned-cards';
    }
    const legacyViewSettings = viewSettings as Record<string, unknown>;
    const legacyInfiniteNesting = legacyViewSettings.enable3x3InfiniteNesting;
    if (
        typeof legacyViewSettings.subgridMaxDepth !== 'number' &&
        legacyViewSettings.subgridMaxDepth !== null &&
        legacyViewSettings.subgridMaxDepth !== 'unlimited'
    ) {
        if (typeof legacyInfiniteNesting === 'boolean') {
            legacyViewSettings.subgridMaxDepth = legacyInfiniteNesting
                ? 'unlimited'
                : (legacyViewSettings.enable9x9View as boolean | undefined) ??
                    true
                  ? 3
                  : 2;
        } else {
            legacyViewSettings.subgridMaxDepth = 'unlimited';
        }
    }
    if (legacyViewSettings.subgridMaxDepth === null) {
        legacyViewSettings.subgridMaxDepth = 'unlimited';
    }
    if (
        typeof legacyViewSettings.coreSectionMax !== 'number' &&
        legacyViewSettings.coreSectionMax !== null &&
        legacyViewSettings.coreSectionMax !== 'unlimited'
    ) {
        legacyViewSettings.coreSectionMax = 'unlimited';
    }
    if (legacyViewSettings.coreSectionMax === null) {
        legacyViewSettings.coreSectionMax = 'unlimited';
    }
    if (
        typeof (viewSettings as Record<string, unknown>).enable9x9View !==
        'boolean'
    ) {
        (viewSettings as Record<string, unknown>).enable9x9View = false;
    }
    if (
        typeof (viewSettings as Record<string, unknown>).enableNx9View !==
        'boolean'
    ) {
        (viewSettings as Record<string, unknown>).enableNx9View = true;
    }

    for (const key of [
        'showMinimap',
        'minimapWidth',
        'minimapPosition',
        'showOutline',
        'outlineMode',
        'showRecentNodes',
        'showHistory',
        'showSnapshotHistory',
        'showStyleRules',
        'showStyleRulesPanel',
        'styleRulesSidebarWidth',
        'enable3x3InfiniteNesting',
    ]) {
        delete legacyViewSettings[key];
    }

    const customHotkeys = (settings as Settings).hotkeys
        .customHotkeys as Record<string, unknown>;
    delete customHotkeys.undo_change;
    delete customHotkeys.redo_change;
};
