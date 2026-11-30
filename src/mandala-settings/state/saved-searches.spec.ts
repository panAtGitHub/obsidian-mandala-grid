import { describe, expect, test } from 'vitest';
import {
    getSavedSearchKey,
    normalizeSavedSearches,
    resolveSavedSearchMatch,
} from './saved-searches';

describe('saved searches', () => {
    test('normalizes emoji variants and keeps the first saved label', () => {
        expect(
            normalizeSavedSearches([
                { query: ' ⭕️ ', match: 'fuzzy', sort: 'desc' },
                { query: '⭕', match: 'literal', sort: 'asc' },
                { query: ' - [ ] ', match: 'literal', sort: 'asc' },
                { query: 'bad\nquery', match: 'literal', sort: 'asc' },
            ]),
        ).toEqual([
            { query: '⭕️', match: 'literal', sort: 'desc' },
            { query: '- [ ]', match: 'literal', sort: 'asc' },
        ]);
        expect(getSavedSearchKey('⭕️')).toBe(getSavedSearchKey('⭕'));
    });

    test('forces symbol-only queries to literal matching', () => {
        expect(resolveSavedSearchMatch('⭕️', true)).toBe('literal');
        expect(resolveSavedSearchMatch('- [ ]', true)).toBe('literal');
        expect(resolveSavedSearchMatch('下一步', true)).toBe('fuzzy');
    });
});
