import { describe, expect, test } from 'vitest';
import { DEFAULT_SETTINGS } from 'src/mandala-settings/state/default-settings';
import { settingsReducer } from 'src/mandala-settings/state/settings-reducer';
import type { MandalaCellFormatConfig } from 'src/mandala-settings/state/frontmatter/mandala-cell-format';

describe('settingsReducer custom grid layouts', () => {
    test('stores new-file cell format defaults without sharing nested objects', () => {
        const settings = DEFAULT_SETTINGS();
        const config: MandalaCellFormatConfig = {
            enabled: true,
            levels: {
                '1': { heading: 4, body: 'ordered-list' },
            },
            deeper: { heading: 'none', body: 'paragraph' },
        };

        settingsReducer(settings, {
            type: 'settings/view/set-new-file-cell-format',
            payload: { config },
        });

        expect(settings.view.newFileCellFormat).toEqual(config);
        config.levels['1'].heading = 2;
        expect(settings.view.newFileCellFormat.levels['1']?.heading).toBe(4);
    });

    test('selects clockwise through layout and orientation actions', () => {
        const settings = DEFAULT_SETTINGS();
        settingsReducer(settings, {
            type: 'settings/view/mandala/select-grid-layout',
            payload: { layoutId: 'builtin:clockwise' },
        });
        expect(settings.view.mandalaGridOrientation).toBe('clockwise');
        settingsReducer(settings, {
            type: 'settings/view/mandala/set-grid-orientation',
            payload: { orientation: 'clockwise' },
        });
        expect(settings.view.mandalaGridSelectedLayoutId).toBe(
            'builtin:clockwise',
        );
    });
    test('creates and selects a custom layout', () => {
        const settings = DEFAULT_SETTINGS();

        settingsReducer(settings, {
            type: 'settings/view/mandala/create-custom-grid-layout',
            payload: {
                layout: {
                    id: 'custom:1',
                    name: ' 顺时针 ',
                    pattern: '123405678',
                },
            },
        });
        settingsReducer(settings, {
            type: 'settings/view/mandala/select-grid-layout',
            payload: { layoutId: 'custom:1' },
        });

        expect(settings.view.mandalaGridCustomLayouts).toHaveLength(1);
        expect(settings.view.mandalaGridCustomLayouts[0]?.name).toBe('顺时针');
        expect(settings.view.mandalaGridSelectedLayoutId).toBe('custom:1');
        expect(settings.view.mandalaGridOrientation).toBe('custom');
    });

    test('deleting selected custom layout falls back to builtin left-to-right', () => {
        const settings = DEFAULT_SETTINGS();
        settings.view.mandalaGridCustomLayouts = [
            { id: 'custom:1', name: '顺时针', pattern: '123405678' },
        ];
        settings.view.mandalaGridSelectedLayoutId = 'custom:1';
        settings.view.mandalaGridOrientation = 'custom';

        settingsReducer(settings, {
            type: 'settings/view/mandala/delete-custom-grid-layout',
            payload: { id: 'custom:1' },
        });

        expect(settings.view.mandalaGridCustomLayouts).toEqual([]);
        expect(settings.view.mandalaGridSelectedLayoutId).toBe(
            'builtin:left-to-right',
        );
        expect(settings.view.mandalaGridOrientation).toBe('left-to-right');
    });

    test('persists per-document mandala layout without affecting other files', () => {
        const settings = DEFAULT_SETTINGS();

        settingsReducer(settings, {
            type: 'settings/documents/persist-mandala-view-state',
            payload: {
                path: 'a.md',
                gridOrientation: 'south-start',
                selectedLayoutId: 'builtin:south-start',
                lastActiveSection: '2',
                subgridTheme: '2',
                nx9RowsPerPage: 4,
            },
        });
        settingsReducer(settings, {
            type: 'settings/documents/persist-mandala-view-state',
            payload: {
                path: 'b.md',
                gridOrientation: 'left-to-right',
                selectedLayoutId: 'builtin:left-to-right',
                lastActiveSection: '3',
                subgridTheme: '3',
                nx9RowsPerPage: 5,
            },
        });

        expect(settings.documents['a.md']?.mandalaView).toMatchObject({
            selectedLayoutId: 'builtin:south-start',
            selectedCustomLayout: null,
            gridOrientation: 'south-start',
            lastActiveSection: '2',
            subgridTheme: '2',
            nx9RowsPerPage: 4,
        });
        expect(settings.documents['b.md']?.mandalaView).toMatchObject({
            selectedLayoutId: 'builtin:left-to-right',
            selectedCustomLayout: null,
            gridOrientation: 'left-to-right',
            lastActiveSection: '3',
            subgridTheme: '3',
            nx9RowsPerPage: 5,
        });
    });

    test('persists selected custom layout snapshot per document', () => {
        const settings = DEFAULT_SETTINGS();

        settingsReducer(settings, {
            type: 'settings/documents/persist-mandala-view-state',
            payload: {
                path: 'a.md',
                gridOrientation: 'custom',
                selectedLayoutId: 'custom:a',
                selectedCustomLayout: {
                    id: 'custom:a',
                    name: 'A',
                    pattern: '123405678',
                },
                lastActiveSection: '2',
                subgridTheme: '2',
                nx9RowsPerPage: 6,
            },
        });

        expect(settings.documents['a.md']?.mandalaView).toMatchObject({
            selectedLayoutId: 'custom:a',
            selectedCustomLayout: {
                id: 'custom:a',
                name: 'A',
                pattern: '123405678',
            },
            nx9RowsPerPage: 6,
        });
    });

    test('persists day-plan week presentation per document', () => {
        const settings = DEFAULT_SETTINGS();

        settingsReducer(settings, {
            type: 'settings/documents/persist-mandala-view-state',
            payload: {
                path: 'day-plan.md',
                gridOrientation: 'left-to-right',
                selectedLayoutId: 'builtin:left-to-right',
                lastActiveSection: '2',
                subgridTheme: '2',
                nx9RowsPerPage: 3,
                weekPlanLayout: 'calendar',
                weekCalendarSlots: [4, 2, 4],
            },
        });

        expect(settings.documents['day-plan.md']?.mandalaView).toMatchObject({
            weekPlanLayout: 'calendar',
            weekCalendarSlots: [2, 4],
        });
    });

    test('persists detail sidebar visibility independently per platform', () => {
        const settings = DEFAULT_SETTINGS();

        settingsReducer(settings, {
            type: 'settings/documents/persist-mandala-view-state',
            payload: {
                path: 'a.md',
                gridOrientation: 'left-to-right',
                selectedLayoutId: 'builtin:left-to-right',
                lastActiveSection: '2',
                subgridTheme: '2',
                nx9RowsPerPage: 3,
                showDetailSidebarDesktop: true,
            },
        });
        settingsReducer(settings, {
            type: 'settings/documents/persist-mandala-view-state',
            payload: {
                path: 'a.md',
                gridOrientation: 'left-to-right',
                selectedLayoutId: 'builtin:left-to-right',
                lastActiveSection: '2',
                subgridTheme: '2',
                nx9RowsPerPage: 3,
                showDetailSidebarMobile: false,
            },
        });

        expect(settings.documents['a.md']?.mandalaView).toMatchObject({
            showDetailSidebarDesktop: true,
            showDetailSidebarMobile: false,
        });
    });

    test('does not overwrite the other platform detail sidebar visibility', () => {
        const settings = DEFAULT_SETTINGS();

        settingsReducer(settings, {
            type: 'settings/documents/persist-mandala-view-state',
            payload: {
                path: 'a.md',
                gridOrientation: 'left-to-right',
                selectedLayoutId: 'builtin:left-to-right',
                lastActiveSection: '2',
                subgridTheme: '2',
                nx9RowsPerPage: 3,
                showDetailSidebarDesktop: true,
                showDetailSidebarMobile: true,
            },
        });
        settingsReducer(settings, {
            type: 'settings/documents/persist-mandala-view-state',
            payload: {
                path: 'a.md',
                gridOrientation: 'left-to-right',
                selectedLayoutId: 'builtin:left-to-right',
                lastActiveSection: '2',
                subgridTheme: '2',
                nx9RowsPerPage: 3,
                showDetailSidebarDesktop: false,
            },
        });

        expect(settings.documents['a.md']?.mandalaView).toMatchObject({
            showDetailSidebarDesktop: false,
            showDetailSidebarMobile: true,
        });
    });

    test('toggles day plan today buttons independently per platform', () => {
        const settings = DEFAULT_SETTINGS();

        settingsReducer(settings, {
            type: 'settings/view/toggle-day-plan-today-button-desktop',
        });
        settingsReducer(settings, {
            type: 'settings/view/toggle-day-plan-today-button-mobile',
        });

        expect(settings.view.showDayPlanTodayButtonDesktop).toBe(false);
        expect(settings.view.showDayPlanTodayButtonMobile).toBe(false);
    });

    test('updates day plan heading settings independently', () => {
        const settings = DEFAULT_SETTINGS();

        settingsReducer(settings, {
            type: 'settings/general/set-day-plan-date-heading-format',
            payload: {
                format: 'custom',
            },
        });
        settingsReducer(settings, {
            type: 'settings/general/set-day-plan-date-heading-custom-template',
            payload: {
                template: '## {date} {zh}',
            },
        });
        expect(settings.general.dayPlanDateHeadingFormat).toBe('custom');
        expect(settings.general.dayPlanDateHeadingCustomTemplate).toBe(
            '## {date} {zh}',
        );
    });

    test('cycles mandala modes through 3x3, 9x9 and nx9', () => {
        const settings = DEFAULT_SETTINGS();
        settings.view.enable9x9View = true;

        settingsReducer(settings, {
            type: 'settings/view/mandala/toggle-mode',
        });
        expect(settings.view.mandalaMode).toBe('9x9');

        settingsReducer(settings, {
            type: 'settings/view/mandala/toggle-mode',
        });
        expect(settings.view.mandalaMode).toBe('nx9');

        settingsReducer(settings, {
            type: 'settings/view/mandala/toggle-mode',
        });
        expect(settings.view.mandalaMode).toBe('3x3');
    });

    test('cycles mandala modes independently of week plan setting', () => {
        const settings = DEFAULT_SETTINGS();
        settings.view.enable9x9View = true;
        settings.general.weekPlanEnabled = false;

        settingsReducer(settings, {
            type: 'settings/view/mandala/toggle-mode',
        });
        expect(settings.view.mandalaMode).toBe('9x9');

        settingsReducer(settings, {
            type: 'settings/view/mandala/toggle-mode',
        });
        expect(settings.view.mandalaMode).toBe('nx9');

        settingsReducer(settings, {
            type: 'settings/view/mandala/toggle-mode',
        });
        expect(settings.view.mandalaMode).toBe('3x3');
    });

    test('skips disabled 9x9/nx9 modes when cycling', () => {
        const settings = DEFAULT_SETTINGS();
        settings.view.enable9x9View = false;
        settings.view.enableNx9View = false;

        settingsReducer(settings, {
            type: 'settings/view/mandala/toggle-mode',
        });
        expect(settings.view.mandalaMode).toBe('3x3');
    });

    test('updates week start setting', () => {
        const settings = DEFAULT_SETTINGS();

        settingsReducer(settings, {
            type: 'settings/general/set-week-start',
            payload: { weekStart: 'sunday' },
        });

        expect(settings.general.weekStart).toBe('sunday');
    });

    test('updates week compact mode setting', () => {
        const settings = DEFAULT_SETTINGS();

        settingsReducer(settings, {
            type: 'settings/general/set-week-plan-compact-mode',
            payload: { enabled: false },
        });

        expect(settings.general.weekPlanCompactMode).toBe(false);
    });

    test('toggles 9x9 and nx9 global view switches independently', () => {
        const settings = DEFAULT_SETTINGS();
        settings.view.enable9x9View = true;

        settingsReducer(settings, {
            type: 'settings/view/toggle-9x9-view',
        });
        settingsReducer(settings, {
            type: 'settings/view/toggle-nx9-view',
        });

        expect(settings.view.enable9x9View).toBe(false);
        expect(settings.view.enableNx9View).toBe(false);
    });

    test('disabling week plan keeps mandala mode unchanged', () => {
        const settings = DEFAULT_SETTINGS();
        settings.view.mandalaMode = 'nx9';

        settingsReducer(settings, {
            type: 'settings/general/set-week-plan-enabled',
            payload: { enabled: false },
        });

        expect(settings.general.weekPlanEnabled).toBe(false);
        expect(settings.view.mandalaMode).toBe('nx9');
    });
});

