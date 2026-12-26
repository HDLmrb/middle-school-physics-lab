# 部署指南（DEPLOYMENT_GUIDE）

> **安全约定**：本文档不包含任何密钥、令牌、账号或密码。部署过程无需环境变量（纯静态前端，无后端、无数据库、无第三方 API）。

## 1. 当前部署状态与能力核实

| 项 | 值 |
|---|---|
| 部署平台 | WorkBuddy 应用发布（内置「发布为应用」能力，支持自定义单端口启动命令） |
| 部署形态 | Vite 生产构建产物（`dist/`），由单端口 HTTP 服务提供 |
| 线上地址 | https://a5e41e3fa4a144ebc.app.workbuddy.host/?sharecode=IJTCBJ2HCR |
| 当前线上启动方式 | `pnpm --dir /workspace/kinematics-lab preview --port 3000 --host 0.0.0.0 --strictPort`（Vite preview，SPA fallback） |
| 部署状态 | V3.0.0 已沿用原分享链接发布；深路径与懒加载分包实测均返回 200，线上平台层 26/26、V2.0 模型 32/32 通过 |
| 已解决的实测限制 | 改造前 `python http.server` 对深路径返回 404；切换为 `vite preview` 后已支持 SPA History API fallback |
| 环境变量 | **无**（不读取任何环境变量） |
| 后端 / 数据库 | **无**（纯前端，不存储用户数据） |

> 说明：链接中的 `sharecode` 是该平台生成的**公开访问分享码**，不是账号密钥。仓库若设为公开，该链接即随之公开；如需停止对外访问，请在发布平台下线该应用。

### V3.0.0 部署能力要求

V3 使用 React Router `BrowserRouter`，要求托管服务满足：

| 要求 | 说明 |
|---|---|
| Vite 生产构建产物 | `dist/index.html`、`dist/assets/*`（含按模块拆分的懒加载分包） |
| SPA History API fallback | 所有非静态资源路径返回 `dist/index.html`，由前端路由决定学科页 / 分类页 / 模块页 / 404 |
| 分类页与模块页直接访问 | `/physics`、`/kinematics`、`/kinematics/uniform-acceleration` 均返回 `index.html` 并正确渲染 |
| 深链接刷新 | 在模块页按浏览器刷新仍能正常显示 |
| 静态资源与懒加载分包 | `/assets/*.js`、`/assets/*.css` 正常返回，模块 `loader` 动态分包可加载 |
| 版本更新与回退 | 可通过同一发布通道重新发布；回退到 `v2.0.0` 后按相同流程重新发布 |

### 最小调整方案（不更换部署服务、不改路由、无额外费用）

现有发布平台本身支持自定义启动命令，不满足要求的只是当前 `python http.server` 启动方式。最小调整是**在同一 3000 端口改用支持 SPA fallback 的静态服务**：

```bash
node /root/.codebuddy/skills/sites/scripts/publish.js \
  --dir <项目绝对路径> \
  --language node \
  --install-cmd "" \
  --start-cmd "pnpm --dir <项目绝对路径> preview --port 3000 --host 0.0.0.0 --strictPort"
```

> **线上网关说明**：新浏览器会话首次访问需带分享链接中的 `?sharecode=...`；进入后网关下发 `__wb_rsc` 会话 Cookie（30 天），会话内点击内部链接后刷新仍为 200。无 Cookie 直接访问不带 `sharecode` 的内页会被网关返回 403，这是托管平台鉴权行为，与应用路由无关。

`vite preview` 默认以 SPA 模式运行，对非静态路径返回 `index.html`，对 `/assets/*` 返回真实文件。发布脚本复用同一 `runtimeId` 与 `appName`，因此**沿用现有分享链接**。

## 2. 构建

```bash
pnpm install --frozen-lockfile   # 按 pnpm-lock.yaml 安装依赖
pnpm check:registry              # 三层注册引用完整性校验（build 前置已包含）
pnpm test:registry               # 注册中心自动化测试
pnpm build                       # check:registry + tsc -b + vite build，产物在 dist/
```

