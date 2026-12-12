/**
 * Pure helpers for spotting and emptying QQ's united config update pushes.
 *
 * Nothing here touches Electron or the host: the entry passes the arguments of a
 * `webContents.send` call in, and these helpers mutate registered match payloads in place.
 */

export const UPDATE_CMD = "onUnitedConfigUpdate";
const TRIGGER_FIELD = "releaseVersion";
/** Any of these fields next to `releaseVersion` marks the payload as update config. */
const SUPPORT_FIELDS = [
    "lowestVersion",
    "forceUpdateVersion",
    "jumpUrl",
    "updateMode",
    "downloadUrls",
];

type PlainObject = Record<string, unknown>;

function isPlainObject(value: unknown): value is PlainObject {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isUpdateItem(item: unknown): boolean {
    if (!isPlainObject(item))
        return false;
    if (typeof item[TRIGGER_FIELD] !== "string" || item[TRIGGER_FIELD].length === 0)
        return false;
    for (const field of SUPPORT_FIELDS) {
        if (field in item)
            return true;
    }
    return false;
}

/**
 * Returns whether a parsed `content` value describes an update entry.
 *
 * `content` may be a single object or an array of them.
 */
export function looksLikeUpdateConfig(value: unknown): boolean {
    if (Array.isArray(value)) {
        for (const item of value) {
            if (isUpdateItem(item))
                return true;
        }
        return false;
    }
    return isUpdateItem(value);
}

type ReadResult = { ok: true; value: unknown } | { ok: false; error: unknown };

function readContent(content: unknown): ReadResult {
    if (typeof content !== "string")
        return { ok: true, value: content };
    if (content.trim().length === 0)
        return { ok: true, value: undefined };
    try {
        return {
            ok: true,
            value: JSON.parse(content),
        };
    }
    catch (error) {
        return { ok: false, error };
    }
}

/**
 * Empties an update payload in place and returns whether it was changed.
 *
 * The carrier type is preserved: a string becomes `"[]"`, an array `[]`, an object `{}`.
 */
export function neutralize(configData: unknown): boolean {
    if (!isPlainObject(configData))
        return false;
    const content = configData.content;
    const parsed = readContent(content);
    if (!parsed.ok)
        return false;
    if (!looksLikeUpdateConfig(parsed.value))
        return false;
    if (typeof content === "string")
        configData.content = "[]";
    else if (Array.isArray(content))
        configData.content = [];
    else
        configData.content = {};
    return true;
}

function configDataIn(arg: PlainObject): unknown {
    const payload = arg.payload;
    if (isPlainObject(payload) && payload.configData !== undefined && payload.configData !== null)
        return payload.configData;
    if (arg.configData !== undefined && arg.configData !== null)
        return arg.configData;
    return null;
}

/**
 * Scans the arguments of one `webContents.send` / `sendToFrame` call and empties the
 * update payload when one is found.
 *
 * The channel name is a string, so it is skipped without special handling.
 * @returns Whether an update payload was found and emptied.
 */
export function inspect(args: unknown[]): boolean {
    for (const arg of args) {
        if (!isPlainObject(arg) || typeof arg.cmdName !== "string")
            continue;
        if (!arg.cmdName.includes(UPDATE_CMD))
            continue;

        const configData = configDataIn(arg);
        if (!isPlainObject(configData))
            continue;

        if (neutralize(configData))
            return true;
    }
    return false;
}
