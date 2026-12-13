import type { Cleanup } from "@clovernt/sdk";
import { definePlugin } from "@clovernt/sdk";
import {
    buildEmptyUnitedConfigData,
    extractPushGroup,
    filterGroupsInPlace,
    HOTUPDATE_UNITED_GROUPS,
    isUpdateGroup,
    normalizeGroupId,
} from "./utils";
import { onWrapperExports, patchMethod } from "./wrapper-hook";

/** Kernel commands that drive QQ's incremental hot update. */
const HOTUPDATE_API_PATTERN
    = /(?:^|\/)HotUpdateApi\/(?:start|appRelaunch|appInstallNextTime|getReadyVersionConfig|checkIsReadyVersion|getUpdateStatus)$/;

/** Kernel commands that read or write the persisted update result. */
const UPDATE_RESULT_PATTERN
    = /(?:^|\/)UpdateResultStoreApi\/(?:getUpdateInfo|setUpdateInfo|updateUpdateInfo)$/;

export default definePlugin((ctx) => {
    const cleanups: Cleanup[] = [];
    const patchedServices = new WeakSet<object>();

    /** Listeners registered through `addKernelUnitedConfigListener`, kept to replay an empty config. */
    const registeredListeners = new Set<{
        onUnitedConfigUpdate?: (data: unknown) => void;
    }>();

    const notifyEmptyConfigNextTick = (groups: string[]): void => {
        if (groups.length === 0 || registeredListeners.size === 0)
            return;
        // Deferred so the caller's own return value lands first.
        queueMicrotask(() => {
            for (const group of groups) {
                const emptyData = buildEmptyUnitedConfigData(group);
                for (const listener of registeredListeners) {
                    try {
                        listener.onUnitedConfigUpdate?.(emptyData);
                    }
                    catch {}
                }
            }
        });
    };

    const patchUnitedConfigService = (svc: unknown): void => {
        if (svc === null || svc === undefined || typeof svc !== "object" || patchedServices.has(svc))
            return;
        patchedServices.add(svc);

        cleanups.push(
            // Drops update pushes before they reach the renderer's listener.
            patchMethod(svc, "addKernelUnitedConfigListener", (orig) => {
                return function (this: unknown, ...args: unknown[]): unknown {
                    const rawListener = args[0];
                    if (rawListener === null || rawListener === undefined || typeof rawListener !== "object")
                        return orig.apply(this, args);

                    const listenerObj = rawListener as Record<string, unknown>;
                    const origOnUpdate = listenerObj.onUnitedConfigUpdate;
                    if (typeof origOnUpdate !== "function")
                        return orig.apply(this, args);

                    const wrappedListener = new Proxy(listenerObj, {
                        get(target, prop, receiver) {
                            if (prop === "onUnitedConfigUpdate") {
                                return (...cbArgs: unknown[]): unknown => {
                                    if (isUpdateGroup(extractPushGroup(cbArgs[0])))
                                        return undefined;
                                    return (origOnUpdate as (...a: unknown[]) => unknown).apply(target, cbArgs);
                                };
                            }
                            return Reflect.get(target, prop, receiver) as unknown;
                        },
                    });
                    registeredListeners.add(listenerObj);
                    return orig.call(this, wrappedListener, ...args.slice(1));
                };
            }),
            // Returns an inert config so the update check never sees a release version.
            patchMethod(svc, "loadUnitedConfig", (orig) => {
                return function (this: unknown, ...args: unknown[]): unknown {
                    const group = normalizeGroupId(args[0]);
                    if (group && HOTUPDATE_UNITED_GROUPS.has(group)) {
                        notifyEmptyConfigNextTick([group]);
                        return Promise.resolve({
                            result: 0,
                            errMsg: "",
                            configData: buildEmptyUnitedConfigData(group),
                        });
                    }
                    return orig.apply(this, args);
                };
            }),
            patchMethod(svc, "isUnitedConfigSwitchOn", (orig) => {
                return function (this: unknown, ...args: unknown[]): unknown {
                    const group = normalizeGroupId(args[0]);
                    if (group && HOTUPDATE_UNITED_GROUPS.has(group))
                        return Promise.resolve({ result: 0, errMsg: "", isSwitchOn: false });
                    return orig.apply(this, args);
                };
            }),
        );

        // These take a group-id array; strip the update groups and keep the rest.
        for (const method of [
            "registerUnitedConfigPushGroupList",
            "fetchUnitedCommendConfig",
            "fetchUnitedSwitchConfig",
        ] as const) {
            cleanups.push(
                patchMethod(svc, method, (orig) => {
                    return function (this: unknown, ...args: unknown[]): unknown {
                        const res = filterGroupsInPlace(args[0]);
                        if (method !== "registerUnitedConfigPushGroupList" && res.removedGroups.length > 0)
                            notifyEmptyConfigNextTick(res.removedGroups);
                        if (res.hadGroups && res.remainingCount === 0)
                            return Promise.resolve({ result: 0, errMsg: "" });
                        return orig.apply(this, args);
                    };
                }),
            );
        }
    };

    cleanups.push(
        onWrapperExports((exportsObj) => {
            const unitedCtor = exportsObj.NodeIKernelUnitedConfigService as { prototype?: object } | undefined;
            if (unitedCtor?.prototype)
                patchUnitedConfigService(unitedCtor.prototype);

            // The service instance is fetched later, so patch whatever it returns.
            const sessionCtor = exportsObj.NodeIQQNTWrapperSession as { prototype?: object } | undefined;
            if (sessionCtor?.prototype) {
                cleanups.push(
                    patchMethod(sessionCtor.prototype, "getUnitedConfigService", (orig) => {
                        return function (this: unknown, ...args: unknown[]): unknown {
                            const svc = orig.apply(this, args);
                            patchUnitedConfigService(svc);
                            return svc;
                        };
                    }),
                );
            }
        }),
        ctx.ipc.intercept(HOTUPDATE_API_PATTERN, {
            onRequest: (_args, callCtx) => {
                if (callCtx.command.endsWith("getReadyVersionConfig")) {
                    callCtx.respond("");
                    return;
                }
                if (
                    callCtx.command.endsWith("checkIsReadyVersion")
                    || callCtx.command.endsWith("getUpdateStatus")
                ) {
                    callCtx.respond(false);
                    return;
                }
                callCtx.respond(undefined);
            },
        }),
        ctx.ipc.intercept(UPDATE_RESULT_PATTERN, {
            onRequest: (_args, callCtx) => {
                callCtx.respond(null);
            },
        }),
    );

    return () => {
        for (const dispose of cleanups.splice(0).toReversed())
            dispose();
    };
});
