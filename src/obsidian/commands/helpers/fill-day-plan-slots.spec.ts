import { describe, expect, it, vi } from 'vitest';
import type MandalaGrid from 'src/main';
import { TFile } from 'obsidian';
import {
    buildSectionIndex,
    getSectionContentFromRange,
} from 'src/mandala-document/runtime/section-index';
import {
    fillDayPlanSlots,
    fillDayPlanSlotsInMarkdown,
} from 'src/obsidian/commands/helpers/fill-day-plan-slots';
import { extractFrontmatter } from 'src/view/helpers/extract-frontmatter';

vi.mock('src/obsidian/commands/helpers/get-active-mandala-view', () => ({
    getActiveMandalaView: () => null,
}));

const source =
    `---\nmandala: true\nkeep: exact\nmandala_day_plan:\n  enabled: true\n  year: 2028\n  slots:\n    "1": New title\n---\n` +
    Array.from(
        { length: 366 },
        (_, i) =>
            `<!--section: ${i + 1}-->\nDate ${i + 1}${i === 0 ? '\n<!--section: 1.1-->\n### Old title\nExisting note' : ''}`,
    ).join('\n');

describe('fill annual day-plan slots', () => {
    it('inserts only missing slots through December 31 and keeps original text', () => {
        const result = fillDayPlanSlotsInMarkdown(source);
        expect(result.count).toBe(366 * 8 - 1);
        const original = extractFrontmatter(source);
        const filled = extractFrontmatter(result.markdown);
        expect(filled.frontmatter).toBe(original.frontmatter);
        const index = buildSectionIndex(filled.body);
        expect(index.diagnostics.valid).toBe(true);
        expect(index.canonicalOrderedIds).toHaveLength(366 * 9);
        expect(
            getSectionContentFromRange(filled.body, index.byId.get('1.1')),
        ).toBe('### Old title\nExisting note');
        expect(
            getSectionContentFromRange(filled.body, index.byId.get('366')),
        ).toBe('Date 366');
        expect(
            getSectionContentFromRange(filled.body, index.byId.get('366.1')),
        ).toBe('### New title');
        expect(fillDayPlanSlotsInMarkdown(result.markdown)).toEqual({
            markdown: result.markdown,
            count: 0,
        });
    });

    it('writes the migration only once when run again', async () => {
        let markdown = source;
        const process = vi.fn(
            async (_file: TFile, transform: (value: string) => string) =>
                (markdown = transform(markdown)),
        );
        const plugin = {
            app: { vault: { read: async () => markdown, process } },
        } as unknown as MandalaGrid;
        await fillDayPlanSlots(plugin, new TFile());
        await fillDayPlanSlots(plugin, new TFile());
        expect(process).toHaveBeenCalledTimes(1);
    });
});
