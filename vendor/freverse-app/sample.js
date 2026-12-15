// Answers for an app opened on its own, so `vite dev` works with no galaxy. Never used inside the site's frame.
import { AppError } from "./client.js";
const HOUR = 3_600_000;
export const sampleHello = () => ({
    type: 'freverse:hello', v: 1,
    user: { username: 'you' },
    space: { name: 'sample', title: 'Sample galaxy' },
    app: { id: 'sample', name: 'Sample' },
    planets: [{ name: 'general', title: 'General', posts: true }, { name: 'news', title: 'News', posts: false }],
    permissions: { write: true, keep: true, members: true },
    path: '/', locale: 'en', mode: 'light', theme: {},
});
function samplePosts(now) {
    return ['Who is on call this week?', 'Lunch on Friday', 'The new coffee machine'].map((title, i) => ({
        id: `sample-post-${i + 1}`, planet: 'general', author: ['ann', 'ben', null][i] ?? null, anonymous: i === 2, flair: null, kind: 'text', title,
        body: 'Sample text.', url: null, nsfw: false, spoiler: false, score: 5 - i, commentCount: 1, status: 'visible', locked: false, pinned: false,
        createdAt: now - (i + 1) * HOUR, editedAt: null, app: null, poll: null,
    }));
}
/** Keeps what the app writes in memory, for as long as the page is open. */
export function sampleSender(now = Date.now()) {
    const posts = samplePosts(now);
    const comments = posts.map((p, i) => ({
        id: `sample-comment-${i + 1}`, postId: p.id, parentId: null, depth: 0, author: 'ann', anonymous: false, body: 'Me!', isLong: false,
        score: 1, replyCount: 0, status: 'visible', createdAt: now - HOUR / 2, editedAt: null, app: null,
    }));
    const kept = new Map([['ann', { value: '{"sample":true}', at: now }]]);
    let shared = null;
    let rev = 0;
    const answers = {
        posts: ({ planet }) => ({ posts: posts.filter((p) => p.planet === planet), next: null }),
        post: ({ id }) => {
            const found = posts.find((p) => p.id === id);
            if (!found)
                throw new AppError('not_found', 'Post not found.');
            return found;
        },
        comments: ({ post }) => ({ comments: comments.filter((c) => c.postId === post), next: null }),
        members: () => ({ members: ['ann', 'ben', 'you'].map((username) => ({ username, fruit: null })), next: null }),
        mine: () => ({ value: kept.get('you')?.value ?? null, at: kept.get('you')?.at ?? null }),
        everyone: () => ({ values: [...kept].map(([username, v]) => ({ username, ...v })), next: null }),
        shared: () => ({ value: shared, rev }),
        keep: ({ value }) => {
            if (value === null)
                kept.delete('you');
            else
                kept.set('you', { value, at: Date.now() });
            return { ok: true };
        },
        share: ({ value, rev: read }) => {
            if (read !== rev)
                throw new AppError('conflict', 'Someone saved first. Read it again and try once more.');
            shared = value;
            rev++;
            return { rev };
        },
        createPost: (input) => {
            const id = `sample-post-${posts.length + 1}`;
            posts.unshift({ ...posts[0], id, planet: input.planet, title: input.title, body: 'body' in input ? (input.body ?? '') : '', author: 'you', anonymous: false, createdAt: Date.now(), app: { id: 'sample', name: 'Sample' } });
            return { id, path: `/sample/${input.planet}/comments/${id}` };
        },
        comment: ({ post, parent, body }) => {
            const made = { ...comments[0], id: `sample-comment-${comments.length + 1}`, postId: post, parentId: parent ?? null, author: 'you', body, createdAt: Date.now(), app: { id: 'sample', name: 'Sample' } };
            comments.push(made);
            return made;
        },
        openLink: ({ url }) => ({ opened: globalThis.open?.(url, '_blank', 'noopener,noreferrer') !== null }),
        go: () => ({ ok: true }),
        navigate: () => ({ ok: true }),
        confirm: ({ text }) => ({ ok: globalThis.confirm?.(text) ?? true }),
        alert: ({ text }) => {
            globalThis.alert?.(text);
            return { ok: true };
        },
    };
    return async (method, params) => answers[method](params);
}
