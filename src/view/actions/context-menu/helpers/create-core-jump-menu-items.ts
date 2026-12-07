import { MenuItemObject } from 'src/obsidian/context-menu/render-context-menu';
import { lang } from 'src/lang/lang';
import { navigateSharedViewUnit } from 'src/view/actions/keyboard-shortcuts/helpers/commands/commands/helpers/navigate-shared-view-unit';
import { MandalaView } from 'src/view/view';

export const createCoreJumpMenuItems = (
    view: MandalaView,
): MenuItemObject[] => {
    const docState = view.documentStore.getValue();
    const isMandala = docState.meta.isMandala && view.mandalaMode !== null;
    if (!isMandala) return [];

    const activeNodeId = view.viewStore.getValue().document.activeNode;
    const activeSection = docState.sections.id_section[activeNodeId];
    if (!activeSection) return [];

    const core = activeSection.split('.')[0];
    const coreNumber = Number(core);
    if (!core || Number.isNaN(coreNumber)) return [];

    const canJumpNext = true;
    const canJumpPrev = view.dayPlanComparison || coreNumber > 1;

    return [
        {
            title: lang.hk_jump_core_next,
            icon: 'arrow-down',
            action: () => navigateSharedViewUnit(view, 'next'),
            disabled: !canJumpNext,
        },
        {
            title: lang.hk_jump_core_prev,
            icon: 'arrow-up',
            action: () => navigateSharedViewUnit(view, 'prev'),
            disabled: !canJumpPrev,
        },
    ];
};
