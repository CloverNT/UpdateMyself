# UpdateMyself / 我独自升级

CloverNT 插件。关闭 QQ 的更新检查，并清掉界面上的更新入口。

> **本项目是 [CloverUtils](https://github.com/CloverNT/CloverUtils) 中「禁用更新」功能的独立版本。**

## 使用方法

从 release 下载最新版本，解压放置在 CloverNT 的 `plugins` 文件夹下。没有设置项，加载即生效。

## 原理

### 主进程：拦住更新检查

QQ 的更新判定在主进程的原生 `wrapper.node` 里完成，`webContents.send` 只是把结果推给渲染进程做界面展示。所以拦截点在服务层，不在推送层。

`src/main/index.ts` 在 `wrapper.node` 加载后 patch 两个构造器的原型：

- `NodeIKernelUnitedConfigService.prototype`
    - `loadUnitedConfig`：更新组直接返回空配置
    - `isUnitedConfigSwitchOn`：返回 `false`
    - `addKernelUnitedConfigListener`：用 Proxy 包住监听器，丢弃更新组的 `onUnitedConfigUpdate`
    - `registerUnitedConfigPushGroupList` / `fetchUnitedCommendConfig` / `fetchUnitedSwitchConfig`：就地剔除更新组
- `NodeIQQNTWrapperSession.prototype.getUnitedConfigService`：后取得的服务实例同样被 patch，避免逃逸

再通过 `ctx.ipc.intercept` 短路两条内核命令：

- `HotUpdateApi/{start,appRelaunch,appInstallNextTime,getReadyVersionConfig,checkIsReadyVersion,getUpdateStatus}`
- `UpdateResultStoreApi/{getUpdateInfo,setUpdateInfo,updateUpdateInfo}`

`wrapper.node` 的定位方式见 `src/main/wrapper-hook.ts`：hook `Module._load`，并先扫描一遍 `Module._cache`，覆盖已经加载的情况。更新组白名单与纯函数在 `src/main/utils.ts`。

### 渲染进程：清掉更新入口

`src/renderer/index.ts` 找到 QQ 的功能菜单组件，patch 它共享的 `methods`：

- `conditional`：过滤掉「检查更新」项和 `MenuType.Update` 项
- `updatePosition`：弹窗锚点上移 40px，补回被删条目让出的位置
- `mounted`：清掉菜单的更新红点

另外注入 CSS 隐藏 `.setting-item-update`。

## 构建

Node `^24.11` 与 pnpm

```sh
pnpm install
pnpm build
```

`tsdown` 的 `outDir` 未配置，产物默认写到 `dist/UpdateMyself`；需要改输出位置时设置 `DIST_DIR` 环境变量。产物包含 `main.js` 与 `renderer.js`。

## 调试

```sh
pnpm dev
```

## 测试

```sh
pnpm test
```

## 发布

在 GitHub Actions 里手动触发 `Release` workflow：先跑一遍 CI，然后打 tag `<version>-<短 commit sha>`，自动生成 release 说明，并把 `dist.zip` 作为附件上传。版本号取自 `package.json`。

## 致谢

- [CloverNT/CloverUtils](https://github.com/CloverNT/CloverUtils)：本插件的实现来源
- [xh321/LiteLoaderQQNT-Kill-Update](https://github.com/xh321/LiteLoaderQQNT-Kill-Update)：早期思路
