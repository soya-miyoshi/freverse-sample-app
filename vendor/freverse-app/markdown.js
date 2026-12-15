// Posts are written by members, so an app shows them as elements built here, never as HTML (docs/space-apps.md,
// "Hostile posts"). This keeps paragraphs, line breaks and links; the rest stays as the text it is.
const LINK = /\bhttps?:\/\/[^\s<>()]+[^\s<>().,!?:;'"]/g;
const MARKED = /\[([^\]\n]{1,300})\]\((https?:\/\/[^\s)]+)\)/g;
/** Text with its links, as nodes. Only `http:` and `https:` become links. */
function inline(text, doc) {
    const nodes = [];
    let rest = text;
    // A link written as [words](url) first, then bare addresses.
    const parts = [];
    let last = 0;
    for (const match of rest.matchAll(MARKED)) {
        parts.push({ text: rest.slice(last, match.index) });
        parts.push({ text: match[1] ?? '', href: match[2] ?? '' });
        last = (match.index ?? 0) + match[0].length;
    }
    parts.push({ text: rest.slice(last) });
    rest = '';
    for (const part of parts) {
        if (part.href !== undefined) {
            nodes.push(anchor(doc, part.href, part.text));
            continue;
        }
        let at = 0;
        for (const match of part.text.matchAll(LINK)) {
            nodes.push(doc.createTextNode(part.text.slice(at, match.index)));
            nodes.push(anchor(doc, match[0], match[0]));
            at = (match.index ?? 0) + match[0].length;
        }
        nodes.push(doc.createTextNode(part.text.slice(at)));
    }
    return nodes;
}
function anchor(doc, href, text) {
    const url = URL.parse(href);
    if (url === null || (url.protocol !== 'https:' && url.protocol !== 'http:'))
        return doc.createTextNode(text);
    const a = doc.createElement('a');
    a.href = url.href;
    a.rel = 'noopener noreferrer';
    a.target = '_blank';
    a.textContent = text;
    return a;
}
/** A post's or comment's body as a fragment to append. Paragraphs are split by blank lines. */
export function renderMarkdown(body, doc = document) {
    const fragment = doc.createDocumentFragment();
    for (const block of body.replaceAll('\r\n', '\n').split(/\n{2,}/)) {
        if (block.trim() === '')
            continue;
        const p = doc.createElement('p');
        block.split('\n').forEach((line, i) => {
            if (i > 0)
                p.append(doc.createElement('br'));
            p.append(...inline(line, doc));
        });
        fragment.append(p);
    }
    return fragment;
}
