import { describe, expect, it } from 'vitest';
import { parsePlainHeading } from 'src/view/actions/markdown-preview/helpers/render-markdown-content';

describe('parsePlainHeading', () => {
    it('accepts annual day-plan headings', () => {
        expect(parsePlainHeading('## 2026-12-07 周一\n')).toEqual({
            level: 2,
            text: '2026-12-07 周一',
        });
        expect(parsePlainHeading('### 9-12 深度工作\r\n')).toEqual({
            level: 3,
            text: '9-12 深度工作',
        });
    });

    it('rejects markdown that needs the full renderer', () => {
        expect(parsePlainHeading('### [深度工作](https://example.com)')).toBe(
            null,
        );
        expect(parsePlainHeading('### 深度工作\n正文')).toBe(null);
        expect(parsePlainHeading('## 深度工作 ^block')).toBe(null);
    });
});
