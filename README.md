# UpdateMyself / 我独自升级

CloverNT 插件。拦截 QQ 的 united config 更新推送，屏蔽强制/推荐更新弹窗。

## 使用方法

从 release 下载最新版本，解压放置在 CloverNT 的 `plugins` 文件夹下

## 原理

源自 [xh321/LiteLoaderQQNT-Kill-Update](https://github.com/xh321/LiteLoaderQQNT-Kill-Update) 的思路，重写为 CloverNT 主进程插件，检测逻辑做了加固。

QQ 主进程通过 `webContents.send` / `sendToFrame` 把 united config 推给渲染进程，
其中一个参数形如：

```json
{
    "cmdName": "onUnitedConfigUpdate",
    "payload": {
        "configData": {
            "content":
                "[{\"releaseVersion\":\"3.2.36\",\"lowestVersion\":\"3.2.0\",\"jumpUrl\":\"...\"}]"
        }
    }
}
```

渲染进程解析 `content` 后决定是否弹更新框。本插件在 `send` 出站前把 `content` 换成空数组（或空对象）（字符串换成 `"[]"`，数组换成 `[]`，对象换成 `{}`），渲染进程拿到空配置，更新框不再出现。

## 构建

Node `^24.11` 与 pnpm

```sh
pnpm install
pnpm build
```

## 调试

```sh
pnpm dev
```

## 测试

```sh
pnpm test
```
