// node --test test/
// Exercises the pure group helpers.

import assert from "node:assert";
import { test } from "node:test";
import {
    buildEmptyUnitedConfigData,
    extractPushGroup,
    filterGroupsInPlace,
    isUpdateGroup,
    normalizeGroupId,
} from "../src/main/utils.ts";

test("字符串与数字 group id 归一化", () => {
    assert.equal(normalizeGroupId(" 100244 "), "100244");
    assert.equal(normalizeGroupId(100244), "100244");
    assert.equal(normalizeGroupId(100244.9), "100244");
    assert.equal(normalizeGroupId(Number.NaN), "");
    assert.equal(normalizeGroupId(null), "");
    assert.equal(normalizeGroupId({}), "");
});

test("更新组被识别，非更新组被放过", () => {
    assert.equal(isUpdateGroup("100244"), true);
    assert.equal(isUpdateGroup(100085), true);
    assert.equal(isUpdateGroup("100086"), false);
    assert.equal(isUpdateGroup(""), false);
});

test("从 configData 外层提取 group", () => {
    assert.equal(extractPushGroup({ group: "100244" }), "100244");
    assert.equal(extractPushGroup({
        configData: { group: 100244 },
    }), "100244");
    assert.equal(extractPushGroup({}), "");
    assert.equal(extractPushGroup(null), "");
});

test("从数组载荷中提取第一个 group", () => {
    assert.equal(extractPushGroup([
        { group: "100085" },
        { group: "100244" },
    ]), "100085");
    assert.equal(extractPushGroup([
        { other: 1 },
        {
            configData: { group: "100272" },
        },
    ]), "100272");
    assert.equal(extractPushGroup([
        { other: 1 },
    ]), "");
});

test("空配置保持原 group 且关闭开关", () => {
    const empty = buildEmptyUnitedConfigData("100244");
    assert.deepEqual(empty, {
        group: "100244",
        content: "",
        isSwitchOn: false,
        code: 1,
        isCdn: false,
        resourcePath: "",
    });
});

test("就地剔除更新组，保留其他组", () => {
    const groups: unknown[] = ["100244", "42", 100085, "100086"];
    const res = filterGroupsInPlace(groups);

    assert.equal(res.hadGroups, true);
    assert.deepEqual(res.removedGroups, ["100244", "100085"]);
    assert.equal(res.remainingCount, 2);
    // The same array instance is what QQ keeps holding.
    assert.deepEqual(groups, ["42", "100086"]);
});

test("全部组被剔除时剩余数为零", () => {
    const groups: unknown[] = ["100244", "100085"];
    const res = filterGroupsInPlace(groups);

    assert.equal(res.remainingCount, 0);
    assert.deepEqual(groups, []);
});

test("非数组参数不改动也不报错", () => {
    assert.deepEqual(filterGroupsInPlace("100244"), {
        hadGroups: false,
        remainingCount: 0,
        removedGroups: [],
    });
    assert.deepEqual(filterGroupsInPlace(undefined).hadGroups, false);
});
