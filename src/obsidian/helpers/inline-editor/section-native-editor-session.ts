import { tx } from 'src/lang/translate';
import { MarkdownView, Notice, TFile, type EditorPosition } from 'obsidian';
import { logger } from 'src/shared/helpers/logger';
import { setViewType } from 'src/mandala-settings/state/actions/set-view-type';
import { MANDALA_VIEW_TYPE, type MandalaView } from 'src/view/view';
import {
    resolveNodeEditorCommitContent,
    resolveFileEditorPlacement,
    type NodeEditorInitialPlacement,
} from 'src/mandala-interaction/helpers/resolve-node-editor-initial-placement';
import {
    applySectionPatch,
    getSectionContentBySection,
} from 'src/mandala-display/logic/apply-section-patch';
import { deleteSectionSessionTempFile } from 'src/obsidian/helpers/inline-editor/delete-section-session-temp-file';
import { MandalaSourceRuntime } from 'src/mandala-document/runtime/source-document-runtime';
import { patchSectionContents } from 'src/mandala-document/runtime/patch-section-contents';
import { extractFrontmatter } from 'src/view/helpers/extract-frontmatter';
import { SECTION_MARKER_RE } from 'src/mandala-document/engine/parse-sections';
import {
    daysInYear,
    parseDayPlanFrontmatter,
} from 'src/mandala-display/logic/day-plan';
import { id } from 'src/shared/helpers/id';
import type { LeftSidebarStateSnapshot } from 'src/stores/view/view-state-type';

type SectionEditSession = {
    tempFilePath: string;
    sourceFilePath: string;
    section: string;
    originalContent: string;
    originalSourceContent: string;
    preparedContent: string;
    generatedCellFormat?: NodeEditorInitialPlacement['generatedCellFormat'];
    isDayPlanScene: boolean;
    bodyAnchorLine: number | null;
    cursorKey: string;
    leftSidebarState?: LeftSidebarStateSnapshot;
};

const sessionByTempFilePath = new Map<string, SectionEditSession>();
const cursorBySectionKey = new Map<string, EditorPosition>();
let isStartingSectionSession = false;
let isSavingSectionSession = false;
let isSweepingStaleSessions = false;
let hasRegisteredSessionWatchers = false;
let sectionSessionMaintenancePromise: Promise<void> | null = null;

const ACTION_SAVE_ID = 'mandala-section-edit-save';
const SESSION_FOLDER = 'Mandala Grid Section Edit Sessions';
const EMPTY_BODY_ANCHOR = '\u200b';
const EDITOR_READY_TIMEOUT_MS = 1000;
const EDITOR_READY_POLL_MS = 20;

const isAlreadyExistsError = (error: unknown) =>
    error instanceof Error &&
    (error.message.includes('already exists') ||
        error.message.includes('EEXIST'));

const isFileNotFound = (error: unknown) =>
    error instanceof Error &&
    (error.message.includes('ENOENT') ||
        error.message.includes('NotFoundError'));

const ensureFolderRecursive = async (view: MandalaView, path: string) => {
    const parts = path.split('/').filter(Boolean);
    let current = '';
    for (const part of parts) {
        current = current ? `${current}/${part}` : part;
        if (view.app.vault.getAbstractFileByPath(current)) continue;
        try {
            await view.app.vault.createFolder(current);
        } catch (error) {
            if (!isAlreadyExistsError(error)) throw error;
        }
    }
};

const removeSessionFolderIfEmpty = async (view: MandalaView) => {
    try {
        const listed = await view.app.vault.adapter.list(SESSION_FOLDER);
        if (listed.files.length > 0 || listed.folders.length > 0) return;
        await view.app.vault.adapter.rmdir(SESSION_FOLDER, false);
    } catch (error) {
        if (isFileNotFound(error)) return;
        logger.warn(
            `Failed to remove empty session folder: ${SESSION_FOLDER}`,
            error,
        );
    }
};

const getSectionByNodeId = (view: MandalaView, nodeId: string): string | null =>
    view.getSectionLookup?.().getSectionId(nodeId) ??
    view.documentStore.getValue().sections.id_section[nodeId] ??
    null;

const getFileByPath = (view: MandalaView, path: string): TFile | null => {
    const file = view.app.vault.getAbstractFileByPath(path);
    return file instanceof TFile ? file : null;
};

