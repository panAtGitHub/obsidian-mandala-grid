import {
    parseDayPlanFrontmatter,
    slotsRecordToArray,
    upsertSlotHeading,
} from 'src/mandala-display/logic/day-plan';
import { applyDayPlanTextEdits } from 'src/mandala-display/logic/day-plan-sections';
import {
    buildSectionIndex,
    getSectionContentFromRange,
} from 'src/mandala-document/runtime/section-index';
import { extractFrontmatter } from 'src/view/helpers/extract-frontmatter';

const parseSlotsFromFrontmatter = (frontmatter: string) => {
    const plan = parseDayPlanFrontmatter(frontmatter);
    if (!plan) return null;
    return slotsRecordToArray(plan.slots);
};

export const syncDayPlanTitlesBySections = (
    markdown: string,
    sections: string[],
) => {
    const { body, frontmatter } = extractFrontmatter(markdown);
    const slots = parseSlotsFromFrontmatter(frontmatter);
    if (!slots) {
        return {
            changed: false,
            markdown,
        };
    }

    const index = buildSectionIndex(body);
    if (!index.diagnostics.valid) return { changed: false, markdown };
    const edits = [];
    for (const section of new Set(sections)) {
        const range = index.byId.get(section);
        if (range?.depth !== 2 || range.slot === null) continue;
        const title = slots[range.slot - 1];
        if (!title) continue;
        const current = getSectionContentFromRange(body, range) ?? '';
        if (!current.trim()) continue;
        const next = upsertSlotHeading(current, title);
        if (next === current) continue;
        edits.push({
            start: range.contentStart,
            end: range.contentEnd,
            text: next,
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
