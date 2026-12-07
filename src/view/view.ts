import {
    BlockSubpathResult,
    HeadingSubpathResult,
    debounce,
    IconName,
    Notice,
    Platform,
    Scope,
    TFile,
    TextFileView,
    ViewStateResult,
    WorkspaceLeaf,
    resolveSubpath,
    stripHeading,
} from 'obsidian';

import Component from 'src/mandala-scenes/shared/shell/main.svelte';
import { flushSync, mount, unmount } from 'svelte';
import MandalaGrid from '../main';
import { documentReducer } from 'src/mandala-document/state/document-reducer';
import { Unsubscriber } from 'svelte/store';
import { OnError, Store } from 'src/shared/store/store';
import { defaultDocumentState } from 'src/mandala-document/state/default-document-state';
import {
    DocumentState,
    MandalaGridDocument,
} from 'src/mandala-document/state/document-state-type';
import { extractFrontmatter } from 'src/view/helpers/extract-frontmatter';
import { DocumentStoreAction } from 'src/mandala-document/state/document-store-actions';
import {
    DEFAULT_WEEK_PLAN_CALENDAR_SLOTS,
    normalizeWeekPlanCalendarSlots,
    ViewState,
    type LeftSidebarStateSnapshot,
    type MobileSavedSearchReturnSnapshot,
    type WeekPlanLayout,
} from 'src/stores/view/view-state-type';
import { ViewStoreAction } from 'src/stores/view/view-store-actions';
import { defaultViewState } from 'src/stores/view/default-view-state';
import { viewReducer } from 'src/stores/view/view-reducer';
import { viewSubscriptions } from 'src/stores/view/subscriptions/view-subscriptions';
import { onPluginError } from 'src/shared/store/on-plugin-error';
import { InlineEditor } from 'src/obsidian/helpers/inline-editor/inline-editor';
import { id } from 'src/shared/helpers/id';
import invariant from 'tiny-invariant';
import { customIcons } from 'src/shared/helpers/load-custom-icons';

import { setViewType } from 'src/mandala-settings/state/actions/set-view-type';
import { toggleObsidianViewType } from 'src/obsidian/events/workspace/effects/toggle-obsidian-view-type';
import { DocumentSearch } from 'src/stores/view/subscriptions/effects/document-search/document-search';
import { AlignBranch } from 'src/stores/view/subscriptions/effects/align-branch/align-branch';
import { lang } from 'src/lang/lang';
import { tx } from 'src/lang/translate';
import { updateFrontmatter } from 'src/stores/view/subscriptions/actions/document/update-frontmatter';
import { loadFullDocument } from 'src/stores/view/subscriptions/actions/document/load-full-document';
import { refreshActiveViewOfDocument } from 'src/stores/plugin/actions/refresh-active-view-of-document';
import { parseSectionMarker } from 'src/mandala-document/engine/parse-section-marker';
import { selectCard } from 'src/view/helpers/handle-links/helpers/select-card';
import {
    DayPlanTodayNavigation,
    resolveDayPlanTodayNavigation,
    MandalaProfileActivation,
    MandalaSceneKey,
    resolveMandalaProfile,
    resolveMandalaProfileActivation,
    resolveMandalaSceneKey,
} from 'src/mandala-display/logic/mandala-profile';
import {
    dayOfYearFromDate,
    dateFromDayOfYear,
    daysInYear,
    getMissingDayPlanCoreSections,
    parseDayPlanFrontmatter,
} from 'src/mandala-display/logic/day-plan';
import {
    createInitialDayPlanComparison,
    navigateDayPlanComparison as navigateDayPlanComparisonState,
    navigateDayPlanComparisonToDate,
    setDayPlanComparisonMode as setDayPlanComparisonModeState,
    toggleDayPlanComparisonLock as toggleDayPlanComparisonLockState,
    type DayPlanComparisonDirection,
    type DayPlanComparisonSide,
} from 'src/mandala-display/logic/day-plan-comparison';
import type { DayPlanComparisonState } from 'src/stores/view/view-state-type';
import { logger } from 'src/shared/helpers/logger';
import { findNodeColumn } from 'src/mandala-document/tree-utils/find/find-node-column';
import { resolveSubpathJumpNodeId } from 'src/view/helpers/resolve-subpath-jump-node-id';
import { createWorkingSetCooldown } from 'src/view/helpers/working-set-cooldown';
import { closeNodeEditor } from 'src/view/actions/keyboard-shortcuts/helpers/commands/commands/helpers/save-node-content';
import { closeCellPreviewDialog } from 'src/mandala-interaction/helpers/cell-preview-dialog';
import { DocumentPersistence } from 'src/view/helpers/document-persistence';
import {
    ensureCurrentFileCustomLayoutAvailable,
    resolveInitialMandalaDetailSidebarVisible,
    syncCurrentMandalaDetailSidebarVisibility,
    type MandalaUiStateSnapshot,
} from 'src/mandala-settings/state/current-file/mandala-view-state';
import {
    getCurrentMandalaLayoutId as getCurrentMandalaLayoutIdFromRuntimeState,
    getCurrentNx9RowsPerPage as getCurrentNx9RowsPerPageFromRuntimeState,
    isMandalaDetailSidebarVisible as isMandalaDetailSidebarVisibleFromRuntimeState,
    persistCurrentMandalaLayout as persistCurrentMandalaLayoutFromRuntimeState,
    persistMandalaUiState as persistMandalaUiStateToRuntimeState,
    restoreCachedMandalaWeekPlanState as restoreCachedMandalaWeekPlanStateFromRuntimeState,
    restoreCachedMandalaUiState as restoreCachedMandalaUiStateFromRuntimeState,
    setCurrentNx9RowsPerPage as setCurrentNx9RowsPerPageFromRuntimeState,
    toggleCurrentMandalaDetailSidebar as toggleCurrentMandalaDetailSidebarFromRuntimeState,
} from 'src/view/helpers/mandala-view-runtime-state';
import { resolveRestoredSubgridTheme } from 'src/mandala-interaction/helpers/resolve-restored-subgrid-theme';
import { MandalaMode } from 'src/mandala-settings/state/settings-type';
import {
    resolveDocumentMandalaLayoutId,
    resolveMandalaLayoutId,
} from 'src/mandala-display/logic/grid-layout';
import { setActiveCellNx9 } from 'src/mandala-scenes/view-nx9/set-active-cell';
import {
    getMandalaActiveCell9x9,
    getMandalaActiveCellNx9,
    getMandalaWeekAnchorDate,
    getMandalaActiveCellWeek7x9,
    getMandalaWeekCalendarSlots,
    getMandalaWeekPlanLayout,
} from 'src/mandala-scenes/shared/scene-runtime';
import {
    resolveNx9Context,
    resolveNx9CurrentCell,
    resolveNx9PageNavigationTarget,
} from 'src/mandala-scenes/view-nx9/context';
import {
    resolveWeekPlanContext,
    resolveWeekPlanStart,
} from 'src/mandala-display/logic/week-plan-context';
import { buildNineByNineSectionIds } from 'src/mandala-scenes/view-9x9/assemble-cell-view-model';
import { resolveCompatibleMandalaMode } from 'src/mandala-interaction/helpers/resolve-compatible-mandala-mode';
import { resolveNearestThreeByThreeCenterTheme } from 'src/mandala-scenes/view-3x3/subgrid-depth';
import {
    resolveEffectiveMandalaSettings,
    type EffectiveMandalaSettings,
} from 'src/mandala-settings/state/frontmatter/mandala-frontmatter-settings';
import { EditSessionService } from 'src/view/edit-session/edit-session-service';
import type { EditSessionCommitPayload } from 'src/view/edit-session/edit-session-types';
import {
    MandalaSourceRuntime,
    projectWorkingSetDocumentState,
    StaleSourceRevisionError,
} from 'src/mandala-document/runtime/source-document-runtime';
import { buildThreeByThreeSectionIds } from 'src/mandala-document/runtime/working-set';
import { ensureChildrenForSection } from 'src/mandala-interaction/helpers/ensure-node-for-section';
import { applyDayPlanToCore } from 'src/mandala-display/logic/apply-day-plan-to-core';
import {
    patchSectionContents,
    type SectionContentEdit,
} from 'src/mandala-document/runtime/patch-section-contents';
import type { PreparedSectionSave } from 'src/view/helpers/persist-snapshot-queue';
import {
    reconcileStructuralMutation,
    type StructuralMutation,
} from 'src/mandala-document/runtime/reconcile-structural-mutation';
import {
    resolveInitialTarget,
    type InitialTarget,
} from 'src/mandala-document/runtime/initial-target-resolver';
import {
    consumePendingEphemeralState,
    getEphemeralStateLine,
} from 'src/view/helpers/consume-pending-ephemeral-state';
import {
    createSectionLookupFromDocumentState,
    type SectionLookup,
} from 'src/mandala-document/runtime/section-lookup';

export const MANDALA_VIEW_TYPE = 'mandala-grid';

export type DocumentStore = Store<DocumentState, DocumentStoreAction>;
const projectedDocumentStores = new WeakSet<DocumentStore>();
const viewsByDocumentStore = new WeakMap<DocumentStore, Set<MandalaView>>();
const persistenceByDocumentStore = new WeakMap<
    DocumentStore,
    DocumentPersistence
>();
type MobileSavedSearchReturnCapture = (
    editedSection: string,
) => MobileSavedSearchReturnSnapshot | null;
type MobileSavedSearchReturnConsumer = (
    snapshot: MobileSavedSearchReturnSnapshot,
) => void;
export type ViewStore = Store<ViewState, ViewStoreAction, MandalaGridDocument>;
export type SaveDocumentMode = 'content-only' | 'structural';
export type SaveDocumentOptions = {
    mode?: SaveDocumentMode;
    changedSections?: string[];
    structuralMutation?: StructuralMutation;
    recoveryEdits?: Array<{ nodeId: string; content: string }>;
    alreadyPersisted?: boolean;
};

export class MandalaView extends TextFileView {
    component: ReturnType<typeof mount> | undefined;
    documentStore: DocumentStore;
    viewStore: ViewStore;
    container: HTMLElement | null;
    inlineEditor: InlineEditor;
    editSession: EditSessionService;
    documentSearch: DocumentSearch;
    alignBranch: AlignBranch;
    id: string;
    zoomFactor: number;
    private pendingEphemeralState: unknown = null;
    private pendingMobileSavedSearchReturn: MobileSavedSearchReturnSnapshot | null =
        null;
    private mobileSavedSearchReturnCapture: MobileSavedSearchReturnCapture | null =
        null;
    private mobileSavedSearchReturnConsumer: MobileSavedSearchReturnConsumer | null =
        null;
    private consumedBootstrapEphemeralState: unknown = null;
    private hasPendingExplicitJump = false;
    private focusMandalaSectionRequestId = 0;
    private focusMandalaSectionTimer: number | null = null;
    private firstRenderProbeRequestId: number | null = null;
    private readonly onDestroyCallbacks: Set<Unsubscriber> = new Set();
    private activeFilePath: null | string;
    private lastLoadedBody = '';
    private lastLoadedFrontmatter = '';
    private removePersistenceCommitListener: (() => void) | null = null;
    private cachedActivation: {
        frontmatter: string;
        activation: MandalaProfileActivation;
    } | null = null;
    private lastActivationNotice: string | null = null;
    private lastSaveBlockedNoticeKey: string | null = null;
    private lastPersistTransitionNoticeKey: string | null = null;
    private pendingSceneSyncTrace: {
        name: string;
        payload: Record<string, unknown>;
        startedAt: number;
    } | null = null;
    private persistence: DocumentPersistence;
    private readonly mandalaUiStateByPath = new Map<
        string,
        MandalaUiStateSnapshot
    >();
    private sourceRuntime: MandalaSourceRuntime | null = null;
    private workingSetCenter: string | null = null;
    private initialBootstrapTarget: InitialTarget | null = null;
    private fullHydrated = true;
    private readonly workingSetCooldown = createWorkingSetCooldown(() =>
        this.coolToWorkingSet(),
    );

    private coolToWorkingSet() {
        if (!this.sourceRuntime || !this.fullHydrated || !this.file)
            return true;
        if (this.hasSharedViews()) return true;
        const viewState = this.viewStore.getValue();
        if (
            viewState.document.editing.activeNodeId ||
            viewState.ui.mandala.swap.active
        )
            return false;
        const state = this.documentStore.getValue();
        const ids = Object.keys(state.sections.section_id);
        // Structural operations must have reached the source/save queue first.
        if (
            !this.sourceRuntime.index.diagnostics.valid ||
            this.sourceRuntime.source !== extractFrontmatter(this.data).body ||
            ids.length !==
                this.sourceRuntime.index.canonicalOrderedIds.length ||
            ids.some(
                (section) =>
                    this.sourceRuntime?.getContent(section) !==
                    (state.document.content[state.sections.section_id[section]]
                        ?.content ?? ''),
            ) ||
            !this.sourceRuntime.retainNodeIds(state.sections.section_id)
        )
            return true;
        this.fullHydrated = false;
        const activeSection =
            state.sections.id_section[viewState.document.activeNode];
        if (this.mandalaMode === '3x3') {
            this.materializeWorkingSet(
                viewState.ui.mandala.subgridTheme ?? activeSection ?? '1',
            );
        } else if (
            !this.materializeModeWorkingSet(this.mandalaMode, activeSection)
        ) {
            this.fullHydrated = true;
            return true;
        }
        this.recordPerfEvent('document.working-set-cooled', {
            source_count: ids.length,
            materialized_count: Object.keys(
                this.documentStore.getValue().sections.section_id,
            ).length,
        });
        return true;
    }

