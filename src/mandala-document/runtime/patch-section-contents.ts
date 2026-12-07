import {
    MandalaSourceRuntime,
    patchSectionRange,
} from 'src/mandala-document/runtime/source-document-runtime';
import { extractFrontmatter } from 'src/view/helpers/extract-frontmatter';
import { SECTION_MARKER_RE } from 'src/mandala-document/engine/parse-sections';

export type SectionContentEdit = {
    sectionId: string;
    before: string;
    after: string;
};

export class SectionSaveConflict extends Error {}

const DAY_PLAN_SECTION_RE = /^\d+(?:\.[1-8])?$/u;

const patchAnnualDayPlanSections = (
    markdown: string,
    edits: SectionContentEdit[],
    dayPlanDays: number,
) => {
    if (edits.length === 0) throw new Error('没有待保存的 section');
    const { frontmatter, body } = extractFrontmatter(markdown);
    const runtime = new MandalaSourceRuntime(body, 0, dayPlanDays);
    const seen = new Set<string>();
    const patches: Array<{
        sectionId: string;
        content: string;
        markerStart: number;
        range: NonNullable<ReturnType<MandalaSourceRuntime['getRange']>>;
    }> = [];
    for (const edit of edits) {
        if (seen.has(edit.sectionId)) throw new Error('section 重复');
        seen.add(edit.sectionId);
        if (!DAY_PLAN_SECTION_RE.test(edit.sectionId)) {
            throw new SectionSaveConflict(
                `section ${edit.sectionId} 不是年度日计划格子`,
            );
        }
        const daySection = edit.sectionId.split('.')[0] ?? edit.sectionId;
        if (!runtime.hasCompleteDayPlanDay(daySection)) {
            throw new SectionSaveConflict(`日期 ${daySection} 的九格不完整`);
        }
        if (new RegExp(SECTION_MARKER_RE.source).test(edit.after)) {
            throw new Error('section 内容包含结构标记');
        }
        const range = runtime.getRange(edit.sectionId);
        const current = range ? runtime.getContent(edit.sectionId) : null;
        if (!range || current === null) {
            throw new SectionSaveConflict(`section ${edit.sectionId} 已不存在`);
        }
        if (current !== edit.before && current !== edit.after) {
            throw new SectionSaveConflict(
                `section ${edit.sectionId} 已被修改，无法安全更新`,
            );
        }
        if (current !== edit.after) {
            patches.push({
                sectionId: edit.sectionId,
                content: edit.after,
                markerStart: range.markerStart,
                range,
            });
        }
    }
    let nextBody = body;
    for (const patch of patches.sort(
        (left, right) => right.markerStart - left.markerStart,
    )) {
        nextBody = patchSectionRange(nextBody, patch.range, patch.content);
    }
    return frontmatter + nextBody;
};

export const patchSectionContents = (
    markdown: string,
    edits: SectionContentEdit[],
    options?: { dayPlanDays?: number },
) => {
    if (options?.dayPlanDays) {
        return patchAnnualDayPlanSections(markdown, edits, options.dayPlanDays);
    }
    const { frontmatter, body } = extractFrontmatter(markdown);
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
