import type { SavedSearch, SavedSearchMatch } from './settings-type';

const isSavedSearchMatch = (value: unknown): value is SavedSearchMatch =>
    value === 'literal' || value === 'fuzzy';

export const getSavedSearchKey = (query: string) =>
    query.trim().replace(/⭕️?/gu, '⭕');

export const isValidSavedSearchQuery = (query: string) => {
    const trimmed = query.trim();
    return trimmed.length > 0 && !/[\r\n]/u.test(trimmed);
};

export const resolveSavedSearchMatch = (
    query: string,
    fuzzySearch: boolean,
): SavedSearchMatch =>
    fuzzySearch && /[\p{L}\p{N}]/u.test(query) ? 'fuzzy' : 'literal';

export const normalizeSavedSearch = (value: unknown): SavedSearch | null => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return null;
    }
    const raw = value as Record<string, unknown>;
    const query = typeof raw.query === 'string' ? raw.query.trim() : '';
    if (!isValidSavedSearchQuery(query)) return null;
    return {
        query,
        match:
            isSavedSearchMatch(raw.match) &&
            resolveSavedSearchMatch(query, raw.match === 'fuzzy') === raw.match
                ? raw.match
                : 'literal',
        sort: raw.sort === 'desc' ? 'desc' : 'asc',
    };
};

export const normalizeSavedSearches = (value: unknown): SavedSearch[] => {
    if (!Array.isArray(value)) return [];
    const result: SavedSearch[] = [];
    const keys = new Set<string>();
    for (const item of value) {
        const search = normalizeSavedSearch(item);
        if (!search) continue;
        const key = getSavedSearchKey(search.query);
        if (keys.has(key)) continue;
        keys.add(key);
        result.push(search);
    }
    return result;
};
