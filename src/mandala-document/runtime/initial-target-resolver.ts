import { getParentSection } from 'src/mandala-document/engine/section-utils';
import type { MandalaProfileActivation } from 'src/mandala-display/logic/mandala-profile';
import type { SectionLookup } from 'src/mandala-document/runtime/section-lookup';

export type InitialTargetSource =
    | 'explicit-jump'
    | 'day-plan-today'
    | 'persisted-center'
    | 'persisted-active'
    | 'default';

export type InitialTarget = {
    centerSection: string;
    activeSection: string;
    source: InitialTargetSource;
};

type InitialTargetOptions = {
    lookup: Pick<SectionLookup, 'has' | 'getRootSections' | 'getSectionIds'>;
    profile: MandalaProfileActivation;
    persistedCenter?: string | null;
    persistedActive?: string | null;
    explicitTarget?: string | null;
    defaultSection?: string;
};

const firstExisting = (
    lookup: InitialTargetOptions['lookup'],
    candidates: (string | null | undefined)[],
) =>
    candidates.find((section) => Boolean(section && lookup.has(section))) ??
    null;

const resolveCenterForActive = (activeSection: string) => {
    let center = activeSection;
    while (getParentSection(center)) {
        center = getParentSection(center) ?? center;
    }
    return center;
};

export const resolveInitialTarget = ({
    lookup,
    profile,
    persistedCenter = null,
    persistedActive = null,
    explicitTarget = null,
    defaultSection = '1',
}: InitialTargetOptions): InitialTarget | null => {
    const explicit = firstExisting(lookup, [explicitTarget]);
    if (explicit) {
        return {
            centerSection: resolveCenterForActive(explicit),
            activeSection: explicit,
            source: 'explicit-jump',
        };
    }

    if (profile.kind === 'day-plan' && profile.targetSection) {
        if (!lookup.has(profile.targetSection)) return null;
        return {
            centerSection: profile.targetSection,
            activeSection: profile.targetSection,
            source: 'day-plan-today',
        };
    }

    const center = firstExisting(lookup, [persistedCenter]);
    if (center) {
        const active = firstExisting(lookup, [persistedActive]) ?? center;
        return {
            centerSection: center,
            activeSection: active,
            source: 'persisted-center',
        };
    }

    const active = firstExisting(lookup, [persistedActive]);
    if (active) {
        return {
            centerSection: resolveCenterForActive(active),
            activeSection: active,
            source: 'persisted-active',
        };
    }

    const fallback =
        firstExisting(lookup, [defaultSection]) ??
        lookup.getRootSections?.()[0] ??
        lookup.getSectionIds?.()[0] ??
        defaultSection;
    return {
        centerSection: fallback,
        activeSection: fallback,
        source: 'default',
    };
};
