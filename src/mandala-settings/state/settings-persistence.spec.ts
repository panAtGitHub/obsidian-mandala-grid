import { describe, expect, test } from 'vitest';
import { DEFAULT_SETTINGS } from 'src/mandala-settings/state/default-settings';
import { createDefaultDocumentPreferences } from 'src/mandala-settings/state/settings-reducer';
import {
    SettingsDataAdapter,
    SettingsPersistence,
} from 'src/mandala-settings/state/settings-persistence';
import { Settings } from 'src/mandala-settings/state/settings-type';

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const missingFileError = () =>
    Object.assign(new Error('ENOENT: no such file'), { code: 'ENOENT' });

const createMemoryAdapter = (initial: string | null) => {
    let contents = initial;
    let failProcess = false;
    let processStarted: (() => void) | null = null;
    let releaseProcess: (() => void) | null = null;

    const adapter: SettingsDataAdapter = {
        async read() {
            if (contents === null) throw missingFileError();
            return contents;
        },
        async write(_path, data) {
            contents = data;
        },
        async exists() {
            return contents !== null;
        },
        async process(_path, transform) {
            if (contents === null) throw missingFileError();
            if (failProcess) {
                failProcess = false;
                throw new Error('write failed');
            }
            processStarted?.();
            const next = transform(contents);
            if (releaseProcess) {
                await new Promise<void>((resolve) => {
                    const release = releaseProcess;
                    releaseProcess = () => {
                        release?.();
                        resolve();
                    };
                });
            }
            contents = next;
            return next;
        },
    };

    return {
        adapter,
        getContents: () => contents,
        failNextProcess: () => {
            failProcess = true;
        },
        onProcessStart: (callback: () => void) => {
            processStarted = callback;
        },
        pauseNextProcess: () => {
            releaseProcess = () => undefined;
        },
        releaseProcess: () => {
            const release = releaseProcess;
            releaseProcess = null;
            release?.();
        },
        removeFile: () => {
            contents = null;
        },
    };
};

const createInitialSettings = () => {
    const settings = DEFAULT_SETTINGS();
    settings.view.mandalaFontSizeSidebarMobile = 16;
    settings.view.mandalaFontSizeSidebarDesktop = 16;
    settings.documents['day.plan.md'] = createDefaultDocumentPreferences();
    settings.documents['day.plan.md'].mandalaView.pinnedSections = ['1'];
    return settings;
};

