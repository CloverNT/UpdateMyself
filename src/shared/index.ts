/** Must match `name` in `tsdown.config.ts` and the plugin directory name. */
export const PLUGIN_NAME = "MyPlugin";

/** Payload of the Bridge RPC exposed to the renderer settings page. */
export interface PluginStatus {
    name: string;
    version: string;
    mode: string;
    greeting: string;
}
