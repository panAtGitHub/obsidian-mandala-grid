import { describe, expect, test } from 'vitest';
import { DEFAULT_SETTINGS } from 'src/mandala-settings/state/default-settings';
import { migrateSettings } from 'src/mandala-settings/state/migrations/migrate-settings';
import { Settings } from 'src/mandala-settings/state/settings-type';

type SettingsWithLegacySidebar = Settings & {
    styleRules?: unknown;
    view: Settings['view'] & {
        maintainEditMode?: boolean;
        showMandalaDetailSidebar?: boolean;
        detailSidebarPreviewMode?: 'rendered' | 'source';
        show3x3SubgridNavButtons?: boolean;
        show9x9ParallelNavButtons?: boolean;
        showMinimap?: boolean;
        minimapWidth?: number;
        minimapPosition?: 'left' | 'right';
        outlineMode?: boolean;
        leftSidebarActiveTab?: string;
    };
};

describe('migrateSettings', () => {
    test('preserves the clockwise builtin layout on reload', () => {
        const settings = DEFAULT_SETTINGS();
        settings.view.mandalaGridOrientation = 'clockwise';
        settings.view.mandalaGridSelectedLayoutId = 'builtin:clockwise';
        migrateSettings(settings);
        expect(settings.view.mandalaGridOrientation).toBe('clockwise');
        expect(settings.view.mandalaGridSelectedLayoutId).toBe(
            'builtin:clockwise',
        );
    });
    test('migrates legacy showMandalaDetailSidebar into desktop/mobile fields', () => {
        const settings = DEFAULT_SETTINGS() as SettingsWithLegacySidebar;
        settings.view.showMandalaDetailSidebar = true;

        migrateSettings(settings);

        expect(settings.view.showMandalaDetailSidebarDesktop).toBe(true);
        expect(settings.view.showMandalaDetailSidebarMobile).toBe(true);
        expect('showMandalaDetailSidebar' in settings.view).toBe(false);
    });

    test('keeps split fields when legacy field is absent', () => {
        const settings = DEFAULT_SETTINGS();
        settings.view.showMandalaDetailSidebarDesktop = true;
        settings.view.showMandalaDetailSidebarMobile = false;

        migrateSettings(settings);

        expect(settings.view.showMandalaDetailSidebarDesktop).toBe(true);
        expect(settings.view.showMandalaDetailSidebarMobile).toBe(false);
    });

    test('drops legacy detailSidebarPreviewMode without overriding split fields', () => {
        const settings = DEFAULT_SETTINGS() as SettingsWithLegacySidebar;
        settings.view.detailSidebarPreviewModeDesktop = 'rendered';
        settings.view.detailSidebarPreviewModeMobile = 'source';
        settings.view.detailSidebarPreviewMode = 'source';

        migrateSettings(settings);

        expect(settings.view.detailSidebarPreviewModeDesktop).toBe('rendered');
        expect(settings.view.detailSidebarPreviewModeMobile).toBe('source');
        expect('detailSidebarPreviewMode' in settings.view).toBe(false);
    });

    test('does not overwrite split nav button fields when legacy nav fields exist', () => {
        const settings = DEFAULT_SETTINGS() as SettingsWithLegacySidebar;
        settings.view.show3x3SubgridNavButtonsDesktop = false;
        settings.view.show3x3SubgridNavButtonsMobile = false;
        settings.view.show9x9ParallelNavButtonsDesktop = false;
        settings.view.show9x9ParallelNavButtonsMobile = false;
        settings.view.show3x3SubgridNavButtons = true;
        settings.view.show9x9ParallelNavButtons = true;

        migrateSettings(settings);

        expect(settings.view.show3x3SubgridNavButtonsDesktop).toBe(false);
        expect(settings.view.show3x3SubgridNavButtonsMobile).toBe(false);
        expect(settings.view.show9x9ParallelNavButtonsDesktop).toBe(false);
        expect(settings.view.show9x9ParallelNavButtonsMobile).toBe(false);
        expect('show3x3SubgridNavButtons' in settings.view).toBe(false);
        expect('show9x9ParallelNavButtons' in settings.view).toBe(false);
    });

    test('fills missing global view switches with defaults', () => {
        const settings = DEFAULT_SETTINGS() as Settings & {
            view: Settings['view'];
        };
        delete (settings.view as Record<string, unknown>).enable9x9View;
        delete (settings.view as Record<string, unknown>).enableNx9View;

        migrateSettings(settings);

        expect(settings.view.enable9x9View).toBe(false);
        expect(settings.view.enableNx9View).toBe(true);
    });

    test('drops legacy maintainEditMode field', () => {
        const settings = DEFAULT_SETTINGS() as SettingsWithLegacySidebar;
        settings.view.maintainEditMode = true;

        migrateSettings(settings);

        expect('maintainEditMode' in settings.view).toBe(false);
    });

    test('adds default mandalaView when missing', () => {
        const settings = DEFAULT_SETTINGS();
        settings.documents['foo.md'] = {
            viewType: 'mandala-grid',
            activeSection: null,
            outline: null,
        } as unknown as Settings['documents'][string];

        migrateSettings(settings);

        expect(settings.documents['foo.md'].mandalaView).toEqual({
            gridOrientation: null,
            selectedLayoutId: null,
            selectedCustomLayout: null,
            lastActiveSection: null,
            subgridTheme: null,
            nx9RowsPerPage: 3,
            showDetailSidebarDesktop: null,
            showDetailSidebarMobile: null,
            pinnedSections: [],
            sectionColors: {},
            savedSearches: [],
        });
    });

    test('normalizes saved searches while preserving their order', () => {
        const settings = DEFAULT_SETTINGS();
        settings.documents['foo.md'] = {
            viewType: 'mandala-grid',
            activeSection: null,
            outline: null,
            mandalaView: {
                gridOrientation: null,
                selectedLayoutId: null,
                selectedCustomLayout: null,
                lastActiveSection: null,
                subgridTheme: null,
                nx9RowsPerPage: 3,
                showDetailSidebarDesktop: null,
                showDetailSidebarMobile: null,
                pinnedSections: ['2'],
                sectionColors: {},
                savedSearches: [
                    { query: '⭕️', match: 'fuzzy', sort: 'desc' },
                    { query: '⭕', match: 'literal', sort: 'asc' },
                    { query: '下一步', match: 'fuzzy', sort: 'asc' },
                ],
            },
        };

        migrateSettings(settings);

        expect(settings.documents['foo.md'].mandalaView.savedSearches).toEqual([
            { query: '⭕️', match: 'literal', sort: 'desc' },
            { query: '下一步', match: 'fuzzy', sort: 'asc' },
        ]);
        expect(settings.documents['foo.md'].mandalaView.pinnedSections).toEqual(
            ['2'],
        );
    });

    test('preserves valid day-plan week presentation fields', () => {
        const settings = DEFAULT_SETTINGS();
        settings.documents['day-plan.md'] = {
            viewType: 'mandala-grid',
            activeSection: null,
            outline: null,
            mandalaView: {
                gridOrientation: null,
                selectedLayoutId: null,
                selectedCustomLayout: null,
                lastActiveSection: null,
                subgridTheme: null,
                nx9RowsPerPage: 3,
                weekPlanLayout: 'calendar',
                weekCalendarSlots: [4, 2, 4, 12],
                showDetailSidebarDesktop: null,
                showDetailSidebarMobile: null,
                pinnedSections: [],
                sectionColors: {},
            },
        };

        migrateSettings(settings);

        expect(settings.documents['day-plan.md'].mandalaView).toMatchObject({
            weekPlanLayout: 'calendar',
            weekCalendarSlots: [2, 4],
        });
    });

    test('migrates legacy grid orientation into selected layout id', () => {
        const settings = DEFAULT_SETTINGS() as SettingsWithLegacySidebar & {
            view: Settings['view'] & {
                mandalaGridSelectedLayoutId?: string;
            };
        };
        settings.view.mandalaGridOrientation = 'south-start';
        delete (settings.view as Record<string, unknown>)
            .mandalaGridSelectedLayoutId;
        settings.documents['foo.md'] = {
            viewType: 'mandala-grid',
            activeSection: null,
            outline: null,
            mandalaView: {
                gridOrientation: 'left-to-right',
                selectedLayoutId: null,
                lastActiveSection: null,
                subgridTheme: null,
                nx9RowsPerPage: 5,
                showDetailSidebarDesktop: null,
                showDetailSidebarMobile: null,
                pinnedSections: [],
                sectionColors: {},
            },
        };

        migrateSettings(settings);

        expect(settings.view.mandalaGridSelectedLayoutId).toBe(
            'builtin:south-start',
        );
        expect(settings.documents['foo.md'].mandalaView.selectedLayoutId).toBe(
            'builtin:left-to-right',
        );
        expect(settings.documents['foo.md'].mandalaView.nx9RowsPerPage).toBe(5);
    });

    test('falls back removed bottom-to-top orientation to left-to-right', () => {
        const settings = DEFAULT_SETTINGS() as SettingsWithLegacySidebar;
        (settings.view as Record<string, unknown>).mandalaGridOrientation =
            'bottom-to-top';
        settings.documents['foo.md'] = {
            viewType: 'mandala-grid',
            activeSection: null,
            outline: null,
            mandalaView: {
                gridOrientation: 'custom',
                selectedLayoutId: 'custom:missing',
                lastActiveSection: null,
                subgridTheme: null,
                nx9RowsPerPage: 0,
                showDetailSidebarDesktop: null,
                showDetailSidebarMobile: null,
                pinnedSections: [],
                sectionColors: {},
            },
        };

        migrateSettings(settings);

        expect(settings.view.mandalaGridSelectedLayoutId).toBe(
            'builtin:left-to-right',
        );
        expect(settings.documents['foo.md'].mandalaView.selectedLayoutId).toBe(
            'builtin:left-to-right',
        );
        expect(settings.documents['foo.md'].mandalaView.nx9RowsPerPage).toBe(3);
    });

    test('normalizes invalid document nx9 rows per page', () => {
        const settings = DEFAULT_SETTINGS();
        settings.documents['foo.md'] = {
            viewType: 'mandala-grid',
            activeSection: null,
            outline: null,
            mandalaView: {
                gridOrientation: null,
                selectedLayoutId: null,
                selectedCustomLayout: null,
                lastActiveSection: null,
                subgridTheme: null,
                nx9RowsPerPage: -2,
                showDetailSidebarDesktop: null,
                showDetailSidebarMobile: null,
                pinnedSections: [],
                sectionColors: {},
            },
        };

        migrateSettings(settings);

        expect(settings.documents['foo.md'].mandalaView.nx9RowsPerPage).toBe(3);
    });

    test('normalizes custom layout list and invalid selected ids', () => {
        const settings = DEFAULT_SETTINGS() as SettingsWithLegacySidebar;
        (
            settings.view as Settings['view'] & {
                mandalaGridSelectedLayoutId?: string;
                mandalaGridCustomLayouts?: unknown;
            }
        ).mandalaGridSelectedLayoutId = 'custom:missing';
        (
            settings.view as Settings['view'] & {
                mandalaGridCustomLayouts?: unknown;
            }
        ).mandalaGridCustomLayouts = [
            {
                id: 'custom:1',
                name: '',
                pattern: 'invalid',
            },
        ];

        migrateSettings(settings);

        expect(settings.view.mandalaGridCustomLayouts).toEqual([
            {
                id: 'custom:1',
                name: '未命名布局',
                pattern: '123405678',
            },
        ]);
        expect(settings.view.mandalaGridSelectedLayoutId).toBe(
            'builtin:left-to-right',
        );
    });

    test('cleans legacy root/view keys and normalizes sidebar tab', () => {
        const settings = DEFAULT_SETTINGS() as SettingsWithLegacySidebar;
        settings.styleRules = { rules: [] };
        settings.view.showMinimap = true;
        settings.view.minimapWidth = 240;
        settings.view.minimapPosition = 'right';
        settings.view.outlineMode = true;
        (settings.view as Record<string, unknown>).leftSidebarActiveTab =
            'recent-cards';

        migrateSettings(settings);

        expect('styleRules' in settings).toBe(false);
        expect('showMinimap' in settings.view).toBe(false);
        expect('minimapWidth' in settings.view).toBe(false);
        expect('minimapPosition' in settings.view).toBe(false);
        expect('outlineMode' in settings.view).toBe(false);
        expect(settings.view.leftSidebarActiveTab).toBe('pinned-cards');
    });

    test('drops removed undo/redo custom hotkeys', () => {
        const settings = DEFAULT_SETTINGS();
        (
            settings.hotkeys.customHotkeys as Record<string, unknown>
        ).undo_change = { primary: { key: 'z', modifiers: ['Mod'] } };
        (
            settings.hotkeys.customHotkeys as Record<string, unknown>
        ).redo_change = { primary: { key: 'y', modifiers: ['Mod'] } };

        migrateSettings(settings);

        expect('undo_change' in settings.hotkeys.customHotkeys).toBe(false);
        expect('redo_change' in settings.hotkeys.customHotkeys).toBe(false);
    });

    test('adds defaults for table highlight settings when missing', () => {
        const settings = DEFAULT_SETTINGS();
        const legacyView = settings.view as Record<string, unknown>;
        delete legacyView.mandalaGridHighlightWidth;
        legacyView.mandalaGridHighlightColor = 123;

        migrateSettings(settings);

        expect(settings.view.mandalaGridHighlightWidth).toBe(2);
        expect('mandalaGridHighlightColor' in settings.view).toBe(false);
    });

    test('adds defaults for day plan heading settings when missing', () => {
        const settings = DEFAULT_SETTINGS();
        const general = settings.general as Record<string, unknown>;
        delete general.dayPlanDateHeadingFormat;
        delete general.dayPlanDateHeadingCustomTemplate;
        delete general.dayPlanDateHeadingApplyMode;

        migrateSettings(settings);

        expect(settings.general.dayPlanDateHeadingFormat).toBe('zh-short');
        expect(settings.general.dayPlanDateHeadingCustomTemplate).toBe(
            '## {date} {cn}',
        );
        expect('dayPlanDateHeadingApplyMode' in settings.general).toBe(false);
    });

    test('adds default weekStart when missing', () => {
        const settings = DEFAULT_SETTINGS();
        const general = settings.general as Record<string, unknown>;
        delete general.weekStart;

        migrateSettings(settings);

        expect(settings.general.weekStart).toBe('monday');
    });

    test('adds default week plan settings and 7x9 font sizes when missing', () => {
        const settings = DEFAULT_SETTINGS();
        const general = settings.general as Record<string, unknown>;
        const view = settings.view as Record<string, unknown>;
        delete general.weekPlanEnabled;
        delete general.weekPlanCompactMode;
        delete view.mandalaFontSize7x9Desktop;
        delete view.mandalaFontSize7x9Mobile;

        migrateSettings(settings);

        expect(settings.general.weekPlanEnabled).toBe(true);
        expect(settings.general.weekPlanCompactMode).toBe(true);
        expect(settings.view.mandalaFontSize7x9Desktop).toBe(11);
        expect(settings.view.mandalaFontSize7x9Mobile).toBe(10);
    });
});

describe('color indicator opacity migration', () => {
    test('defaults old settings to 100 without changing saved values', () => {
        const settings = DEFAULT_SETTINGS();
        Reflect.deleteProperty(settings.view, 'mandalaColorIndicatorOpacity');
        migrateSettings(settings);
        expect(settings.view.mandalaColorIndicatorOpacity).toBe(100);
        settings.view.mandalaColorIndicatorOpacity = 45;
        migrateSettings(settings);
        expect(settings.view.mandalaColorIndicatorOpacity).toBe(45);
    });
});
