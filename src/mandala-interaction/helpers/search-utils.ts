import type { MandalaView } from 'src/view/view';
import type { NodeSearchResult } from 'src/stores/view/subscriptions/effects/document-search/document-search';
import { logger } from 'src/shared/helpers/logger';
import { resolveNearestThreeByThreeCenterTheme } from 'src/mandala-scenes/view-3x3/subgrid-depth';

/**
 * Mandala 搜索结果类型
 */
export interface MandalaSearchResult {
    section: string; // 例如 "3.1.1"
    nodeId: string; // 对应的 node ID
    contentPreview: string; // 匹配内容预览
    matchScore: number; // Fuse.js 匹配分数
}

export type SearchResultSortOrder = 'asc' | 'desc';

/**
 * Section 解析结果
 */
interface ParsedSection {
    parent: string | null; // 父级 section，如果是根节点则为 null
    self: string; // 当前 section
}

/**
 * 从 section 字符串解析父级和自身
 * @example parseSection("3.1.1") => { parent: "3.1", self: "3.1.1" }
 * @example parseSection("3") => { parent: "1", self: "3" }
 * @example parseSection("1") => { parent: null, self: "1" }
 */
export function parseSection(section: string): ParsedSection {
    const parts = section.split('.');

    if (parts.length === 1) {
        // 核心主题
        return { parent: null, self: section };
    }

    // 多级节点，去掉最后一段作为父级
    const parent = parts.slice(0, -1).join('.');
    return { parent, self: section };
}

const resolveSearchResultNodeId = (section: string, view: MandalaView) => {
    const nodeId = view.documentStore.getValue().sections.section_id[section];
    if (nodeId) return nodeId;
    if (!view.getSectionLookup?.().has(section)) return null;

    view.materializeCoreWorkingSet?.(section);
    return view.documentStore.getValue().sections.section_id[section] ?? null;
};

/**
 * 预览搜索结果（不记录历史，用于 Hover 和键盘导航）
 * @param section 目标 section（例如 "3.1.1"）
 * @param view MandalaView 实例
 */
export function previewSearchResult(section: string, view: MandalaView): void {
    const { self } = parseSection(section);
    const nodeId = resolveSearchResultNodeId(self, view);

    if (!nodeId) return;

    if (view.dayPlanComparison) {
        if (!view.navigateDayPlanComparisonToSection(self)) return;
    } else {
        const theme = resolveNearestThreeByThreeCenterTheme(view, self);
        view.viewStore.dispatch({
            type: 'view/mandala/subgrid/enter',
            payload: { theme },
        });
    }

    const targetNodeId =
        view.documentStore.getValue().sections.section_id[self] ?? nodeId;
    view.viewStore.dispatch({
        type: 'view/set-active-node/mouse-silent',
        payload: { id: targetNodeId },
    });
}

/**
 * 导航到搜索结果对应的九宫格视图
 * @param section 目标 section（例如 "3.1.1"）
 * @param view MandalaView 实例
 */
export function navigateToSearchResult(
    section: string,
    view: MandalaView,
): boolean {
    const { self } = parseSection(section);
    const nodeId = resolveSearchResultNodeId(self, view);

    if (!nodeId) {
        logger.error(`Section ${self} 不存在`);
        return false;
    }

    if (view.dayPlanComparison) {
        if (!view.navigateDayPlanComparisonToSection(self)) return false;
    } else {
        const theme = resolveNearestThreeByThreeCenterTheme(view, self);
        view.viewStore.dispatch({
            type: 'view/mandala/subgrid/enter',
            payload: { theme },
        });
    }

    const targetNodeId =
        view.documentStore.getValue().sections.section_id[self] ?? nodeId;
    view.viewStore.dispatch({
        type: 'view/set-active-node/search',
        payload: { id: targetNodeId },
    });

    // 注意：不自动关闭搜索结果（根据用户选择）
    return true;
}

/**
 * 从 Fuse.js 搜索结果转换为 Mandala 搜索结果
 * @param fuseResults Fuse 搜索引擎返回的结果 Map
 * @returns 按 section 层级排序的搜索结果数组
 */
export function convertToMandalaResults(
    fuseResults: Map<string, NodeSearchResult>,
    sortOrder: SearchResultSortOrder = 'asc',
): MandalaSearchResult[] {
    const results: MandalaSearchResult[] = [];

    for (const [sectionId, fuseResult] of fuseResults) {
        const section = fuseResult.item.sectionId || sectionId;
        const nodeId = fuseResult.item.nodeId;
        if (!section) continue;

        results.push({
            section,
            nodeId,
            contentPreview: extractPreview(fuseResult.item.content),
            matchScore: fuseResult.score || 0,
        });
    }

    return results.sort((a, b) => {
        const result = compareSectionIds(a.section, b.section);
        return sortOrder === 'asc' ? result : -result;
    });
}

export function compareSectionIds(a: string, b: string): number {
    const left = a.split('.').map((part) => Number.parseInt(part, 10));
    const right = b.split('.').map((part) => Number.parseInt(part, 10));
    const length = Math.max(left.length, right.length);

    for (let index = 0; index < length; index += 1) {
        const leftPart = left[index];
        const rightPart = right[index];

        if (leftPart === undefined) return -1;
        if (rightPart === undefined) return 1;
        if (leftPart !== rightPart) return leftPart - rightPart;
    }

    return a.localeCompare(b);
}

/**
 * 提取内容预览（截取前 N 个字符）
 * TODO: 未来可以实现高亮关键词周围的上下文
 */
export function extractPreview(content: string, maxLength = 60): string {
    // 去除换行符和多余空格
    const cleaned = content
        .replace(/^\s*#{1,6}\s+/u, '')
        .replace(/\s+/g, ' ')
        .trim();
    return (
        cleaned.slice(0, maxLength) + (cleaned.length > maxLength ? '...' : '')
    );
}
