/** Hides every update entry point in QQ's UI. */
import type { Cleanup, CloverStyleHandle } from "clover:renderer";
import { defineRendererPlugin, dom, vue } from "clover:renderer";

const STYLE_ID = "updatemyself-update-ui-blocker-styles";

const HIDE_UPDATE_MENU_CSS = `
.q-context-menu-item:has(.setting-item-update),
.more-menu .q-context-menu-item:has(.setting-item-update) {
    display: none !important;
}
`;

interface FuncMenuItemLike {
    label?: string;
    type?: number;
}

interface MenuPopupRefLike {
    open?: (pos: { x: number; y: number }) => unknown;
}

interface FuncMenuVmLike {
    isInMacAudit?: boolean;
    isAppStore?: boolean;
    MenuType?: {
        Update?: number;
    };
    unreadCntStore?: {
        updateUnreadCnt?: number;
        setUpdateBadge?: (val: number) => void;
    };
    $refs?: {
        menu?: MenuPopupRefLike;
    };
    $forceUpdate?: () => void;
}

export default defineRendererPlugin(() => {
    const cleanups: Cleanup[] = [];
    const trackedMenus = new Set<FuncMenuVmLike>();
    const patchedMethodBags = new WeakSet<object>();
    let disposed = false;
    let styleHandle: CloverStyleHandle | null = null;

    const isActive = (): boolean => !disposed;

    const clearUpdateBadge = (vm: FuncMenuVmLike): void => {
        try {
            if ((vm.unreadCntStore?.updateUnreadCnt ?? 0) > 0)
                vm.unreadCntStore?.setUpdateBadge?.(0);
        }
        catch {}
    };

    /**
     * Rewrites the functional menu component's option bag.
     *
     * QQ builds the menu items in `conditional` and opens the popup in
     * `updatePosition`, so both are patched on the component definition, which is
     * shared by every instance.
     */
    const patchMethodsBag = (methods: Record<string, unknown>): Cleanup | null => {
        if (patchedMethodBags.has(methods))
            return null;

        const origCond = methods.conditional;
        const origPos = methods.updatePosition;
        if (typeof origCond !== "function" || typeof origPos !== "function")
            return null;
        patchedMethodBags.add(methods);

        const wrappedCond = function (this: FuncMenuVmLike, ...args: unknown[]): unknown {
            const res = (origCond as (...a: unknown[]) => unknown).apply(this, args);
            if (!isActive() || !Array.isArray(res))
                return res;
            const updateType = Number(this.MenuType?.Update ?? 3);
            return (res as FuncMenuItemLike[]).filter(
                item => item?.label !== "检查更新" && item?.type !== updateType,
            );
        };

        const wrappedPos = function (this: FuncMenuVmLike, ...args: unknown[]): unknown {
            if (!isActive() || this.isInMacAudit || this.isAppStore)
                return (origPos as (...a: unknown[]) => unknown).apply(this, args);

            const menuRef = this.$refs?.menu;
            const origOpen = menuRef?.open;
            if (!menuRef || typeof origOpen !== "function")
                return (origPos as (...a: unknown[]) => unknown).apply(this, args);

            // The popup is anchored to the first remaining item; the removed update
            // entry was the first one, so shift it back into place.
            menuRef.open = (pos: { x: number; y: number }): unknown =>
                origOpen.call(menuRef, { x: pos.x, y: pos.y + 40 });
            try {
                return (origPos as (...a: unknown[]) => unknown).apply(this, args);
            }
            finally {
                if (menuRef.open !== origOpen)
                    menuRef.open = origOpen;
            }
        };

        methods.conditional = wrappedCond;
        methods.updatePosition = wrappedPos;

        return () => {
            patchedMethodBags.delete(methods);
            if (methods.conditional === wrappedCond)
                methods.conditional = origCond;
            if (methods.updatePosition === wrappedPos)
                methods.updatePosition = origPos;
        };
    };

    cleanups.push(
        vue.onComponent(
            {
                where: inst =>
                    typeof inst.proxy?.handleUpdateClick === "function"
                    && typeof inst.proxy?.conditional === "function"
                    && typeof inst.proxy?.updatePosition === "function",
            },
            {
                beforeCreate: (inst) => {
                    const rawType = (inst.raw as { type?: { methods?: unknown } } | null)?.type;
                    if (
                        rawType?.methods !== null
                        && rawType?.methods !== undefined
                        && typeof rawType.methods === "object"
                    ) {
                        const off = patchMethodsBag(rawType.methods as Record<string, unknown>);
                        if (off)
                            cleanups.push(off);
                    }
                },
                mounted: (inst) => {
                    const vm = inst.proxy as FuncMenuVmLike | null;
                    if (!vm)
                        return;
                    trackedMenus.add(vm);
                    clearUpdateBadge(vm);
                    return () => {
                        trackedMenus.delete(vm);
                    };
                },
            },
        ),
    );

    styleHandle = dom.injectStyle(HIDE_UPDATE_MENU_CSS, {
        id: STYLE_ID,
        kinds: ["main"],
    });

    return () => {
        disposed = true;
        styleHandle?.();
        styleHandle = null;
        for (const off of cleanups.splice(0).toReversed())
            off();
        trackedMenus.clear();
    };
});
