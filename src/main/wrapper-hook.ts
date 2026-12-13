/** Hooks for QQ's native `wrapper.node` exports. */
import type { Cleanup } from "@clovernt/sdk";
import { createRequire } from "node:module";

export type WrapperExports = Record<string, unknown>;
type WrapperExportListener = (exportsObj: WrapperExports) => void;

interface NodeModuleStatic {
    _load?: (request: string, parent: unknown, isMain: boolean) => unknown;
    _cache?: Record<string, { filename?: string; exports?: unknown } | undefined>;
}

const listeners = new Set<WrapperExportListener>();
const observedExports = new Set<WrapperExports>();
let restoreModuleLoad: (() => void) | null = null;

function isWrapperModuleId(id: string): boolean {
    const lower = id.replaceAll("\\", "/").toLowerCase();
    return lower.endsWith("/wrapper.node") || lower === "wrapper.node";
}

function notifyWrapperExports(candidate: unknown): void {
    if (candidate === null || candidate === undefined || typeof candidate !== "object")
        return;
    const exportsObj = candidate as WrapperExports;
    if (!("NodeIQQNTWrapperEngine" in exportsObj) && !("NodeIQQNTWrapperSession" in exportsObj))
        return;
    observedExports.add(exportsObj);
    for (const listener of [...listeners]) {
        try {
            listener(exportsObj);
        }
        catch {}
    }
}

function ensureModuleHookInstalled(): void {
    if (restoreModuleLoad)
        return;

    let modStatic: NodeModuleStatic | null = null;
    try {
        modStatic = createRequire(import.meta.url)("node:module") as NodeModuleStatic;
    }
    catch {
        return;
    }
    // `wrapper.node` may already be loaded, so replay the cache first.
    if (modStatic._cache && typeof modStatic._cache === "object") {
        for (const [key, entry] of Object.entries(modStatic._cache)) {
            const filename = typeof entry?.filename === "string"
                ? entry.filename
                : key;
            if (isWrapperModuleId(filename) && entry?.exports !== null && entry?.exports !== undefined)
                notifyWrapperExports(entry.exports);
        }
    }

    const origLoad = modStatic._load;
    if (typeof origLoad !== "function")
        return;

    const hookedLoad = function (
        this: unknown,
        request: string,
        parent: unknown,
        isMain: boolean,
    ): unknown {
        const loaded = origLoad.call(this, request, parent, isMain);
        if (typeof request === "string" && isWrapperModuleId(request))
            notifyWrapperExports(loaded);
        return loaded;
    };

    modStatic._load = hookedLoad;
    restoreModuleLoad = () => {
        if (modStatic._load === hookedLoad)
            modStatic._load = origLoad;
        restoreModuleLoad = null;
    };
}

/**
 * Runs `listener` for the `wrapper.node` exports, both for an already-loaded module and
 * for one loaded later.
 */
export function onWrapperExports(listener: WrapperExportListener): Cleanup {
    listeners.add(listener);
    ensureModuleHookInstalled();
    for (const existing of observedExports) {
        try {
            listener(existing);
        }
        catch {}
    }
    return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && restoreModuleLoad)
            restoreModuleLoad();
    };
}

/**
 * Replaces `target[methodName]` with `createWrapper(original)`.
 *
 * Returns a cleanup that restores the original descriptor only when the patched
 * function is still in place, so stacked patches unwind in reverse order.
 */
export function patchMethod<T extends object>(
    target: T | null | undefined,
    methodName: string,
    createWrapper: (orig: (...args: unknown[]) => unknown) => (...args: unknown[]) => unknown,
): Cleanup {
    if (!target || (typeof target !== "object" && typeof target !== "function"))
        return () => {};

    const rec = target as Record<string, unknown>;
    const current = rec[methodName];
    if (typeof current !== "function")
        return () => {};

    const ownDesc = Object.getOwnPropertyDescriptor(target, methodName);
    if (ownDesc && !ownDesc.configurable && !ownDesc.writable)
        return () => {};

    const origFn = current as (...args: unknown[]) => unknown;
    const wrapped = createWrapper(origFn);

    try {
        Object.defineProperty(target, methodName, {
            value: wrapped,
            configurable: true,
            writable: true,
            enumerable: ownDesc?.enumerable ?? false,
        });
    }
    catch {
        return () => {};
    }

    return () => {
        try {
            const nowDesc = Object.getOwnPropertyDescriptor(target, methodName);
            if (!nowDesc || nowDesc.value !== wrapped)
                return;
            if (ownDesc)
                Object.defineProperty(target, methodName, ownDesc);
            else
                delete rec[methodName];
        }
        catch {}
    };
}