const getMarkdownView = (view: MandalaView) =>
    view.leaf.view instanceof MarkdownView ? view.leaf.view : null;

const getSectionCursorKey = (sourceFilePath: string, section: string) =>
    `${sourceFilePath}::${section}`;

const getFilePathFromLeaf = (leaf: unknown): string | null => {
    if (!leaf || typeof leaf !== 'object' || !('view' in leaf)) {
        return null;
    }
    const viewInLeaf = (
        leaf as {
            view?: {
                file?: { path?: string };
            };
        }
    ).view;
    const path = viewInLeaf?.file?.path;
    return typeof path === 'string' ? path : null;
};

const isTempFileOpen = (view: MandalaView, tempFilePath: string) =>
    view.app.workspace
        .getLeavesOfType('markdown')
        .some((leaf) => getFilePathFromLeaf(leaf) === tempFilePath);

const prepareNativeEditorContent = (
    content: string,
    cursor: EditorPosition,
    isDayPlanScene: boolean,
) => {
    const lines = content.split(/\r?\n/);
    if (!isDayPlanScene || cursor.ch !== 0 || lines[cursor.line] !== '') {
        return { content, bodyAnchorLine: null };
    }
    lines[cursor.line] = EMPTY_BODY_ANCHOR;
    return {
        content: lines.join('\n'),
        bodyAnchorLine: cursor.line,
    };
};

const stripSessionBodyAnchor = (
    session: SectionEditSession,
    content: string,
) => {
    if (session.bodyAnchorLine === null) return content;
    const lines = content.split('\n');
    const bodyLine = lines[session.bodyAnchorLine];
    if (!bodyLine?.includes(EMPTY_BODY_ANCHOR)) return content;
    lines[session.bodyAnchorLine] = bodyLine.replace(EMPTY_BODY_ANCHOR, '');
    return lines.join('\n');
};

const resolveSessionReplacement = (
    session: SectionEditSession,
    currentContent: string,
) =>
    resolveNodeEditorCommitContent({
        currentContent: stripSessionBodyAnchor(session, currentContent),
        originalContent: session.originalContent,
        preparedContent: session.preparedContent,
        generatedCellFormat: session.generatedCellFormat,
    });

const normalizeSessionCursor = (
    session: SectionEditSession,
    content: string,
    cursor: EditorPosition,
): EditorPosition => {
    if (
        session.bodyAnchorLine === null ||
        cursor.line !== session.bodyAnchorLine
    ) {
        return cursor;
    }
    const bodyLine = content.split('\n')[session.bodyAnchorLine] ?? '';
    const anchorCh = bodyLine.indexOf(EMPTY_BODY_ANCHOR);
    if (anchorCh === -1 || cursor.ch <= anchorCh) return cursor;
    return { line: cursor.line, ch: cursor.ch - 1 };
};

const waitForEditorTargetReady = async (
    view: MandalaView,
    markdownView: MarkdownView,
    tempFilePath: string,
    content: string,
    target: EditorPosition,
): Promise<boolean> => {
    const deadline = Date.now() + EDITOR_READY_TIMEOUT_MS;
    const expectedContent = content.replace(/\r\n?/g, '\n');
    while (true) {
        // Opening a different file or view cancels this pending focus request.
        if (
            view.leaf.view !== markdownView ||
            markdownView.file?.path !== tempFilePath
        ) {
            return false;
        }
        const editor = markdownView.editor;
        if (
            markdownView.getMode() === 'source' &&
            editor.getValue().replace(/\r\n?/g, '\n') === expectedContent &&
            target.line >= 0 &&
            target.line <= editor.lastLine() &&
            target.ch >= 0 &&
            target.ch <= editor.getLine(target.line).length
        ) {
            return true;
        }
        if (Date.now() >= deadline) {
            throw new Error('Native editor content did not become ready');
        }
        await new Promise<void>((resolve) =>
            window.setTimeout(resolve, EDITOR_READY_POLL_MS),
        );
    }
};

const setCursorInEditor = (
    markdownView: MarkdownView,
    target: EditorPosition,
) => {
    markdownView.editor.setCursor(target);
    // Obsidian only requests the mobile keyboard through the view's focus path.
    markdownView.setEphemeralState({ focus: true, focusOnMobile: true });
    markdownView.editor.scrollIntoView({ from: target, to: target }, true);
};

