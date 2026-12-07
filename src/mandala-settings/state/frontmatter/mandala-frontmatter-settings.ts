import { parseYaml } from 'obsidian';
import {
    type DayPlanFrontmatter,
    readDayPlanConfiguration,
    resolveLegacyDayPlanSubgridMaxDepthOverride,
} from 'src/mandala-display/logic/day-plan';
import type {
    DayPlanDateHeadingFormat,
    SectionRangeLimit,
    Settings,
    WeekStart,
} from 'src/mandala-settings/state/settings-type';

export const MANDALA_FRONTMATTER_SETTINGS_KEY = 'mandala_settings';

export type MandalaFrontmatterSettings = {
    view?: {
        enable9x9View?: boolean;
        enableNx9View?: boolean;
        coreSectionMax?: SectionRangeLimit;
        subgridMaxDepth?: SectionRangeLimit;
    };
    general?: {
        dayPlanEnabled?: boolean;
        weekPlanEnabled?: boolean;
        weekPlanCompactMode?: boolean;
        weekStart?: WeekStart;
        dayPlanDateHeadingFormat?: DayPlanDateHeadingFormat;
        dayPlanDateHeadingCustomTemplate?: string;
    };
};

export type EffectiveMandalaSettings = {
    view: {
        enable9x9View: boolean;
        enableNx9View: boolean;
        coreSectionMax: SectionRangeLimit;
        subgridMaxDepth: SectionRangeLimit;
    };
    general: {
        dayPlanEnabled: boolean;
        weekPlanEnabled: boolean;
        weekPlanCompactMode: boolean;
        weekStart: WeekStart;
        dayPlanDateHeadingFormat: DayPlanDateHeadingFormat;
        dayPlanDateHeadingCustomTemplate: string;
    };
};

export const buildNewFileMandalaFrontmatterSettings = (
    settings: Settings,
    options: { dayPlan: boolean },
): MandalaFrontmatterSettings => ({
    view: {
        enable9x9View: options.dayPlan ? false : settings.view.enable9x9View,
        enableNx9View: settings.view.enableNx9View,
        coreSectionMax: settings.view.coreSectionMax,
        subgridMaxDepth: options.dayPlan ? 2 : settings.view.subgridMaxDepth,
    },
});

const toRecord = (input: unknown): Record<string, unknown> | null =>
    input && typeof input === 'object'
        ? (input as Record<string, unknown>)
        : null;

const isWeekStart = (value: unknown): value is WeekStart =>
    value === 'monday' || value === 'sunday';

const isDayPlanDateHeadingFormat = (
    value: unknown,
): value is DayPlanDateHeadingFormat =>
    value === 'date-only' ||
    value === 'zh-full' ||
    value === 'zh-short' ||
    value === 'en-short' ||
    value === 'custom';

const toRangeLimit = (value: unknown): SectionRangeLimit | undefined => {
    if (value === null || value === 'unlimited') return 'unlimited';
    if (
        typeof value === 'number' &&
        Number.isInteger(value) &&
        Number.isFinite(value) &&
        value >= 1
    ) {
        return value;
    }
    return undefined;
};

const stripFrontmatterMarkers = (frontmatter: string) =>
    frontmatter.replace(/^---\n/, '').replace(/\n---\n?$/, '');

let cachedFrontmatter: string | null = null;
let cachedParsedSettings: MandalaFrontmatterSettings | null = null;

const cloneFrontmatterSettings = (
    settings: MandalaFrontmatterSettings,
): MandalaFrontmatterSettings => ({
    ...(settings.view ? { view: { ...settings.view } } : {}),
    ...(settings.general ? { general: { ...settings.general } } : {}),
});

