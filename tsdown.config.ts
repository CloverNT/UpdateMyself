import { defineConfig } from "@clovernt/tsdown";
import packageJson from "./package.json" with { type: "json" };

const { version } = packageJson;

export default defineConfig({
    name: "UpdateMyself",
    version,
    author: "Nix24",
    description: "拦截 QQ 更新",
});
