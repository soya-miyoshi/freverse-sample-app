// The SDK for galaxy apps: `const app = await connect()`, then `app.call('posts', { planet: 'general' })`.
// docs/space-apps.md has what the page around the app promises.
import { AppError, makeApp, portSender } from "./client.js";
import { PROTOCOL, SITE_ORIGINS, isPath } from "./protocol.js";
import { sampleHello, sampleSender } from "./sample.js";
export { AppError } from "./client.js";
export { renderMarkdown } from "./markdown.js";
export const VERSION = '0.1.0';
const WAIT = 10_000;
/**
 * Connects to the page around the app. Opened on its own, as with `vite dev`, it answers from sample data and shows a
 * banner; inside a frame it never does.
 */
export async function connect(options = {}) {
    const listeners = new Map();
    const emit = (event) => {
        for (const listener of listeners.get(event.event) ?? [])
            listener(event.data);
    };
    if (window.parent === window) {
        showSampleBanner();
        const app = makeApp(sampleHello(), sampleSender(), true, listeners);
        if (options.bare !== true)
            cover(app);
        return app;
    }
    const hello = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new AppError('failed', 'The page around the app did not answer. Is it a galaxy of the site?')), WAIT);
        const listen = (message) => {
            const data = message.data;
            if (message.source !== window.parent || !SITE_ORIGINS.includes(message.origin) || data?.type !== 'freverse:hello')
                return;
            const port = message.ports[0];
            if (!port)
                return;
            window.removeEventListener('message', listen);
            clearTimeout(timer);
            resolve({ hello: data, port });
        };
        window.addEventListener('message', listen);
        // Only the origin the app is really in receives it. The browser names it, where it can, so no other is tried.
        for (const origin of parentOrigins())
            window.parent.postMessage({ type: 'freverse:ready', v: PROTOCOL, sdk: VERSION, needs: options.needs ?? [] }, origin);
    });
    applyTheme(hello.hello.mode, hello.hello.theme);
    const app = makeApp(hello.hello, portSender(hello.port, (event) => {
        if (event.event === 'theme')
            applyTheme(event.data.mode, event.data.theme);
        emit(event);
    }), false, listeners);
    if (options.bare !== true)
        cover(app);
    return app;
}
/** The site's origins that the page around the app may be: the one the browser reports, or all of them. */
function parentOrigins() {
    const known = (origin) => origin !== undefined && SITE_ORIGINS.includes(origin);
    const ancestor = location.ancestorOrigins?.[0];
    if (known(ancestor))
        return [ancestor];
    const referrer = URL.parse(document.referrer)?.origin;
    return known(referrer) ? [referrer] : SITE_ORIGINS;
}
/** The site's colours, as `--fv-*` on the root, and its light or dark. */
function applyTheme(mode, theme) {
    const root = document.documentElement;
    root.style.colorScheme = mode;
    for (const [name, value] of Object.entries(theme))
        if (/^[a-z-]+$/.test(name))
            root.style.setProperty(`--fv-${name}`, value);
}
/**
 * Makes ordinary code work in the frame, or say why it does not: dialogs go to the page, links leave through it, and
 * what cannot work says so in the console instead of doing nothing.
 */
function cover(app) {
    const warn = (what, instead) => {
        // eslint-disable-next-line no-console -- a developer's only way to learn why the browser ignored a call
        console.warn(`${what} does not work inside an app. Use ${instead} instead.`);
    };
    window.alert = () => warn('window.alert', 'app.call("alert", { text })');
    window.confirm = () => {
        warn('window.confirm', 'app.call("confirm", { text })');
        return false;
    };
    window.prompt = () => {
        warn('window.prompt', 'an input in the page');
        return null;
    };
    window.open = (url) => {
        if (url !== undefined)
            void app.call('openLink', { url: String(url) }).catch(() => undefined);
        return null;
    };
    document.addEventListener('click', (event) => {
        const link = event.target?.closest?.('a[href]');
        if (!(link instanceof HTMLAnchorElement))
            return;
        if (link.hasAttribute('download')) {
            event.preventDefault();
            warn('A download link', 'a link the member opens outside the app');
            return;
        }
        const url = new URL(link.href, location.href);
        if (url.origin === location.origin && link.target !== '_blank')
            return;
        event.preventDefault();
        void app.call('openLink', { url: url.href }).catch(() => undefined);
    });
}
/** Says plainly that nothing here is real, so nobody mistakes it for the galaxy. */
function showSampleBanner() {
    const banner = document.createElement('div');
    banner.textContent = 'Sample data. Open this app from a galaxy to see real posts.';
    banner.setAttribute('role', 'status');
    Object.assign(banner.style, { position: 'fixed', insetInline: '0', bottom: '0', padding: '6px 12px', font: '13px system-ui', background: '#fff3c4', color: '#3d3000', zIndex: '2147483647' });
    const add = () => document.body.append(banner);
    if (document.body)
        add();
    else
        window.addEventListener('DOMContentLoaded', add, { once: true });
}
/** Keeps the app's place in the page's address. Call it from the router on each change. */
export const placeOf = (path) => (isPath(path) ? path : '/');