const switchBackToMandala = async (
    view: MandalaView,
    sourceFile: TFile,
    line: number,
    dayPlanSection: string | null,
    leftSidebarState?: LeftSidebarStateSnapshot,
) => {
    setViewType(view.plugin, sourceFile.path, MANDALA_VIEW_TYPE);
    const eState = {
        line,
        ...(dayPlanSection ? { dayPlanSection } : {}),
        ...(leftSidebarState ? { leftSidebarState } : {}),
    };
    await view.leaf.openFile(sourceFile, {
        active: true,
        eState,
    });
};

const cleanupSession = async (view: MandalaView, tempFilePath: string) => {
    await deleteSectionSessionTempFile(view, tempFilePath);
    try {
        await view.app.vault.adapter.remove(`${tempFilePath}.session.json`);
    } catch (error) {
        if (!isFileNotFound(error)) throw error;
    }
    sessionByTempFilePath.delete(tempFilePath);
    await removeSessionFolderIfEmpty(view);
};

const writeSessionToSource = async (
    view: MandalaView,
    sourceFile: TFile,
    session: SectionEditSession,
    replacement: string,
) => {
    let lineForJump = 0;
    await view.app.vault.process(sourceFile, (markdown) => {
        if (new RegExp(SECTION_MARKER_RE.source).test(replacement))
            throw new Error('section 内容包含结构标记');
        const patched = applySectionPatch(
            markdown,
            session.section,
            replacement,
        );
        if (!patched) throw new Error('未找到对应 section');
        const plan = parseDayPlanFrontmatter(
            extractFrontmatter(markdown).frontmatter,
        );
        if (plan) {
            const candidateBody = extractFrontmatter(patched.markdown).body;
            const candidate = new MandalaSourceRuntime(
                candidateBody,
                0,
                daysInYear(plan.year),
            );
            const after = candidate.getContent(session.section);
            if (
                after === null ||
                candidate.builtIndex?.diagnostics.valid === false
            ) {
                throw new Error('无法安全识别编辑后的 section');
            }
            lineForJump = patched.lineForJump;
            return patchSectionContents(markdown, [
                {
                    sectionId: session.section,
                    before: session.originalSourceContent,
                    after,
                },
            ]);
        }
        const candidate = new MandalaSourceRuntime(
            extractFrontmatter(patched.markdown).body,
        );
        const current = new MandalaSourceRuntime(
            extractFrontmatter(markdown).body,
        );
        const after = candidate.getContent(session.section);
        if (
            !current.index.diagnostics.valid ||
            !candidate.index.diagnostics.valid ||
            after === null ||
            current.index.sourceOrderedIds.join('|') !==
                candidate.index.sourceOrderedIds.join('|')
        )
            throw new Error('无法安全识别编辑后的 section');
        lineForJump = patched.lineForJump;
        return patchSectionContents(markdown, [
            {
                sectionId: session.section,
                before: session.originalSourceContent,
                after,
            },
        ]);
    });
    return lineForJump;
};

const mergeTempFileToSource = async (
    view: MandalaView,
    session: SectionEditSession,
) => {
    const tempFile = getFileByPath(view, session.tempFilePath);
    const sourceFile = getFileByPath(view, session.sourceFilePath);
    if (!tempFile) return;
    if (!sourceFile) throw new Error('源文件不存在，临时文件已保留');
    const replacement = resolveSessionReplacement(
        session,
        await view.app.vault.read(tempFile),
    );
    await writeSessionToSource(view, sourceFile, session, replacement);
};

const sweepStaleSessions = async (view: MandalaView) => {
    if (isSavingSectionSession || isSweepingStaleSessions) return;
    isSweepingStaleSessions = true;
    try {
        for (const [tempFilePath, session] of sessionByTempFilePath.entries()) {
            if (isTempFileOpen(view, tempFilePath)) continue;
            try {
                await mergeTempFileToSource(view, session);
                await cleanupSession(view, tempFilePath);
            } catch (error) {
                const message =
                    error instanceof Error ? error.message : String(error);
                new Notice(
                    tx(
                        '未能保存 section 编辑，临时文件保留在 {0}：{1}',
                        tempFilePath,
                        message,
                    ),
                    0,
                );
                logger.error('[mandala-section-edit] recovery failed', error);
            }
        }
    } finally {
        isSweepingStaleSessions = false;
    }
};

