import type { MandalaView } from 'src/view/view';

export const LEFT_SIDEBAR_FOCUS_EVENT = 'mandala:left-sidebar-focus';

export type LeftSidebarFocusIntent = 'first' | 'return';

export const requestLeftSidebarFocus = (
    view: MandalaView,
    intent: LeftSidebarFocusIntent = 'first',
) => {
    view.contentEl.dispatchEvent(
        new CustomEvent(LEFT_SIDEBAR_FOCUS_EVENT, {
            detail: { intent },
        }),
    );
};

const getSidebarItems = (listElement: HTMLElement | undefined) =>
    listElement
        ? Array.from(
              listElement.querySelectorAll<HTMLElement>('.pinned-list-item'),
          )
        : [];

export const focusSidebarItem = (
    listElement: HTMLElement | undefined,
    nodeId: string,
): HTMLElement | null => {
    const item = getSidebarItems(listElement).find(
        (element) => element.dataset.nodeId === nodeId,
    );
    if (!item) return null;

    item.focus({ preventScroll: true });
    item.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    return item.ownerDocument.activeElement === item ? item : null;
};

export const moveSidebarFocus = (
    listElement: HTMLElement | undefined,
    nodeId: string | null,
    direction: -1 | 1,
) => {
    const items = getSidebarItems(listElement);
    if (items.length === 0) return null;

    const currentIndex = items.findIndex(
        (element) => element.dataset.nodeId === nodeId,
    );
    const startIndex =
        currentIndex < 0
            ? direction > 0
                ? 0
                : items.length - 1
            : currentIndex;
    const nextIndex = Math.min(
        Math.max(startIndex + direction, 0),
        items.length - 1,
    );
    return items[nextIndex]?.dataset.nodeId ?? null;
};

export const reconcileSidebarFocus = (
    focusedNodeId: string | null,
    previousNodeIds: readonly string[],
    nextNodeIds: readonly string[],
) => {
    if (!focusedNodeId || nextNodeIds.includes(focusedNodeId)) {
        return focusedNodeId;
    }
    if (nextNodeIds.length === 0) return null;

    const previousIndex = previousNodeIds.indexOf(focusedNodeId);
    return nextNodeIds[
        Math.min(Math.max(previousIndex, 0), nextNodeIds.length - 1)
    ];
};
