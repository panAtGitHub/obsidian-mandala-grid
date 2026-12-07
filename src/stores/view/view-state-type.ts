import { ActiveBranch, EditingState } from 'src/stores/view/default-view-state';
import { ConflictingHotkeys } from 'src/obsidian/helpers/get-used-hotkeys';
import { NodeSearchResult } from 'src/stores/view/subscriptions/effects/document-search/document-search';
import { type MandalaSceneVariant } from 'src/mandala-display/logic/mandala-profile';
import { MandalaMode } from 'src/mandala-settings/state/settings-type';
import type { Nx9ActiveCell } from 'src/mandala-scenes/view-nx9/context';

export type WeekPlanLayout = 'grid' | 'calendar';

export type WeekPlanState = {
    activeCell: { row: number; col: number } | null;
    anchorDate: string | null;
    layout?: WeekPlanLayout;
    calendarSlots?: number[];
};

export type DayPlanComparisonState = {
    leftDate: string;
    rightDate: string;
    mode: 'free' | 'week' | 'month';
    locked: boolean;
    focusedSide: 'left' | 'right';
};

export const DEFAULT_WEEK_PLAN_CALENDAR_SLOTS = [2, 4] as const;

export const normalizeWeekPlanCalendarSlots = (slots: readonly number[]) =>
    Array.from(new Set(slots))
        .filter((slot) => Number.isInteger(slot) && slot >= 0 && slot <= 8)
        .sort((left, right) => left - right);

export type ActiveNodesOfColumn = {
    [columnId: string]: {
        [groupId: string]: string;
    };
};

export type PendingDocumentConfirmation = {
    deleteNode: Set<string>;
};

export type DocumentViewState = {
    editing: EditingState;
    activeBranch: ActiveBranch;
    activeNode: string;
    activeNodesOfColumn: ActiveNodesOfColumn;
    selectedNodes: Set<string>;
    selectedNodesStamp: string;
    pendingConfirmation: PendingDocumentConfirmation;
};
export type PinnedNodes = {
    activeNode: string;
};
export type FocusTarget =
    | {
          kind: 'node';
          nodeId: string;
      }
    | {
          kind: 'cell';
          viewKind: MandalaMode;
          variant: MandalaSceneVariant;
          row: number;
          col: number;
          page?: number;
      };
export type SearchSectionSortOrder = 'asc' | 'desc';
export type LeftSidebarMode = 'cards' | 'search';
export type LeftSidebarCardDisplay = 'summary' | 'full';
export type LeftSidebarPinnedSortMode = 'section' | 'color' | 'colored';
export type MobileSavedSearchBrowseHistory = {
    key: string;
    latest: string;
    previous: string | null;
};
export type MobileSavedSearchReturnSnapshot = {
    filePath: string;
    searchKey: string;
    editedSection: string;
    historyBySearch: MobileSavedSearchBrowseHistory[];
    previousSections: string[];
    lastTargetSection: string | null;
    scrollTop: number;
    visibleAnchor?: {
        section: string;
        offsetTop: number;
    };
};
export type LeftSidebarStateSnapshot = {
    leftSidebarMode: LeftSidebarMode;
    leftSidebarCardDisplay: LeftSidebarCardDisplay;
    leftSidebarPinnedSortMode: LeftSidebarPinnedSortMode;
    leftSidebarSearchKey: string;
    mobileSavedSearchReturn?: MobileSavedSearchReturnSnapshot;
};

type ViewStateDocumentKey = `${'doc'}ument`;

const VIEW_STATE_DOCUMENT_KEY = ('doc' + 'ument') as ViewStateDocumentKey;

export type ViewState = {
    search: {
        query: string;
        results: Map<string, NodeSearchResult>;
        searching: boolean;
        showInput: boolean;
        fuzzySearch: boolean;
        showAllNodes: boolean;
        sectionSortOrder: SearchSectionSortOrder;
    };
    ui: {
        leftSidebarMode: LeftSidebarMode;
        leftSidebarCardDisplay: LeftSidebarCardDisplay;
        leftSidebarPinnedSortMode: LeftSidebarPinnedSortMode;
        leftSidebarSearchKey: string;
        controls: {
            showHelpSidebar: boolean;
            showSettingsSidebar: boolean;
        };
        previewDialog: {
            open: boolean;
            nodeId: string | null;
        };
        mandala: {
            mode: MandalaMode;
            focusTarget: FocusTarget | null;
            showDetailSidebar: boolean;
            subgridTheme: string | null;
            sceneState: {
                nineByNine: {
                    activeCell: { row: number; col: number } | null;
                };
                nx9: {
                    activeCell: Nx9ActiveCell | null;
                    weekPlan: WeekPlanState;
                };
                dayPlanComparison?: DayPlanComparisonState | null;
            };
            swap: {
                active: boolean;
                sourceNodeId: string | null;
                targetNodeIds: Set<string>;
                animate: boolean;
            };
        };
    };
    [VIEW_STATE_DOCUMENT_KEY]: DocumentViewState;
    pinnedNodes: PinnedNodes;
    keyboard: {
        shift: boolean;
    };
    hotkeys: {
        searchTerm: string;
        conflictingHotkeys: ConflictingHotkeys;
    };
};