const runSectionSessionMaintenance = (view: MandalaView) => {
    if (sectionSessionMaintenancePromise) {
        return sectionSessionMaintenancePromise;
    }
    sectionSessionMaintenancePromise = (async () => {
        await sweepStaleSessions(view);
    })().finally(() => {
        sectionSessionMaintenancePromise = null;
    });
    return sectionSessionMaintenancePromise;
};

const ensureSessionWatchers = (view: MandalaView) => {
    if (hasRegisteredSessionWatchers) return;
    hasRegisteredSessionWatchers = true;
    view.plugin.registerEvent(
        view.app.workspace.on('file-open', () => {
            void runSectionSessionMaintenance(view);
        }),
    );
    view.plugin.registerEvent(
        view.app.workspace.on('layout-change', () => {
            void runSectionSessionMaintenance(view);
        }),
    );
};

export const ensureSectionSessionMaintenance = (view: MandalaView) => {
    ensureSessionWatchers(view);
    return runSectionSessionMaintenance(view);
};

const withSessionFromView = (
    view: MandalaView,
): { session: SectionEditSession; markdownView: MarkdownView } | null => {
    const markdownView = getMarkdownView(view);
    const tempFilePath = markdownView?.file?.path;
    if (!markdownView || !tempFilePath) return null;
    const session = sessionByTempFilePath.get(tempFilePath);
    if (!session) return null;
    return { session, markdownView };
};

const saveSectionAndReturn = async (view: MandalaView) => {
    if (isSavingSectionSession) return;
    isSavingSectionSession = true;
    const ctx = withSessionFromView(view);
    if (!ctx) {
        isSavingSectionSession = false;
        return;
    }
    try {
        const { session, markdownView } = ctx;
        const sourceFile = getFileByPath(view, session.sourceFilePath);
        if (!sourceFile) {
            new Notice(tx('源文件不存在，无法保存。'));
            return;
        }

        const currentContent = markdownView.editor.getValue();
        cursorBySectionKey.set(
            session.cursorKey,
            normalizeSessionCursor(
                session,
                currentContent,
                markdownView.editor.getCursor(),
            ),
        );
        const replacement = resolveSessionReplacement(session, currentContent);
        const lineForJump = await writeSessionToSource(
            view,
            sourceFile,
            session,
            replacement,
        );
        await switchBackToMandala(
            view,
            sourceFile,
            lineForJump,
            session.isDayPlanScene ? session.section : null,
            session.leftSidebarState,
        );
        await cleanupSession(view, session.tempFilePath);
    } finally {
        isSavingSectionSession = false;
    }
};

const addSectionEditorActions = (
    view: MandalaView,
    markdownView: MarkdownView,
) => {
    const actions = markdownView.containerEl.querySelector('.view-actions');
    if (!actions) return;
    if (actions.querySelector(`[data-mandala-action="${ACTION_SAVE_ID}"]`)) {
        return;
    }
    const itemView = markdownView as unknown as {
        addAction?: (
            icon: string,
            title: string,
            callback: (evt: MouseEvent) => unknown,
        ) => HTMLElement;
    };
    if (typeof itemView.addAction !== 'function') return;

    const saveEl = itemView.addAction('save', tx('保存并返回九宫'), () => {
        void saveSectionAndReturn(view).catch((error: unknown) => {
            const message =
                error instanceof Error ? error.message : String(error);
            new Notice(tx('保存 section 失败：{0}', message));
            logger.error('[mandala-section-edit] save failed', error);
        });
    });
    saveEl.setAttr('data-mandala-action', ACTION_SAVE_ID);
};

