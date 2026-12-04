import { ActivePinnedCardStore } from 'src/stores/ui/derived/pinned-cards-sidebar';
import { scrollCardIntoView } from '../../recent-cards/helpers/scroll-card-into-view';
import { PinnedNodesStore } from 'src/mandala-display/stores/document-derived-stores';
import { getView } from 'src/mandala-scenes/shared/shell/context';
import { Platform } from 'obsidian';

export const scrollActivePinnedNode = (containerRef: HTMLElement) => {
    if (Platform.isMobile) {
        return { destroy: () => undefined };
    }

    const view = getView();
    let timeout: number | null = null;

    const activePinnedCardStore = ActivePinnedCardStore(view);
    const activePinnedNodeSub = activePinnedCardStore.subscribe(
        (activeNodeId) => {
            if (timeout) window.clearTimeout(timeout);
            timeout = window.setTimeout(() => {
                if (!containerRef) return;
                if (!activeNodeId) return;
                scrollCardIntoView(containerRef, activeNodeId);
            }, 200);
        },
    );

    const pinnedNodesStore = PinnedNodesStore(view);
    const pinnedNodesSub = pinnedNodesStore.subscribe(() => {
        if (timeout) window.clearTimeout(timeout);
        timeout = window.setTimeout(() => {
            if (!containerRef) return;
            const activeNodeId =
                view.viewStore.getValue().pinnedNodes.activeNode;
            if (!activeNodeId) return;
            scrollCardIntoView(containerRef, activeNodeId);
        }, 200);
    });

    return {
        destroy: () => {
            activePinnedNodeSub();
            pinnedNodesSub();
        },
    };
};