    constructor(
        leaf: WorkspaceLeaf,
        public plugin: MandalaGrid,
    ) {
        super(leaf);
        this.scope = new Scope(this.app.scope);
        this.documentStore = new Store<DocumentState, DocumentStoreAction>(
            defaultDocumentState(),
            documentReducer,
            this.onViewStoreError,
        );
        this.viewStore = new Store<
            ViewState,
            ViewStoreAction,
            MandalaGridDocument
        >(
            defaultViewState(
                this.plugin.settings.getValue().view.mandalaMode,
                resolveInitialMandalaDetailSidebarVisible(this),
            ),
            viewReducer,
            this.onViewStoreError,
            this.documentStore.getValue().document,
        );

        this.id = id.view();
        this.editSession = new EditSessionService(
            async (payload: EditSessionCommitPayload) => {
                const file = this.file;
                const store = this.documentStore;
                const sectionId =
                    store.getValue().sections.id_section[payload.nodeId];
                if (!file || !sectionId) {
                    new Notice('找不到正在编辑的格子，草稿未保存。');
                    return false;
                }
                const persistence = this.persistence;
                try {
                    await persistence.flush();
                    if (
                        this.app.vault.getAbstractFileByPath(file.path) !== file
                    )
                        throw new Error('目标文件已移动或不存在');
                    const base = this.data;
                    const dayPlan = this.getCurrentDayPlanDays();
                    const committed = await persistence.persistSectionEdits(
                        file.path,
                        [
                            {
                                sectionId,
                                before: payload.previousContent,
                                after: payload.content,
                            },
                        ],
                    );
                    if (
                        dayPlan &&
                        this.documentStore === store &&
                        this.file === file &&
                        this.data === base
                    ) {
                        if (base === committed.before) {
                            this.syncSourceData(committed.after);
                        } else {
                            this.setViewData(committed.after);
                        }
                    }
                } catch (error) {
                    new Notice(
                        `格子保存失败：${error instanceof Error ? error.message : String(error)}`,
                        0,
                    );
                    return false;
                }
                const nodeId = store.getValue().sections.section_id[sectionId];
                if (nodeId) {
                    store.dispatch({
                        type: 'document/update-node-content',
                        payload: { nodeId, content: payload.content },
                        context: {
                            isInSidebar: payload.isInSidebar,
                            alreadyPersisted: true,
                            suppressRefocus: true,
                        },
                    });
                }
                return true;
            },
        );
        this.documentSearch = new DocumentSearch(this);
        this.alignBranch = new AlignBranch(this);
        this.persistence = new DocumentPersistence(this.app);
    }

    get isActive() {
        return (
            this === this.plugin.app.workspace.getActiveViewOfType(MandalaView)
        );
    }

    get isViewOfFile() {
        const path = this.file?.path;
        return path
            ? this.id === this.plugin.store.getValue().documents[path]?.viewId
            : false;
    }

    get mandalaMode(): MandalaMode {
        return this.viewStore.getValue().ui.mandala.mode;
    }

    get dayPlanComparison() {
        return (
            this.viewStore.getValue().ui.mandala.sceneState.dayPlanComparison ??
            null
        );
    }

    canUseDayPlanComparison(
        frontmatter = this.documentStore.getValue().file.frontmatter,
    ) {
        const profile = resolveMandalaProfile(frontmatter);
        return (
            !Platform.isMobile &&
            this.getEffectiveMandalaSettings().general.dayPlanEnabled &&
            profile?.kind === 'day-plan' &&
            profile.dayPlan?.enabled === true
        );
    }

    canUseDayPlanPlainHeadingPreview() {
        return (
            resolveMandalaProfile(
                this.documentStore.getValue().file.frontmatter,
            )?.kind === 'day-plan'
        );
    }

    resolveDayPlanComparisonTheme(date: string) {
        const dayPlan = parseDayPlanFrontmatter(
            this.documentStore.getValue().file.frontmatter,
        );
        if (!dayPlan || date.slice(0, 4) !== String(dayPlan.year)) return '1';
        return String(
            dayOfYearFromDate(
                dayPlan.year,
                Number(date.slice(5, 7)),
                Number(date.slice(8, 10)),
            ),
        );
    }

    resolveDayPlanComparisonDate(theme: string) {
        const dayPlan = parseDayPlanFrontmatter(
            this.documentStore.getValue().file.frontmatter,
        );
        const dayOfYear = Number(theme);
        if (
            !dayPlan ||
            !Number.isInteger(dayOfYear) ||
            dayOfYear < 1 ||
            dayOfYear > daysInYear(dayPlan.year)
        ) {
            return null;
        }
        return dateFromDayOfYear(dayPlan.year, dayOfYear);
    }

    private setDayPlanComparisonState(
        comparison: DayPlanComparisonState | null,
    ) {
        this.viewStore.dispatch({
            type: 'view/mandala/day-plan-comparison/set',
            payload: { comparison },
        });
    }

    private focusDayPlanComparisonActiveNode(
        comparison: DayPlanComparisonState,
    ) {
        const theme = this.resolveDayPlanComparisonTheme(
            comparison.focusedSide === 'left'
                ? comparison.leftDate
                : comparison.rightDate,
        );
        const state = this.documentStore.getValue();
        const activeNodeId = this.viewStore.getValue().document.activeNode;
        const activeSection = state.sections.id_section[activeNodeId];
        if (
            activeSection &&
            buildThreeByThreeSectionIds(theme).includes(activeSection)
        ) {
            return;
        }
        const nodeId = state.sections.section_id[theme];
        if (nodeId) {
            this.viewStore.dispatch({
                type: 'view/set-active-node/core-jump',
                payload: { id: nodeId },
            });
        }
    }

    enterDayPlanComparison() {
        if (!this.canUseDayPlanComparison()) return false;
        const dayPlan = parseDayPlanFrontmatter(
            this.documentStore.getValue().file.frontmatter,
        );
        if (!dayPlan) return false;
        closeNodeEditor(this);
        closeCellPreviewDialog(this);
        const path = this.getCurrentFilePath();
        const preferences = path
            ? this.plugin.settings.getValue().documents[path]?.mandalaView
            : undefined;
        const initial = createInitialDayPlanComparison(dayPlan.year);
        const comparison = setDayPlanComparisonModeState(
            {
                ...initial,
                locked: preferences?.dayPlanComparisonLocked ?? initial.locked,
            },
            dayPlan.year,
            preferences?.dayPlanComparisonMode ?? initial.mode,
        );
        this.setDayPlanComparisonState(comparison);
        this.materializeDayPlanComparisonWorkingSet(comparison);
        this.focusDayPlanComparisonActiveNode(comparison);
        return true;
    }

    exitDayPlanComparison() {
        const comparison = this.dayPlanComparison;
        if (!comparison) return false;
        closeNodeEditor(this);
        closeCellPreviewDialog(this);
        this.setDayPlanComparisonState(null);
        const theme = this.resolveDayPlanComparisonTheme(comparison.rightDate);
        this.viewStore.dispatch({
            type: 'view/mandala/subgrid/enter',
            payload: { theme },
        });
        const nodeId = this.documentStore.getValue().sections.section_id[theme];
        if (nodeId) {
            this.viewStore.dispatch({
                type: 'view/set-active-node/core-jump',
                payload: { id: nodeId },
            });
        }
        return true;
    }

    focusDayPlanComparisonSide(side: DayPlanComparisonSide) {
        const comparison = this.dayPlanComparison;
        if (!comparison) return;
        const next = { ...comparison, focusedSide: side };
        if (comparison.focusedSide !== side) {
            closeNodeEditor(this);
            closeCellPreviewDialog(this);
            this.setDayPlanComparisonState(next);
        }
        this.focusDayPlanComparisonActiveNode(next);
    }

    private persistDayPlanComparisonPreferences(
        change: Partial<Pick<DayPlanComparisonState, 'mode' | 'locked'>>,
    ) {
        const path = this.getCurrentFilePath();
        if (!path) return;
        this.plugin.settings.dispatch({
            type: 'settings/documents/persist-day-plan-comparison',
            payload: { path, ...change },
        });
    }

    setDayPlanComparisonMode(mode: DayPlanComparisonState['mode']) {
        const comparison = this.dayPlanComparison;
        const dayPlan = parseDayPlanFrontmatter(
            this.documentStore.getValue().file.frontmatter,
        );
        if (!comparison || !dayPlan) return false;
        closeNodeEditor(this);
        closeCellPreviewDialog(this);
        this.setDayPlanComparisonState(
            setDayPlanComparisonModeState(comparison, dayPlan.year, mode),
        );
        const next = this.dayPlanComparison;
        this.materializeDayPlanComparisonWorkingSet(next);
        if (next) this.focusDayPlanComparisonActiveNode(next);
        this.persistDayPlanComparisonPreferences({ mode });
        return true;
    }

    toggleDayPlanComparisonLock() {
        const comparison = this.dayPlanComparison;
        if (!comparison) return false;
        const next = toggleDayPlanComparisonLockState(comparison);
        this.setDayPlanComparisonState(next);
        this.persistDayPlanComparisonPreferences({ locked: next.locked });
        return true;
    }

    navigateDayPlanComparison(
        direction: DayPlanComparisonDirection,
        side: DayPlanComparisonSide = this.dayPlanComparison?.focusedSide ??
            'right',
    ) {
        const comparison = this.dayPlanComparison;
        if (!comparison) return false;
        const dayPlan = parseDayPlanFrontmatter(
            this.documentStore.getValue().file.frontmatter,
        );
        if (!dayPlan) return false;
        closeNodeEditor(this);
        closeCellPreviewDialog(this);
        const next = navigateDayPlanComparisonState(
            { ...comparison, focusedSide: side },
            dayPlan.year,
            direction,
        );
        if (
            next.leftDate === comparison.leftDate &&
            next.rightDate === comparison.rightDate &&
            next.focusedSide === comparison.focusedSide
        ) {
            return false;
        }
        this.setDayPlanComparisonState(next);
        if (
            next.leftDate !== comparison.leftDate ||
            next.rightDate !== comparison.rightDate
        ) {
            this.materializeDayPlanComparisonWorkingSet(next);
        }
        this.focusDayPlanComparisonActiveNode(next);
        return true;
    }

    navigateDayPlanComparisonToSection(
        section: string,
        side?: DayPlanComparisonSide,
    ) {
        const comparison = this.dayPlanComparison;
        const dayPlan = parseDayPlanFrontmatter(
            this.documentStore.getValue().file.frontmatter,
        );
        if (!comparison || !dayPlan) return false;
        const targetDate = this.resolveDayPlanComparisonDate(
            section.split('.')[0],
        );
        if (!targetDate) return false;

        let next: DayPlanComparisonState;
        if (side) {
            const from = { ...comparison, focusedSide: side };
            next = navigateDayPlanComparisonToDate(
                from,
                dayPlan.year,
                targetDate,
            );
            if (next === from) return false;
        } else if (
            comparison.leftDate === targetDate &&
            comparison.rightDate === targetDate
        ) {
            next = comparison;
        } else if (comparison.leftDate === targetDate) {
            next = { ...comparison, focusedSide: 'left' };
        } else if (comparison.rightDate === targetDate) {
            next = { ...comparison, focusedSide: 'right' };
        } else {
            next = navigateDayPlanComparisonToDate(
                comparison,
                dayPlan.year,
                targetDate,
            );
        }
        if (next.leftDate !== targetDate && next.rightDate !== targetDate) {
            return false;
        }

        const datesChanged =
            next.leftDate !== comparison.leftDate ||
            next.rightDate !== comparison.rightDate;
        const focusChanged = next.focusedSide !== comparison.focusedSide;
        if (datesChanged || focusChanged) {
            closeNodeEditor(this);
            closeCellPreviewDialog(this);
            this.setDayPlanComparisonState(next);
            if (datesChanged) {
                this.materializeDayPlanComparisonWorkingSet(next);
            }
            this.focusDayPlanComparisonActiveNode(next);
        }
        return true;
    }

    materializeDayPlanComparisonWorkingSet(
        comparison = this.dayPlanComparison,
    ) {
        if (!comparison) return false;
        const themes = [
            this.resolveDayPlanComparisonTheme(comparison.leftDate),
            this.resolveDayPlanComparisonTheme(comparison.rightDate),
        ];
        if (this.sourceRuntime && !this.fullHydrated) {
            this.materializeSections(
                new Set(
                    themes.flatMap((theme) =>
                        buildThreeByThreeSectionIds(theme),
                    ),
                ),
                themes[1],
            );
        }
        const datesByTheme = new Map<string, string>([
            [themes[0], comparison.leftDate],
            [themes[1], comparison.rightDate],
        ]);
        for (const [theme, date] of datesByTheme) {
            const lookup = this.getSectionLookup();
            const completeDay =
                lookup.hasCompleteDayPlanDay?.(theme) ||
                lookup.hasAllDirectSlots(theme);
            if (!completeDay) {
                ensureChildrenForSection(this, theme);
            }
            applyDayPlanToCore(this, theme, theme, date, !completeDay);
        }
        return true;
    }

