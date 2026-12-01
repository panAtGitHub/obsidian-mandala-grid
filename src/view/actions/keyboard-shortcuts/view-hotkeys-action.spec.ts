// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { viewHotkeysAction } from 'src/view/actions/keyboard-shortcuts/view-hotkeys-action';
import { viewHotkeys } from 'src/view/actions/keyboard-shortcuts/helpers/commands/update-view-hotkeys-dictionary';
import { getUsedHotkeys } from 'src/obsidian/helpers/get-used-hotkeys';
import { isMacLike } from 'src/view/actions/keyboard-shortcuts/helpers/keyboard-events/mod-key';
import { requestLeftSidebarFocus } from 'src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus';

vi.mock('src/obsidian/helpers/get-used-hotkeys', () => ({
    getUsedHotkeys: vi.fn(() => new Map<string, string>()),
}));

vi.mock('src/view/actions/on-escape/helpers/handle-escape-key', () => ({
    handleEscapeKey: vi.fn(() => false),
}));

vi.mock('src/ui/sidebar/left-sidebar/helpers/left-sidebar-focus', () => ({
    requestLeftSidebarFocus: vi.fn(),
}));

type ScopeHandler = (event: KeyboardEvent) => false | void;

type ScopeStub = {
    register: ReturnType<
        typeof vi.fn<[unknown, unknown, ScopeHandler], ScopeHandler>
    >;
    unregister: ReturnType<typeof vi.fn<[ScopeHandler], void>>;
};

type ViewStub = {
    scope: ScopeStub;
    contentEl: HTMLElement;
    isActive: boolean;
    plugin: {
        settings: {
            getValue: () => { view: { showLeftSidebar: boolean } };
        };
    };
    viewStore: {
        getValue: () => {
            document: {
                editing: {
                    activeNodeId: string | null;
                };
            };
        };
        dispatch: ReturnType<typeof vi.fn>;
    };
};

