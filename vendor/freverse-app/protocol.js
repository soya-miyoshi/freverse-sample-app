// What an app and the page around it say to each other (docs/space-apps.md, "Talking to the galaxy"). The page and
// the SDK both import this, so they cannot drift apart.
/** Raised only for changes an old app could not follow. The page keeps answering every version it ever spoke. */
export const PROTOCOL = 1;
/** The origins of the site, which the SDK sends `ready` to. Only the one the app is really in receives it. */
export const SITE_ORIGINS = ['https://banapeach.com', 'https://freverse.com', 'http://localhost:5173', 'http://localhost:8787'];
/** The calls that the page answers by calling the API, and the API's name for each. */
export const API_CALLS = {
    posts: 'posts', post: 'post', comments: 'comments', members: 'members', mine: 'mine', everyone: 'everyone', shared: 'shared',
    keep: 'keep', share: 'share', createPost: 'create-post', comment: 'comment',
};
/** The calls that act in the member's name, which need a tap in the app shortly before. */
export const WRITES = ['keep', 'share', 'createPost', 'comment', 'openLink', 'go'];
/** At most this much in one message, so that one call cannot freeze the page. */
export const MAX_MESSAGE = 256 * 1024;
/** Where an app's path may go: letters, numbers and a few signs, no `..` or `//`. */
export const isPath = (path) => path.length <= 300 && /^\/[\w\-./~%]*$/.test(path) && !path.includes('..') && !path.includes('//');