    get mandalaActiveCellWeek7x9() {
        return getMandalaActiveCellWeek7x9(this.viewStore.getValue());
    }

    set mandalaActiveCellWeek7x9(cell: { row: number; col: number } | null) {
        this.viewStore.dispatch({
            type: 'view/mandala/week-active-cell/set',
            payload: { cell },
        });
    }

    get mandalaWeekAnchorDate() {
        return getMandalaWeekAnchorDate(this.viewStore.getValue());
    }

    get mandalaActiveCell9x9() {
        return getMandalaActiveCell9x9(this.viewStore.getValue());
    }

    set mandalaActiveCell9x9(cell: { row: number; col: number } | null) {
        this.viewStore.dispatch({
            type: 'view/mandala/active-cell/set',
            payload: { cell },
        });
    }

    get mandalaActiveCellNx9() {
        return getMandalaActiveCellNx9(this.viewStore.getValue());
    }

    set mandalaActiveCellNx9(
        cell: { row: number; col: number; page?: number } | null,
    ) {
        this.viewStore.dispatch({
            type: 'view/mandala/nx9-active-cell/set',
            payload: { cell },
        });
    }

    getCurrentFilePath() {
        return this.activeFilePath ?? this.file?.path ?? null;
    }

    registerMobileSavedSearchReturnCapture(
        capture: MobileSavedSearchReturnCapture,
    ) {
        this.mobileSavedSearchReturnCapture = capture;
        return () => {
            if (this.mobileSavedSearchReturnCapture === capture) {
                this.mobileSavedSearchReturnCapture = null;
            }
        };
    }

    captureMobileSavedSearchReturn(editedSection: string) {
        return this.mobileSavedSearchReturnCapture?.(editedSection) ?? null;
    }

    registerMobileSavedSearchReturnConsumer(
        consumer: MobileSavedSearchReturnConsumer,
    ) {
        this.mobileSavedSearchReturnConsumer = consumer;
        if (
            this.pendingMobileSavedSearchReturn &&
            !this.pendingEphemeralState
        ) {
            const snapshot = this.pendingMobileSavedSearchReturn;
            this.pendingMobileSavedSearchReturn = null;
            consumer(snapshot);
        }
        return () => {
            if (this.mobileSavedSearchReturnConsumer === consumer) {
                this.mobileSavedSearchReturnConsumer = null;
            }
        };
    }

    private publishMobileSavedSearchReturn(
        snapshot: MobileSavedSearchReturnSnapshot,
    ) {
        if (this.mobileSavedSearchReturnConsumer) {
            this.mobileSavedSearchReturnConsumer(snapshot);
            return;
        }
        this.pendingMobileSavedSearchReturn = snapshot;
    }

    get isWorkingSetProjection() {
        return Boolean(this.sourceRuntime && !this.fullHydrated);
    }

    get sourceRevision() {
        return this.sourceRuntime?.revision ?? null;
    }

    getInitialBootstrapTarget() {
        return this.initialBootstrapTarget;
    }

    getSectionLookup(): SectionLookup {
        // Structural edits allocate live node IDs that may differ from the
        // source index. Once hydrated, clicks must address the live store.
        if (this.sourceRuntime && !this.fullHydrated) {
            return this.sourceRuntime.lookup;
        }
        return createSectionLookupFromDocumentState(
            this.documentStore.getValue(),
        );
    }

    getSourceSectionIds() {
        return (
            this.sourceRuntime?.index.canonicalOrderedIds ??
            Object.keys(this.documentStore.getValue().sections.section_id)
        );
    }

    getCommittedDayPlanMarkdown() {
        const path = this.getCurrentFilePath();
        if (path && this.getCurrentDayPlanDays())
            return this.persistence.getDiskSource(path);
    }

    getContentForNode(nodeId: string) {
        const content = this.documentStore.getValue().document.content[nodeId];
        if (content) return content.content;
        const section = this.sourceRuntime?.getSectionId(nodeId);
        return section ? this.sourceRuntime?.getContent(section) ?? '' : '';
    }

    ensureFullHydrated(reason: string) {
        if (
            !this.sourceRuntime ||
            (this.fullHydrated &&
                !projectedDocumentStores.has(this.documentStore))
        )
            return false;
        if (this.fullHydrated) {
            const state = this.documentStore.getValue();
            if (
                Object.entries(state.sections.section_id).some(
                    ([section, node]) =>
                        this.sourceRuntime?.getContent(section) !==
                        state.document.content[node]?.content,
                )
            )
                return false;
        }
        invariant(this.file);
        const startedAt = performance.now();
        const { body, frontmatter } = extractFrontmatter(this.data);
        const activeNodeId = this.viewStore.getValue().document.activeNode;
        const activeSection =
            this.documentStore.getValue().sections.id_section[activeNodeId] ??
            this.workingSetCenter ??
            this.sourceRuntime.index.rootIds[0] ??
            '1';

        // Subscribers can request lookups or saves while the load dispatches.
        // They must see the incoming full document, not rematerialize a subset.
        this.fullHydrated = true;
        projectedDocumentStores.delete(this.documentStore);
        try {
            loadFullDocument(this, body, frontmatter, activeSection);
        } catch (error) {
            this.fullHydrated = false;
            projectedDocumentStores.add(this.documentStore);
            throw error;
        }
        this.workingSetCenter = null;
        this.workingSetCooldown.schedule();
        this.recordPerfEvent('document.full-hydration', {
            reason,
            sections_count: this.sourceRuntime.index.canonicalOrderedIds.length,
            hydrate_ms: Number((performance.now() - startedAt).toFixed(2)),
        });
        return true;
    }

    materializeWorkingSet(centerSection: string, activeSection?: string) {
        if (!this.sourceRuntime || this.fullHydrated) return false;
        const sectionIds = [
            ...buildThreeByThreeSectionIds(centerSection),
            ...(activeSection ? [activeSection] : []),
        ];
        const comparison = this.dayPlanComparison;
        if (comparison) {
            sectionIds.push(
                ...buildThreeByThreeSectionIds(
                    this.resolveDayPlanComparisonTheme(comparison.leftDate),
                ),
                ...buildThreeByThreeSectionIds(
                    this.resolveDayPlanComparisonTheme(comparison.rightDate),
                ),
            );
        }
        return this.materializeSections(sectionIds, centerSection);
    }

    materializeSections(sectionIds: Iterable<string>, centerSection?: string) {
        if (!this.sourceRuntime || this.fullHydrated || this.hasSharedViews())
            return false;
        projectedDocumentStores.add(this.documentStore);
        const currentState = this.documentStore.getValue();
        const requestedSectionIds = [...sectionIds];
        let activeSection = this.sourceRuntime.getSectionId(
            this.viewStore.getValue().document.activeNode,
        );
        if (!activeSection) activeSection = centerSection ?? null;
        if (activeSection) requestedSectionIds.push(activeSection);
        const preservedNodeIds = [
            ...currentState.pinnedNodes.Ids,
            ...this.viewStore.getValue().document.selectedNodes,
            this.viewStore.getValue().document.editing.activeNodeId,
        ];
        for (const nodeId of preservedNodeIds) {
            if (!nodeId) continue;
            const sectionId = this.sourceRuntime.getSectionId(nodeId);
            if (sectionId) requestedSectionIds.push(sectionId);
        }
        for (const requestedSectionId of [...requestedSectionIds]) {
            let parent = this.sourceRuntime.getParent(requestedSectionId);
            while (parent) {
                requestedSectionIds.push(parent);
                parent = this.sourceRuntime.getParent(parent);
            }
        }

        const startedAt = performance.now();
        const workingSet = this.sourceRuntime.materialize(requestedSectionIds);
        const currentIds = Object.keys(currentState.sections.section_id);
        if (
            currentIds.length === workingSet.materializedSectionIds.length &&
            workingSet.materializedSectionIds.every(
                (section) =>
                    currentState.sections.section_id[section] ===
                        workingSet.sections.get(section)?.nodeId &&
                    currentState.document.content[
                        currentState.sections.section_id[section]
                    ]?.content === workingSet.sections.get(section)?.content,
            )
        ) {
            this.workingSetCenter = centerSection ?? this.workingSetCenter;
            return false;
        }
        const nextState = projectWorkingSetDocumentState(
            this.documentStore.getValue(),
            this.sourceRuntime,
            workingSet,
            extractFrontmatter(this.data).frontmatter,
        );
        this.documentStore.set(nextState);
        this.viewStore.setContext(nextState.document);
        this.workingSetCenter = centerSection ?? this.workingSetCenter;
        this.recordPerfEvent('document.working-set-materialized', {
            center_section: centerSection,
            requested_count: workingSet.requestedSectionIds.length,
            materialized_count: workingSet.materializedSectionIds.length,
            cache_hits: 0,
            materialize_ms: Number((performance.now() - startedAt).toFixed(2)),
        });
        return true;
    }

    private materializeModeWorkingSet(
        mode: MandalaMode,
        preferredActiveSection?: string | null,
        requestedPage?: number | null,
    ) {
        if (!this.sourceRuntime || this.fullHydrated) {
            return false;
        }
        const activeSection =
            preferredActiveSection ??
            this.sourceRuntime.getSectionId(
                this.viewStore.getValue().document.activeNode,
            );
        if (mode === 'nx9') {
            const settings = this.plugin.settings.getValue();
            const isWeekPlan =
                resolveMandalaSceneKey({
                    frontmatter: this.documentStore.getValue().file.frontmatter,
                    viewKind: mode,
                    weekPlanEnabled: settings.general.weekPlanEnabled,
                }).variant === 'week-7x9';
            if (isWeekPlan) {
                const weekContext = resolveWeekPlanContext({
                    frontmatter: this.documentStore.getValue().file.frontmatter,
                    anchorDate: this.mandalaWeekAnchorDate,
                    weekStart: resolveWeekPlanStart(
                        getMandalaWeekPlanLayout(this.viewStore.getValue()),
                        this.getEffectiveMandalaSettings().general.weekStart,
                    ),
                });
                const weekLayout = getMandalaWeekPlanLayout(
                    this.viewStore.getValue(),
                );
                const calendarSlots = getMandalaWeekCalendarSlots(
                    this.viewStore.getValue(),
                );
                const weekSectionIds = weekContext.rows.flatMap((row) =>
                    row.coreSection
                        ? buildThreeByThreeSectionIds(row.coreSection).filter(
                              (_, index) =>
                                  weekLayout !== 'calendar' ||
                                  calendarSlots.includes(index),
                          )
                        : [],
                );
                this.materializeSections(
                    weekSectionIds,
                    activeSection ??
                        weekContext.rows[0]?.coreSection ??
                        undefined,
                );
                return true;
            }

            const rootIds = this.sourceRuntime.getRootSections();
            const activeRoot =
                activeSection?.split('.')[0] ?? rootIds[0] ?? '1';
            const activeRootIndex = Math.max(0, rootIds.indexOf(activeRoot));
            const rowsPerPage = this.getCurrentNx9RowsPerPage(settings);
            const page =
                requestedPage ??
                (preferredActiveSection
                    ? Math.floor(activeRootIndex / rowsPerPage)
                    : this.mandalaActiveCellNx9?.page) ??
                Math.floor(activeRootIndex / rowsPerPage);
            const pageRootIds = rootIds.slice(
                page * rowsPerPage,
                (page + 1) * rowsPerPage,
            );
            const pageSectionIds = pageRootIds.flatMap((rootId) =>
                buildThreeByThreeSectionIds(rootId),
            );
            this.materializeSections(pageSectionIds, activeRoot);
            return true;
        }
        if (mode !== '9x9') return false;
        const baseTheme =
            activeSection?.split('.')[0] ??
            this.workingSetCenter ??
            this.sourceRuntime.getRootSections()[0] ??
            '1';
        const settings = this.plugin.settings.getValue();
        const layoutId = this.getCurrentMandalaLayoutId(settings);
        this.materializeSections(
            buildNineByNineSectionIds({
                selectedLayoutId: layoutId,
                customLayouts: settings.view.mandalaGridCustomLayouts ?? [],
                baseTheme,
            }),
            baseTheme,
        );
        return true;
    }

    materializeCoreWorkingSet(section: string) {
        const mode = this.mandalaMode;
        if (mode !== '3x3')
            return this.materializeModeWorkingSet(mode, section);
        return this.getCurrentDayPlanDays()
            ? this.materializeWorkingSet(section.split('.')[0], section)
            : this.materializeWorkingSet(section);
    }

    materializeSubgridForExit(theme: string) {
        if (!this.sourceRuntime || this.fullHydrated) return false;
        const parent =
            this.sourceRuntime.getParent(theme) ??
            (Number(theme) > 1 ? String(Number(theme) - 1) : '1');
        const sections = this.sourceRuntime.index.canonicalOrderedIds.filter(
            (section) => section === theme || section.startsWith(`${theme}.`),
        );
        if (parent) sections.push(parent);
        return this.materializeSections(sections, theme);
    }

    materializeNx9Page(page: number) {
        return this.materializeModeWorkingSet('nx9', null, page);
    }

    materializeNineByNineWorkingSet() {
        return this.materializeModeWorkingSet('9x9');
    }

    materializeWeekPlanWorkingSet() {
        return this.materializeModeWorkingSet('nx9');
    }

