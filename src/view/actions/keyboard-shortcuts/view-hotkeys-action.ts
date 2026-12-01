import { MandalaView } from 'src/view/view';
import { eventToString } from 'src/view/actions/keyboard-shortcuts/helpers/keyboard-events/event-to-string';
import { viewHotkeys } from 'src/view/actions/keyboard-shortcuts/helpers/commands/update-view-hotkeys-dictionary';
import { handleEscapeKey } from 'src/view/actions/on-escape/helpers/handle-escape-key';
import { onPluginError } from 'src/shared/store/on-plugin-error';
import { isEditing } from 'src/view/actions/keyboard-shortcuts/helpers/commands/commands/helpers/is-editing';
import { KeymapEventHandler } from 'obsidian';
import {
    shouldHandleViewHotkey,
    shouldYieldToLeftSidebarHotkey,
} from 'src/view/actions/keyboard-shortcuts/helpers/should-handle-view-hotkey';
import { closeNodeEditor } from 'src/view/actions/keyboard-shortcuts/helpers/commands/commands/helpers/save-node-content';
import { getUsedHotkeys } from 'src/obsidian/helpers/get-used-hotkeys';
import { Platform } from 'obsidian';
import { isMandalaEditing } from 'src/view/helpers/editor-focus-state';
import { requestLeftSidebarFocus } from 'src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus';

const isEditableTarget = (target: HTMLElement) =>
    target.localName === 'input' ||
    target.localName === 'textarea' ||
    target.isContentEditable ||
    target.getAttribute('contenteditable') === '' ||
    target.getAttribute('contenteditable') === 'true';

export const viewHotkeysAction = (
    target: HTMLElement,
    {
        view,
    }: {
        view: MandalaView;
    },
) => {
    const state = {
        shift: false,
    };
    const scopeHandledEscapeEvents = new WeakSet<KeyboardEvent>();
    const tryRunEditingHotkeyCommand = (event: KeyboardEvent) => {
        if (!isEditing(view)) return false;
        return tryRunHotkeyCommand(event);
    };
    const isReadonlyPreviewDialogTarget = (target: HTMLElement | null) =>
        Boolean(target?.closest('[data-cell-preview-dialog="readonly"]'));
    const isAllowedPreviewDialogCommand = (name: string) =>
        name === 'toggle_cell_preview_dialog' ||
        name === 'enable_edit_mode' ||
        name === 'go_up' ||
        name === 'go_down' ||
        name === 'go_left' ||
        name === 'go_right';
    const tryRunHotkeyCommand = (event: KeyboardEvent) => {
        const hotkey = eventToString(event);
        const command = viewHotkeys.current[hotkey];
        if (command) {
            const editing = isEditing(view);
            const allow =
                command.editorState === 'editor-on'
                    ? editing
                    : command.editorState === 'editor-off'
                      ? !editing
                      : true;

            if (
                allow &&
                !(editing && getUsedHotkeys(view.plugin).has(hotkey))
            ) {
                try {
                    if (
                        editing &&
                        command.name !== 'save_changes_and_exit_card'
                    ) {
                        closeNodeEditor(view);
                    }
                    command.callback(view, event);
                    return true; // 如果执行了命令，直接返回
                } catch (error) {
                    onPluginError(error, 'command', command);
                }
            }
        }
        return false;
    };

    let scopeHandler: KeymapEventHandler | null = null;
    if (view.scope) {
        scopeHandler = view.scope.register(null, null, (event) => {
            if (shouldYieldToLeftSidebarHotkey(event)) {
                return;
            }
            if (tryRunEditingHotkeyCommand(event)) {
                if (event.key === 'Escape') {
                    scopeHandledEscapeEvents.add(event);
                }
                return false;
            }
            if (!shouldHandleViewHotkey(event)) {
                return;
            }
            if (tryRunHotkeyCommand(event)) {
                if (event.key === 'Escape') {
                    scopeHandledEscapeEvents.add(event);
                }
                return false;
            }
        });
    }

    const keyboardEventHandler = (event: KeyboardEvent) => {
        if (shouldYieldToLeftSidebarHotkey(event)) {
            return;
        }

        if (!scopeHandler && tryRunEditingHotkeyCommand(event)) {
            return;
        }

        if (!scopeHandler && tryRunHotkeyCommand(event)) {
            return;
        }

        // 如果没有匹配到命令，或者是 Escape 键
        if (event.key === 'Escape') {
            if (scopeHandledEscapeEvents.delete(event)) return;
            const contain = handleEscapeKey(view);
            if (contain) return;

            const targetEl =
                event.target instanceof HTMLElement ? event.target : null;
            const isInsideView =
                targetEl !== null && view.contentEl.contains(targetEl);
            const canReturnFocus =
                !Platform.isMobile &&
                view.isActive &&
                view.plugin.settings.getValue().view.showLeftSidebar &&
                !isMandalaEditing(view) &&
                !event.defaultPrevented &&
                !event.repeat &&
                !event.isComposing &&
                !event.altKey &&
                !event.ctrlKey &&
                !event.metaKey &&
                isInsideView &&
                targetEl !== null &&
                !isEditableTarget(targetEl) &&
                !isReadonlyPreviewDialogTarget(targetEl) &&
                !targetEl.closest('.sidebar, .sidebar-mode-switch');
            if (canReturnFocus) {
                event.preventDefault();
                event.stopPropagation();
                requestLeftSidebarFocus(view, 'return');
                return;
            }
        }

        const targetEl = event.target as HTMLElement;
        if (!shouldHandleViewHotkey(event)) {
            return;
        }
        const readonlyPreviewDialog = isReadonlyPreviewDialogTarget(targetEl);
        if (readonlyPreviewDialog) {
            const command = viewHotkeys.current[eventToString(event)];
            if (command && isAllowedPreviewDialogCommand(command.name)) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            return;
        }
        if (event.shiftKey !== state.shift) {
            state.shift = event.shiftKey;
            view.viewStore.dispatch({
                type: event.shiftKey
                    ? 'view/keyboard/shift/down'
                    : 'view/keyboard/shift/up',
            });
        }
    };

    const onKeyup = (event: KeyboardEvent) => {
        if (event.shiftKey !== state.shift) {
            state.shift = event.shiftKey;
            view.viewStore.dispatch({
                type: event.shiftKey
                    ? 'view/keyboard/shift/down'
                    : 'view/keyboard/shift/up',
            });
        }
    };
    target.addEventListener('keydown', keyboardEventHandler);
    target.addEventListener('keyup', onKeyup);

    return {
        destroy: () => {
            if (view.scope && scopeHandler) {
                view.scope.unregister(scopeHandler);
            }
            target.removeEventListener('keydown', keyboardEventHandler);
            target.removeEventListener('keyup', onKeyup);
        },
    };
};