describe('viewHotkeysAction', () => {
    beforeEach(() => {
        viewHotkeys.current = {};
        vi.mocked(getUsedHotkeys).mockReturnValue(new Map());
        vi.mocked(requestLeftSidebarFocus).mockReset();
    });

    const createView = (): ViewStub => ({
        scope: {
            register: vi.fn<[unknown, unknown, ScopeHandler], ScopeHandler>(),
            unregister: vi.fn<[ScopeHandler], void>(),
        },
        contentEl: document.createElement('div'),
        isActive: true,
        plugin: {
            settings: {
                getValue: () => ({ view: { showLeftSidebar: true } }),
            },
        },
        viewStore: {
            getValue: () => ({
                document: {
                    editing: {
                        activeNodeId: null,
                    },
                },
            }),
            dispatch: vi.fn(),
        },
    });

    it('does not run scope hotkeys when focus is inside a search input', () => {
        const callback = vi.fn();
        viewHotkeys.current.ARROWDOWN = {
            name: 'go_down',
            callback,
            editorState: 'editor-off',
            group: '导航',
        };

        let scopeHandler: ((event: KeyboardEvent) => false | void) | null =
            null;
        const unregister = vi.fn<[ScopeHandler], void>();
        const target = document.createElement('div');
        const input = document.createElement('input');
        target.appendChild(input);

        const view = createView();
        view.scope.register = vi.fn((_mods, _key, handler) => {
            scopeHandler = handler;
            return handler;
        });
        view.scope.unregister = unregister;

        const destroy = viewHotkeysAction(target, { view: view as never });

        const event = new KeyboardEvent('keydown', {
            key: 'ArrowDown',
            bubbles: true,
        });
        Object.defineProperty(event, 'target', { value: input });

        expect(scopeHandler).not.toBeNull();
        expect(scopeHandler!(event)).toBeUndefined();
        expect(callback).not.toHaveBeenCalled();

        destroy.destroy();
        expect(unregister).toHaveBeenCalled();
    });

    it('runs scope hotkeys for regular view targets', () => {
        const callback = vi.fn();
        viewHotkeys.current.ARROWDOWN = {
            name: 'go_down',
            callback,
            editorState: 'editor-off',
            group: '导航',
        };

        let scopeHandler: ((event: KeyboardEvent) => false | void) | null =
            null;
        const target = document.createElement('div');
        const cell = document.createElement('div');
        target.appendChild(cell);

        const view = createView();
        view.scope.register = vi.fn((_mods, _key, handler) => {
            scopeHandler = handler;
            return handler;
        });

        const destroy = viewHotkeysAction(target, { view: view as never });

        const event = new KeyboardEvent('keydown', {
            key: 'ArrowDown',
            bubbles: true,
        });
        Object.defineProperty(event, 'target', { value: cell });

        expect(scopeHandler).not.toBeNull();
        expect(scopeHandler!(event)).toBe(false);
        expect(callback).toHaveBeenCalledOnce();

        destroy.destroy();
    });

    it('lets left sidebar navigation keys bypass scope hotkeys', () => {
        const callback = vi.fn();
        viewHotkeys.current.ARROWDOWN = {
            name: 'go_down',
            callback,
            editorState: 'editor-off',
            group: '导航',
        };

        let scopeHandler: ((event: KeyboardEvent) => false | void) | null =
            null;
        const target = document.createElement('div');
        const sidebar = document.createElement('div');
        sidebar.className = 'sidebar';
        const item = document.createElement('div');
        sidebar.appendChild(item);
        target.appendChild(sidebar);

        const view = createView();
        view.scope.register = vi.fn((_mods, _key, handler) => {
            scopeHandler = handler;
            return handler;
        });

        const action = viewHotkeysAction(target, { view: view as never });
        const event = new KeyboardEvent('keydown', {
            key: 'ArrowDown',
            bubbles: true,
        });
        Object.defineProperty(event, 'target', { value: item });

        expect(scopeHandler).not.toBeNull();
        expect(scopeHandler!(event)).toBeUndefined();
        expect(callback).not.toHaveBeenCalled();

        action.destroy();
    });

    it('yields conflicting hotkeys to Obsidian only while editing', () => {
        const callback = vi.fn();
        viewHotkeys.current.ARROWUPMod = {
            name: 'jump_core_prev',
            callback,
            editorState: 'both',
            group: '导航',
        };
        vi.mocked(getUsedHotkeys).mockReturnValue(
            new Map([['ARROWUPMod', 'Move line up']]),
        );
        const view = createView();
        let editing: string | null = 'node-1';
        view.viewStore.getValue = () => ({
            document: { editing: { activeNodeId: editing } },
        });
        const target = document.createElement('div');
        const action = viewHotkeysAction(target, { view: view as never });
        const handler = view.scope.register.mock.calls[0][2];
        const event = new KeyboardEvent('keydown', {
            key: 'ArrowUp',
            ctrlKey: !isMacLike,
            metaKey: isMacLike,
        });
        Object.defineProperty(event, 'target', { value: target });

        expect(handler(event)).toBeUndefined();
        expect(callback).not.toHaveBeenCalled();
        vi.mocked(getUsedHotkeys).mockReturnValue(new Map());
        expect(handler(event)).toBe(false);
        expect(callback).toHaveBeenCalledOnce();
        expect(view.viewStore.dispatch).toHaveBeenCalledWith(
            expect.objectContaining({
                type: 'view/editor/disable-main-editor',
            }),
        );
        callback.mockClear();
        vi.mocked(getUsedHotkeys).mockReturnValue(
            new Map([['ARROWUPMod', 'Move line up']]),
        );
        editing = null;
        expect(handler(event)).toBe(false);
        expect(callback).toHaveBeenCalledOnce();
        action.destroy();
    });

    it('returns focus to the left sidebar from the active grid', () => {
        const target = document.createElement('div');
        target.tabIndex = -1;
        document.body.appendChild(target);
        target.focus();

        const view = createView();
        view.contentEl = target;
        const action = viewHotkeysAction(target, { view: view as never });
        const event = new KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true,
        });

        target.dispatchEvent(event);

        expect(requestLeftSidebarFocus).toHaveBeenCalledWith(view, 'return');
        expect(event.defaultPrevented).toBe(true);

        action.destroy();
        target.remove();
    });

    it('does not return focus after the scope consumes Escape for editing', () => {
        const target = document.createElement('div');
        target.tabIndex = -1;
        document.body.appendChild(target);
        target.focus();

        const view = createView();
        let editing: string | null = 'node-1';
        view.viewStore.getValue = () => ({
            document: { editing: { activeNodeId: editing } },
        });
        viewHotkeys.current.ESCAPE = {
            name: 'save_changes_and_exit_card',
            callback: () => {
                editing = null;
            },
            editorState: 'editor-on',
            group: '编辑',
        };
        view.contentEl = target;
        let registeredScopeHandler: ScopeHandler | null = null;
        view.scope.register = vi.fn((_mods, _key, handler) => {
            registeredScopeHandler = handler;
            return handler;
        });
        const action = viewHotkeysAction(target, { view: view as never });
        const scopeHandler = registeredScopeHandler as unknown as ScopeHandler;
        const event = new KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true,
        });

        expect(scopeHandler(event)).toBe(false);
        target.dispatchEvent(event);

        expect(editing).toBeNull();
        expect(requestLeftSidebarFocus).not.toHaveBeenCalled();

        action.destroy();
        target.remove();
    });
});