    private prepareMandalaMode(mode: MandalaMode, reason: string) {
        if (mode === '3x3') {
            if (this.sourceRuntime && !this.fullHydrated) {
                const activeSection = this.sourceRuntime.getSectionId(
                    this.viewStore.getValue().document.activeNode,
                );
                const centerSection =
                    this.workingSetCenter ??
                    activeSection?.split('.')[0] ??
                    this.sourceRuntime.getRootSections()[0] ??
                    '1';
                this.materializeWorkingSet(
                    centerSection,
                    activeSection ?? undefined,
                );
            }
            return;
        }
        if (!this.materializeModeWorkingSet(mode)) {
            this.ensureFullHydrated(reason);
        }
    }

    recordPerfEvent(name: string, payload: Record<string, unknown> = {}) {
        this.plugin.perfRecorder.record(name, payload, {
            filePath: this.getCurrentFilePath(),
            mode: this.mandalaMode,
        });
    }

    recordPerfAfterNextPaint(
        name: string,
        startedAt: number,
        payload: Record<string, unknown> = {},
    ) {
        this.plugin.perfRecorder.recordAfterNextPaint(
            name,
            startedAt,
            payload,
            {
                filePath: this.getCurrentFilePath(),
                mode: this.mandalaMode,
            },
        );
    }

    beginSceneSyncTrace(name: string, payload: Record<string, unknown> = {}) {
        this.pendingSceneSyncTrace = {
            name,
            payload,
            startedAt: performance.now(),
        };
    }

    flushSceneSyncTrace(payload: Record<string, unknown> = {}) {
        if (!this.pendingSceneSyncTrace) return;
        const trace = this.pendingSceneSyncTrace;
        this.pendingSceneSyncTrace = null;
        this.recordPerfEvent(trace.name, {
            ...trace.payload,
            ...payload,
            total_ms: Number((performance.now() - trace.startedAt).toFixed(2)),
        });
    }

    getCurrentMandalaLayoutId(settings = this.plugin.settings.getValue()) {
        return getCurrentMandalaLayoutIdFromRuntimeState(this, settings);
    }

    isMandalaDetailSidebarVisible() {
        return isMandalaDetailSidebarVisibleFromRuntimeState(this);
    }

    toggleCurrentMandalaDetailSidebar() {
        toggleCurrentMandalaDetailSidebarFromRuntimeState(this);
    }

    canUseWeekPlanMode(
        frontmatter = this.documentStore.getValue().file.frontmatter,
    ) {
        const profile = resolveMandalaProfile(frontmatter);
        const effective = this.getEffectiveMandalaSettings();
        return (
            effective.general.weekPlanEnabled && profile?.kind === 'day-plan'
        );
    }

    canUse9x9Mode() {
        return this.getEffectiveMandalaSettings().view.enable9x9View;
    }

    canUseNx9Mode(
        frontmatter = this.documentStore.getValue().file.frontmatter,
    ) {
        return (
            this.getEffectiveMandalaSettings().view.enableNx9View &&
            !Platform.isMobile &&
            this.documentStore.getValue().meta.isMandala &&
            (!resolveMandalaProfile(frontmatter)?.dayPlan ||
                this.canUseWeekPlanMode(frontmatter))
        );
    }

    getMandalaSceneKey(
        frontmatter = this.documentStore.getValue().file.frontmatter,
    ): MandalaSceneKey {
        const effective = this.getEffectiveMandalaSettings();
        return resolveMandalaSceneKey({
            frontmatter,
            viewKind: this.mandalaMode,
            weekPlanEnabled: effective.general.weekPlanEnabled,
        });
    }

    isWeekPlanVariant(
        frontmatter = this.documentStore.getValue().file.frontmatter,
    ) {
        return this.getMandalaSceneKey(frontmatter).variant === 'week-7x9';
    }

    getCurrentNx9RowsPerPage(settings = this.plugin.settings.getValue()) {
        return getCurrentNx9RowsPerPageFromRuntimeState(this, settings);
    }

    getCurrentDayPlanDays() {
        const dayPlan = parseDayPlanFrontmatter(
            this.documentStore.getValue().file.frontmatter,
        );
        return dayPlan?.year ? daysInYear(dayPlan.year) : undefined;
    }

    setCurrentNx9RowsPerPage(rowsPerPage: number) {
        setCurrentNx9RowsPerPageFromRuntimeState(this, rowsPerPage);
        if (this.mandalaMode === 'nx9' && !this.isWeekPlanVariant()) {
            this.materializeNx9Page(this.mandalaActiveCellNx9?.page ?? 0);
        }
    }

    focusNx9Page(direction: 'prev' | 'next') {
        if (this.mandalaMode !== 'nx9' || this.isWeekPlanVariant()) return;

        const documentState = this.documentStore.getValue();
        const activeNodeId = this.viewStore.getValue().document.activeNode;
        const activeSection =
            documentState.sections.id_section[activeNodeId] ?? null;
        const context = resolveNx9Context({
            sectionIdMap: documentState.sections.section_id,
            documentContent: documentState.document.content,
            rowsPerPage: this.getCurrentNx9RowsPerPage(),
            activeSection,
            activeCell: this.mandalaActiveCellNx9,
            coreSectionMax:
                this.getEffectiveMandalaSettings().view.coreSectionMax,
            sectionLookup: this.getSectionLookup(),
            dayPlanDays: this.getCurrentDayPlanDays(),
        });
        const targetPage =
            direction === 'prev'
                ? context.currentPage - 1
                : context.currentPage + 1;
        if (targetPage < 0 || targetPage >= context.totalPages) return;

        const currentCell = resolveNx9CurrentCell({
            activeCell: this.mandalaActiveCellNx9,
            activeSection,
            context,
        });
        const target = resolveNx9PageNavigationTarget({
            context,
            page: targetPage,
            preferredCol: currentCell.col,
        });
        if (!target) return;

        setActiveCellNx9(this, {
            row: target.row,
            col: target.col,
            page: target.page,
        });
        const section = context.sectionForCell(
            target.row,
            target.col,
            target.page,
        );
        if (!section) return;
        this.materializeNx9Page(target.page);
        const nextNodeId =
            this.documentStore.getValue().sections.section_id[section];
        if (!nextNodeId || nextNodeId === activeNodeId) return;
        this.viewStore.dispatch({
            type: 'view/set-active-node/mouse-silent',
            payload: { id: nextNodeId },
        });
    }

    setMandalaMode(mode: MandalaMode) {
        if (mode === '9x9' && !this.canUse9x9Mode()) {
            new Notice('9X9 视图已在插件设置中关闭。');
            return false;
        }
        if (
            mode === 'nx9' &&
            !this.getEffectiveMandalaSettings().view.enableNx9View
        ) {
            new Notice('当前 nx9 视图已在插件设置中关闭。');
            return false;
        }
        if (mode === 'nx9' && !this.canUseNx9Mode()) {
            new Notice('当前 nx9 视图仅支持桌面端的 mandala 文件。');
            return false;
        }
        if (mode !== this.mandalaMode) closeNodeEditor(this);
        if (this.dayPlanComparison) {
            this.exitDayPlanComparison();
        }
        this.prepareMandalaMode(mode, `mode:${mode}`);
        this.viewStore.dispatch({
            type: 'view/mandala/mode/set',
            payload: { mode },
        });
        this.plugin.settings.dispatch({
            type: 'settings/view/mandala/set-mode',
            payload: { mode },
        });
        return true;
    }

    cycleMandalaMode() {
        const current = this.mandalaMode;
        if (current === '3x3' && this.canUseDayPlanComparison()) {
            if (!this.dayPlanComparison) {
                return this.enterDayPlanComparison();
            }
            this.exitDayPlanComparison();
            const next = this.canUse9x9Mode()
                ? '9x9'
                : this.canUseNx9Mode()
                  ? 'nx9'
                  : '3x3';
            return next === '3x3' ? true : this.setMandalaMode(next);
        }
        const next =
            current === '3x3'
                ? this.canUse9x9Mode()
                    ? '9x9'
                    : this.canUseNx9Mode()
                      ? 'nx9'
                      : '3x3'
                : current === '9x9'
                  ? this.canUseNx9Mode()
                      ? 'nx9'
                      : '3x3'
                  : '3x3';
        return this.setMandalaMode(next);
    }

    ensureCompatibleMandalaMode(
        frontmatter = this.documentStore.getValue().file.frontmatter,
    ) {
        if (
            this.dayPlanComparison &&
            !this.canUseDayPlanComparison(frontmatter)
        ) {
            this.exitDayPlanComparison();
        }
        const currentMode = this.mandalaMode;
        const nextMode = resolveCompatibleMandalaMode({
            currentMode,
            canUse9x9Mode: this.canUse9x9Mode(),
            canUseNx9Mode: this.canUseNx9Mode(frontmatter),
        });

        if (!nextMode || nextMode === currentMode) {
            return false;
        }

        this.prepareMandalaMode(nextMode, `compatible-mode:${nextMode}`);
        this.viewStore.dispatch({
            type: 'view/mandala/mode/set',
            payload: { mode: nextMode },
        });
        return true;
    }

    getState(): Record<string, unknown> {
        const viewState = this.viewStore.getValue();
        return {
            ...super.getState(),
            mandalaMode: this.mandalaMode,
            weekPlanLayout: getMandalaWeekPlanLayout(viewState),
            weekCalendarSlots: getMandalaWeekCalendarSlots(viewState),
        };
    }

    async setState(state: unknown, result: ViewStateResult): Promise<void> {
        const nextModeRaw = this.readMandalaModeFromState(state);
        const nextMode =
            nextModeRaw &&
            (resolveCompatibleMandalaMode({
                currentMode: nextModeRaw,
                canUse9x9Mode: this.canUse9x9Mode(),
                canUseNx9Mode: this.canUseNx9Mode(),
            }) ??
                nextModeRaw);
        if (nextMode && nextMode !== this.mandalaMode) {
            this.prepareMandalaMode(nextMode, `state-mode:${nextMode}`);
            this.viewStore.dispatch({
                type: 'view/mandala/mode/set',
                payload: { mode: nextMode },
            });
        }
        const nextWeekPlanLayout = this.readWeekPlanLayoutFromState(state);
        if (nextWeekPlanLayout) {
            this.viewStore.dispatch({
                type: 'view/mandala/week-layout/set',
                payload: { layout: nextWeekPlanLayout },
            });
        }
        const nextWeekCalendarSlots =
            this.readWeekCalendarSlotsFromState(state);
        if (nextWeekCalendarSlots) {
            this.viewStore.dispatch({
                type: 'view/mandala/week-calendar-slots/set',
                payload: { slots: nextWeekCalendarSlots },
            });
        }
        await super.setState(state, result);
    }

    getViewData(): string {
        return this.data;
    }

    setViewData(data: string, clear = false): void {
        if (!this.activeFilePath && this.file) {
            this.data = data;
            this.activeFilePath = this.file?.path;
            void this.loadInitialData();
        } else {
            if (!this.isViewOfFile || !this.file) return;

            const previousPath = this.activeFilePath;
            const nextPath = this.file.path;
            const switchedFile = previousPath !== nextPath;
            const changingFile = clear || switchedFile;

            if (changingFile) {
                this.debouncedLoadDocumentToStore.cancel();
                closeNodeEditor(this);
                this.editSession.endSession();
                if (previousPath) {
                    void this.flushPendingPersistSnapshotsForTransition(
                        switchedFile ? 'switch-file' : 'replace-view-data',
                    );
                    void this.persistMandalaUiState(previousPath);
                }
            }

            this.data = data;

            if (switchedFile) {
                this.setDayPlanComparisonState(null);
                this.resetLeftSidebarState();
                this.resetWeekPlanPresentation();
                this.workingSetCooldown.cancel();
                this.activeFilePath = nextPath;
                this.lastLoadedBody = '';
                this.lastLoadedFrontmatter = '';
                this.cachedActivation = null;
                this.lastActivationNotice = null;
                this.sourceRuntime = null;
                this.workingSetCenter = null;
                this.consumedBootstrapEphemeralState = null;
                this.initialBootstrapTarget = null;
                this.fullHydrated = true;
                this.loadDocumentToStore();
                return;
            }

            if (clear) {
                this.loadDocumentToStore();
                return;
            }

            this.debouncedLoadDocumentToStore();
        }
    }

    private resetLeftSidebarState() {
        this.viewStore.batch(() => {
            this.viewStore.dispatch({
                type: 'view/left-sidebar/set-mode',
                payload: { mode: 'cards' },
            });
            this.viewStore.dispatch({
                type: 'view/left-sidebar/set-card-display',
                payload: { display: 'summary' },
            });
            this.viewStore.dispatch({
                type: 'view/left-sidebar/set-pinned-sort-mode',
                payload: { mode: 'section' },
            });
            this.viewStore.dispatch({
                type: 'view/left-sidebar/set-search-key',
                payload: { key: '' },
            });
        });
    }

