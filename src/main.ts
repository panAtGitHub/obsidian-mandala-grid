import { normalizePath, Plugin, WorkspaceLeaf } from 'obsidian';
import { type Extension } from '@codemirror/state';
import { MANDALA_VIEW_TYPE, MandalaView } from './view/view';
import { createSetViewState } from 'src/obsidian/patches/create-set-view-state';
import { around } from 'monkey-around';
import { settingsReducer } from 'src/mandala-settings/state/settings-reducer';
import { Store } from 'src/shared/store/store';
import {
    DocumentsPreferences,
    Settings,
} from 'src/mandala-settings/state/settings-type';
import { registerFileMenuEvent } from 'src/obsidian/events/workspace/register-file-menu-event';
import {
    addCommands,
    getManagedCommandIds,
} from 'src/obsidian/commands/add-commands';
import { settingsSubscriptions } from 'src/mandala-settings/state/subscriptions/settings-subscriptions';
import { PluginState } from 'src/stores/plugin/plugin-state-type';
import { PluginStoreActions } from 'src/stores/plugin/plugin-store-actions';
import { pluginReducer } from 'src/stores/plugin/plugin-reducer';
import { DefaultPluginState } from 'src/stores/plugin/default-plugin-state';
import { StatusBar } from 'src/obsidian/status-bar/status-bar';
import { onPluginError } from 'src/shared/store/on-plugin-error';
import {
    customIcons,
    loadCustomIcons,
} from 'src/shared/helpers/load-custom-icons';
import { toggleFileViewType } from 'src/obsidian/events/workspace/effects/toggle-file-view-type';
import { getActiveFile } from 'src/obsidian/commands/helpers/get-active-file';
import { createMandalaGridDocument } from 'src/obsidian/events/workspace/effects/create-mandala-document';
import {
    createRenderMandalaEmbedPostProcessor,
    MANDALA_EMBED_POSTPROCESSOR_SORT_ORDER,
} from 'src/obsidian/markdown-post-processors/mandala-embed/render-mandala-embed';
import { createMandalaSourceEmbedExtension } from 'src/obsidian/editor-extensions/mandala-source-embed/create-mandala-source-embed-extension';
import {
    captureMarkdownPreviewScrolls,
    refreshOpenManagedMandalaEmbedsByTargetPaths,
    refreshOpenLivePreviewMandalaWidgetsByTargetPaths,
    getOpenMandalaEmbedRefreshViews,
    registerMandalaEmbedRefreshEvents,
    rerenderMarkdownPreviewsBySourcePaths,
    restoreMarkdownPreviewScrolls,
    rerenderOpenMarkdownPreviews,
    resolveMandalaEmbedRefreshPlan,
} from 'src/obsidian/events/workspace/register-mandala-embed-refresh-events';
import { statusBarWorker } from 'src/workers/worker-instances';
import { onVaultEvent } from 'src/stores/plugin/subscriptions/on-vault-event';
import { onWorkspaceEvent } from 'src/stores/plugin/subscriptions/on-workspace-event';
import { SettingsActions } from 'src/mandala-settings/state/settings-store-actions';
import { lang } from 'src/lang/lang';
import { setInterfaceLanguage } from 'src/lang/interface-language';
import { MandalaGridSettingTab } from 'src/obsidian/settings/mandala-grid-setting-tab';
import { __dev__ } from 'src/shared/helpers/logger';
import { PerfRecorder } from 'src/perf/perf-recorder';
import { SettingsPersistence } from 'src/mandala-settings/state/settings-persistence';
import { applySettingsSnapshotToView } from 'src/stores/view/subscriptions/on-view-mount';

export type SettingsStore = Store<Settings, SettingsActions>;
export type PluginStore = Store<PluginState, PluginStoreActions>;

