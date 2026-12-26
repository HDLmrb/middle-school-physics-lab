# 注册中心与模块接入指南（REGISTRY_GUIDE）

> 平台采用 **学科（Discipline）→ 分类（Category）→ 模块（Module）** 三层注册体系。
> 主页、学科页、分类页、模块页与面包屑全部由注册数据生成，**不得在页面组件中硬编码学科、分类或模块**。

---

## 1. 三层结构

```
平台
└── 学科 Discipline        src/registry/disciplines.ts
    └── 分类 Category      src/registry/categories.ts   （通过 disciplineId 归属学科）
        └── 模块 Module    src/registry/modules.ts      （通过 categoryId 归属分类）
```

引用关系：

```
module.categoryId → category.id
category.disciplineId → discipline.id
```

模块访问路径由注册中心按 `/{categoryId}/{id}` 推导，因此模块的路径与其归属永远一致。

---

## 2. 字段说明

### 2.1 学科 `DisciplineMeta`

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 小写字母、数字与连字符，例如 `physics` |
| `title` | string | 中文名称 |
| `englishTitle` | string | 英文名称 |
| `description` | string | 学科简介 |
| `status` | RegistryStatus | `planned` / `developing` / `testing` / `available` |
| `order` | number | 展示顺序 |

### 2.2 分类 `CategoryMeta`

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 与学科 id 共享顶层命名空间，**不得与任何学科 id 相同** |
| `disciplineId` | string | 所属学科 id，必须已注册 |
| `title` / `description` | string | 名称与简介 |
| `status` | RegistryStatus | 同上 |
| `order` | number | 学科内展示顺序 |

### 2.3 模块 `ModuleMeta`

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 模块 id |
| `categoryId` | string | 所属分类 id，必须已注册 |
| `title` / `description` | string | 名称与简介 |
| `type` | ModuleType | `simulation` 仿真实验 / `experiment` 实验探究 / `demo` 演示 |
| `status` | RegistryStatus | 同上 |
| `version` | string | 模块版本 |
| `path` | string? | 可选显式路径；**必须等于** `/{categoryId}/{id}`，仅用于防错 |
| `cover` | string? | 封面图（可选） |
| `loader` | `() => Promise<{ default: ComponentType }>` | 模块页面懒加载入口；`available` 必须提供，`planned` 不得提供 |

---

## 3. 路由规则

| 路径 | 页面 |
|---|---|
| `/` | 平台主页（学科列表） |
| `/:id` | 学科页或分类页（注册校验保证二者 id 互斥，可无歧义解析） |
| `/:categoryId/:moduleId` | 模块页 |
| 其他 | 404 |

学科归属由注册层级关系决定，**URL 不要求包含学科前缀**。因此：

- 物理模块：`/kinematics/uniform-acceleration`
- 未来化学模块：`/chemistry/molecular-structure`

---

## 4. 接入步骤

### 4.1 新增学科

在 `src/registry/disciplines.ts` 追加一项：

```ts
{
  id: 'chemistry',
  title: '化学',
  englishTitle: 'Chemistry',
  description: '物质结构、化学反应与实验探究。',
  status: 'planned',      // 规划阶段只登记，不开发功能
  order: 2,
}
```

主页会自动出现该学科卡片；`planned` 学科点击后进入统一的未开放说明页。

### 4.2 新增分类

在 `src/registry/categories.ts` 追加一项，`disciplineId` 指向已注册学科：

```ts
{
  id: 'molecular-structure',
  disciplineId: 'chemistry',
  title: '分子结构',
  description: '原子、分子与化学键的空间结构。',
  status: 'planned',
  order: 1,
}
```

学科页会自动出现该分类卡片。

### 4.3 新增模块

1. 按目录约定放置模块代码：

   ```
   src/modules/<categoryId>/<moduleId>/
     ├── <入口>.tsx        模块页面（默认导出组件）
     └── ...               模块内部文件
   ```

2. 在 `src/registry/modules.ts` 追加一项：

   ```ts
   {
     id: 'water-molecule',
     categoryId: 'molecular-structure',
     title: '水分子结构',
     description: '观察水分子空间结构与键角。',
     type: 'simulation',
     status: 'available',
     version: '1.0.0',
     loader: () => import('../modules/molecular-structure/water-molecule/WaterMoleculePage'),
   }
   ```

3. 分类页自动出现模块卡片，模块页按 `loader` 懒加载渲染（独立分包）。

### 4.4 状态语义

| 状态 | 页面表现 | 校验约束 |
|---|---|---|
| `planned` | 显示"即将开放"，进入未开放说明页 | 模块不得提供 `loader` |
| `developing` | 显示"建设中" | — |
| `testing` | 显示"测试中"，可正常访问 | — |
| `available` | 显示"已开放" | 模块必须提供 `loader`；分类必须至少有一个 `available` / `testing` 模块；学科必须至少有一个分类 |

未开放学科（`planned`）下的分类与模块不得标为可用，防止跨学科错误归属。

---

## 5. 校验规则

校验在**启动期**（`src/registry/index.ts` 加载时）与**构建期**（`pnpm build` 前置脚本）各执行一次，任一失败即阻断。

| 规则 | 报错关键词 |
|---|---|
| id 格式（仅小写字母、数字、连字符） | `id 不合法` |
| 各层 id 唯一 | `学科 id 重复` / `分类 id 重复` |
| 模块路径唯一 | `模块路径重复` |
| 学科 id 与分类 id 互斥 | `顶层命名空间冲突` |
| 分类的学科必须已注册 | `disciplineId 悬空` |
| 模块的分类必须已注册 | `categoryId 悬空` |
| 显式路径必须与归属一致 | `path 与归属不一致` |
| `available` 模块必须有 loader | `状态为 available，但缺少 loader` |
| `planned` 模块不得有 loader | `状态为 planned，但提供了 loader` |
| `available` 分类必须有可用模块 | `状态为 available，但没有 available / testing 的模块` |
| `available` 学科必须有分类 | `状态为 available，但没有任何分类` |
| 未开放学科下不得标为可用 | `属于未开放学科` |

---

## 6. 验证命令

```bash
pnpm check:registry   # 构建前校验（接入后必跑）
pnpm test:registry    # 注册中心自动化测试
pnpm lint             # 代码检查
pnpm build            # 校验 + 类型检查 + 生产构建
```

`scripts/registry.test.mjs` 中的「新增学科接入示例」演示了完整的三层登记与路径推导，可作为接入参考。

---

## 7. 接入注意事项

1. **只改注册数据**：新增学科、分类或模块时，不修改其他学科的注册数据、模块代码或页面主体。
2. **不硬编码**：页面组件只通过 `src/registry/index.ts` 暴露的查询函数读取数据。
3. **路径由归属推导**：不要手工拼接模块链接，使用 `getModulePath(module)`。
4. **模块样式隔离**：模块样式类名不得与平台层 `pl-` 前缀冲突；模块内的裸元素选择器需收敛到模块根容器（例如 `.app h1`）。
5. **切换不保留状态**：当前模块切换会卸载组件，如需保留模块内部状态，应在模块内部自行持久化。
