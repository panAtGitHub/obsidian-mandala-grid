import { DEFAULT_SETTINGS } from 'src/mandala-settings/state/default-settings';
import { createDefaultDocumentPreferences } from 'src/mandala-settings/state/settings-reducer';
import { migrateSettings } from 'src/mandala-settings/state/migrations/migrate-settings';
import { Settings } from 'src/mandala-settings/state/settings-type';
import { deepMerge } from 'src/shared/helpers/deep-merge';

type JsonObject = Record<string, unknown>;

export type SettingsDataAdapter = {
    read(path: string): Promise<string>;
    write(path: string, data: string): Promise<void>;
    process(path: string, fn: (data: string) => string): Promise<string>;
    exists?(path: string): Promise<boolean>;
};

export type DocumentPathMove = {
    oldPath: string;
    newPath: string;
};

type SettingsPatch = {
    path: string[];
    type: 'set' | 'delete';
    value?: unknown;
};

const hasOwn = (value: object, key: string) =>
    Object.prototype.hasOwnProperty.call(value, key);

const isRecord = (value: unknown): value is JsonObject =>
    value !== null && typeof value === 'object' && !Array.isArray(value);

const cloneJson = <T>(value: T): T => {
    if (value === undefined) return value;
    return JSON.parse(JSON.stringify(value)) as T;
};

const equalJson = (left: unknown, right: unknown): boolean => {
    if (left === right) return true;
    if (left === undefined && right === undefined) return true;
    if (Array.isArray(left) || Array.isArray(right)) {
        if (!Array.isArray(left) || !Array.isArray(right)) return false;
        return (
            left.length === right.length &&
            left.every((value, index) => equalJson(value, right[index]))
        );
    }
    if (isRecord(left) || isRecord(right)) {
        if (!isRecord(left) || !isRecord(right)) return false;
        const leftKeys = Object.keys(left).sort();
        const rightKeys = Object.keys(right).sort();
        return (
            equalJson(leftKeys, rightKeys) &&
            leftKeys.every((key) => equalJson(left[key], right[key]))
        );
    }
    return false;
};

const isSafePathSegment = (segment: string) =>
    segment !== '__proto__' &&
    segment !== 'prototype' &&
    segment !== 'constructor';

const parseStoredObject = (text: string): JsonObject => {
    const value: unknown = JSON.parse(text);
    if (!isRecord(value)) {
        throw new Error('Mandala Grid data.json must contain a JSON object.');
    }

    for (const key of ['documents', 'view', 'general', 'hotkeys']) {
        if (
            hasOwn(value, key) &&
            value[key] !== undefined &&
            !isRecord(value[key])
        ) {
            throw new Error(
                `Mandala Grid data.json field "${key}" is invalid.`,
            );
        }
    }
    if (isRecord(value.documents)) {
        for (const [path, preference] of Object.entries(value.documents)) {
            if (typeof preference !== 'boolean' && !isRecord(preference)) {
                throw new Error(
                    `Mandala Grid document preference "${path}" is invalid.`,
                );
            }
        }
    }
    return value;
};

const normalizeSettings = (raw: JsonObject): Settings => {
    const settings = deepMerge(
        cloneJson(raw) as Settings,
        DEFAULT_SETTINGS(),
    ) as Settings;
    migrateSettings(settings);
    return settings;
};

const serializeStoredObject = (value: JsonObject) =>
    JSON.stringify(value, null, 2);

const collectPatches = (
    base: unknown,
    current: unknown,
    path: string[] = [],
    patches: SettingsPatch[] = [],
) => {
    if (equalJson(base, current)) return patches;

    if (isRecord(base) && isRecord(current)) {
        const keys = new Set([...Object.keys(base), ...Object.keys(current)]);
        for (const key of keys) {
            if (!isSafePathSegment(key)) {
                throw new Error(`Unsafe settings path segment: ${key}`);
            }
            const childPath = [...path, key];
            const baseHasKey = hasOwn(base, key);
            const currentHasKey = hasOwn(current, key);
            if (!currentHasKey) {
                patches.push({ path: childPath, type: 'delete' });
            } else if (!baseHasKey) {
                patches.push({
                    path: childPath,
                    type: 'set',
                    value: cloneJson(current[key]),
                });
            } else {
                collectPatches(base[key], current[key], childPath, patches);
            }
        }
        return patches;
    }

    patches.push({
        path,
        type: 'set',
        value: cloneJson(current),
    });
    return patches;
};

const getOrCreateObject = (root: JsonObject, path: string[]) => {
    let current = root;
    for (const segment of path) {
        if (!isSafePathSegment(segment)) {
            throw new Error(`Unsafe settings path segment: ${segment}`);
        }
        const child = current[segment];
        if (!isRecord(child)) {
            current[segment] = {};
        }
        current = current[segment] as JsonObject;
    }
    return current;
};