describe('SettingsPersistence', () => {
    test('merges a stale device snapshot into the latest shared data.json', async () => {
        const adapterState = createMemoryAdapter(
            JSON.stringify(createInitialSettings()),
        );
        const phone = new SettingsPersistence(
            adapterState.adapter,
            'data.json',
        );
        const desktop = new SettingsPersistence(
            adapterState.adapter,
            'data.json',
        );
        const phoneSettings = await phone.load();
        const desktopSettings = await desktop.load();

        phoneSettings.view.mandalaFontSizeSidebarMobile = 21;
        await phone.save(() => phoneSettings);

        desktopSettings.documents['day.plan.md'].activeSection = '76';
        await desktop.save(() => desktopSettings);

        const saved = JSON.parse(
            adapterState.getContents() ?? '{}',
        ) as Settings;
        expect(saved.view.mandalaFontSizeSidebarMobile).toBe(21);
        expect(saved.view.mandalaFontSizeSidebarDesktop).toBe(16);
        expect(saved.documents['day.plan.md']?.activeSection).toBe('76');
        expect(
            saved.documents['day.plan.md']?.mandalaView.pinnedSections,
        ).toEqual(['1']);
    });

    test('preserves unknown fields and document names containing dots', async () => {
        const initial = createInitialSettings() as Settings & {
            unknownRoot: string;
        };
        initial.unknownRoot = 'keep';
        const raw = JSON.parse(JSON.stringify(initial)) as Record<
            string,
            unknown
        >;
        (raw.documents as Record<string, Record<string, unknown>>)[
            'day.plan.md'
        ].unknownDocumentField = 'keep';
        const adapterState = createMemoryAdapter(JSON.stringify(raw));
        const persistence = new SettingsPersistence(
            adapterState.adapter,
            'data.json',
        );
        const settings = await persistence.load();
        settings.documents['day.plan.md'].activeSection = '2.1';
        await persistence.save(() => settings);

        const saved = JSON.parse(adapterState.getContents() ?? '{}') as Record<
            string,
            unknown
        >;
        expect(saved.unknownRoot).toBe('keep');
        expect(
            (
                (saved.documents as Record<string, Record<string, unknown>>)[
                    'day.plan.md'
                ] ?? {}
            ).unknownDocumentField,
        ).toBe('keep');
        expect(
            (
                (saved.documents as Record<string, Record<string, unknown>>)[
                    'day.plan.md'
                ] ?? {}
            ).activeSection,
        ).toBe('2.1');
    });

    test('keeps local unsaved changes when an external refresh arrives', async () => {
        const initial = createInitialSettings();
        const adapterState = createMemoryAdapter(JSON.stringify(initial));
        const persistence = new SettingsPersistence(
            adapterState.adapter,
            'data.json',
        );
        const settings = await persistence.load();
        settings.view.mandalaFontSizeSidebarMobile = 21;

        const remote = clone(initial);
        remote.view.mandalaFontSizeSidebarDesktop = 18;
        await adapterState.adapter.write('data.json', JSON.stringify(remote));

        let refreshed: Settings | null = null;
        const hasPending = await persistence.refresh(
            () => settings,
            (next) => {
                refreshed = next;
            },
        );

        expect(hasPending).toBe(true);
        expect(refreshed).not.toBeNull();
        const refreshedSettings = refreshed as unknown as Settings;
        expect(refreshedSettings.view.mandalaFontSizeSidebarMobile).toBe(21);
        expect(refreshedSettings.view.mandalaFontSizeSidebarDesktop).toBe(18);
    });

    test('does not lose an edit made while a save is in flight', async () => {
        const adapterState = createMemoryAdapter(
            JSON.stringify(createInitialSettings()),
        );
        let resolveStarted: (() => void) | null = null;
        const started = new Promise<void>((resolve) => {
            resolveStarted = resolve;
        });
        adapterState.onProcessStart(() => resolveStarted?.());
        adapterState.pauseNextProcess();
        const persistence = new SettingsPersistence(
            adapterState.adapter,
            'data.json',
        );
        const settings = await persistence.load();
        settings.view.mandalaFontSizeSidebarMobile = 21;
        const firstSave = persistence.save(() => settings);
        await started;
        settings.view.mandalaFontSizeSidebarMobile = 23;
        adapterState.releaseProcess();
        await firstSave;
        await persistence.save(() => settings);

        const saved = JSON.parse(
            adapterState.getContents() ?? '{}',
        ) as Settings;
        expect(saved.view.mandalaFontSizeSidebarMobile).toBe(23);
    });

    test('retains dirty state after a write failure so a later save can recover', async () => {
        const adapterState = createMemoryAdapter(
            JSON.stringify(createInitialSettings()),
        );
        const persistence = new SettingsPersistence(
            adapterState.adapter,
            'data.json',
        );
        const settings = await persistence.load();
        settings.view.mandalaFontSizeSidebarMobile = 21;
        adapterState.failNextProcess();

        await expect(persistence.save(() => settings)).rejects.toThrow(
            'write failed',
        );
        const beforeRecovery = JSON.parse(
            adapterState.getContents() ?? '{}',
        ) as Settings;
        expect(beforeRecovery.view.mandalaFontSizeSidebarMobile).toBe(16);

        await persistence.save(() => settings);
        const afterRecovery = JSON.parse(
            adapterState.getContents() ?? '{}',
        ) as Settings;
        expect(afterRecovery.view.mandalaFontSizeSidebarMobile).toBe(21);
    });

    test('creates a missing file and updates a legacy boolean document entry', async () => {
        const missingAdapter = createMemoryAdapter(null);
        const missingPersistence = new SettingsPersistence(
            missingAdapter.adapter,
            'data.json',
        );
        const missingSettings = await missingPersistence.load();
        missingSettings.view.mandalaFontSizeSidebarMobile = 19;
        await missingPersistence.save(() => missingSettings);
        expect(missingAdapter.getContents()).not.toBeNull();
        expect(
            (JSON.parse(missingAdapter.getContents() ?? '{}') as Settings).view
                .mandalaFontSizeSidebarMobile,
        ).toBe(19);

        const legacyRaw = JSON.parse(
            JSON.stringify(createInitialSettings()),
        ) as Record<string, unknown>;
        (legacyRaw.documents as Record<string, unknown>)['legacy.md'] = true;
        const legacyAdapter = createMemoryAdapter(JSON.stringify(legacyRaw));
        const legacyPersistence = new SettingsPersistence(
            legacyAdapter.adapter,
            'data.json',
        );
        const legacySettings = await legacyPersistence.load();
        legacySettings.documents['legacy.md'].activeSection = '3';
        await legacyPersistence.save(() => legacySettings);
        const savedLegacy = JSON.parse(
            legacyAdapter.getContents() ?? '{}',
        ) as Settings;
        expect(savedLegacy.documents['legacy.md']?.activeSection).toBe('3');
        expect(
            savedLegacy.documents['day.plan.md']?.mandalaView.pinnedSections,
        ).toEqual(['1']);
    });

    test('does not recreate a file that disappeared after it was loaded', async () => {
        const adapterState = createMemoryAdapter(
            JSON.stringify(createInitialSettings()),
        );
        const persistence = new SettingsPersistence(
            adapterState.adapter,
            'data.json',
        );
        const settings = await persistence.load();
        settings.view.mandalaFontSizeSidebarMobile = 21;
        adapterState.removeFile();

        await expect(persistence.save(() => settings)).rejects.toMatchObject({
            code: 'ENOENT',
        });
    });

    test('applies an ordered document rename without deleting a remote destination', async () => {
        const initial = createInitialSettings();
        const destination = createDefaultDocumentPreferences();
        destination.mandalaView.pinnedSections = ['2'];
        initial.documents['new.md'] = destination;
        const adapterState = createMemoryAdapter(JSON.stringify(initial));
        const persistence = new SettingsPersistence(
            adapterState.adapter,
            'data.json',
        );
        const settings = await persistence.load();
        persistence.recordDocumentPathMove({
            oldPath: 'day.plan.md',
            newPath: 'new.md',
        });
        settings.documents['new.md'] = clone(settings.documents['day.plan.md']);
        settings.documents['new.md'].activeSection = '4';
        delete settings.documents['day.plan.md'];
        await persistence.save(() => settings);

        const saved = JSON.parse(
            adapterState.getContents() ?? '{}',
        ) as Settings;
        expect(saved.documents['day.plan.md']).toBeUndefined();
        expect(saved.documents['new.md']?.activeSection).toBe('4');
        expect(saved.documents['new.md']?.mandalaView.pinnedSections).toEqual([
            '2',
        ]);
    });
});