describe('color indicator opacity', () => {
    test('persists indicator opacity independently of cell background opacity', () => {
        const settings = DEFAULT_SETTINGS();
        expect(settings.view.mandalaColorIndicatorOpacity).toBe(100);
        settings.view.mandalaSectionColorOpacity = 28;
        settingsReducer(settings, {
            type: 'settings/view/mandala/set-color-indicator-opacity',
            payload: { opacity: 60 },
        });
        expect(settings.view.mandalaColorIndicatorOpacity).toBe(60);
        expect(settings.view.mandalaSectionColorOpacity).toBe(28);
    });
});

describe('saved searches', () => {
    test('adds and removes saved searches per document', () => {
        const settings = DEFAULT_SETTINGS();

        settingsReducer(settings, {
            type: 'settings/documents/add-saved-search',
            payload: {
                path: 'a.md',
                search: { query: '⭕️', match: 'literal', sort: 'asc' },
            },
        });
        settingsReducer(settings, {
            type: 'settings/documents/add-saved-search',
            payload: {
                path: 'a.md',
                search: { query: '⭕', match: 'literal', sort: 'asc' },
            },
        });

        expect(settings.documents['a.md']?.mandalaView.savedSearches).toEqual([
            { query: '⭕️', match: 'literal', sort: 'asc' },
        ]);

        settingsReducer(settings, {
            type: 'settings/documents/remove-saved-search',
            payload: { path: 'a.md', query: '⭕' },
        });
        expect(settings.documents['a.md']?.mandalaView.savedSearches).toEqual(
            [],
        );
    });
});