export default class MandalaGrid extends Plugin {
    settings: SettingsStore;
    store: PluginStore;
    statusBar: StatusBar;
    perfRecorder!: PerfRecorder;
    private timeoutReferences: Set<number> = new Set();
    private saveSettingsTimeout: number | null = null;
    private refreshMandalaEmbedTimeout: number | null = null;
    private hasPendingSettingsSave = false;
    private settingsSavePromise: Promise<void> | null = null;
    private applyingExternalSettings = false;
    private settingsPersistence!: SettingsPersistence;
    private pendingMandalaEmbedRefreshAll = false;
    private pendingMandalaEmbedChangedPaths = new Set<string>();
    private mandalaEmbedRefreshEpoch = 0;
    private readonly mandalaSourceEmbedExtensions: Extension[] = [];
    private lastMandalaGridOrientation: string | null = null;
    private lastDayPlanEnabled: boolean | null = null;
    private lastWeekPlanEnabled: boolean | null = null;
    private registeredCommandIds = new Set<string>();
    viewType: DocumentsPreferences = {};

    async onload() {
        this.perfRecorder = new PerfRecorder({
            pluginVersion: this.manifest.version,
            runtimeEnv: __dev__ ? 'development' : 'production',
        });
        await this.loadSettings();
        this.store = new Store<PluginState, PluginStoreActions>(
            DefaultPluginState(),
            pluginReducer,
            onPluginError,
        );
        this.lastMandalaGridOrientation =
            this.settings.getValue().view.mandalaGridOrientation;
        this.lastDayPlanEnabled =
            this.settings.getValue().general.dayPlanEnabled;
        this.lastWeekPlanEnabled =
            this.settings.getValue().general.weekPlanEnabled;
        loadCustomIcons();
        this.registerView(
            MANDALA_VIEW_TYPE,
            (leaf) => new MandalaView(leaf, this),
        );
        this.refreshCommands();
        this.addSettingTab(new MandalaGridSettingTab(this.app, this));
        this.registerPatches();
        this.registerEvents();
        this.statusBar = new StatusBar(this);
        this.loadRibbonIcon();
        this.registerMarkdownPostProcessor(
            createRenderMandalaEmbedPostProcessor(this),
            MANDALA_EMBED_POSTPROCESSOR_SORT_ORDER,
        );
        this.replaceMandalaSourceEmbedExtensions();
        this.registerEditorExtension(this.mandalaSourceEmbedExtensions);
        this.app.workspace.updateOptions();
    }

    async saveSettings() {
        this.hasPendingSettingsSave = true;
        if (this.settingsSavePromise) return this.settingsSavePromise;

        const promise = this.runSettingsSave();
        this.settingsSavePromise = promise;
        try {
            await promise;
        } finally {
            if (this.settingsSavePromise === promise) {
                this.settingsSavePromise = null;
            }
        }
    }

    async loadSettings() {
        const dataPath = normalizePath(
            `${this.manifest.dir ?? `${this.app.vault.configDir}/plugins/${this.manifest.id}`}/data.json`,
        );
        this.settingsPersistence = new SettingsPersistence(
            this.app.vault.adapter,
            dataPath,
        );
        const settings = await this.settingsPersistence.load();
        setInterfaceLanguage(settings.general.interfaceLanguage);
        this.settings = new Store<Settings, SettingsActions>(
            settings,
            settingsReducer,
            onPluginError,
        );
        this.settings.subscribe((_state, _action, initialRun) => {
            if (initialRun) return;
            if (_action?.type === 'settings/documents/update-document-path') {
                this.settingsPersistence.recordDocumentPathMove(
                    _action.payload,
                );
            }
            const nextOrientation =
                this.settings.getValue().view.mandalaGridOrientation;
            if (this.lastMandalaGridOrientation !== nextOrientation) {
                this.lastMandalaGridOrientation = nextOrientation;
                this.scheduleMandalaEmbedRefresh({
                    forceAll: true,
                });
            }
            const nextDayPlanEnabled =
                this.settings.getValue().general.dayPlanEnabled;
            const nextWeekPlanEnabled =
                this.settings.getValue().general.weekPlanEnabled;
            if (
                this.lastDayPlanEnabled !== nextDayPlanEnabled ||
                this.lastWeekPlanEnabled !== nextWeekPlanEnabled
            ) {
                this.lastDayPlanEnabled = nextDayPlanEnabled;
                this.lastWeekPlanEnabled = nextWeekPlanEnabled;
                this.refreshCommands();
            }
            if (!this.applyingExternalSettings) {
                this.queueSettingsSave();
            }
        });
        settingsSubscriptions(this);
    }

