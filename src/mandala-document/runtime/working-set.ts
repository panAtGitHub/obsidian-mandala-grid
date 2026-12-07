import type { SectionIndex } from 'src/mandala-document/runtime/section-index';
import { getSectionContentFromRange } from 'src/mandala-document/runtime/section-index';

export type WorkingSetSection = {
    id: string;
    nodeId: string;
    content: string;
};

export type WorkingSet = {
    requestedSectionIds: string[];
    materializedSectionIds: string[];
    missingSectionIds: string[];
    sections: Map<string, WorkingSetSection>;
};

export const buildThreeByThreeSectionIds = (centerSection: string) => [
    centerSection,
    ...Array.from({ length: 8 }, (_, index) => `${centerSection}.${index + 1}`),
];

export const materializeWorkingSet = ({
    sectionIds,
    lookup,
}: {
    sectionIds: Iterable<string>;
    lookup: {
        getNodeId: (id: string) => string | null;
        getContent: (id: string) => string | null;
    };
}): WorkingSet => {
    const requestedSectionIds = Array.from(new Set(sectionIds));
    const sections = new Map<string, WorkingSetSection>();
    const missingSectionIds: string[] = [];

    for (const id of requestedSectionIds) {
        const nodeId = lookup.getNodeId(id);
        if (!nodeId) {
            missingSectionIds.push(id);
            continue;
        }
        sections.set(id, {
            id,
            nodeId,
            content: lookup.getContent(id) ?? '',
        });
    }

    return {
        requestedSectionIds,
        materializedSectionIds: Array.from(sections.keys()),
        missingSectionIds,
        sections,
    };
};

export const materializeThreeByThreeWorkingSet = ({
    source,
    index,
    centerSection,
}: {
    source: string;
    index: SectionIndex;
    centerSection: string;
}) =>
    materializeWorkingSet({
        sectionIds: buildThreeByThreeSectionIds(centerSection),
        lookup: {
            getNodeId: (id) => index.sectionToNodeId.get(id) ?? null,
            getContent: (id) =>
                getSectionContentFromRange(source, index.byId.get(id)),
        },
    });
