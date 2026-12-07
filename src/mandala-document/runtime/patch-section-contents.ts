import {
    MandalaSourceRuntime,
    patchSectionRange,
} from 'src/mandala-document/runtime/source-document-runtime';
import { extractFrontmatter } from 'src/view/helpers/extract-frontmatter';
import {
    SECTION_MARKER_RE,
    sectionMarkerPattern,
} from 'src/mandala-document/engine/parse-sections';
import {
    daysInYear,
    parseDayPlanFrontmatter,
} from 'src/mandala-display/logic/day-plan';

export type SectionContentEdit = {
    sectionId: string;
    before: string;
    after: string;
};

export class SectionSaveConflict extends Error {}

const DAY_PLAN_SECTION_RE = /^([1-9]\d*)(?:\.[1-8])?$/u;

const tryPatchAnnualDayPlanSections = (
    body: string,
    edits: SectionContentEdit[],
    dayPlanDays: number,
) => {
    const day = DAY_PLAN_SECTION_RE.exec(edits[0]?.sectionId ?? '')?.[1];
    if (
        !day ||
        !edits.every(
            ({ sectionId }) => DAY_PLAN_SECTION_RE.exec(sectionId)?.[1] === day,
        )
    )
        return null;
    const runtime = new MandalaSourceRuntime(body, 0, dayPlanDays);
    if (!runtime.hasCompleteDayPlanDay(day)) return null;

    const seen = new Set<string>();
    const patches: Array<{
        content: string;
        range: NonNullable<ReturnType<MandalaSourceRuntime['getRange']>>;
    }> = [];
    for (const edit of edits) {
        if (seen.has(edit.sectionId)) throw new Error('section 重复');
        seen.add(edit.sectionId);
        const range = runtime.getRange(edit.sectionId);
        if (!range) return null;
        const marker = sectionMarkerPattern(edit.sectionId.replace('.', '\\.'));
        if (marker.exec(body)?.index !== range.markerStart || marker.test(body))
            return null;
        const current = runtime.getContent(edit.sectionId);
        if (edit.before === edit.after || current === edit.after) continue;
        if (new RegExp(SECTION_MARKER_RE.source).test(edit.after))
            throw new Error('section 内容包含结构标记');
        if (current !== edit.before) {
            throw new SectionSaveConflict(
                `section ${edit.sectionId} 已被修改，无法安全更新`,
            );
        }
        patches.push({ content: edit.after, range });
    }
    let nextBody = body;
    for (const patch of patches.sort(
        (left, right) => right.range.markerStart - left.range.markerStart,
    )) {
        nextBody = patchSectionRange(nextBody, patch.range, patch.content);
    }
    return nextBody;
};

export const patchSectionContents = (
    markdown: string,
    edits: SectionContentEdit[],
    options?: { dayPlanDays?: number },
) => {
    const { frontmatter, body } = extractFrontmatter(markdown);
    const year = options?.dayPlanDays
        ? undefined
        : parseDayPlanFrontmatter(frontmatter)?.year;
    const dayPlanDays = options?.dayPlanDays ?? (year ? daysInYear(year) : 0);
    if (dayPlanDays) {
        const patched = tryPatchAnnualDayPlanSections(body, edits, dayPlanDays);
        if (patched !== null) return frontmatter + patched;
    }
    const runtime = new MandalaSourceRuntime(body);
    if (!runtime.index.diagnostics.valid || edits.length === 0) {
        throw new Error('无法安全识别文件中的 section');
    }
    const seen = new Set<string>();
    const patches: Array<{ sectionId: string; content: string }> = [];
    for (const edit of edits) {
        if (seen.has(edit.sectionId)) throw new Error('section 重复');
        seen.add(edit.sectionId);
        const current = runtime.getContent(edit.sectionId);
        if (current === null)
            throw new SectionSaveConflict(`section ${edit.sectionId} 已不存在`);
        if (edit.before === edit.after) continue;
        if (current !== edit.before && current !== edit.after) {
            throw new SectionSaveConflict(
                `section ${edit.sectionId} 已被修改，无法安全更新`,
            );
        }
        if (current !== edit.after) {
            patches.push({ sectionId: edit.sectionId, content: edit.after });
        }
    }
    if (patches.length === 0) return markdown;
    const sectionIds = runtime.index.sourceOrderedIds.join('|');
    const result = runtime.replaceSectionContents(patches);
    if (!result || result.index.sourceOrderedIds.join('|') !== sectionIds) {
        throw new Error('无法安全更新 section');
    }
    return frontmatter + result.source;
};
