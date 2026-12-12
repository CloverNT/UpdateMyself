// node --test test/
// Exercises the pure detection helpers.

import assert from "node:assert";
import { test } from "node:test";
import { inspect, looksLikeUpdateConfig, neutralize } from "../src/main/utils.ts";

interface UpdateArg {
    cmdName: string;
    payload: {
        configData: {
            content: unknown;
        };
    };
}

function updateArg(content: unknown): UpdateArg {
    return {
        cmdName: "onUnitedConfigUpdate",
        payload: {
            configData: { content },
        },
    };
}

function updateJson(): string {
    return JSON.stringify([
        {
            releaseVersion: "3.2.36",
            lowestVersion: "3.2.0",
            forceUpdateVersion: "3.2.0",
            jumpUrl: "https://im.qq.com/",
            updateMode: 2,
            downloadUrls: ["https://dldir1.qq.com/qqfile/qq.exe"],
        },
    ]);
}

test("合法的更新推送被清空", () => {
    const arg = updateArg(updateJson());
    assert.strictEqual(inspect(["IPC_DOWN_1", arg]), true);
    assert.strictEqual(arg.payload.configData.content, "[]");
});

test("无关配置原样放行", () => {
    const payload = "[{\"key\":\"theme\",\"value\":\"dark\"}]";
    const arg = updateArg(payload);
    assert.strictEqual(inspect(["IPC_DOWN_1", arg]), false);
    assert.strictEqual(arg.payload.configData.content, payload);
});

test("cmdName 不含目标命令时不动 content", () => {
    const arg = updateArg(updateJson());
    arg.cmdName = "onSomethingElse";
    assert.strictEqual(inspect(["IPC_DOWN_1", arg]), false);
    assert.strictEqual(arg.payload.configData.content, updateJson());
});

test("非法 JSON 不动 content", () => {
    const arg = updateArg("{not json");
    assert.strictEqual(inspect(["IPC_DOWN_1", arg]), false);
    assert.strictEqual(arg.payload.configData.content, "{not json");
});

test("缺 releaseVersion 或一个支持字段都不命中时不改", () => {
    const noVersion = JSON.stringify([
        { lowestVersion: "1.0.0", jumpUrl: "https://x" },
    ]);
    const noSupport = JSON.stringify([
        { releaseVersion: "3.3.0" },
    ]);

    const first = updateArg(noVersion);
    const second = updateArg(noSupport);

    assert.strictEqual(inspect(["IPC_DOWN_1", first]), false);
    assert.strictEqual(inspect(["IPC_DOWN_1", second]), false);
    assert.strictEqual(first.payload.configData.content, noVersion);
    assert.strictEqual(second.payload.configData.content, noSupport);
});

test("content 是数组时清空为空数组", () => {
    const arg = updateArg([
        { releaseVersion: "3.3.0", jumpUrl: "https://x" },
    ]);
    assert.strictEqual(inspect(["IPC_DOWN_1", arg]), true);
    const content = arg.payload.configData.content;
    assert.ok(Array.isArray(content));
    assert.strictEqual(content.length, 0);
});

test("content 是对象时清空为空对象", () => {
    const arg = updateArg({ releaseVersion: "3.3.0", updateMode: 1 });
    assert.strictEqual(inspect(["IPC_DOWN_1", arg]), true);
    assert.deepStrictEqual(arg.payload.configData.content, {});
});

test("顶层的 configData 也能识别", () => {
    const arg = {
        cmdName: "onUnitedConfigUpdate",
        configData: {
            content: updateJson(),
        },
    };
    assert.strictEqual(inspect(["IPC_DOWN_1", arg]), true);
    assert.strictEqual(arg.configData.content, "[]");
});

test("遍历全部参数，不只处理第一个对象", () => {
    const arg = updateArg(updateJson());
    assert.strictEqual(inspect(["IPC_DOWN_1", "extra", arg]), true);
    assert.strictEqual(arg.payload.configData.content, "[]");
});

test("非对象参数与缺失 configData 都跳过", () => {
    assert.strictEqual(inspect([]), false);
    assert.strictEqual(inspect([
        null,
        "IPC_DOWN_1",
        42,
        ["x"],
    ]), false);
    assert.strictEqual(inspect([
        { cmdName: "onUnitedConfigUpdate", payload: {} },
    ]), false);
});

test("looksLikeUpdateConfig / neutralize 直调", () => {
    assert.strictEqual(looksLikeUpdateConfig(JSON.parse(updateJson())), true);
    assert.strictEqual(looksLikeUpdateConfig([
        { releaseVersion: "3.3.0" },
    ]), false);
    assert.strictEqual(looksLikeUpdateConfig(null), false);

    const configData = {
        content: updateJson(),
    };
    assert.strictEqual(neutralize(configData), true);
    assert.strictEqual(configData.content, "[]");
    assert.strictEqual(neutralize(configData), false, "已清空的载荷不再重复命中");
});
