/** United config groups whose payload carries a QQ update. */
export const HOTUPDATE_UNITED_GROUPS: ReadonlySet<string> = new Set([
    "100083",
    "100084",
    "100085",
    "100242",
    "100243",
    "100244",
    "100272",
    "101200",
    "101201",
    "101202",
    "101203",
    "101204",
    "101205",
    "101206",
    "107791",
]);

/** Normalizes a group id that may arrive as a string or a number. */
export function normalizeGroupId(group: unknown): string {
    if (typeof group === "string")
        return group.trim();
    if (typeof group === "number" && Number.isFinite(group))
        return String(Math.trunc(group));
    return "";
}

export function isUpdateGroup(group: unknown): boolean {
    const id = normalizeGroupId(group);
    return Boolean(id) && HOTUPDATE_UNITED_GROUPS.has(id);
}

/**
 * Finds the group id carried by a united config push payload.
 *
 * The payload may be the config data itself or an array wrapping it.
 */
export function extractPushGroup(payload: unknown): string {
    if (payload === null || payload === undefined || payload === "")
        return "";
    if (Array.isArray(payload)) {
        for (const item of payload) {
            const group = extractPushGroup(item);
            if (group)
                return group;
        }
        return "";
    }
    if (typeof payload === "object") {
        const obj = payload as Record<string, unknown>;
        const direct = normalizeGroupId(obj.group);
        if (direct)
            return direct;
        if (obj.configData !== null && obj.configData !== undefined && typeof obj.configData === "object")
            return normalizeGroupId((obj.configData as Record<string, unknown>).group);
    }
    return "";
}

/** Builds the inert config returned in place of an update group's real one. */
export function buildEmptyUnitedConfigData(group: string): Record<string, unknown> {
    return {
        group,
        content: "",
        isSwitchOn: false,
        code: 1,
        isCdn: false,
        resourcePath: "",
    };
}

export interface FilterGroupsResult {
    hadGroups: boolean;
    remainingCount: number;
    removedGroups: string[];
}

/**
 * Removes update groups from a group-id array in place.
 *
 * The caller keeps the original array reference, so splicing is what makes the
 * removal visible to QQ.
 */
export function filterGroupsInPlace(rawArg: unknown): FilterGroupsResult {
    if (!Array.isArray(rawArg))
        return { hadGroups: false, remainingCount: 0, removedGroups: [] };

    const removed: string[] = [];
    const filtered = (rawArg as unknown[]).filter((item) => {
        const id = normalizeGroupId(item);
        if (id && HOTUPDATE_UNITED_GROUPS.has(id)) {
            removed.push(id);
            return false;
        }
        return true;
    });
    (rawArg as unknown[]).splice(0, rawArg.length, ...filtered);

    return {
        hadGroups: true,
        remainingCount: filtered.length,
        removedGroups: removed,
    };
}