    private readMobileSavedSearchReturn(
        value: unknown,
    ): MobileSavedSearchReturnSnapshot | null {
        if (!value || typeof value !== 'object') return null;
        const candidate = value as Record<string, unknown>;
        const rawHistoryBySearch = candidate.historyBySearch;
        const rawPreviousSections = candidate.previousSections;
        const lastTargetSection = candidate.lastTargetSection;
        const visibleAnchor = candidate.visibleAnchor;
        if (
            typeof candidate.filePath !== 'string' ||
            typeof candidate.searchKey !== 'string' ||
            typeof candidate.editedSection !== 'string' ||
            !Array.isArray(rawHistoryBySearch) ||
            !rawHistoryBySearch.every((entry) => {
                if (!entry || typeof entry !== 'object') return false;
                const item = entry as Record<string, unknown>;
                return (
                    typeof item.key === 'string' &&
                    typeof item.latest === 'string' &&
                    (item.previous === null ||
                        typeof item.previous === 'string')
                );
            }) ||
            !Array.isArray(rawPreviousSections) ||
            !rawPreviousSections.every(
                (section) => typeof section === 'string',
            ) ||
            (lastTargetSection !== null &&
                typeof lastTargetSection !== 'string') ||
            typeof candidate.scrollTop !== 'number' ||
            !Number.isFinite(candidate.scrollTop)
        ) {
            return null;
        }
        const historyBySearch = rawHistoryBySearch as unknown[];
        const previousSections = rawPreviousSections as string[];

        let normalizedVisibleAnchor:
            | MobileSavedSearchReturnSnapshot['visibleAnchor']
            | undefined;
        if (visibleAnchor !== undefined) {
            if (!visibleAnchor || typeof visibleAnchor !== 'object') {
                return null;
            }
            const anchor = visibleAnchor as Record<string, unknown>;
            if (
                typeof anchor.section !== 'string' ||
                typeof anchor.offsetTop !== 'number' ||
                !Number.isFinite(anchor.offsetTop)
            ) {
                return null;
            }
            normalizedVisibleAnchor = {
                section: anchor.section,
                offsetTop: anchor.offsetTop,
            };
        }

        return {
            filePath: candidate.filePath,
            searchKey: candidate.searchKey,
            editedSection: candidate.editedSection,
            historyBySearch: historyBySearch.map((entry) => {
                const item = entry as Record<string, unknown>;
                return {
                    key: item.key as string,
                    latest: item.latest as string,
                    previous: item.previous as string | null,
                };
            }),
            previousSections: [...previousSections],
            lastTargetSection,
            scrollTop: candidate.scrollTop,
            ...(normalizedVisibleAnchor
                ? { visibleAnchor: normalizedVisibleAnchor }
                : {}),
        };
    }

    private readLeftSidebarState(
        state: unknown,
    ): LeftSidebarStateSnapshot | null {
        if (!state || typeof state !== 'object') return null;
        const snapshot = (state as { leftSidebarState?: unknown })
            .leftSidebarState;
        if (!snapshot || typeof snapshot !== 'object') return null;

        const candidate = snapshot as Record<string, unknown>;
        const leftSidebarMode = candidate.leftSidebarMode;
        const leftSidebarCardDisplay = candidate.leftSidebarCardDisplay;
        const leftSidebarPinnedSortMode = candidate.leftSidebarPinnedSortMode;
        const leftSidebarSearchKey = candidate.leftSidebarSearchKey;
        if (
            (leftSidebarMode !== 'cards' && leftSidebarMode !== 'search') ||
            (leftSidebarCardDisplay !== 'summary' &&
                leftSidebarCardDisplay !== 'full') ||
            (leftSidebarPinnedSortMode !== 'section' &&
                leftSidebarPinnedSortMode !== 'color' &&
                leftSidebarPinnedSortMode !== 'colored') ||
            typeof leftSidebarSearchKey !== 'string'
        ) {
            return null;
        }

        const mobileSavedSearchReturn = this.readMobileSavedSearchReturn(
            candidate.mobileSavedSearchReturn,
        );

        return {
            leftSidebarMode,
            leftSidebarCardDisplay,
            leftSidebarPinnedSortMode,
            leftSidebarSearchKey,
            ...(mobileSavedSearchReturn ? { mobileSavedSearchReturn } : {}),
        };
    }

    private restoreLeftSidebarState(state: LeftSidebarStateSnapshot) {
        this.viewStore.batch(() => {
            this.viewStore.dispatch({
                type: 'view/left-sidebar/set-mode',
                payload: { mode: state.leftSidebarMode },
            });
            this.viewStore.dispatch({
                type: 'view/left-sidebar/set-card-display',
                payload: { display: state.leftSidebarCardDisplay },
            });
            this.viewStore.dispatch({
                type: 'view/left-sidebar/set-pinned-sort-mode',
                payload: { mode: state.leftSidebarPinnedSortMode },
            });
            this.viewStore.dispatch({
                type: 'view/left-sidebar/set-search-key',
                payload: { key: state.leftSidebarSearchKey },
            });
        });
    }

    async onUnloadFile(_file?: TFile) {
        this.workingSetCooldown.cancel();
        this.cancelFocusMandalaSection();
        this.cancelFirstRenderProbe();
        this.debouncedLoadDocumentToStore.cancel();
        const saving = this.editSession.waitForSave();
        closeNodeEditor(this);
        this.setDayPlanComparisonState(null);
        if (this.file?.path) {
            this.persistMandalaUiState(this.file.path);
        }
        this.resetWeekPlanPresentation();
        this.workingSetCooldown.cancel();
        const flushing =
            this.flushPendingPersistSnapshotsForTransition('close-view');
        for (const unsubscribe of this.onDestroyCallbacks) unsubscribe();
        this.onDestroyCallbacks.clear();
        this.leaveDocumentViews();
        if (this.component) {
            await unmount(this.component);
            this.component = undefined;
        }
        this.activeFilePath = null;
        this.lastLoadedBody = '';
        this.lastLoadedFrontmatter = '';
        this.pendingMobileSavedSearchReturn = null;
        this.mobileSavedSearchReturnCapture = null;
        this.mobileSavedSearchReturnConsumer = null;
        this.cachedActivation = null;
        this.lastActivationNotice = null;
        this.sourceRuntime = null;
        this.workingSetCenter = null;
        this.consumedBootstrapEphemeralState = null;
        this.initialBootstrapTarget = null;
        this.fullHydrated = true;
        this.contentEl.empty();
        this.documentStore = new Store<DocumentState, DocumentStoreAction>(
            defaultDocumentState(),
            documentReducer,
            this.onViewStoreError,
        );
        if (this.inlineEditor) {
            await this.inlineEditor.unloadFile();
        }
        this.persistence = new DocumentPersistence(this.app);
        refreshActiveViewOfDocument(this);
        await Promise.all([saving, flushing]);
    }

    clear(): void {
        this.debouncedLoadDocumentToStore.cancel();
        closeNodeEditor(this);
        void this.flushPendingPersistSnapshotsForTransition('clear-view');
        this.workingSetCooldown.cancel();
        this.data = '';
    }

    getViewType() {
        return MANDALA_VIEW_TYPE;
    }

    getIcon(): IconName {
        return customIcons.mandalaGrid.name;
    }

    getDisplayText() {
        return this.file ? this.file.basename : '';
    }

    async onOpen() {
        await super.onOpen();
        if (Platform.isMobile) {
            void import(
                'src/obsidian/helpers/inline-editor/section-native-editor-session'
            ).then(({ ensureSectionSessionMaintenance }) => {
                void ensureSectionSessionMaintenance(this);
            });
        }
    }

    async onClose() {
        await this.onUnloadFile();
    }

    setEphemeralState(state: unknown) {
        super.setEphemeralState(state);
        if (!state) return;
        const documentLoaded =
            this.documentStore.getValue().document.columns.length > 0 ||
            Boolean(this.sourceRuntime?.builtIndex?.diagnostics.valid);
        const leftSidebarState = this.readLeftSidebarState(state);
        if (leftSidebarState) {
            this.restoreLeftSidebarState(leftSidebarState);
            const mobileSavedSearchReturn =
                leftSidebarState.mobileSavedSearchReturn;
            if (mobileSavedSearchReturn) {
                if (documentLoaded) {
                    this.pendingMobileSavedSearchReturn = null;
                    this.publishMobileSavedSearchReturn(
                        mobileSavedSearchReturn,
                    );
                } else {
                    this.pendingMobileSavedSearchReturn =
                        mobileSavedSearchReturn;
                }
            } else {
                this.pendingMobileSavedSearchReturn = null;
            }
        }
        if (this.isExplicitJumpState(state)) {
            this.hasPendingExplicitJump = true;
            this.cancelFocusMandalaSection();
        }
        if (!documentLoaded) {
            this.pendingEphemeralState = state;
            return;
        }
        const dayPlanSection = this.getEphemeralDayPlanSection(state);
        if (dayPlanSection) {
            void this.handleSectionJump(dayPlanSection).finally(() => {
                this.hasPendingExplicitJump = false;
            });
        } else if (
            typeof (state as { subpath?: string }).subpath === 'string'
        ) {
            void this.handleSubpathJump(
                (state as { subpath: string }).subpath,
            ).finally(() => {
                this.hasPendingExplicitJump = false;
            });
        } else if (typeof (state as { line?: number }).line === 'number') {
            void this.handleLineJump((state as { line: number }).line).finally(
                () => {
                    this.hasPendingExplicitJump = false;
                },
            );
        }
    }

    onViewStoreError: OnError<DocumentStoreAction | ViewStoreAction> = (
        error,
        location,
        action,
    ) => {
        if (action && action.type === 'document/file/load-from-disk') {
            if (this.file) {
                this.plugin.store.dispatch({
                    type: 'plugin/documents/unregister-document-store',
                    payload: { path: this.file.path },
                });
                setViewType(this.plugin, this.file.path, 'markdown');
                toggleObsidianViewType(
                    this.plugin,
                    this.plugin.app.workspace.getLeaf(),
                    'markdown',
                );
            }
        }
        onPluginError(error, location, action);
    };

