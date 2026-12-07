import { Notice, type TFile } from 'obsidian';
import type MandalaGrid from 'src/main';
import { tx } from 'src/lang/translate';
import {
    buildSlotHeading,
    daysInYear,
    getMissingDayPlanCoreSections,
    parseDayPlanFrontmatter,
} from 'src/mandala-display/logic/day-plan';
import { applyDayPlanTextEdits } from 'src/mandala-display/logic/day-plan-sections';
import { buildSectionIndex } from 'src/mandala-document/runtime/section-index';
import { getActiveMandalaView } from 'src/obsidian/commands/helpers/get-active-mandala-view';
import { onPluginError } from 'src/shared/store/on-plugin-error';
import { extractFrontmatter } from 'src/view/helpers/extract-frontmatter';

export const fillDayPlanSlotsInMarkdown = (markdown: string) => {
    const { body, frontmatter } = extractFrontmatter(markdown);
    const plan = parseDayPlanFrontmatter(frontmatter);
    if (!plan) throw new Error(tx('当前文件未启用日计划。'));
    const index = buildSectionIndex(body);
    if (
        !index.diagnostics.valid ||
        getMissingDayPlanCoreSections(index.rootIds, plan.year).length
    )
        throw new Error(tx('无法安全识别日计划结构。'));

    const endByDay = new Map<string, number>();
    for (const [id, range] of index.byId) {
        endByDay.set(id.split('.')[0], range.sectionEnd);
    }
    const headings = Array.from({ length: 8 }, (_, i) => {
        const title = plan.slots[String(i + 1)];
        return title ? buildSlotHeading(title) : '';
    });
    const lineEnding = body.includes('\r\n') ? '\r\n' : '\n';
    const insertions = new Map<number, string[]>();
    let count = 0;
    for (const day of index.rootIds) {
        if (Number(day) > daysInYear(plan.year)) continue;
        const dayEnd = endByDay.get(day);
        if (dayEnd === undefined) continue;
        let position = dayEnd;
        for (let slot = 8; slot >= 1; slot -= 1) {
            const id = `${day}.${slot}`;
            const existing = index.byId.get(id);
            if (existing) {
                position = existing.markerStart;
                continue;
            }
            const heading = headings[slot - 1];
            const text = `<!--section: ${id}-->${lineEnding}${heading ? heading + lineEnding : ''}`;
            const group = insertions.get(position) ?? [];
            group.unshift(text);
            insertions.set(position, group);
            count += 1;
        }
    }
    if (!count) return { markdown, count };
    const edited = applyDayPlanTextEdits(
        body,
        [...insertions].map(([start, group]) => ({
            start,
            end: start,
            text:
                (start > 0 && body[start - 1] !== '\n' ? lineEnding : '') +
                group.join(''),
        })),
    );
    return {
        markdown: markdown.slice(0, markdown.length - body.length) + edited,
        count,
    };
};

export const fillDayPlanSlots = async (plugin: MandalaGrid, file: TFile) => {
    try {
        const view = getActiveMandalaView(plugin);
        if (view?.file === file) await view.flushPendingSaves();
        const initial = await plugin.app.vault.read(file);
        let { count, markdown } = fillDayPlanSlotsInMarkdown(initial);
        if (count) {
            markdown = await plugin.app.vault.process(file, (latest) => {
                if (latest === initial) return markdown;
                const result = fillDayPlanSlotsInMarkdown(latest);
                count = result.count;
                return result.markdown;
            });
            if (view?.file === file) view.setViewData(markdown);
        }
        new Notice(
            count ? tx('已补齐 {0} 个格子。', count) : tx('全年格子已齐全。'),
        );
    } catch (error) {
        onPluginError(error, 'command', tx('日计划 · 补齐全年格子'));
    }
};
