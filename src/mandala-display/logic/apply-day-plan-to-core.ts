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

const getDateHeadingSettings = (view: MandalaView) => {
    const settings = view.getEffectiveMandalaSettings().general;
    return getDayPlanDateHeadingSettings({
        format: settings.dayPlanDateHeadingFormat,
        customTemplate: settings.dayPlanDateHeadingCustomTemplate,
    });
};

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
            slots: config.slots,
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
    applySlotTitles = true,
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
    const dateHeading = buildCenterDateHeading(nextDate, dateHeadingSettings);
    const firstLine = getFirstNonEmptyLine(nextCoreContent);
    if (firstLine !== dateHeading) {
        updates.push({
            nodeId: nextCoreNodeId,
            content: /^##\s+.*\b\d{4}-\d{2}-\d{2}\b/.test(firstLine)
                ? upsertCenterDateHeading(
                      nextCoreContent,
                      nextDate,
                      dateHeadingSettings,
                  )
                : firstLine
                  ? `${dateHeading}\n${nextCoreContent}`
                  : dateHeading,
        });
    }

    for (let i = 1; applySlotTitles && i <= 8; i += 1) {
        const slotTitle = config.slots[String(i)];
        if (!slotTitle) continue;

        const section = `${nextCore}.${i}`;
        const nodeId = docState.sections.section_id[section];
        if (!nodeId) continue;
        const currentContent = docState.document.content[nodeId]?.content ?? '';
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