    onExternalSettingsChange() {
        if (!this.settingsPersistence || !this.settings) return;
        void this.settingsPersistence
            .refresh(
                () => this.settings.getValue(),
                (settings) => {
                    this.applyingExternalSettings = true;
                    try {
                        this.settings.set(settings);
                    } finally {
                        this.applyingExternalSettings = false;
                    }
                    for (const leaf of this.app.workspace.getLeavesOfType(
                        MANDALA_VIEW_TYPE,
                    )) {
                        if (leaf.view instanceof MandalaView) {
                            applySettingsSnapshotToView(leaf.view);
                        }
                    }
                },
            )
            .then((hasPendingChanges) => {
                if (hasPendingChanges) this.queueSettingsSave(0);
            })
            .catch((error) => {
                onPluginError(error, 'subscriber', {
                    type: 'settings/external-refresh',
                });
            });
    }

    refreshCommands() {
        for (const commandId of this.registeredCommandIds) {
            this.removeCommand(commandId);
        }
        this.registeredCommandIds.clear();

        for (const commandId of getManagedCommandIds(this)) {
            this.removeCommand(commandId);
        }

        for (const command of addCommands(this)) {
            this.registeredCommandIds.add(command.id);
        }
    }

    getMandalaEmbedRefreshEpoch() {
        return this.mandalaEmbedRefreshEpoch;
    }

    scheduleMandalaEmbedRefresh({
        delay_ms = 120,
        changedPaths = [],
        forceAll = false,
    }: {
        delay_ms?: number;
        changedPaths?: Iterable<string>;
        forceAll?: boolean;
    } = {}) {
        if (forceAll) {
            this.pendingMandalaEmbedRefreshAll = true;
        } else {
            for (const path of changedPaths) {
                if (path.trim().length === 0) continue;
                this.pendingMandalaEmbedChangedPaths.add(path);
            }
        }

        if (this.refreshMandalaEmbedTimeout) {
            window.clearTimeout(this.refreshMandalaEmbedTimeout);
        }

        this.refreshMandalaEmbedTimeout = window.setTimeout(() => {
            this.refreshMandalaEmbedTimeout = null;
            const refreshStartedMs = performance.now();
            const forceAllRefresh = this.pendingMandalaEmbedRefreshAll;
            const changedPathSet = new Set(
                this.pendingMandalaEmbedChangedPaths,
            );
            this.pendingMandalaEmbedRefreshAll = false;
            this.pendingMandalaEmbedChangedPaths.clear();
            const openViews = getOpenMandalaEmbedRefreshViews(this);
            const openMarkdownViewCount = openViews.length;

            if (forceAllRefresh) {
                const previewViewCount = openViews.filter(
                    (view) => view.mode === 'preview',
                ).length;
                const scrollSnapshots = captureMarkdownPreviewScrolls(this);
                this.mandalaEmbedRefreshEpoch += 1;
                this.replaceMandalaSourceEmbedExtensions();
                this.app.workspace.updateOptions();
                rerenderOpenMarkdownPreviews(this);
                restoreMarkdownPreviewScrolls(scrollSnapshots);
                this.perfRecorder.record('workspace.embed-refresh', {
                    force_all: true,
                    changed_path_count: changedPathSet.size,
                    open_markdown_view_count: openMarkdownViewCount,
                    preview_source_count: previewViewCount,
                    preview_target_count: 0,
                    live_preview_target_count: 0,
                    total_ms: Number(
                        (performance.now() - refreshStartedMs).toFixed(2),
                    ),
                });
                return;
            }

            const refreshPlan = resolveMandalaEmbedRefreshPlan(
                this,
                openViews,
                changedPathSet,
            );
            if (
                refreshPlan.previewSourcePaths.size === 0 &&
                refreshPlan.previewTargetPaths.size === 0 &&
                refreshPlan.livePreviewTargetPaths.size === 0
            ) {
                this.perfRecorder.record('workspace.embed-refresh', {
                    force_all: false,
                    changed_path_count: changedPathSet.size,
                    open_markdown_view_count: openMarkdownViewCount,
                    preview_source_count: 0,
                    preview_target_count: 0,
                    live_preview_target_count: 0,
                    total_ms: Number(
                        (performance.now() - refreshStartedMs).toFixed(2),
                    ),
                });
                return;
            }

            if (refreshPlan.previewSourcePaths.size > 0) {
                const scrollSnapshots = captureMarkdownPreviewScrolls(
                    this,
                    refreshPlan.previewSourcePaths,
                );
                rerenderMarkdownPreviewsBySourcePaths(
                    this,
                    refreshPlan.previewSourcePaths,
                );
                restoreMarkdownPreviewScrolls(scrollSnapshots);
            }

            if (refreshPlan.previewTargetPaths.size > 0) {
                void refreshOpenManagedMandalaEmbedsByTargetPaths(
                    refreshPlan.previewTargetPaths,
                );
            }

            if (refreshPlan.livePreviewTargetPaths.size > 0) {
                void refreshOpenLivePreviewMandalaWidgetsByTargetPaths(
                    refreshPlan.livePreviewTargetPaths,
                );
            }

            this.perfRecorder.record('workspace.embed-refresh', {
                force_all: false,
                changed_path_count: changedPathSet.size,
                open_markdown_view_count: openMarkdownViewCount,
                preview_source_count: refreshPlan.previewSourcePaths.size,
                preview_target_count: refreshPlan.previewTargetPaths.size,
                live_preview_target_count:
                    refreshPlan.livePreviewTargetPaths.size,
                total_ms: Number(
                    (performance.now() - refreshStartedMs).toFixed(2),
                ),
            });
        }, delay_ms);
    }

