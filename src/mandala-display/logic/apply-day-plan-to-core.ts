import { Notice } from 'obsidian';
import {
    buildCenterDateHeading,
    dateFromDayOfYear,
    daysInYear,
    readDayPlanConfiguration,
    getDayPlanDateHeadingSettings,
    normalizeSlotTitle,
    parseDayPlanFrontmatter,
    upsertCenterDateHeading,
    upsertSlotHeading,
} from 'src/mandala-display/logic/day-plan';
import { MandalaView } from 'src/view/view';

const getFirstNonEmptyLine = (content: string) => {
    const trimmed = content.trimStart();
    const end = trimmed.indexOf('\n');
    return (end < 0 ? trimmed : trimmed.slice(0, end)).trimEnd();
};

const isHeadingLine = (line: string) => /^#{1,6}\s+/.test(line);

const getDateHeadingSettings = (view: MandalaView) =>
    // File-level YAML overrides plugin defaults when present.
    getDayPlanDateHeadingSettings({
        format: view.getEffectiveMandalaSettings().general
            .dayPlanDateHeadingFormat,
        customTemplate:
            view.getEffectiveMandalaSettings().general
                .dayPlanDateHeadingCustomTemplate,
    });

export const shouldApplyDayPlanSlotTemplate = (content: string) => {
    const firstLine = getFirstNonEmptyLine(content);
    if (!firstLine) return true;
    if (!isHeadingLine(firstLine)) return true;
    return normalizeSlotTitle(firstLine).length === 0;
};

const hasDayPlanKey = (frontmatter: string) =>
    readDayPlanConfiguration(frontmatter).present &&
    readDayPlanConfiguration(frontmatter).config?.enabled !== false;

const getDayPlanConfig = (frontmatter: string) => {
    const config = parseDayPlanFrontmatter(frontmatter);
    if (config) {
        return {
            valid: true,
            slots: Array.from(
                { length: 8 },
                (_, index) => config.slots[String(index + 1)] ?? '',
            ),
            year: config.year,
        } as const;
    }
    if (hasDayPlanKey(frontmatter)) {
        return {
            valid: false,
            slots: null,
            year: null,
        } as const;
    }
    return {
        valid: null,
        slots: null,
        year: null,
    } as const;
};

export const resolveNextDayPlanDate = (
    view: MandalaView,
    currentCore: string,
) => {
    const config = getDayPlanConfig(
        view.documentStore.getValue().file.frontmatter,
    );
    if (config.valid === null) {
        return {
            enabled: false,
            blocked: false,
            nextDate: null as string | null,
        };
    }
    if (config.valid === false) {
        new Notice(
            '日计划配置无效，请检查当前文件 YAML 中的 mandala_day_plan 配置。',
        );
        return {
            enabled: true,
            blocked: true,
            nextDate: null as string | null,
        };
    }

    const docState = view.documentStore.getValue();
    const currentCoreNodeId = docState.sections.section_id[currentCore];
    if (!currentCoreNodeId) {
        return {
            enabled: true,
            blocked: false,
            nextDate: null as string | null,
        };
    }

    const nextDay = Number(currentCore) + 1;
    if (
        !Number.isInteger(nextDay) ||
        nextDay < 2 ||
        nextDay > daysInYear(config.year)
    ) {
        new Notice('新的一年，从一个新的年计划开始吧。');
        return {
            enabled: true,
            blocked: true,
            nextDate: null as string | null,
        };
    }

    return {
        enabled: true,
        blocked: false,
        nextDate: dateFromDayOfYear(config.year, nextDay),
    };
};

export const applyDayPlanToCore = (
    view: MandalaView,
    currentCore: string,
    nextCore: string,
    nextDateOverride?: string,
) => {
    const config = getDayPlanConfig(
        view.documentStore.getValue().file.frontmatter,
    );
    if (config.valid === null) return true;
    if (config.valid === false) {
        new Notice(
            '日计划配置无效，请检查当前文件 YAML 中的 mandala_day_plan 配置。',
        );
        return false;
    }
    const docState = view.documentStore.getValue();
    const currentCoreNodeId = docState.sections.section_id[currentCore];
    const nextCoreNodeId = docState.sections.section_id[nextCore];
    if (!currentCoreNodeId || !nextCoreNodeId) return true;

    let nextDate = nextDateOverride ?? null;
    if (!nextDate) {
        const resolution = resolveNextDayPlanDate(view, currentCore);
        if (resolution.blocked) return false;
        if (!resolution.nextDate) return true;
        nextDate = resolution.nextDate;
    }

    if (!nextDate) {
        return false;
    }

    const nextCoreContent =
        docState.document.content[nextCoreNodeId]?.content ?? '';
    const updates: Array<{ nodeId: string; content: string }> = [];
    const dateHeadingSettings = getDateHeadingSettings(view);
    if (
        getFirstNonEmptyLine(nextCoreContent) !==
        buildCenterDateHeading(nextDate, dateHeadingSettings)
    ) {
        updates.push({
            nodeId: nextCoreNodeId,
            content: upsertCenterDateHeading(
                nextCoreContent,
                nextDate,
                dateHeadingSettings,
            ),
        });
    }

    const refreshed = view.documentStore.getValue();
    for (let i = 1; i <= 8; i += 1) {
        const slotTitle = config.slots[i - 1];
        if (!slotTitle) continue;

        const section = `${nextCore}.${i}`;
        const nodeId = refreshed.sections.section_id[section];
        if (!nodeId) continue;
        const currentContent =
            refreshed.document.content[nodeId]?.content ?? '';
        if (!shouldApplyDayPlanSlotTemplate(currentContent)) continue;
        const nextContent = upsertSlotHeading(currentContent, slotTitle);
        if (nextContent === currentContent) continue;
        updates.push({ nodeId, content: nextContent });
    }

    if (updates.length > 0) {
        view.documentStore.dispatch({
            type: 'document/update-multiple-node-content',
            payload: { updates },
            context: { isInSidebar: false },
        });
    }

    return true;
};
