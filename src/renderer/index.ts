import type { PluginStatus } from "../shared";
import { bridge, log, ui } from "clover:renderer";
import { PLUGIN_NAME } from "../shared";

const logger = log(PLUGIN_NAME);

// Settings pages registered from an ESM renderer entry are unregistered automatically
// on hot reload and unload, so no cleanup is needed here.
ui.registerSettingsPage({
    id: `${PLUGIN_NAME}:home`,
    plugin: PLUGIN_NAME,
    title: PLUGIN_NAME,
    description: "Sample page from the CloverNT JavaScript plugin template",
    async render(container) {
        const status = await bridge.plugin(PLUGIN_NAME).call<PluginStatus>("getStatus");
        logger.info(`status loaded: ${status.greeting} (mode=${status.mode})`);

        const card = document.createElement("div");
        card.style.display = "flex";
        card.style.flexDirection = "column";
        card.style.gap = "8px";

        const title = document.createElement("strong");
        title.textContent = status.greeting;

        const meta = document.createElement("span");
        meta.textContent = `${status.name} · CloverCore ${status.version} (${status.mode})`;

        card.append(title, meta);
        container.replaceChildren(card);
    },
});