    saveDocument = (options: SaveDocumentOptions = {}) => {
        invariant(this.file);
        if (this.getSaveOwner() !== this) return;
        const mode = options.mode ?? 'structural';
        if (
            mode === 'structural' &&
            projectedDocumentStores.has(this.documentStore)
        ) {
            this.preserveBlockedState(this.documentStore.getValue());
            new Notice(
                tx(
                    '保存已中止：共享文档只加载了部分内容。请保留当前视图并重新加载文件。',
                ),
                0,
            );
            return;
        }
        const state = this.documentStore.getValue();
        const saveStartedMs = performance.now();
        const changedSections = Array.from(
            new Set(
                (options.changedSections ?? []).filter(
                    (section): section is string => typeof section === 'string',
                ),
            ),
        );
        if (!state.meta.mandalaV2.enabled) {
            throw new Error(
                'MandalaGrid V2 document state is required for saveDocument',
            );
        }
        const dayPlan = resolveMandalaProfile(state.file.frontmatter)?.dayPlan;
        const dayPlanDays = dayPlan?.year
            ? daysInYear(dayPlan.year)
            : undefined;
        const missingDayPlanSections =
            dayPlan && (mode === 'structural' || !dayPlanDays)
                ? getMissingDayPlanCoreSections(
                      mode === 'structural'
                          ? Object.keys(state.sections.section_id)
                          : this.sourceRuntime?.index.rootIds ??
                                Object.keys(state.sections.section_id),
                      dayPlan.year,
                  )
                : [];
        if (missingDayPlanSections.length > 0) {
            this.preserveBlockedState(state, options.recoveryEdits);
            const firstMissingSection = missingDayPlanSections[0] ?? '?';
            const message = tx(
                '保存已中止：日计划缺少日期核心格（section {0}）。请先修复日计划结构。',
                firstMissingSection,
            );
            const blockedKey = `${this.file.path}:day-plan:${firstMissingSection}`;
            if (this.lastSaveBlockedNoticeKey !== blockedKey) {
                this.lastSaveBlockedNoticeKey = blockedKey;
                new Notice(message, 5000);
            }
            logger.error('[mandala-document] day-plan save blocked', {
                file: this.file.path,
                missing_sections: missingDayPlanSections,
            });
            return;
        }
        let body = '';
        let contentPatched = false;
        let patchMs = 0;

        let sectionEdits: SectionContentEdit[] = [];
        if (mode === 'content-only' && changedSections.length > 0) {
            const patchStartedMs = performance.now();
            try {
                const currentBody = extractFrontmatter(this.data).body;
                const runtime =
                    this.sourceRuntime ??
                    new MandalaSourceRuntime(currentBody, 0, dayPlanDays ?? 0);
                if (runtime.source !== currentBody)
                    runtime.replaceSourceFromExternal(currentBody);
                sectionEdits = changedSections.map((sectionId) => {
                    const nodeId = state.sections.section_id[sectionId];
                    const after = nodeId
                        ? state.document.content[nodeId]?.content
                        : undefined;
                    const before = runtime.getContent(sectionId);
                    if (before === null || after === undefined)
                        throw new Error('未找到待保存的 section');
                    return { sectionId, before, after };
                });
                if (
                    dayPlanDays &&
                    options.alreadyPersisted &&
                    sectionEdits.every(({ before, after }) => before === after)
                )
                    return;
                let changedSectionCount = sectionEdits.length;
                let sourceSize = currentBody.length;
                let bytesDelta = 0;
                if (dayPlanDays && runtime.builtIndex === null) {
                    body = patchSectionContents(currentBody, sectionEdits, {
                        dayPlanDays,
                    });
                    sourceSize = body.length;
                    bytesDelta =
                        new TextEncoder().encode(body).length -
                        new TextEncoder().encode(currentBody).length;
                } else {
                    if (!runtime.index.diagnostics.valid)
                        throw new Error('无法安全识别 section');
                    const idsBefore = runtime.index.sourceOrderedIds.join('|');
                    const result = runtime.replaceSectionContents(
                        sectionEdits.map(({ sectionId, after }) => ({
                            sectionId,
                            content: after,
                        })),
                    );
                    if (
                        !result ||
                        result.index.sourceOrderedIds.join('|') !== idsBefore
                    )
                        throw new Error('无法安全更新 section');
                    body = result.source;
                    changedSectionCount = result.changedSections.length;
                    sourceSize = result.source.length;
                    bytesDelta = result.bytesDelta;
                }
                contentPatched = true;
                this.lastSaveBlockedNoticeKey = null;
                this.recordPerfEvent('document.source-patch', {
                    changed_section_count: changedSectionCount,
                    source_size: sourceSize,
                    bytes_delta: bytesDelta,
                    patch_ms: Number(
                        (performance.now() - patchStartedMs).toFixed(2),
                    ),
                });
            } catch (error) {
                if (!(error instanceof StaleSourceRevisionError)) {
                    logger.warn(
                        '[mandala-document] source patch failed',
                        error,
                    );
                }
            }
            patchMs += Number((performance.now() - patchStartedMs).toFixed(2));
        }

        if (mode === 'content-only' && !contentPatched) {
            this.preserveBlockedState(state, options.recoveryEdits);
            const message = tx(
                '保存已中止：无法安全更新指定 section，请保留当前编辑。',
            );
            new Notice(message, 0);
            logger.error('[mandala-document] section patch blocked', {
                file: this.file.path,
                changed_sections: changedSections,
            });
            return;
        }

        if (mode === 'structural') {
            const patchStartedMs = performance.now();
            try {
                if (!this.sourceRuntime || !options.structuralMutation) {
                    throw new Error('缺少结构变更范围');
                }
                const currentBody = extractFrontmatter(this.data).body;
                if (this.sourceRuntime.source !== currentBody) {
                    this.sourceRuntime.replaceSourceFromExternal(currentBody);
                }
                body = reconcileStructuralMutation(
                    this.sourceRuntime,
                    state,
                    options.structuralMutation,
                );
            } catch (error) {
                this.preserveBlockedState(state);
                logger.warn(
                    '[mandala-document] structural source patch failed',
                    error,
                );
                new Notice(
                    tx(
                        '保存已中止：无法安全更新文档结构，未保存的内容正在备份。',
                    ),
                    0,
                );
                return;
            }
            patchMs += Number((performance.now() - patchStartedMs).toFixed(2));
        }

        const savePerfPayload = {
            file: this.file.path,
            mode,
            save_patch_ms: patchMs,
            save_total_ms: Number(
                (performance.now() - saveStartedMs).toFixed(2),
            ),
        };
        logger.debug('[perf][view] saveDocument', savePerfPayload);
        this.recordPerfEvent('view.save-document', savePerfPayload);
        const data: string = state.file.frontmatter + body;
        if (data !== this.data) {
            if (data.trim().length === 0) {
                throw new Error(lang.error_save_empty_data);
            }
            const previousData = this.data;
            this.syncSourceData(data);
            const persistPath = this.activeFilePath ?? this.file?.path ?? null;
            if (persistPath && !options.alreadyPersisted) {
                if (mode === 'content-only') {
                    const prepared =
                        dayPlan &&
                        state.file.frontmatter ===
                            extractFrontmatter(previousData).frontmatter
                            ? {
                                  before: previousData,
                                  after: data,
                              }
                            : undefined;
                    this.queueSectionEdits(persistPath, sectionEdits, prepared);
                } else {
                    if (!options.structuralMutation)
                        throw new Error('缺少结构变更范围');
                    this.queuePersistSnapshot(
                        persistPath,
                        data,
                        options.structuralMutation,
                    );
                }
            }
        }
        if (this.fullHydrated) this.workingSetCooldown.schedule();
    };

    private syncSourceData(data: string) {
        const { body, frontmatter } = extractFrontmatter(data);
        if (this.sourceRuntime && this.sourceRuntime.source !== body)
            this.sourceRuntime.replaceSourceFromExternal(body);
        this.data = data;
        this.lastLoadedBody = body;
        this.lastLoadedFrontmatter = frontmatter;
        for (const peer of viewsByDocumentStore.get(this.documentStore) ?? []) {
            if (peer === this) continue;
            peer.data = data;
            peer.sourceRuntime = this.sourceRuntime;
            peer.lastLoadedBody = body;
            peer.lastLoadedFrontmatter = frontmatter;
        }
    }

    private loadInitialData = async () => {
        invariant(this.file);

        const pluginState = this.plugin.store.getValue();
        const fileHasAStore = pluginState.documents[this.file.path];
        if (fileHasAStore) {
            this.useExistingStore();
        } else {
            this.createStore();
        }
        this.joinDocumentViews();
        this.loadDocumentToStore('view-mount');
        if (!this.inlineEditor) {
            this.inlineEditor = new InlineEditor(this);
        }
        this.component = mount(Component, {
            target: this.contentEl,
            props: {
                plugin: this.plugin,
                view: this,
            },
        });
        // Actions must finish mounting before accessing the view container.
        flushSync();

        invariant(this.container);
        this.onDestroyCallbacks.add(viewSubscriptions(this));
        this.consumePendingEphemeralState();
    };

    private createStore = () => {
        invariant(this.file);

        this.plugin.store.dispatch({
            type: 'plugin/documents/register-new-document-store',
            payload: {
                path: this.file.path,
                documentStore: this.documentStore,
                viewId: this.id,
            },
        });
    };

    private useExistingStore = () => {
        if (!this.file) return;
        this.documentStore =
            this.plugin.store.getValue().documents[
                this.file.path
            ].documentStore;
        this.documentSearch.bindDocumentStore(this.documentStore);
    };

    getEditingPane() {
        const views = viewsByDocumentStore.get(this.documentStore) ?? [this];
        for (const view of views) {
            if (view.viewStore.getValue().document.editing.activeNodeId)
                return view;
        }
        return null;
    }

    private hasSharedViews() {
        return (viewsByDocumentStore.get(this.documentStore)?.size ?? 0) > 1;
    }

    private getSaveOwner() {
        // Every pane receives the same document action. Only one queues it.
        for (const peer of viewsByDocumentStore.get(this.documentStore) ?? []) {
            if (peer.container) return peer;
        }
        return this;
    }

    private leaveDocumentViews() {
        const peers = viewsByDocumentStore.get(this.documentStore);
        this.removePersistenceCommitListener?.();
        this.removePersistenceCommitListener = null;
        if (peers?.delete(this)) {
            const [peer] = peers;
            if (peer) peer.registerPersistenceCommitListener();
            if (peers.size === 1) {
                for (const peer of peers) {
                    peer.workingSetCooldown.schedule();
                }
            } else if (peers.size === 0) {
                this.documentSearch.disposeSharedCache?.();
            }
        }
    }

    private registerPersistenceCommitListener() {
        if (this.removePersistenceCommitListener) return;
        if (
            !this.persistence ||
            typeof this.persistence.hasCommitListener !== 'function' ||
            typeof this.persistence.addCommitListener !== 'function'
        )
            return;
        if (this.persistence.hasCommitListener()) return;
        this.removePersistenceCommitListener =
            this.persistence.addCommitListener({
                onSectionsCommitted: (path, edits, sourceChanged) => {
                    if (this.getCurrentFilePath() !== path) return;
                    for (const peer of viewsByDocumentStore.get(
                        this.documentStore,
                    ) ?? [this]) {
                        if (peer.getCurrentFilePath() !== path) continue;
                        if (sourceChanged && peer.getCurrentDayPlanDays())
                            peer.documentSearch.resetAll();
                        else peer.documentSearch.applyCommittedEdits(edits);
                    }
                },
                onStructureCommitted: (path) => {
                    if (this.getCurrentFilePath() !== path) return;
                    for (const peer of viewsByDocumentStore.get(
                        this.documentStore,
                    ) ?? [this]) {
                        if (peer.getCurrentFilePath() === path) {
                            peer.documentSearch.applyCommittedStructure();
                        }
                    }
                },
            });
    }

    private joinDocumentViews() {
        const peers =
            viewsByDocumentStore.get(this.documentStore) ??
            new Set<MandalaView>();
        const [existing] = peers;
        const persistence = persistenceByDocumentStore.get(this.documentStore);
        if (persistence) this.persistence = persistence;
        else
            persistenceByDocumentStore.set(
                this.documentStore,
                this.persistence,
            );
        this.registerPersistenceCommitListener();
        peers.add(this);
        viewsByDocumentStore.set(this.documentStore, peers);
        if (!existing) return;

        // The live view includes edits that may still be waiting to reach disk.
        this.data = existing.data;
        const { body, frontmatter } = extractFrontmatter(this.data);
        const runtime =
            existing.sourceRuntime?.source === body
                ? existing.sourceRuntime
                : new MandalaSourceRuntime(body);
        this.lastLoadedBody = body;
        this.lastLoadedFrontmatter = frontmatter;
        for (const peer of peers) {
            peer.sourceRuntime = runtime;
            peer.fullHydrated = true;
            peer.workingSetCooldown.cancel();
        }
        if (!projectedDocumentStores.has(this.documentStore)) return;

        const state = this.documentStore.getValue();
        const workingSet = runtime.materialize(
            runtime.index.canonicalOrderedIds,
        );
        for (const [id, nodeId] of Object.entries(state.sections.section_id)) {
            const content = state.document.content[nodeId]?.content;
            if (content === undefined) continue;
            if (!workingSet.sections.has(id))
                workingSet.materializedSectionIds.push(id);
            workingSet.sections.set(id, { id, nodeId, content });
        }
        const fullState = projectWorkingSetDocumentState(
            state,
            runtime,
            workingSet,
            state.file.frontmatter,
        );
        projectedDocumentStores.delete(this.documentStore);
        for (const peer of peers) {
            peer.viewStore.setContext(fullState.document);
            peer.documentSearch?.resetAll();
        }
        this.documentStore.set(fullState);
    }

