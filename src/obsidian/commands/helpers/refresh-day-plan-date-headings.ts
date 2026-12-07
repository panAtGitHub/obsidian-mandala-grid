import { Notice, type TFile } from 'obsidian';
import MandalaGrid from 'src/main';
import {
    buildCenterDateHeading,
    extractDateFromCenterHeading,
    getDayPlanDateHeadingSettings,
    parseDayPlanFromMarkdown,
} from 'src/mandala-display/logic/day-plan';
import { applyDayPlanTextEdits } from 'src/mandala-display/logic/day-plan-sections';
import {
    buildSectionIndex,
    getSectionContentFromRange,
} from 'src/mandala-document/runtime/section-index';
import { getActiveFile } from 'src/obsidian/commands/helpers/get-active-file';
import { lang } from 'src/lang/lang';
import { extractFrontmatter } from 'src/view/helpers/extract-frontmatter';
import { resolveEffectiveMandalaSettings } from 'src/mandala-settings/state/frontmatter/mandala-frontmatter-settings';

export const refreshDayPlanDateHeadingsInMarkdown = (
    markdown: string,
    settings: ReturnType<typeof getDayPlanDateHeadingSettings>,
) => {
    const plan = parseDayPlanFromMarkdown(markdown);
    if (!plan) {
        return {
            changed: false,
            markdown,
        };
    }

    const { body } = extractFrontmatter(markdown);
    const index = buildSectionIndex(body);
    if (!index.diagnostics.valid) return { changed: false, markdown };
    const edits = [];
    for (const section of index.rootIds) {
        const range = index.byId.get(section);
        if (!range) continue;
        const currentContent = getSectionContentFromRange(body, range) ?? '';
        const firstLine =
            currentContent
                .split('\n')
                .find((contentLine) => contentLine.trim().length > 0)
                ?.trim() ?? '';
        const date = extractDateFromCenterHeading(firstLine);
        if (!date) continue;

        const nextContent = replaceFirstNonEmptyLine(
            currentContent,
            buildCenterDateHeading(date, settings),
        );
        if (nextContent === currentContent) continue;
        edits.push({
            start: range.contentStart,
            end: range.contentEnd,
            text: nextContent,
        });
    }

    return edits.length
        ? {
              changed: true,
              markdown:
                  markdown.slice(0, markdown.length - body.length) +
                  applyDayPlanTextEdits(body, edits),
          }
        : { changed: false, markdown };
};

const replaceFirstNonEmptyLine = (content: string, nextHeading: string) => {
    const lines = content.split('\n');
    const firstContentLine = lines.findIndex((line) => line.trim().length > 0);
    if (firstContentLine === -1) return nextHeading;
    lines[firstContentLine] = nextHeading;
    return lines.join('\n');
};

export const refreshCurrentDayPlanDateHeadings = async (
    plugin: MandalaGrid,
    options: { notify?: boolean; file?: TFile } = {},
) => {
    const { notify = true } = options;
    const file = options.file ?? getActiveFile(plugin);
    if (!file) {
        if (notify) {
            new Notice('未找到当前文件。');
        }
        return;
    }

    let isDayPlan = false;
    let changed = false;
    await plugin.app.vault.process(file, (markdown) => {
        if (!parseDayPlanFromMarkdown(markdown)) return markdown;
        isDayPlan = true;
        const { frontmatter } = extractFrontmatter(markdown);
        const effective = resolveEffectiveMandalaSettings(
            plugin.settings.getValue(),
            frontmatter,
        );
        const settings = getDayPlanDateHeadingSettings({
            format: effective.general.dayPlanDateHeadingFormat,
            customTemplate: effective.general.dayPlanDateHeadingCustomTemplate,
        });
        const refreshed = refreshDayPlanDateHeadingsInMarkdown(
            markdown,
            settings,
        );
        changed = refreshed.changed;
        return refreshed.markdown;
    });
    if (!isDayPlan) {
        if (notify) {
            new Notice(lang.notice_day_plan_not_active_file);
        }
        return;
    }

    if (notify) {
        new Notice(
            changed
                ? lang.notice_day_plan_date_headings_refreshed
                : lang.notice_day_plan_date_headings_already_latest,
        );
    }
};