export const startSectionNativeEditorSession = async (
    view: MandalaView,
    nodeId: string,
) => {
    if (isStartingSectionSession) return;
    isStartingSectionSession = true;
    try {
        const sourceFile = view.file;
        if (!sourceFile) return;
        await view.flushPendingSaves();
        await ensureSectionSessionMaintenance(view);
        if (view.file !== sourceFile) return;

        const section = getSectionByNodeId(view, nodeId);
        if (!section) {
            new Notice(tx('未找到对应 section，无法进入单独编辑。'));
            return;
        }

        const sourceMarkdown = await view.app.vault.read(sourceFile);
        if (view.file !== sourceFile) return;
        const sectionContent = getSectionContentBySection(
            sourceMarkdown,
            section,
        );
        if (sectionContent === null) {
            new Notice(tx('未找到对应 section 内容，无法进入编辑。'));
            return;
        }
        const { frontmatter, body } = extractFrontmatter(sourceMarkdown);
        const plan = parseDayPlanFrontmatter(frontmatter);
        const sourceRuntime = new MandalaSourceRuntime(
            body,
            0,
            plan ? daysInYear(plan.year) : 0,
        );
        const originalSourceContent = sourceRuntime.getContent(section);
        if (
            (sourceRuntime.builtIndex &&
                !sourceRuntime.builtIndex.diagnostics.valid) ||
            originalSourceContent === null
        ) {
            new Notice(tx('无法安全识别对应 section，未打开编辑。'));
            return;
        }

        await ensureFolderRecursive(view, SESSION_FOLDER);
        const safeSection = String(section).replace(/\./g, '-');
        const tempPath = `${SESSION_FOLDER}/${Date.now()}-${safeSection}-${id.view()}.md`;
        const isDayPlanScene = view.getMandalaSceneKey().variant === 'day-plan';
        const initialPlacement = resolveFileEditorPlacement(
            {
                content: sectionContent,
                isDayPlanScene,
                historyCursor: cursorBySectionKey.get(
                    getSectionCursorKey(sourceFile.path, section),
                ),
            },
            frontmatter,
            section,
            () => view.getEffectiveMandalaSettings().view.subgridMaxDepth,
        );
        const nativeContent = prepareNativeEditorContent(
            initialPlacement.content,
            initialPlacement.cursor,
            isDayPlanScene,
        );
        const ui = view.viewStore?.getValue?.().ui;
        const mobileSavedSearchReturn =
            view.captureMobileSavedSearchReturn?.(section) ?? undefined;
        const leftSidebarState: LeftSidebarStateSnapshot | undefined = ui
            ? {
                  leftSidebarMode: ui.leftSidebarMode,
                  leftSidebarCardDisplay: ui.leftSidebarCardDisplay,
                  leftSidebarPinnedSortMode: ui.leftSidebarPinnedSortMode,
                  leftSidebarSearchKey: ui.leftSidebarSearchKey,
                  ...(mobileSavedSearchReturn
                      ? { mobileSavedSearchReturn }
                      : {}),
              }
            : undefined;
        await view.app.vault.adapter.write(
            `${tempPath}.session.json`,
            JSON.stringify(
                {
                    sourceFilePath: sourceFile.path,
                    section,
                    originalContent: originalSourceContent,
                },
                null,
                2,
            ),
        );
        const tempFile = await view.app.vault.create(
            tempPath,
            nativeContent.content,
        );
        const cursorKey = getSectionCursorKey(sourceFile.path, section);
        sessionByTempFilePath.set(tempPath, {
            tempFilePath: tempPath,
            sourceFilePath: sourceFile.path,
            section,
            originalContent: sectionContent,
            originalSourceContent,
            preparedContent: initialPlacement.content,
            generatedCellFormat: initialPlacement.generatedCellFormat,
            isDayPlanScene,
            bodyAnchorLine: nativeContent.bodyAnchorLine,
            cursorKey,
            leftSidebarState,
        });

        if (view.file !== sourceFile) return;

        await view.leaf.openFile(tempFile, {
            active: true,
            state: {
                mode: 'source',
                source: true,
            },
        });
        const markdownView = getMarkdownView(view);
        if (!markdownView) return;
        if (markdownView.getMode() === 'preview') {
            await markdownView.setState({ mode: 'source' }, { history: false });
        }
        addSectionEditorActions(view, markdownView);
        const ready = await waitForEditorTargetReady(
            view,
            markdownView,
            tempPath,
            nativeContent.content,
            initialPlacement.cursor,
        );
        if (!ready) return;
        setCursorInEditor(markdownView, initialPlacement.cursor);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        new Notice(tx('打开 section 原生编辑失败：{0}', message));
        logger.error(error);
    } finally {
        isStartingSectionSession = false;
    }
};