    private loadDocumentToStore = (event?: 'view-mount') => {
        const startMs = performance.now();
        const { body, frontmatter } = extractFrontmatter(this.data);

        const documentState = this.documentStore.getValue();
        const emptyStore = documentState.document.columns.length === 0;
        const bodyHasChanged = body !== this.lastLoadedBody;
        const frontmatterHasChanged =
            frontmatter !== this.lastLoadedFrontmatter;
        const diskPath = this.getCurrentFilePath();
        if (diskPath && (emptyStore || bodyHasChanged || frontmatterHasChanged))
            this.persistence.setDiskSource(diskPath, this.data);

        // Fast bootstrap projects only visible sections. Load the incoming
        // YAML first so initial defaults cannot replace the file's settings.
        if (documentState.file.frontmatter !== frontmatter) {
            updateFrontmatter(this, frontmatter);
        }

        const activationStartMs = performance.now();
        const activation = this.getMandalaProfileActivation(frontmatter);
        const activationCostMs = performance.now() - activationStartMs;
        const shouldReloadSource =
            emptyStore || bodyHasChanged || !this.sourceRuntime;
        if (shouldReloadSource) {
            this.fullHydrated = this.hasSharedViews();
            this.sourceRuntime = new MandalaSourceRuntime(
                body,
                0,
                activation.dayPlan && !this.fullHydrated
                    ? daysInYear(activation.dayPlan.year)
                    : 0,
            );
            this.workingSetCenter = null;
        }
        const settings = this.plugin.settings.getValue();
        const filePath = this.file?.path ?? '';
        const hydratedSettings = ensureCurrentFileCustomLayoutAvailable(
            this,
            filePath,
            settings,
        );
        syncCurrentMandalaDetailSidebarVisibility(this, hydratedSettings);
        const documentPreferences = hydratedSettings.documents[filePath];
        const persistedMandalaViewState = documentPreferences?.mandalaView;
        const customLayouts = hydratedSettings.view.mandalaGridCustomLayouts;
        const currentSelectedLayoutId = resolveDocumentMandalaLayoutId({
            path: filePath,
            settings: hydratedSettings,
        });
        const globalSelectedLayoutId = resolveMandalaLayoutId(
            hydratedSettings.view.mandalaGridSelectedLayoutId,
            customLayouts,
        );
        const nextSelectedLayoutId = currentSelectedLayoutId;
        if (nextSelectedLayoutId !== globalSelectedLayoutId) {
            this.plugin.settings.dispatch({
                type: 'settings/view/mandala/select-grid-layout',
                payload: {
                    layoutId: nextSelectedLayoutId,
                },
            });
        }
        const runtime = this.sourceRuntime;
        const existingSection = (section?: string | null) =>
            section &&
            (runtime?.has(section) || runtime?.builtIndex?.byId.size === 0)
                ? section
                : null;
        const existingDayPlanTarget = existingSection(activation.targetSection);
        const nextActiveSection =
            existingDayPlanTarget ??
            existingSection(persistedMandalaViewState?.lastActiveSection) ??
            existingSection(documentPreferences?.activeSection);
        const initialTarget =
            runtime && runtime.builtIndex?.diagnostics.valid !== false
                ? resolveInitialTarget({
                      lookup: runtime,
                      profile: activation,
                      persistedCenter:
                          persistedMandalaViewState?.subgridTheme ?? null,
                      persistedActive: nextActiveSection,
                      explicitTarget: this.resolvePendingExplicitTarget(),
                  })
                : null;
        let loadedFromDisk = false;
        if (emptyStore || bodyHasChanged) {
            const loadStartMs = performance.now();
            const canFastBootstrap =
                !this.hasSharedViews() &&
                (this.mandalaMode === '3x3' ||
                    this.mandalaMode === '9x9' ||
                    this.mandalaMode === 'nx9') &&
                Boolean(initialTarget) &&
                runtime?.builtIndex?.diagnostics.valid !== false;
            if (canFastBootstrap && initialTarget) {
                if (activation.dayPlan && !emptyStore && bodyHasChanged)
                    this.documentSearch.resetAll();
                this.initialBootstrapTarget = initialTarget;
                if (this.mandalaMode === '9x9') {
                    this.materializeSections(
                        buildNineByNineSectionIds({
                            selectedLayoutId: currentSelectedLayoutId,
                            customLayouts,
                            baseTheme:
                                initialTarget.activeSection.split('.')[0] ??
                                initialTarget.centerSection,
                        }),
                        initialTarget.centerSection,
                    );
                } else if (this.mandalaMode === 'nx9') {
                    this.materializeModeWorkingSet(
                        'nx9',
                        initialTarget.activeSection,
                    );
                } else {
                    this.materializeWorkingSet(
                        initialTarget.centerSection,
                        initialTarget.activeSection,
                    );
                }
                this.viewStore.batch(() => {
                    this.viewStore.dispatch({
                        type: 'view/mandala/subgrid/enter',
                        payload: { theme: initialTarget.centerSection },
                    });
                    const activeNodeId =
                        this.documentStore.getValue().sections.section_id[
                            initialTarget.activeSection
                        ] ??
                        this.documentStore.getValue().sections.section_id[
                            initialTarget.centerSection
                        ];
                    if (activeNodeId) {
                        this.viewStore.dispatch({
                            type: 'view/set-active-node/document',
                            payload: { id: activeNodeId },
                        });
                    }
                });
                if (
                    initialTarget.source === 'explicit-jump' &&
                    this.pendingEphemeralState
                ) {
                    this.consumedBootstrapEphemeralState =
                        this.pendingEphemeralState;
                }
                const index = runtime?.builtIndex;
                if (index)
                    this.recordPerfEvent('document.section-index-built', {
                        bytes: index.sourceBytes,
                        sections_count: index.canonicalOrderedIds.length,
                        index_ms: index.metrics.indexMs,
                        valid: index.diagnostics.valid,
                    });
                this.recordPerfEvent('document.initial-target-resolved', {
                    source: initialTarget.source,
                    center_section: initialTarget.centerSection,
                    active_section: initialTarget.activeSection,
                });
            } else {
                if (runtime) void runtime.index;
                projectedDocumentStores.delete(this.documentStore);
                this.fullHydrated = true;
                loadFullDocument(this, body, frontmatter, nextActiveSection);
                for (const peer of viewsByDocumentStore.get(
                    this.documentStore,
                ) ?? []) {
                    if (peer === this) continue;
                    peer.data = this.data;
                    peer.sourceRuntime = this.sourceRuntime;
                    peer.lastLoadedBody = body;
                    peer.lastLoadedFrontmatter = frontmatter;
                    peer.fullHydrated = true;
                }
                this.workingSetCenter = null;
                this.initialBootstrapTarget = null;
            }
            const loadCostMs = performance.now() - loadStartMs;
            const loadMetrics =
                this.documentStore.getValue().meta.mandalaV2.loadMetrics;
            this.lastLoadedBody = body;
            this.lastLoadedFrontmatter = frontmatter;
            if (this.isActive && event !== 'view-mount') {
                new Notice('Document updated externally');
            }
            loadedFromDisk = true;
            this.scheduleFirstRenderProbe(startMs, event);
            const loadFullDocumentPerfPayload = {
                file: this.file?.path,
                event,
                bytes: loadMetrics?.bytes ?? 0,
                sections_count: loadMetrics?.sectionsCount ?? 0,
                parse_ms: loadMetrics?.parseMs ?? 0,
                build_ms: loadMetrics?.buildMs ?? 0,
                loadCostMs: Number(loadCostMs.toFixed(2)),
                nextActiveSection,
            };
            logger.debug(
                '[perf][view] loadFullDocument',
                loadFullDocumentPerfPayload,
            );
            if (!this.isWorkingSetProjection) {
                this.recordPerfEvent('document.load-from-disk', {
                    event: event ?? null,
                    bytes: loadMetrics?.bytes ?? 0,
                    sections_count: loadMetrics?.sectionsCount ?? 0,
                    parse_ms: loadMetrics?.parseMs ?? 0,
                    build_ms: loadMetrics?.buildMs ?? 0,
                });
                this.recordPerfEvent(
                    'view.load-full-document',
                    loadFullDocumentPerfPayload,
                );
            }
        } else if (frontmatterHasChanged) {
            updateFrontmatter(this, frontmatter);
            this.lastLoadedFrontmatter = frontmatter;
        }

        const missingDayPlanSections =
            activation.dayPlan && runtime?.builtIndex
                ? getMissingDayPlanCoreSections(
                      runtime.builtIndex.rootIds,
                      activation.dayPlan.year,
                  )
                : [];
        const activationNotice =
            activation.notice ??
            (missingDayPlanSections.length > 0
                ? tx(
                      '日计划结构不完整：缺少 {0} 个日期核心格（例如 section {1}）。请先修复文件。',
                      missingDayPlanSections.length,
                      missingDayPlanSections[0] ?? '?',
                  )
                : null);
        if (activationNotice) {
            if (this.lastActivationNotice !== activationNotice) {
                new Notice(activationNotice);
                this.lastActivationNotice = activationNotice;
            }
        } else {
            this.lastActivationNotice = null;
        }
        if (this.isWorkingSetProjection && initialTarget) {
            this.restoreMandalaUiState(filePath, initialTarget.centerSection);
        } else if (existingDayPlanTarget) {
            this.restoreMandalaWeekPlanState(filePath);
            if (!this.shouldSkipAutoFocusToday()) {
                this.focusMandalaSection(existingDayPlanTarget);
            }
        } else {
            const fallbackSubgridTheme = resolveRestoredSubgridTheme({
                existingSections: new Set(runtime?.getSectionIds()),
                persistedSubgridTheme:
                    persistedMandalaViewState?.subgridTheme ?? null,
                lastActiveSection: nextActiveSection ?? null,
                subgridMaxDepth:
                    this.getEffectiveMandalaSettings().view.subgridMaxDepth,
            });
            this.restoreMandalaUiState(filePath, fallbackSubgridTheme);
        }
        if (this.isActive && this.isViewOfFile) {
            this.ensureCompatibleMandalaMode(frontmatter);
        }
        const loadDocumentToStorePerfPayload = {
            file: this.file?.path,
            event,
            bytes:
                this.documentStore.getValue().meta.mandalaV2.loadMetrics
                    ?.bytes ?? 0,
            sections_count:
                this.documentStore.getValue().meta.mandalaV2.loadMetrics
                    ?.sectionsCount ?? 0,
            parse_ms:
                this.documentStore.getValue().meta.mandalaV2.loadMetrics
                    ?.parseMs ?? 0,
            build_ms:
                this.documentStore.getValue().meta.mandalaV2.loadMetrics
                    ?.buildMs ?? 0,
            emptyStore,
            bodyHasChanged,
            frontmatterHasChanged,
            loadedFromDisk,
            kind: activation.kind,
            activationCostMs: Number(activationCostMs.toFixed(2)),
            switch_total_ms: Number((performance.now() - startMs).toFixed(2)),
        };
        logger.debug(
            '[perf][view] loadDocumentToStore',
            loadDocumentToStorePerfPayload,
        );
        this.recordPerfEvent(
            'view.load-document-to-store',
            loadDocumentToStorePerfPayload,
        );
    };

    private persistMandalaUiState(path: string) {
        persistMandalaUiStateToRuntimeState(
            this,
            path,
            this.mandalaUiStateByPath,
        );
    }

    private resetWeekPlanPresentation() {
        this.viewStore.batch(() => {
            this.viewStore.dispatch({
                type: 'view/mandala/week-active-cell/set',
                payload: { cell: null },
            });
            this.viewStore.dispatch({
                type: 'view/mandala/week-layout/set',
                payload: { layout: 'grid' },
            });
            this.viewStore.dispatch({
                type: 'view/mandala/week-calendar-slots/set',
                payload: {
                    slots: [...DEFAULT_WEEK_PLAN_CALENDAR_SLOTS],
                },
            });
        });
    }

    private readWeekPlanLayoutFromState(state: unknown): WeekPlanLayout | null {
        if (!state || typeof state !== 'object') return null;
        const layout = (state as { weekPlanLayout?: unknown }).weekPlanLayout;
        return layout === 'grid' || layout === 'calendar' ? layout : null;
    }

    private readWeekCalendarSlotsFromState(state: unknown): number[] | null {
        if (!state || typeof state !== 'object') return null;
        const slots = (state as { weekCalendarSlots?: unknown })
            .weekCalendarSlots;
        if (!Array.isArray(slots)) return null;
        return normalizeWeekPlanCalendarSlots(
            slots.filter((slot): slot is number => typeof slot === 'number'),
        );
    }

    persistCurrentMandalaLayout(layoutId: string) {
        persistCurrentMandalaLayoutFromRuntimeState(this, layoutId);
    }

    private restoreMandalaUiState(path: string, fallbackSubgridTheme = '1') {
        restoreCachedMandalaUiStateFromRuntimeState(
            this,
            path,
            this.mandalaUiStateByPath,
            fallbackSubgridTheme,
        );
    }

    private restoreMandalaWeekPlanState(path: string) {
        restoreCachedMandalaWeekPlanStateFromRuntimeState(
            this,
            path,
            this.mandalaUiStateByPath,
        );
    }

    private resolvePendingExplicitTarget() {
        const state = this.pendingEphemeralState;
        const dayPlanSection = this.getEphemeralDayPlanSection(state);
        if (
            dayPlanSection &&
            this.canUseDayPlanPlainHeadingPreview() &&
            this.sourceRuntime?.has(dayPlanSection)
        ) {
            return dayPlanSection;
        }
        const line = getEphemeralStateLine(state);
        if (!this.sourceRuntime || line === null) {
            return null;
        }

        let target: string | null = null;
        const { body } = extractFrontmatter(this.data);
        const bodyOffset = this.data.length - body.length;
        if (this.getCurrentDayPlanDays()) {
            const frontmatterLineCount =
                this.data.slice(0, bodyOffset).split('\n').length - 1;
            return this.sourceRuntime.getSectionIdAtLine(
                line - frontmatterLineCount,
            );
        }
        for (const sectionId of this.sourceRuntime.index.sourceOrderedIds) {
            const range = this.sourceRuntime.index.byId.get(sectionId);
            if (!range) continue;
            const markerLine =
                this.data.slice(0, bodyOffset + range.markerStart).split('\n')
                    .length - 1;
            if (markerLine > line) break;
            target = sectionId;
        }
        return target;
    }

    private debouncedLoadDocumentToStore = debounce(
        this.loadDocumentToStore,
        250,
    );

    private queuePersistSnapshot(
        path: string,
        data: string,
        mutation: StructuralMutation,
    ) {
        this.persistence.queue.queueStructure(path, data, mutation);
    }

    private queueSectionEdits(
        path: string,
        edits: SectionContentEdit[],
        prepared?: PreparedSectionSave,
    ) {
        this.persistence.queue.queueSections(path, edits, prepared);
    }

    async flushPendingSaves() {
        if (!(await this.editSession.waitForSave()))
            throw new Error('格子保存尚未完成');
        await this.persistence.flush();
    }

    private preserveBlockedState(
        state: DocumentState,
        edits?: Array<{ nodeId: string; content: string }>,
    ) {
        const path = this.activeFilePath ?? this.file?.path;
        if (!path) return;
        const sections = Object.fromEntries(
            Object.entries(state.sections.section_id).map(([section, node]) => [
                section,
                state.document.content[node]?.content ?? '',
            ]),
        );
        void this.persistence.writeRecoveryCopy({
            file: path,
            source: this.data,
            sections,
            edits,
        });
    }

    private async flushPendingPersistSnapshotsForTransition(
        reason:
            | 'switch-file'
            | 'replace-view-data'
            | 'clear-view'
            | 'close-view',
    ) {
        try {
            await this.persistence.flush();
            if (this.lastPersistTransitionNoticeKey?.startsWith(`${reason}:`)) {
                this.lastPersistTransitionNoticeKey = null;
            }
            return true;
        } catch (error) {
            this.handlePersistTransitionError(reason, error);
            return false;
        }
    }

    private handlePersistTransitionError(
        reason:
            | 'switch-file'
            | 'replace-view-data'
            | 'clear-view'
            | 'close-view',
        error: unknown,
    ) {
        const message = error instanceof Error ? error.message : String(error);
        const noticeKey = `${reason}:${message}`;
        if (this.lastPersistTransitionNoticeKey !== noticeKey) {
            this.lastPersistTransitionNoticeKey = noticeKey;
            const actionLabel =
                reason === 'close-view'
                    ? 'closing the view'
                    : reason === 'clear-view'
                      ? 'clearing the view'
                      : 'switching files';
            new Notice(
                `Pending changes were not fully saved before ${actionLabel}.`,
                3500,
            );
        }
        logger.error('[mandala-view] persist transition failed', {
            reason,
            error: message,
        });
    }

