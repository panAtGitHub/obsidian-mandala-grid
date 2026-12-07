import { parseSectionMarker } from 'src/mandala-document/engine/parse-section-marker';

export const applyDayPlanTextEdits = (
    body: string,
    edits: Array<{ start: number; end: number; text: string }>,
) => {
    if (edits.length === 0) return body;
    const parts: string[] = [];
    let cursor = 0;
    for (const { start, end, text } of edits.sort(
        (a, b) => a.start - b.start,
    )) {
        parts.push(body.slice(cursor, start), text);
        cursor = end;
    }
    parts.push(body.slice(cursor));
    return parts.join('');
};

const findSectionIndex = (lines: string[], section: string) => {
    for (let i = 0; i < lines.length; i += 1) {
        const parsed = parseSectionMarker(lines[i]);
        if (parsed?.[2] === section) return i;
    }
    return -1;
};

const findNextSectionIndex = (lines: string[], start: number) => {
    for (let i = start; i < lines.length; i += 1) {
        if (parseSectionMarker(lines[i])) return i;
    }
    return -1;
};

export const getSectionContent = (body: string, section: string) => {
    const lines = body.split('\n');
    const startIndex = findSectionIndex(lines, section);
    if (startIndex === -1) return null;
    const endIndex = findNextSectionIndex(lines, startIndex + 1);
    const contentLines =
        endIndex === -1
            ? lines.slice(startIndex + 1)
            : lines.slice(startIndex + 1, endIndex);
    return contentLines.join('\n');
};