V3.0.0 构建产物（实测）：

```
dist/index.html                   标题「中学科学互动实验室 · Interactive Science Lab」
dist/assets/index-*.css           平台层样式（约 4 kB）
dist/assets/index-*.js            平台外壳与注册中心（约 270 kB）
dist/assets/App-*.css             匀变速直线运动模块样式（约 7.4 kB，懒加载）
dist/assets/App-*.js              匀变速直线运动模块分包（约 21 kB，懒加载）
dist/favicon.svg
dist/icons.svg
```

> 模块代码已拆为独立懒加载分包，只有进入 `/kinematics/uniform-acceleration` 时才会加载。

## 3. 在当前环境发布 / 重新部署

```bash
# 1) 确认构建已完成且 3000 端口旧服务已停止
pnpm build
ss -tlnp | grep ':3000'

# 2) 用支持 SPA fallback 的启动命令发布（沿用原分享链接）
node /root/.codebuddy/skills/sites/scripts/publish.js \
  --dir /workspace/kinematics-lab \
  --language node \
  --install-cmd "" \
  --start-cmd "pnpm --dir /workspace/kinematics-lab preview --port 3000 --host 0.0.0.0 --strictPort"
```

注意事项：

- 发布前需停止占用 3000 端口的旧进程，否则 `--strictPort` 会失败；
- 本地开发服务器（5173）与发布服务（3000）互不冲突；
- 该脚本是**当前环境专属工具**，换到其他机器或其他平台不适用（见 §5）。

## 4. 回滚到稳定版本

V3.0.0 标签创建后，可一键回到 V2.0 单页模型：

```bash
git checkout v2.0.0
pnpm install --frozen-lockfile
pnpm build
# 然后按 §3 重新发布（V2.0 无路由，python http.server 与 vite preview 均可正常服务）
```

若 `v3.0.0` 标签尚未创建，也可回退到 V3 之前的文档提交 `8e49113`（含 V2.0 完整源码）或 `v2.0.0` 标签。V3 代码保留在 `main` 分支，可随时重新部署恢复。

回滚后建议用浏览器确认根页面与三图正常、控制台无报错。

## 5. 通用静态托管方案（换平台时使用）

本项目是纯静态站点，可部署到任意静态托管服务：

| 平台 | 做法 |
|---|---|
| Vercel / Netlify | 构建命令 `pnpm build`，输出目录 `dist`，配置 SPA rewrite 到 `/index.html` |
| GitHub Pages | 发布 `dist/`；**注意子路径与 SPA fallback 限制**（见 §6） |
| Nginx | `try_files $uri $uri/ /index.html;` |
| 本地预览 | `pnpm preview`（推荐，自带 SPA fallback），或 `python3 -m http.server 8000 --directory dist`（仅适合单页路径） |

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

然后重新构建；`index.html` 中对 `/favicon.svg` 的绝对引用也需相应调整。子路径部署通常不能提供任意深路径的服务端 fallback，需使用服务方提供的 rewrite/404 回退到 `index.html` 能力。

## 7. 部署前检查清单

- [ ] `pnpm check:registry`、`pnpm test:registry`、`pnpm build` 通过
- [ ] `pnpm lint` 0 error
- [ ] 本地生产预览实测：主页 / 学科页 / 分类页 / 模块页 / 未开放页 / 404 / 深链接刷新正常
- [ ] 本地生产预览实测：V2.0 模型交互连续、三图联动正常、控制台无 error
- [ ] 确认 `dist/` 不含敏感内容；仓库未提交 `node_modules`、`dist`、`.env`、密钥文件
- [ ] 上线后访问**实际线上地址**完成独立验收，不以本地结果代替

## 8. 域名与部署配置

- 当前使用平台分配的默认域名（`*.app.workbuddy.host`），未绑定自定义域名。
- 如需自定义域名，请在所选托管平台的控制台配置 DNS 与证书；本项目本身无需任何额外配置。
