import { definePreload } from "@clovernt/sdk";
import { PLUGIN_NAME } from "../shared";

/**
 * Runs in the isolated preload world of every trusted QQ page, before the page's own scripts.
 * `window.clovernt` belongs to the top frame's main world and is not available here.
 */
export default definePreload((ctx) => {
    const logger = ctx.log(PLUGIN_NAME);

    logger.info(`preload ready: ${location.href}`);

    // Only `electron`, `events`, `timers`, `url` and `util` can be required here; reach
    // anything else through `ctx.invoke`, which routes to a main-entry handler.
    // ctx.invoke("getStatus").then((status) => ...);

    // Returned cleanup runs when the plugin unloads (reload, disable, uninstall).
    return () => logger.info("preload unloaded");
});
