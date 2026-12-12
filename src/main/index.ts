import type { PluginStatus } from "../shared";
import { definePlugin } from "@clovernt/sdk";

export default definePlugin((ctx) => {
    const log = ctx.logger;
    const cfg = ctx.config({ greeting: "Hello from CloverNT!" });

    log.info(`${ctx.name} loaded (CloverCore ${ctx.version}, mode=${ctx.env.mode})`);

    // Callable from the renderer settings page. Handlers registered on `ctx` are
    // released automatically when the plugin unloads or reloads.
    ctx.bridge.handle(
        "getStatus",
        (): PluginStatus => ({
            name: ctx.name,
            version: ctx.version,
            mode: ctx.env.mode,
            greeting: cfg.get("greeting"),
        }),
        { exposure: "renderer" },
    );

    ctx.onReady((ev) => {
        if (ev) {
            log.info(`NT session ready: ${ev.nickname} (${ev.uin})`);
        }
    });

    ctx.events.on("clovernt:dll-load", (dll) => {
        if (dll.baseName.endsWith(".node")) {
            log.info(`node addon loaded: ${dll.baseName}`);
        }
    });

    return () => { // Cleanup Function
        // foo
    };
});
