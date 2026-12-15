// The app's side of the conversation: calls over the port the page handed over, a few at a time.
import { MAX_MESSAGE } from "./protocol.js";
/** A refused call. `code` says what to do; `message` is for the developer, in English. */
export class AppError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
    }
}
const AT_ONCE = 10;
/** Calls over a `MessagePort`, ten at a time, so that an app that asks for a hundred things does not flood the page. */
export function portSender(port, onEvent) {
    let next = 1;
    let running = 0;
    const waiting = [];
    const pending = new Map();
    port.onmessage = (message) => {
        const data = message.data;
        if ('event' in data)
            return onEvent(data);
        const call = pending.get(data.id);
        if (!call)
            return;
        pending.delete(data.id);
        if ('error' in data)
            call.reject(new AppError(data.error.code, data.error.message));
        else
            call.resolve(data.result);
    };
    port.start();
    const done = () => {
        running--;
        waiting.shift()?.();
    };
    return async (method, params) => {
        if (running >= AT_ONCE)
            await new Promise((resolve) => waiting.push(resolve));
        running++;
        const id = next++;
        const request = { id, method, params };
        if (JSON.stringify(request).length > MAX_MESSAGE) {
            done();
            throw new AppError('invalid', `That ${method} call is too large to send.`);
        }
        try {
            return await new Promise((resolve, reject) => {
                pending.set(id, { resolve: resolve, reject });
                port.postMessage(request);
            });
        }
        finally {
            done();
        }
    };
}
export function makeApp(hello, send, sample, listeners) {
    const parse = (text) => (text === null ? null : JSON.parse(text));
    return {
        hello,
        sample,
        call: send,
        on(event, listener) {
            const set = listeners.get(event) ?? new Set();
            listeners.set(event, set);
            set.add(listener);
            return () => set.delete(listener);
        },
        can: (permission) => hello.permissions[permission],
        async navigate(path) {
            await send('navigate', { path });
        },
        async keep(value) {
            await send('keep', { value: value === null ? null : JSON.stringify(value) });
        },
        async mine() {
            return parse((await send('mine', {})).value);
        },
        async everyone(cursor) {
            const page = await send('everyone', cursor === undefined ? {} : { cursor });
            return { values: page.values.map((v) => ({ ...v, value: JSON.parse(v.value) })), next: page.next };
        },
        async shared() {
            const found = await send('shared', {});
            return { value: parse(found.value), rev: found.rev };
        },
        async update(change) {
            for (let tries = 0;; tries++) {
                const found = await send('shared', {});
                const value = change(parse(found.value));
                try {
                    await send('share', { value: value === null ? null : JSON.stringify(value), rev: found.rev });
                    return value;
                }
                catch (error) {
                    if (!(error instanceof AppError) || error.code !== 'conflict' || tries >= 4)
                        throw error;
                }
            }
        },
    };
}
