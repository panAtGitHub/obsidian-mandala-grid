import {
    closeNodeEditor,
    saveNodeContent,
} from 'src/view/actions/keyboard-shortcuts/helpers/commands/commands/helpers/save-node-content';
import { DefaultViewCommand } from 'src/view/actions/keyboard-shortcuts/helpers/commands/default-view-hotkeys';
import { sectionAtCell9x9 } from 'src/mandala-display/logic/mandala-grid';
import { Platform } from 'obsidian';
import { openNodeEditor } from 'src/mandala-interaction/helpers/open-node-editor';
import { resolveNx9Context } from 'src/mandala-scenes/view-nx9/context';
import {
    resolveWeekPlanContext,
    resolveWeekPlanStart,
} from 'src/mandala-display/logic/week-plan-context';
import {
    getMandalaWeekCalendarSlots,
    getMandalaWeekPlanLayout,
} from 'src/mandala-scenes/shared/scene-runtime';
import { toggleCellPreviewDialog } from 'src/mandala-interaction/helpers/cell-preview-dialog';
import { ensureNodeForSection } from 'src/mandala-interaction/helpers/ensure-node-for-section';

export const editCommands = () => {
    return [
        {
            name: 'toggle_cell_preview_dialog',
            callback: (view, event) => {
                event.preventDefault();
                event.stopPropagation();
                toggleCellPreviewDialog(view);
            },
            hotkeys: [
                { key: 'Space', modifiers: [], editorState: 'editor-off' },
            ],
        },
        {
            name: 'enable_edit_mode',
            callback: (view, event) => {
                event.preventDefault();
                const previewNodeId =
                    view.viewStore.getValue().ui.previewDialog.nodeId;
                const previewOpen =
                    view.viewStore.getValue().ui.previewDialog.open;
                if (previewOpen && previewNodeId) {
                    openNodeEditor(view, previewNodeId, {
                        desktopIsInSidebar: false,
                    });
                    return;
                }
                let showDetailSidebar = view.isMandalaDetailSidebarVisible();
                let nodeId = view.viewStore.getValue().document.activeNode;
                const weekLayout = getMandalaWeekPlanLayout(
                    view.viewStore.getValue(),
                );
                const activeWeekCell =
                    weekLayout === 'calendar'
                        ? view.mandalaActiveCellWeek7x9
                        : view.mandalaActiveCellNx9;
                if (
                    view.mandalaMode === 'nx9' &&
                    view.isWeekPlanVariant() &&
                    weekLayout === 'calendar' &&
                    !activeWeekCell
                ) {
                    return;
                }
                if (view.mandalaMode === '9x9' && view.mandalaActiveCell9x9) {
                    const orientation = view.getCurrentMandalaLayoutId();
                    const activeSection =
                        view.documentStore.getValue().sections.id_section[
                            nodeId
                        ];
                    const baseTheme = activeSection
                        ? activeSection.split('.')[0]
                        : '1';
                    const section = sectionAtCell9x9(
                        view.mandalaActiveCell9x9.row,
                        view.mandalaActiveCell9x9.col,
                        orientation,
                        baseTheme,
                    );
                    if (section) {
                        const existing =
                            view.documentStore.getValue().sections.section_id[
                                section
                            ];
                        nodeId =
                            existing ??
                            ensureNodeForSection(view, section) ??
                            nodeId;
                    }
                    if (!Platform.isMobile && !showDetailSidebar) {
                        view.toggleCurrentMandalaDetailSidebar();
                        showDetailSidebar = true;
                    }
                } else if (
                    view.mandalaMode === 'nx9' &&
                    view.isWeekPlanVariant() &&
                    activeWeekCell
                ) {
                    if (
                        weekLayout === 'calendar' &&
                        !getMandalaWeekCalendarSlots(
                            view.viewStore.getValue(),
                        ).includes(activeWeekCell.col)
                    ) {
                        return;
                    }
                    const weekContext = resolveWeekPlanContext({
                        frontmatter:
                            view.documentStore.getValue().file.frontmatter,
                        anchorDate: view.mandalaWeekAnchorDate,
                        weekStart: resolveWeekPlanStart(
                            getMandalaWeekPlanLayout(view.viewStore.getValue()),
                            view.getEffectiveMandalaSettings().general
                                .weekStart,
                        ),
                    });
                    const section = weekContext.sectionForCell(
                        activeWeekCell.row,
                        activeWeekCell.col,
                    );
                    if (!section && weekLayout === 'calendar') return;
                    if (section) {
                        const existing =
                            view.documentStore.getValue().sections.section_id[
                                section
                            ];
                        const resolvedNodeId =
                            existing ?? ensureNodeForSection(view, section);
                        if (!resolvedNodeId && weekLayout === 'calendar') {
                            return;
                        }
                        nodeId = resolvedNodeId ?? nodeId;
                    }
                } else if (
                    view.mandalaMode === 'nx9' &&
                    !view.isWeekPlanVariant() &&
                    view.mandalaActiveCellNx9
                ) {
                    const context = resolveNx9Context({
                        sectionIdMap:
                            view.documentStore.getValue().sections.section_id,
                        documentContent:
                            view.documentStore.getValue().document.content,
                        rowsPerPage: view.getCurrentNx9RowsPerPage(),
                        activeSection:
                            view.documentStore.getValue().sections.id_section[
                                nodeId
                            ] ?? null,
                        activeCell: view.mandalaActiveCellNx9,
                        coreSectionMax:
                            view.getEffectiveMandalaSettings().view
                                .coreSectionMax,
                        dayPlanDays: view.getCurrentDayPlanDays?.(),
                    });
                    const section = context.sectionForCell(
                        view.mandalaActiveCellNx9.row,
                        view.mandalaActiveCellNx9.col,
                        view.mandalaActiveCellNx9.page,
                    );
                    if (section) {
                        const existing =
                            view.documentStore.getValue().sections.section_id[
                                section
                            ];
                        nodeId =
                            existing ??
                            ensureNodeForSection(view, section) ??
                            nodeId;
                    }
                }
                openNodeEditor(view, nodeId, {
                    desktopIsInSidebar: showDetailSidebar,
                });
            },
            hotkeys: [
                { key: 'Enter', modifiers: [], editorState: 'editor-off' },
            ],
        },
        /*
        {
            name: 'enable_edit_mode_and_place_cursor_at_start',
            callback: (view, event) => {
                event.preventDefault();
                const nodeId = view.viewStore.getValue().document.activeNode;
                view.inlineEditor.setNodeCursor(nodeId, { line: 0, ch: 0 });
                const showDetailSidebar =
                    view.plugin.settings.getValue().view
                        .showMandalaDetailSidebar;
                view.viewStore.dispatch({
                    type: 'view/editor/enable-main-editor',
                    payload: {
                        nodeId: nodeId,
                        isInSidebar: showDetailSidebar,
                    },
                });
            },
            hotkeys: [
                {
                    key: 'Enter',
                    modifiers: ['Shift'],
                    editorState: 'editor-off',
                },
            ],
        },
        {
            name: 'enable_edit_mode_and_place_cursor_at_end',
            callback: (view, event) => {
                event.preventDefault();
                const nodeId = view.viewStore.getValue().document.activeNode;
                view.inlineEditor.deleteNodeCursor(nodeId);
                const showDetailSidebar =
                    view.plugin.settings.getValue().view
                        .showMandalaDetailSidebar;
                view.viewStore.dispatch({
                    type: 'view/editor/enable-main-editor',
                    payload: {
                        nodeId: nodeId,
                        isInSidebar: showDetailSidebar,
                    },
                });
            },
            hotkeys: [
                { key: 'Enter', modifiers: ['Alt'], editorState: 'editor-off' },
            ],
        },
        */
        {
            name: 'save_changes_and_exit_card',
            callback: (view) => {
                void saveNodeContent(view);
            },
            hotkeys: [
                {
                    key: 'Enter',
                    modifiers: ['Shift', 'Mod'],
                    editorState: 'editor-on',
                },
            ],
        },

        {
            name: 'disable_edit_mode',
            callback: (view) => {
                closeNodeEditor(view);
            },
            hotkeys: [
                { key: 'Escape', modifiers: [], editorState: 'editor-on' },
            ],
        },
    ] satisfies DefaultViewCommand[];
};