const deleteAtPath = (root: JsonObject, path: string[]) => {
    if (path.length === 0) return;
    let parent: JsonObject = root;
    for (const segment of path.slice(0, -1)) {
        if (!isSafePathSegment(segment) || !isRecord(parent[segment])) {
            return;
        }
        parent = parent[segment] as JsonObject;
    }
    const key = path[path.length - 1];
    if (!isSafePathSegment(key)) {
        throw new Error(`Unsafe settings path segment: ${key}`);
    }
    delete parent[key];
};

const setAtPath = (root: JsonObject, path: string[], value: unknown) => {
    if (path.length === 0) {
        throw new Error('Cannot replace the settings root.');
    }
    const parent = getOrCreateObject(root, path.slice(0, -1));
    const key = path[path.length - 1];
    if (!isSafePathSegment(key)) {
        throw new Error(`Unsafe settings path segment: ${key}`);
    }
    parent[key] = cloneJson(value);
};

const mergeMissing = (source: unknown, target: unknown): unknown => {
    if (!isRecord(source) || !isRecord(target)) return cloneJson(target);
    const result = cloneJson(target);
    for (const [key, value] of Object.entries(source)) {
        if (!isSafePathSegment(key)) {
            throw new Error(`Unsafe settings path segment: ${key}`);
        }
        if (!hasOwn(result, key)) {
            result[key] = cloneJson(value);
        } else if (isRecord(value) && isRecord(result[key])) {
            result[key] = mergeMissing(value, result[key]);
        }
    }
    return result;
};

const moveDocumentPreferences = (
    root: JsonObject,
    moves: readonly DocumentPathMove[],
) => {
    if (moves.length === 0) return;
    const documents = getOrCreateObject(root, ['documents']);
    for (const move of moves) {
        if (!move.oldPath || !move.newPath || move.oldPath === move.newPath) {
            continue;
        }
        if (
            !isSafePathSegment(move.oldPath) ||
            !isSafePathSegment(move.newPath)
        ) {
            throw new Error('Unsafe document preference path.');
        }
        if (!hasOwn(documents, move.oldPath)) continue;
        const oldPreference = documents[move.oldPath];
        if (!hasOwn(documents, move.newPath)) {
            documents[move.newPath] = cloneJson(oldPreference);
        } else {
            documents[move.newPath] = mergeMissing(
                oldPreference,
                documents[move.newPath],
            );
        }
        delete documents[move.oldPath];
    }
};

const moveDocumentPreferencesForDiff = (
    root: JsonObject,
    moves: readonly DocumentPathMove[],
) => {
    if (moves.length === 0) return;
    const documents = getOrCreateObject(root, ['documents']);
    for (const move of moves) {
        if (!move.oldPath || !move.newPath || move.oldPath === move.newPath) {
            continue;
        }
        if (
            !isSafePathSegment(move.oldPath) ||
            !isSafePathSegment(move.newPath)
        ) {
            throw new Error('Unsafe document preference path.');
        }
        if (!hasOwn(documents, move.oldPath)) continue;
        documents[move.newPath] = cloneJson(documents[move.oldPath]);
        delete documents[move.oldPath];
    }
};

const seedNewDocumentBaselines = (base: JsonObject, current: Settings) => {
    const baseDocuments = getOrCreateObject(base, ['documents']);
    const currentDocuments = current.documents;
    for (const path of Object.keys(currentDocuments)) {
        if (!isSafePathSegment(path)) {
            throw new Error(`Unsafe document preference path: ${path}`);
        }
        if (!hasOwn(baseDocuments, path)) {
            baseDocuments[path] = createDefaultDocumentPreferences();
        }
    }
};

const applyPatches = (
    raw: JsonObject,
    latest: Settings,
    patches: readonly SettingsPatch[],
) => {
    const result = cloneJson(raw);
    for (const patch of patches) {
        if (patch.path[0] === 'documents' && patch.path.length > 2) {
            const documents = getOrCreateObject(result, ['documents']);
            const documentPath = patch.path[1];
            if (!isRecord(documents[documentPath])) {
                const latestPreference = latest.documents[documentPath];
                documents[documentPath] = cloneJson(
                    latestPreference ?? createDefaultDocumentPreferences(),
                );
            }
        }
        if (patch.type === 'delete') {
            deleteAtPath(result, patch.path);
        } else {
            setAtPath(result, patch.path, patch.value);
        }
    }
    return result;
};

const isMissingFileError = (error: unknown) => {
    if (!error || typeof error !== 'object') return false;
    const candidate = error as {
        code?: unknown;
        name?: unknown;
        message?: unknown;
    };
    if (candidate.code === 'ENOENT' || candidate.name === 'NotFoundError') {
        return true;
    }
    return typeof candidate.message === 'string'
        ? /(?:ENOENT|not found|no such file)/i.test(candidate.message)
        : false;
};

const enqueue = <T>(
    previous: Promise<void>,
    task: () => Promise<T>,
): { promise: Promise<T>; next: Promise<void> } => {
    const promise = previous.then(task, task);
    return {
        promise,
        next: promise.then(
            () => undefined,
            () => undefined,
        ),
    };
};

