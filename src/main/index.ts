import type { WebContents } from "electron";
import { definePlugin } from "@clovernt/sdk";
import { inspect } from "./utils";

export default definePlugin((ctx) => {
    const webContents = ctx.electron.webContents.getAllWebContents();
    const originSendFnMap = new Map<number, WebContents["send"]>();
    for (const one of webContents) {
        originSendFnMap.set(one.id, one.send.bind(one));
        one.send = (channel, ...args) => {
            const { id } = one;
            if (!originSendFnMap.has(id))
                return;
            const send = originSendFnMap.get(id)!;
            try {
                inspect([channel, ...(args as unknown[])]);
            }
            finally {
                send(channel, ...(args as never[]));
            }
        };
    }

    return () => {
        for (const one of webContents) {
            const { id } = one;
            if (!originSendFnMap.has(id))
                continue;
            one.send = originSendFnMap.get(id)!;
        }
    };
});

export * from "./utils";
