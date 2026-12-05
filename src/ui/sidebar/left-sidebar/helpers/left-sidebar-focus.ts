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

export type SavedSearchBrowseHistory = {
    latest: string;
    previous: string | null;
};

export type SavedSearchScrollPosition = {
    currentScrollTop: number;
    scrollHeight: number;
    clientHeight: number;
    targetTop: number | null;
    targetHeight: number;
    anchorOffsetTop?: number;
};

export const resolveSavedSearchScrollTop = ({
    currentScrollTop,
    scrollHeight,
    clientHeight,
    targetTop,
    targetHeight,
    anchorOffsetTop,
}: SavedSearchScrollPosition) => {
    const maxScrollTop = Math.max(0, scrollHeight - clientHeight);
    const clamp = (value: number) =>
        Math.min(Math.max(Number.isFinite(value) ? value : 0, 0), maxScrollTop);

    if (targetTop === null || !Number.isFinite(targetTop)) {
        return clamp(currentScrollTop);
    }

    const targetBottom = targetTop + Math.max(0, targetHeight);
    const initialScrollTop =
        anchorOffsetTop !== undefined
            ? targetTop - anchorOffsetTop
            : currentScrollTop;
    let nextScrollTop = clamp(initialScrollTop);
    if (anchorOffsetTop === undefined) {
        if (targetTop < nextScrollTop) {
            nextScrollTop = clamp(targetTop);
        } else if (targetBottom > nextScrollTop + clientHeight) {
            nextScrollTop = clamp(targetBottom - clientHeight);
        }
    }
    return nextScrollTop;
};

export const resolveSavedSearchReturnSection = (
    history: SavedSearchBrowseHistory | null,
    previousSections: readonly string[],
    nextSections: readonly string[],
    lastTargetSection: string | null = null,
) => {
    if (!history || nextSections.length === 0) return null;
    if (nextSections.includes(history.latest)) return history.latest;
    if (history.previous !== null && nextSections.includes(history.previous)) {
        return history.previous;
    }

    const nextSectionSet = new Set(nextSections);
    const latestWasInPrevious = previousSections.includes(history.latest);
    if (
        !latestWasInPrevious &&
        lastTargetSection &&
        nextSectionSet.has(lastTargetSection)
    ) {
        return lastTargetSection;
    }

    const anchorSection = latestWasInPrevious
        ? history.latest
        : lastTargetSection;
    const anchorIndex = anchorSection
        ? previousSections.indexOf(anchorSection)
        : -1;
    if (anchorIndex >= 0) {
        for (let index = anchorIndex - 1; index >= 0; index -= 1) {
            const section = previousSections[index];
            if (section && nextSectionSet.has(section)) return section;
        }
        for (
            let index = anchorIndex + 1;
            index < previousSections.length;
            index += 1
        ) {
            const section = previousSections[index];
            if (section && nextSectionSet.has(section)) return section;
        }
    }

    return nextSections[0] ?? null;
};