export class SettingsPersistence {
    private base: Settings | null = null;
    private hasLoadedSettingsFile = false;
    private pendingDocumentPathMoves: DocumentPathMove[] = [];
    private queue: Promise<void> = Promise.resolve();

    constructor(
        private readonly adapter: SettingsDataAdapter,
        private readonly dataPath: string,
    ) {}

    async load(): Promise<Settings> {
        let raw: JsonObject;
        try {
            raw = parseStoredObject(await this.adapter.read(this.dataPath));
            this.hasLoadedSettingsFile = true;
        } catch (error) {
            if (!isMissingFileError(error)) throw error;
            raw = {};
            this.hasLoadedSettingsFile = false;
        }
        const settings = normalizeSettings(raw);
        this.base = cloneJson(settings);
        return cloneJson(settings);
    }

    recordDocumentPathMove(move: DocumentPathMove) {
        this.pendingDocumentPathMoves.push({ ...move });
    }

    save(getSettings: () => Settings): Promise<void> {
        const queued = enqueue(this.queue, async () => {
            await this.commit(getSettings);
        });
        this.queue = queued.next;
        return queued.promise;
    }

    refresh(
        getSettings: () => Settings,
        applySettings: (settings: Settings) => void,
    ): Promise<boolean> {
        const queued = enqueue(this.queue, async () => {
            if (!this.base) return false;
            const raw = parseStoredObject(
                await this.adapter.read(this.dataPath),
            );
            const current = cloneJson(getSettings());
            const moves = this.pendingDocumentPathMoves.map((move) => ({
                ...move,
            }));
            const baseForDiff = cloneJson(this.base) as unknown as JsonObject;
            moveDocumentPreferencesForDiff(baseForDiff, moves);
            seedNewDocumentBaselines(baseForDiff, current);
            const patches = collectPatches(baseForDiff, current);
            const latest = normalizeSettings(raw);
            moveDocumentPreferences(raw, moves);
            const merged = applyPatches(raw, latest, patches);
            const mergedSettings = normalizeSettings(merged);
            this.base = cloneJson(latest);
            if (!equalJson(current, mergedSettings)) {
                applySettings(cloneJson(mergedSettings));
            }
            return patches.length > 0 || moves.length > 0;
        });
        this.queue = queued.next;
        return queued.promise;
    }

    private async commit(getSettings: () => Settings) {
        if (!this.base) {
            throw new Error('Mandala Grid settings are not loaded.');
        }
        let committedSettings: Settings | null = null;
        let committedMoves: DocumentPathMove[] = [];
        const transform = (text: string) => {
            const raw = parseStoredObject(text);
            const latest = normalizeSettings(raw);
            const currentSettings = cloneJson(getSettings());
            committedMoves = this.pendingDocumentPathMoves.map((move) => ({
                ...move,
            }));
            const baseForDiff = cloneJson(this.base) as unknown as JsonObject;
            moveDocumentPreferencesForDiff(baseForDiff, committedMoves);
            seedNewDocumentBaselines(baseForDiff, currentSettings);
            const patches = collectPatches(baseForDiff, currentSettings);
            moveDocumentPreferences(raw, committedMoves);
            const merged = applyPatches(raw, latest, patches);
            committedSettings = normalizeSettings(merged);
            return equalJson(raw, merged)
                ? text
                : serializeStoredObject(merged);
        };

        try {
            await this.adapter.process(this.dataPath, transform);
        } catch (error) {
            if (!isMissingFileError(error)) throw error;
            if (this.hasLoadedSettingsFile) throw error;
            if (
                this.adapter.exists &&
                (await this.adapter.exists(this.dataPath))
            ) {
                throw error;
            }
            const raw: JsonObject = {};
            const latest = normalizeSettings(raw);
            const currentSettings = cloneJson(getSettings());
            committedMoves = this.pendingDocumentPathMoves.map((move) => ({
                ...move,
            }));
            const baseForDiff = cloneJson(this.base) as unknown as JsonObject;
            moveDocumentPreferencesForDiff(baseForDiff, committedMoves);
            seedNewDocumentBaselines(baseForDiff, currentSettings);
            const patches = collectPatches(baseForDiff, currentSettings);
            moveDocumentPreferences(raw, committedMoves);
            const merged = applyPatches(raw, latest, patches);
            committedSettings = normalizeSettings(merged);
            if (equalJson(raw, merged)) return;
            await this.adapter.write(
                this.dataPath,
                serializeStoredObject(merged),
            );
            this.hasLoadedSettingsFile = true;
        }

        if (!committedSettings) {
            throw new Error('Mandala Grid settings were not committed.');
        }
        this.hasLoadedSettingsFile = true;
        this.base = cloneJson(committedSettings);
        this.pendingDocumentPathMoves.splice(0, committedMoves.length);
    }
}
