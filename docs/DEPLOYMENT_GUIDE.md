# 部署指南（DEPLOYMENT_GUIDE）

> **安全约定**：本文档不包含任何密钥、令牌、账号或密码。部署过程无需环境变量（纯静态前端，无后端、无数据库、无第三方 API）。

## 1. 当前部署状态

| 项 | 值 |
|---|---|
| 部署平台 | WorkBuddy 应用发布（内置「发布为应用」能力，静态站点托管） |
| 部署形态 | 静态构建产物（`dist/`），由静态 HTTP 服务提供 |
| 线上地址 | https://a5e41e3fa4a144ebc.app.workbuddy.host/?sharecode=IJTCBJ2HCR |
| 部署内容 | v2.0.0 构建产物 |
| 环境变量 | **无**（不读取任何环境变量） |
| 后端 / 数据库 | **无**（纯前端，不存储用户数据） |

> 说明：链接中的 `sharecode` 是该平台生成的**公开访问分享码**，不是账号密钥。仓库若设为公开，该链接即随之公开；如需停止对外访问，请在发布平台下线该应用。

## 2. 构建

```bash
pnpm install --frozen-lockfile   # 按 pnpm-lock.yaml 安装依赖
pnpm build                       # tsc -b && vite build，产物在 dist/
```

构建产物（v2.0.0 实测）：

```
dist/index.html                   0.49 kB
dist/assets/index-*.css           7.89 kB  (gzip 2.10 kB)
dist/assets/index-*.js          239.48 kB  (gzip 75.67 kB)
dist/favicon.svg
dist/icons.svg
```

## 3. 在当前环境重新部署（WorkBuddy 应用发布）

在项目目录所在环境中执行（需先完成构建）：

```bash
# 1) 确保 3000 端口未被占用（发布使用 3000 端口提供静态服务）
ss -tlnp | grep ':3000'

# 2) 发布
node /root/.codebuddy/skills/sites/scripts/publish.js \
  --dir <项目绝对路径> \
  --language static \
  --start-cmd "python3 -m http.server 3000 --bind 0.0.0.0 --directory <项目绝对路径>/dist"
```

注意事项：

- 发布前需停止占用 3000 端口的旧进程；
- 本地开发服务器（5173）与发布服务（3000）互不冲突，可同时运行；
- 该脚本是**当前环境专属工具**，换到其他机器或其他平台不适用（见 §5 通用方案）。

## 4. 回滚到稳定版本

```bash
git checkout v2.0.0        # 或任意稳定标签
pnpm install --frozen-lockfile
pnpm build
# 然后按 §3 重新发布
```

回滚后建议用浏览器确认页面与三图正常、控制台无报错。

## 5. 通用静态托管方案（换平台时使用）

本项目是纯静态站点，可部署到任意静态托管服务：

| 平台 | 做法 |
|---|---|
| GitHub Pages | 构建后发布 `dist/`（可用 `gh-pages` 分支或 Actions）；**注意子路径**（见 §6） |
| Vercel / Netlify | 构建命令 `pnpm build`，输出目录 `dist` |
| 任意 Web 服务器（Nginx / Apache） | 将 `dist/` 内容放到站点根目录或子目录 |
| 本地预览 | `pnpm preview`，或 `python3 -m http.server 8000 --directory dist` |

## 6. 部署到子路径的注意事项

当前 `vite.config.ts` **未设置 `base`**（默认 `'/'`），适用于部署在域名根路径。

若部署到子路径（例如 GitHub Pages 的 `https://<user>.github.io/<repo>/`），必须先在 `vite.config.ts` 中设置：

```ts
export default defineConfig({
  base: './',            // 或 '/<repo>/'
  plugins: [react()],
  // ...
})
```

然后重新构建。`index.html` 中对 `/favicon.svg` 的绝对引用也需相应调整。

## 7. 部署前检查清单

- [ ] `pnpm build` 通过，无类型错误
- [ ] 浏览器实测：播放连续、暂停不跳变、三图联动正常
- [ ] 浏览器控制台无 error
- [ ] 确认 `dist/` 不含源码映射或调试信息之外的敏感内容
- [ ] 确认仓库未提交 `node_modules`、`dist`、`.env`、密钥文件（`.gitignore` 已覆盖，仍需人工确认）
- [ ] 部署后用浏览器访问线上地址做一次冒烟验证

## 8. 域名与部署配置

- 当前使用平台分配的默认域名（`*.app.workbuddy.host`），未绑定自定义域名。
- 如需自定义域名，请在所选托管平台的控制台配置 DNS 与证书；本项目本身无需任何额外配置。