    private queueSettingsSave(delay_ms: number = 250) {
        this.hasPendingSettingsSave = true;
        if (this.saveSettingsTimeout) {
            window.clearTimeout(this.saveSettingsTimeout);
        }
        this.saveSettingsTimeout = window.setTimeout(() => {
            this.saveSettingsTimeout = null;
            void this.saveSettings().catch(() => undefined);
        }, delay_ms);
    }

    private async runSettingsSave() {
        while (this.hasPendingSettingsSave) {
            this.hasPendingSettingsSave = false;
            try {
                await this.settingsPersistence.save(() =>
                    this.settings.getValue(),
                );
            } catch (error) {
                this.hasPendingSettingsSave = true;
                onPluginError(error, 'subscriber', {
                    type: 'settings/save',
                });
                throw error;
            }
        }
    }

    private registerEvents() {
        registerFileMenuEvent(this);
        onVaultEvent(this);
        onWorkspaceEvent(this);
        registerMandalaEmbedRefreshEvents(this);
    }

    private replaceMandalaSourceEmbedExtensions() {
        this.mandalaSourceEmbedExtensions.splice(
            0,
            this.mandalaSourceEmbedExtensions.length,
            createMandalaSourceEmbedExtension(this),
        );
    }

    registerTimeout(timeout: number) {
        this.timeoutReferences.add(timeout);
    }

    private registerPatches() {
        const setViewState = createSetViewState(this);
        const workspaceLeafPrototype =
            WorkspaceLeaf.prototype as unknown as Record<
                string,
                (...params: unknown[]) => unknown
            >;
        const setViewStateWrapper = setViewState as unknown as (
            next: (...params: unknown[]) => unknown,
        ) => (...params: unknown[]) => unknown;
        this.register(
            around(workspaceLeafPrototype, {
                setViewState: setViewStateWrapper,
            }),
        );
    }

    private loadRibbonIcon() {
        this.addRibbonIcon(
            customIcons.mandalaGrid.name,
            lang.cmd_toggle_mandala_view,
            () => {
                const file = getActiveFile(this);
                if (file) {
                    void toggleFileViewType(this, file, undefined);
                } else {
                    void createMandalaGridDocument(this);
                }
            },
        );
    }

    onunload() {
        super.onunload();
        this.statusBar?.clear();
        if (this.saveSettingsTimeout) {
            window.clearTimeout(this.saveSettingsTimeout);
            this.saveSettingsTimeout = null;
        }
        if (this.refreshMandalaEmbedTimeout) {
            window.clearTimeout(this.refreshMandalaEmbedTimeout);
            this.refreshMandalaEmbedTimeout = null;
        }
        if (this.hasPendingSettingsSave) {
            void this.saveSettings().catch(() => undefined);
        }
        for (const timeout of this.timeoutReferences) {
            window.clearTimeout(timeout);
        }
        statusBarWorker.terminate();
    }
}