    getDayPlanTodayNavigation(date: Date = new Date()): DayPlanTodayNavigation {
        const navigation = resolveDayPlanTodayNavigation(
            this.documentStore.getValue().file.frontmatter,
            date,
        );
        if (
            !navigation.targetSection ||
            this.getSectionLookup().has(navigation.targetSection)
        ) {
            return navigation;
        }
        return { ...navigation, canNavigate: false };
    }

    focusDayPlanToday(date: Date = new Date(), side?: DayPlanComparisonSide) {
        const navigation = this.getDayPlanTodayNavigation(date);
        if (!navigation.targetSection) return false;
        if (!navigation.canNavigate) {
            new Notice(
                tx(
                    '日计划缺少今天对应的 section {0}，未执行跳转。',
                    navigation.targetSection,
                ),
            );
            return false;
        }
        closeNodeEditor(this);
        this.focusMandalaSection(
            navigation.targetSection,
            side,
            this.canUseDayPlanPlainHeadingPreview(),
        );
        return true;
    }

    private focusMandalaSection(
        targetSection: string,
        comparisonSide?: DayPlanComparisonSide,
        immediate = false,
    ) {
        this.cancelFocusMandalaSection();

        const requestId = ++this.focusMandalaSectionRequestId;
        const startMs = performance.now();
        const run = (attempt: number) => {
            if (requestId !== this.focusMandalaSectionRequestId) return;
            // Load and focus together so the previous scene cannot evict the target.
            if (this.isWorkingSetProjection) {
                this.materializeWorkingSet(targetSection, targetSection);
            }
            const nodeId =
                this.documentStore.getValue().sections.section_id[
                    targetSection
                ];
            if (!nodeId) {
                if (attempt < 20) {
                    this.focusMandalaSectionTimer = window.setTimeout(
                        () => run(attempt + 1),
                        80,
                    );
                } else {
                    const timeoutPerfPayload = {
                        file: this.file?.path,
                        targetSection,
                        attempts: attempt + 1,
                        costMs: Number(
                            (performance.now() - startMs).toFixed(2),
                        ),
                    };
                    logger.debug(
                        '[perf][view] focusMandalaSection-timeout',
                        timeoutPerfPayload,
                    );
                    this.recordPerfEvent(
                        'view.focus-section-timeout',
                        timeoutPerfPayload,
                    );
                }
                return;
            }

            this.focusMandalaSectionTimer = null;
            if (this.dayPlanComparison) {
                if (
                    !this.navigateDayPlanComparisonToSection(
                        targetSection,
                        comparisonSide,
                    )
                ) {
                    return;
                }
                this.viewStore.dispatch({
                    type: 'view/set-active-node/focus-section',
                    payload: { id: nodeId },
                });
            } else {
                const theme = resolveNearestThreeByThreeCenterTheme(
                    this,
                    targetSection,
                );
                this.viewStore.batch(() => {
                    this.viewStore.dispatch({
                        type: 'view/mandala/subgrid/enter',
                        payload: { theme },
                    });
                    this.viewStore.dispatch({
                        type: 'view/set-active-node/focus-section',
                        payload: { id: nodeId },
                    });
                });
            }
            const focusPerfPayload = {
                file: this.file?.path,
                targetSection,
                attempts: attempt + 1,
                costMs: Number((performance.now() - startMs).toFixed(2)),
            };
            logger.debug('[perf][view] focusMandalaSection', focusPerfPayload);
            this.recordPerfEvent('view.focus-section', focusPerfPayload);
        };

        if (comparisonSide || immediate) {
            // Finish a pane's jump before a second click can cancel the timer.
            run(0);
        } else {
            this.focusMandalaSectionTimer = window.setTimeout(() => run(0), 80);
        }
    }

    private shouldSkipAutoFocusToday() {
        return (
            this.hasPendingExplicitJump ||
            this.isExplicitJumpState(this.pendingEphemeralState)
        );
    }

    private isExplicitJumpState(state: unknown): boolean {
        if (!state || typeof state !== 'object') return false;
        const maybeState = state as {
            subpath?: unknown;
            line?: unknown;
            dayPlanSection?: unknown;
        };
        return (
            typeof maybeState.subpath === 'string' ||
            typeof maybeState.line === 'number' ||
            typeof maybeState.dayPlanSection === 'string'
        );
    }

    private getEphemeralDayPlanSection(state: unknown): string | null {
        if (!state || typeof state !== 'object') return null;
        const section = (state as { dayPlanSection?: unknown }).dayPlanSection;
        return typeof section === 'string' && /^\d+(?:\.[1-8])?$/u.test(section)
            ? section
            : null;
    }

    private cancelFocusMandalaSection() {
        this.focusMandalaSectionRequestId += 1;
        if (this.focusMandalaSectionTimer !== null) {
            window.clearTimeout(this.focusMandalaSectionTimer);
            this.focusMandalaSectionTimer = null;
        }
    }

    private scheduleFirstRenderProbe(
        loadStartedMs: number,
        event?: 'view-mount',
    ) {
        this.cancelFirstRenderProbe();
        this.firstRenderProbeRequestId = window.requestAnimationFrame(() => {
            this.firstRenderProbeRequestId = window.requestAnimationFrame(
                () => {
                    this.firstRenderProbeRequestId = null;
                    const loadMetrics =
                        this.documentStore.getValue().meta.mandalaV2
                            .loadMetrics;
                    const firstRenderPerfPayload = {
                        file: this.file?.path,
                        event,
                        bytes: loadMetrics?.bytes ?? 0,
                        sections_count: loadMetrics?.sectionsCount ?? 0,
                        parse_ms: loadMetrics?.parseMs ?? 0,
                        build_ms: loadMetrics?.buildMs ?? 0,
                        first_render_ms: Number(
                            (performance.now() - loadStartedMs).toFixed(2),
                        ),
                    };
                    logger.debug(
                        '[perf][view] firstRender',
                        firstRenderPerfPayload,
                    );
                    this.recordPerfEvent(
                        'view.first-render',
                        firstRenderPerfPayload,
                    );
                },
            );
        });
    }

    private cancelFirstRenderProbe() {
        if (this.firstRenderProbeRequestId !== null) {
            window.cancelAnimationFrame(this.firstRenderProbeRequestId);
            this.firstRenderProbeRequestId = null;
        }
    }

    private getMandalaProfileActivation(frontmatter: string) {
        if (
            this.cachedActivation &&
            this.cachedActivation.frontmatter === frontmatter
        ) {
            return this.cachedActivation.activation;
        }
        const activation = resolveMandalaProfileActivation(
            frontmatter,
            new Date(),
        );
        this.cachedActivation = { frontmatter, activation };
        return activation;
    }

    private consumePendingEphemeralState() {
        if (!this.pendingEphemeralState) return;
        const pending = this.pendingEphemeralState;
        const consumption = consumePendingEphemeralState(
            pending,
            this.consumedBootstrapEphemeralState,
        );
        this.pendingEphemeralState = null;
        this.consumedBootstrapEphemeralState = null;
        if (consumption.consumed) {
            this.hasPendingExplicitJump = false;
            if (consumption.nextState) {
                void this.setEphemeralState(consumption.nextState);
            }
            return;
        }
        void this.setEphemeralState(consumption.nextState);
    }

    private async handleSubpathJump(subpath: string) {
        if (!this.file) return;
        const cache = this.app.metadataCache.getFileCache(this.file);
        if (!cache) return;
        const result = resolveSubpath(cache, subpath) as
            | HeadingSubpathResult
            | BlockSubpathResult
            | null;
        if (!result) return;

        const heading =
            result.type === 'heading'
                ? {
                      text: result.current.heading,
                      level: result.current.level,
                  }
                : null;
        const targetSection = this.getSectionNumberForLine(result.start.line);
        if (targetSection && this.isWorkingSetProjection) {
            this.materializeSections([targetSection], targetSection);
        }
        const targetState = this.documentStore.getValue();
        const nodeId = resolveSubpathJumpNodeId({
            markdown: this.data,
            document: targetState.document,
            sections: targetState.sections,
            line: result.start.line,
            headingText: heading?.text,
            headingLevel: heading?.level,
        });
        if (!nodeId || !this.isNodeAlive(nodeId)) return;
        this.updateSubgridThemeForNode(nodeId);
        await selectCard(this, nodeId);
        if (heading) {
            this.scrollHeadingIntoView(nodeId, heading.text, heading.level);
        }
    }

    private async handleLineJump(line: number) {
        const nodeId = this.getNodeIdByLine(line);
        if (!nodeId || !this.isNodeAlive(nodeId)) return;
        this.updateSubgridThemeForNode(nodeId);
        await selectCard(this, nodeId);
    }

    private async handleSectionJump(section: string) {
        if (!this.getSectionLookup().has(section)) return;
        if (this.isWorkingSetProjection) {
            const center = section.split('.')[0] ?? section;
            this.materializeSections(
                buildThreeByThreeSectionIds(center).concat(section),
                center,
            );
        }
        const nodeId =
            this.documentStore.getValue().sections.section_id[section] ?? null;
        if (!nodeId || !this.isNodeAlive(nodeId)) return;
        this.updateSubgridThemeForNode(nodeId);
        await selectCard(this, nodeId);
    }

    private getNodeIdByLine(line: number): string | null {
        const section = this.getSectionNumberForLine(line);
        if (!section) return null;
        if (this.isWorkingSetProjection) {
            this.materializeSections([section], section);
        }
        const nodeId =
            this.documentStore.getValue().sections.section_id[section] || null;
        if (!nodeId || !this.isNodeAlive(nodeId)) return null;
        return nodeId;
    }

    private updateSubgridThemeForNode(nodeId: string) {
        if (this.mandalaMode !== '3x3') return;
        const section =
            this.documentStore.getValue().sections.id_section[nodeId];
        if (!section) return;
        if (this.dayPlanComparison) {
            this.navigateDayPlanComparisonToSection(section);
            return;
        }
        const theme = resolveNearestThreeByThreeCenterTheme(this, section);
        this.viewStore.dispatch({
            type: 'view/mandala/subgrid/enter',
            payload: { theme },
        });
    }

    getEffectiveMandalaSettings(
        settings = this.plugin.settings.getValue(),
    ): EffectiveMandalaSettings {
        return resolveEffectiveMandalaSettings(
            settings,
            this.documentStore.getValue().file.frontmatter,
        );
    }

    private getSectionNumberForLine(line: number): string | null {
        const lines = this.data ? this.data.split('\n') : [];
        let current: string | null = null;
        for (let i = 0; i <= line && i < lines.length; i++) {
            const parsed = parseSectionMarker(lines[i]);
            if (parsed) current = parsed[2];
        }
        return current;
    }

    private findNodeByHeading(
        headingText: string,
        headingLevel?: number,
    ): string | null {
        const normalizedTarget = this.normalizeHeadingText(headingText);
        const { columns, content } = this.documentStore.getValue().document;
        for (const column of columns) {
            for (const group of column.groups) {
                for (const nodeId of group.nodes) {
                    const node = content[nodeId];
                    if (!node) continue;
                    const lines = node.content.split('\n');
                    for (const line of lines) {
                        const trimmed = line.trimStart();
                        const match = /^(#{1,6})\s+(.*)$/.exec(trimmed);
                        if (!match) continue;
                        const currentLevel = match[1].length;
                        if (headingLevel && currentLevel !== headingLevel)
                            continue;
                        const text = match[2].replace(/\s*#+\s*$/, '').trim();
                        if (
                            this.normalizeHeadingText(text) === normalizedTarget
                        ) {
                            return nodeId;
                        }
                    }
                }
            }
        }
        return null;
    }

    private isNodeAlive(nodeId: string) {
        const columns = this.documentStore.getValue().document.columns;
        return findNodeColumn(columns, nodeId) >= 0;
    }

    private normalizeHeadingText(text: string) {
        return stripHeading(text || '')
            .trim()
            .toLowerCase();
    }

    private readMandalaModeFromState(state: unknown): MandalaMode | null {
        if (!state || typeof state !== 'object') {
            return null;
        }
        const maybeMode = (state as { mandalaMode?: unknown }).mandalaMode;
        return maybeMode === '3x3' || maybeMode === '9x9' || maybeMode === 'nx9'
            ? maybeMode
            : null;
    }

    private scrollHeadingIntoView(
        nodeId: string,
        headingText: string,
        headingLevel?: number,
    ) {
        window.setTimeout(() => {
            const card = this.container?.querySelector<HTMLElement>(
                `#${nodeId}`,
            );
            if (!card) return;
            const headingElements = Array.from(
                card.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6'),
            );
            const normalizedTarget = this.normalizeHeadingText(headingText);
            const target =
                headingElements.find((h) => {
                    const level = Number(h.tagName.slice(1));
                    if (headingLevel && headingLevel !== level) return false;
                    const text =
                        h.dataset.heading?.toString() || h.textContent || '';
                    return this.normalizeHeadingText(text) === normalizedTarget;
                }) || card;
            target.scrollIntoView({
                behavior: 'smooth',
                block: 'center',
                inline: 'center',
            });
        }, 50);
    }
}
