import { tx } from 'src/lang/translate';
import { Notice } from 'obsidian';
import { isEmptyMandalaContent } from 'src/mandala-display/logic/is-empty-mandala-content';
import type { MandalaView } from 'src/view/view';
import { ensureNodeForSection } from 'src/mandala-interaction/helpers/ensure-node-for-section';
import {
    resolveNx9Context,
    type Nx9CellWithPage,
} from 'src/mandala-scenes/view-nx9/context';
import { setActiveCellNx9 } from 'src/mandala-scenes/view-nx9/set-active-cell';

const resolveFallbackCell = (
    nextCoreSection: string,
    cell: Nx9CellWithPage | null,
): Nx9CellWithPage => {
    if (cell) return cell;
    const rowIndex = Math.max(Number(nextCoreSection) - 1, 0);
    return {
        page: 0,
        row: rowIndex,
        col: 0,
    };
};

export const createNextNx9Core = (
    view: MandalaView,
    nextCoreSection: string,
) => {
    view.ensureFullHydrated?.('nx9-create-next-core');
    const coreSectionMax =
        view.getEffectiveMandalaSettings().view.coreSectionMax;

    const previousCoreNumber = Number(nextCoreSection) - 1;
    if (previousCoreNumber >= 1) {
        const previousCoreSection = String(previousCoreNumber);
        const documentState = view.documentStore.getValue();
        const previousCoreNodeId =
            documentState.sections.section_id[previousCoreSection];
        const previousCoreContent = previousCoreNodeId
            ? documentState.document.content[previousCoreNodeId]?.content ?? ''
            : '';

        if (isEmptyMandalaContent(previousCoreContent)) {
            new Notice(
                tx(
                    '请先填写核心 {0} 的中心格内容，再创建新的核心九宫格。',
                    previousCoreSection,
                ),
            );
            return false;
        }
    }

    const nextNodeId = ensureNodeForSection(view, nextCoreSection);
    if (!nextNodeId) return false;
    const documentState = view.documentStore.getValue();

    const context = resolveNx9Context({
        sectionIdMap: documentState.sections.section_id,
        documentContent: documentState.document.content,
        rowsPerPage: view.getCurrentNx9RowsPerPage(),
        activeSection: nextCoreSection,
        coreSectionMax,
        dayPlanDays: view.getCurrentDayPlanDays?.(),
    });
    const nextCell = resolveFallbackCell(
        nextCoreSection,
        context.posForSection(nextCoreSection),
    );

    setActiveCellNx9(view, nextCell);
    view.viewStore.dispatch({
        type: 'view/set-active-node/mouse-silent',
        payload: { id: nextNodeId },
    });
    return true;
};