export const parseMandalaFrontmatterSettings = (
    frontmatter: string,
): MandalaFrontmatterSettings => {
    if (frontmatter === cachedFrontmatter && cachedParsedSettings) {
        return cloneFrontmatterSettings(cachedParsedSettings);
    }
    if (!frontmatter.trim()) {
        cachedFrontmatter = frontmatter;
        cachedParsedSettings = {};
        return {};
    }
    let parsed: unknown = null;
    try {
        parsed = parseYaml(stripFrontmatterMarkers(frontmatter));
    } catch {
        cachedFrontmatter = frontmatter;
        cachedParsedSettings = {};
        return {};
    }
    const root = toRecord(parsed);
    if (!root) {
        cachedFrontmatter = frontmatter;
        cachedParsedSettings = {};
        return {};
    }

    const rawSettings = toRecord(root[MANDALA_FRONTMATTER_SETTINGS_KEY]);
    if (!rawSettings) {
        cachedFrontmatter = frontmatter;
        cachedParsedSettings = {};
        return {};
    }

    const viewRaw = toRecord(rawSettings.view);
    const generalRaw = toRecord(rawSettings.general);

    const view: MandalaFrontmatterSettings['view'] = {};
    if (typeof viewRaw?.enable9x9View === 'boolean') {
        view.enable9x9View = viewRaw.enable9x9View;
    }
    if (typeof viewRaw?.enableNx9View === 'boolean') {
        view.enableNx9View = viewRaw.enableNx9View;
    }
    const coreSectionMax = toRangeLimit(viewRaw?.coreSectionMax);
    if (coreSectionMax !== undefined) {
        view.coreSectionMax = coreSectionMax;
    }
    const subgridMaxDepth = toRangeLimit(viewRaw?.subgridMaxDepth);
    if (subgridMaxDepth !== undefined) {
        view.subgridMaxDepth = subgridMaxDepth;
    }

    const general: MandalaFrontmatterSettings['general'] = {};
    if (typeof generalRaw?.dayPlanEnabled === 'boolean') {
        general.dayPlanEnabled = generalRaw.dayPlanEnabled;
    }
    if (typeof generalRaw?.weekPlanEnabled === 'boolean') {
        general.weekPlanEnabled = generalRaw.weekPlanEnabled;
    }
    if (typeof generalRaw?.weekPlanCompactMode === 'boolean') {
        general.weekPlanCompactMode = generalRaw.weekPlanCompactMode;
    }
    if (isWeekStart(generalRaw?.weekStart)) {
        general.weekStart = generalRaw.weekStart;
    }
    if (isDayPlanDateHeadingFormat(generalRaw?.dayPlanDateHeadingFormat)) {
        general.dayPlanDateHeadingFormat = generalRaw.dayPlanDateHeadingFormat;
    }
    if (typeof generalRaw?.dayPlanDateHeadingCustomTemplate === 'string') {
        general.dayPlanDateHeadingCustomTemplate =
            generalRaw.dayPlanDateHeadingCustomTemplate;
    }

    const result = {
        ...(Object.keys(view).length > 0 ? { view } : {}),
        ...(Object.keys(general).length > 0 ? { general } : {}),
    };
    cachedFrontmatter = frontmatter;
    cachedParsedSettings = result;
    return cloneFrontmatterSettings(result);
};

export const resolveEffectiveMandalaSettings = (
    settings: Settings,
    frontmatter: string,
): EffectiveMandalaSettings => {
    const overrides = parseMandalaFrontmatterSettings(frontmatter);
    const dayPlan = readDayPlanConfiguration(frontmatter);
    if (dayPlan.present && !dayPlan.legacy) {
        overrides.general = {
            dayPlanEnabled:
                dayPlan.mandalaEnabled && dayPlan.config?.enabled === true,
            weekPlanEnabled:
                overrides.view?.enableNx9View ?? settings.view.enableNx9View,
            weekPlanCompactMode: true,
            weekStart: dayPlan.config?.week_view?.start ?? 'monday',
            dayPlanDateHeadingFormat:
                dayPlan.config?.date_heading?.format ?? 'zh-short',
            dayPlanDateHeadingCustomTemplate:
                dayPlan.config?.date_heading?.template ?? '## {date} {cn}',
        };
    } else if (dayPlan.config) {
        overrides.general = {
            ...overrides.general,
            dayPlanEnabled: dayPlan.mandalaEnabled && dayPlan.config.enabled,
            weekPlanEnabled:
                overrides.view?.enableNx9View ?? settings.view.enableNx9View,
            weekPlanCompactMode: true,
        };
    }
    const legacyDayPlanSubgridMaxDepth =
        resolveLegacyDayPlanSubgridMaxDepthOverride(frontmatter);
    const hasViewOverride = <
        K extends keyof NonNullable<MandalaFrontmatterSettings['view']>,
    >(
        key: K,
    ) => !!overrides.view && key in overrides.view;
    return {
        view: {
            enable9x9View:
                overrides.view?.enable9x9View ?? settings.view.enable9x9View,
            enableNx9View:
                overrides.view?.enableNx9View ?? settings.view.enableNx9View,
            coreSectionMax: hasViewOverride('coreSectionMax')
                ? overrides.view?.coreSectionMax ?? 'unlimited'
                : settings.view.coreSectionMax,
            subgridMaxDepth: hasViewOverride('subgridMaxDepth')
                ? overrides.view?.subgridMaxDepth ?? 'unlimited'
                : legacyDayPlanSubgridMaxDepth ?? settings.view.subgridMaxDepth,
        },
        general: {
            dayPlanEnabled:
                overrides.general?.dayPlanEnabled ??
                settings.general.dayPlanEnabled,
            weekPlanEnabled:
                overrides.general?.weekPlanEnabled ??
                settings.general.weekPlanEnabled,
            weekPlanCompactMode:
                overrides.general?.weekPlanCompactMode ??
                settings.general.weekPlanCompactMode,
            weekStart:
                overrides.general?.weekStart ?? settings.general.weekStart,
            dayPlanDateHeadingFormat:
                overrides.general?.dayPlanDateHeadingFormat ??
                settings.general.dayPlanDateHeadingFormat,
            dayPlanDateHeadingCustomTemplate:
                overrides.general?.dayPlanDateHeadingCustomTemplate ??
                settings.general.dayPlanDateHeadingCustomTemplate,
        },
    };
};

export const withDayPlanDisplaySettings = (
    config: DayPlanFrontmatter,
    settings: EffectiveMandalaSettings['general'],
): DayPlanFrontmatter => ({
    ...config,
    week_view: {
        start: settings.weekStart,
    },
    date_heading: {
        format: settings.dayPlanDateHeadingFormat,
        ...(settings.dayPlanDateHeadingFormat === 'custom'
            ? { template: settings.dayPlanDateHeadingCustomTemplate }
            : {}),
    },
});
