/**
 * F3 学生可见文案术语专项检查（独立脚本，零新增依赖）
 *
 * 检查方式：对获批白名单文件解析 JSX 渲染文本、可访问性/提示属性与条件展示字符串，
 * 仅针对真实学生可见展示文案做约束检查；排除代码注释、导入路径、内部标识符、
 * data-* 测试钩子、className、函数实现与 F2a 冻结知识数据运行时内容。
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'modules', 'inquiry', 'ticker-timer')

/** 获批 P0/P1 业务文件白名单（23 个） */
const WHITELIST = [
  'TickerLabWorkspace.tsx',
  'App.tsx',
  'components/OperationPanel.tsx',
  'components/ApparatusStage.tsx',
  'apparatus.ts',
  'measurement/E1App.tsx',
  'measurement/components/MagnifiedView.tsx',
  'measurement/components/E2MeasurementView.tsx',
  'measurement/components/MeasurementRecordPanel.tsx',
  'measurement/components/E3Controller.tsx',
  'measurement/components/E3ResultView.tsx',
  'measurement/components/DataResultTable.tsx',
  'measurement/components/VChartView.tsx',
  'measurement/components/FitSummaryPanel.tsx',
  'measurement/components/TheoryComparePanel.tsx',
  'measurement/data/derived.ts',
  'StageFiveExplore.tsx',
  'StageSixSummary.tsx',
  'knowledgeMap/KnowledgeMapWorkspace.tsx',
  'knowledgeMap/KnowledgeGraphDesktop.tsx',
  'knowledgeMap/KnowledgeDetailPanel.tsx',
  'knowledgeMap/KnowledgeTreeMobile.tsx',
  'knowledgeMap/knowledgeView.ts',
]

/**
 * 剥离代码注释与 import 语句，保留字符串内部字符。
 * 目的：避免把注释里的开发阶段说明误判为学生可见文案。
 */
function stripCommentsAndImports(src) {
  let out = ''
  let i = 0
  let inStr = null
  while (i < src.length) {
    const c = src[i]
    const next = src[i + 1]
    if (inStr) {
      out += c
      if (c === '\\' && i + 1 < src.length) { out += next; i += 2; continue }
      if (c === inStr) inStr = null
      i += 1
      continue
    }
    if (c === "'" || c === '"' || c === '`') { inStr = c; out += c; i += 1; continue }
    if (c === '/' && next === '/') {
      while (i < src.length && src[i] !== '\n') i += 1
      continue
    }
    if (c === '/' && next === '*') {
      i += 2
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i += 1
      i += 2
      out += ' '
      continue
    }
    out += c
    i += 1
  }
  return out.replace(/^\s*import\s[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
}

/** 读取模板字符串静态文本（去掉 ${...} 插值表达式，保留插值前后的学生可见说明） */
function templateStaticParts(raw) {
  let out = ''
  let depth = 0
  for (let i = 0; i < raw.length; i += 1) {
    if (raw[i] === '$' && raw[i + 1] === '{') {
      depth += 1
      i += 1
      continue
    }
    if (depth > 0) {
      if (raw[i] === '{') depth += 1
      else if (raw[i] === '}') depth -= 1
      continue
    }
    out += raw[i]
  }
  return out
}

/**
 * 提取学生可见展示文案：
 * 1) JSX 标签之间的文本节点（JsxText）
 * 2) JSX 花括号表达式中的字符串/模板字面量（含条件展示文案）
 * 3) aria-label / placeholder / title / alt 属性值
 */
/** 判断当前 '<' 是否为 JSX 标签起点（排除 Map<K,V> 泛型与比较运算） */
function isJsxOpen(code, pos) {
  const after = code[pos + 1] ?? ''
  if (!/[A-Za-z/]/.test(after)) return false
  if (code[pos + 2] === '=') return false
  // 查找 '<' 前最近的非空白字符：泛型/比较运算左操作数为标识符或闭合括号
  let p = pos - 1
  while (p >= 0 && /\s/.test(code[p])) p -= 1
  const prev = p >= 0 ? code[p] : ''
  if (/[A-Za-z0-9_)\]}]/.test(prev)) {
    // 允许 `return <div>` / `throw <...>` 等关键字紧接 JSX 的写法
    let q = p
    while (q >= 0 && /[A-Za-z0-9_]/.test(code[q])) q -= 1
    const word = code.slice(q + 1, p + 1)
    if (!['return', 'throw', 'case', 'yield', 'else', 'do'].includes(word)) return false
  }
  // 标签名后必须是空白、'/' 或 '>'
  const m = /^<\/?([A-Za-z][A-Za-z0-9._-]*)([\s/>])/.exec(code.slice(pos))
  return !!m
}

/** 对非 JSX 的 .ts 展示字段精确提取字符串（不扫描实现标识符） */
function extractTsDisplayStrings(src) {
  const code = stripCommentsAndImports(src)
  const items = []
  const patterns = [
    /\b(?:name|purpose|principle|slot)\s*:\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g,
    /\b(?:description|reason)\s*:\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g,
    /\bbase\.reason\s*\+?=\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g,
  ]
  for (const re of patterns) {
    for (const m of code.matchAll(re)) {
      const raw = m[2]
      const val = m[1] === '`' ? templateStaticParts(raw) : raw
      const t = val.replace(/\s+/g, ' ').trim()
      // 排除纯标识符/键名常量（如 action type 字符串）
      if (t && /[一-龥]/.test(t)) items.push(t)
    }
  }
  return items
}

function extractVisibleCopy(src, isTsFile = false) {
  const code = stripCommentsAndImports(src)
  const items = isTsFile ? extractTsDisplayStrings(src) : []
  let i = 0
  let state = 'code'
  const returnStack = []
  let tagIsClosing = false
  let exprDepth = 0
  let textBuf = ''

  const flushText = () => {
    const t = textBuf.replace(/\s+/g, ' ').trim()
    if (t && /[一-龥]|平均速度|and-badge/.test(t)) items.push(t)
    textBuf = ''
  }
  const pushText = t => {
    const v = t.replace(/\s+/g, ' ').trim()
    if (v && /[一-龥]/.test(v)) items.push(v)
  }

  const readQuoted = (pos) => {
    const quote = code[pos]
    let j = pos + 1
    let val = ''
    while (j < code.length) {
      if (code[j] === '\\' && j + 1 < code.length) { val += code[j + 1]; j += 2; continue }
      if (code[j] === quote) break
      val += code[j]
      j += 1
    }
    return { value: val, end: j + 1 }
  }

  const readExprString = (pos) => {
    const quote = code[pos]
    let j = pos + 1
    let raw = ''
    while (j < code.length) {
      if (code[j] === '\\' && j + 1 < code.length) { raw += code[j + 1]; j += 2; continue }
      if (code[j] === quote) break
      raw += code[j]
      j += 1
    }
    pushText(quote === '`' ? templateStaticParts(raw) : raw)
    return j + 1
  }

  const skipBraceExpr = (pos) => {
    let j = pos + 1
    let depth = 1
    while (j < code.length && depth > 0) {
      if (code[j] === "'" || code[j] === '"' || code[j] === '`') { j = readQuoted(j).end; continue }
      if (code[j] === '{') depth += 1
      else if (code[j] === '}') depth -= 1
      j += 1
    }
    return j
  }

  const skipComment = (pos) => {
    if (code[pos] === '/' && code[pos + 1] === '/') {
      let j = pos + 2
      while (j < code.length && code[j] !== '\n') j += 1
      return j
    }
    if (code[pos] === '/' && code[pos + 1] === '*') {
      let j = pos + 2
      while (j < code.length && !(code[j] === '*' && code[j + 1] === '/')) j += 1
      return Math.min(code.length, j + 2)
    }
    return pos
  }

  while (i < code.length) {
    const c = code[i]

    if (c === '/' && (code[i + 1] === '/' || code[i + 1] === '*')) {
      i = skipComment(i)
      continue
    }

    if (state === 'code' || state === 'expr') {
      if (c === '<' && isJsxOpen(code, i)) {
        returnStack.push(state)
        state = 'tag'
        tagIsClosing = code[i + 1] === '/'
        i += 1
        continue
      }
      if (state === 'expr') {
        if (c === "'" || c === '"' || c === '`') {
          let p = i - 1
          while (p >= 0 && /\s/.test(code[p])) p -= 1
          if (code[p] !== '=') { i = readExprString(i); continue }
          i = readQuoted(i).end
          continue
        }
        if (c === '{') { exprDepth += 1; i += 1; continue }
        if (c === '}') {
          if (exprDepth > 0) exprDepth -= 1
          else state = returnStack.pop() ?? 'children'
          i += 1
          continue
        }
      }
      i += 1
      continue
    }

    if (state === 'tag') {
      if (c === "'" || c === '"' || c === '`') { i = readQuoted(i).end; continue }
      if (c === '{') { i = skipBraceExpr(i); continue }
      if (c === '>') {
        const closeTag = tagIsClosing || code[i - 1] === '/'
        state = closeTag ? (returnStack.pop() ?? 'code') : 'children'
        i += 1
        continue
      }
      const attrMatch = /^\s(aria-label|placeholder|title|alt)\s*=\s*["']/.exec(code.slice(i - 1, i + 48))
      if (attrMatch) {
        const valStart = i - 1 + attrMatch[0].length
        pushText(readQuoted(valStart - 1).value)
        i = valStart + readQuoted(valStart - 1).value.length + 1
        continue
      }
      i += 1
      continue
    }

    // state === 'children'
    if (c === '<') {
      flushText()
      returnStack.push('children')
      state = 'tag'
      tagIsClosing = code[i + 1] === '/'
      i += 1
      continue
    }
    if (c === '{') {
      flushText()
      returnStack.push('children')
      state = 'expr'
      exprDepth = 0
      i += 1
      continue
    }
    if (c !== '\n') textBuf += c
    i += 1
  }
  flushText()
  return items
}

/** 明确禁止重新出现在学生可见文案中的开发术语 */
const FORBIDDEN = [
  { name: '内部阶段代号 E1/E2/E3', re: /阶段\s*E[123]\b/ },
  { name: '内部开发阶段 C', re: /阶段\s*C\b/ },
  { name: '内部开发阶段 A+B', re: /阶段\s*A\s*\+\s*B/ },
  { name: '字段名 rawReading', re: /\brawReading\b/ },
  { name: '字段名 derivedRevision', re: /\bderivedRevision\b/ },
  { name: 'Hook 名 useMeasurementData', re: /\buseMeasurementData\b/ },
  { name: '函数名 generateCountPoints', re: /\bgenerateCountPoints\b/ },
  { name: '函数名 deriveMapping', re: /\bderiveMapping\b/ },
  { name: '函数调用说明 analyze(...)', re: /\banalyze\s*\(/ },
  { name: 'CSS 逻辑 px', re: /CSS\s*逻辑\s*px/ },
  { name: '开发版本号直出', re: /\bV1\.\d+\b/ },
  { name: '开发接口/数据层措辞', re: /数据层|源码依据|源码实现|纯理论分析|物理核心|冻结数据|调用阶段\s*C/ },
  { name: '内部阶段前缀 D1-D5', re: /\bD[1-5]\s+[一-龥]/ },
  { name: '内部点序号术语 dot', re: /\bdot\s*(?:\d|\$\{)/ },
  { name: '开发门槛符号 m=10', re: /\bm\s*=\s*10\b/ },
]

/**
 * 明确例外及理由：
 * 1. [E11]、[R6] 为原始教学资料引用编号，任务书要求不得虚构或删除。
 * 2. S1/S2、A/B/C、AND、p0–p10、Δt、v_est,j 为合法教学/物理代号。
 * 3. F2a 冻结知识数据运行时值（如 node.conceptNote、sources.codeEvidence）不属于静态展示文案。
 * 4. TapeResult.tsx 无回调兼容分支不在白名单内，按 P2 保留。
 * 5. 实现状态分类与统计（任务书 B.5 要求保留）不属于上述禁词。
 */
const ALLOWED_EXCEPTIONS = [
  /^\[E11\]$/, /^\[R6\]$/,
]

const FILES = Object.fromEntries(WHITELIST.map(rel => [rel, fs.readFileSync(path.join(ROOT, rel), 'utf8')]))
const COPY = Object.fromEntries(WHITELIST.map(rel => [rel, extractVisibleCopy(FILES[rel], rel.endsWith('.ts'))]))

export { WHITELIST, COPY, extractVisibleCopy, stripCommentsAndImports }

test('F3-1 白名单覆盖 23 个获批文件且真实提取到学生可见文案', () => {
  assert.equal(WHITELIST.length, 23)
  for (const rel of WHITELIST) {
    assert.ok(COPY[rel].length > 0, `${rel} 未提取到展示文案`)
  }
  assert.ok(Object.values(COPY).reduce((n, a) => n + a.length, 0) > 200, '提取文案过少，检查器可能失效')
})

test('F3-2 学生可见展示文案不含明确开发术语', () => {
  for (const rel of WHITELIST) {
    for (const text of COPY[rel]) {
      if (ALLOWED_EXCEPTIONS.some(re => re.test(text))) continue
      for (const rule of FORBIDDEN) {
        assert.ok(!rule.re.test(text), `${rel} 展示文案出现「${rule.name}」：${text}`)
      }
    }
  }
})

test('F3-3 统一页眉、单位与空状态口径', () => {
  const headers = []
  for (const rel of [
    'TickerLabWorkspace.tsx', 'App.tsx', 'measurement/E1App.tsx',
    'measurement/components/E2MeasurementView.tsx', 'measurement/components/E3Controller.tsx',
  ]) {
    const hit = COPY[rel].find(t => t.startsWith('中学科学互动实验室 · '))
    if (hit) headers.push(hit)
  }
  assert.ok(headers.length >= 5, '页眉提取不完整')
  for (const h of headers) {
    assert.ok([
      '中学科学互动实验室 · 打点计时器实验',
      '中学科学互动实验室 · 纸带测量',
      '中学科学互动实验室 · 读数记录',
      '中学科学互动实验室 · 数据分析',
    ].includes(h), `页眉口径不统一：${h}`)
  }
  assert.ok(COPY['measurement/components/VChartView.tsx'].includes('速度 v / (m/s)'))
  assert.ok(!COPY['measurement/components/VChartView.tsx'].some(t => t.includes('m·s⁻¹')))
  const emptyTexts = [
    ...COPY['knowledgeMap/KnowledgeMapWorkspace.tsx'],
    ...COPY['knowledgeMap/KnowledgeGraphDesktop.tsx'],
    ...COPY['knowledgeMap/KnowledgeTreeMobile.tsx'],
  ].filter(t => t.includes('没有符合搜索或筛选条件'))
  assert.ok(emptyTexts.length >= 2, '知识地图空状态未统一')
  for (const t of emptyTexts) {
    assert.equal(t, '没有符合搜索或筛选条件的知识点，请清除条件后重试。')
  }
  assert.ok(COPY['components/ApparatusStage.tsx'].some(t => t.includes('模拟时刻')))
  assert.ok(!COPY['components/ApparatusStage.tsx'].some(t => t.includes('仿真时刻')))
})

test('F3-4 物理边界、原始读数规则与教学边界锚点保持', () => {
  const all = WHITELIST.flatMap(rel => COPY[rel])
  const has = s => all.some(t => t.includes(s))
  assert.ok(has('原始打点序号'), '应准确区分原始打点序号与计数点编号')
  assert.ok(!has('点间隔数量混淆'))
  assert.ok(has('p₀ 为零点基准') && has('不计入 10 个待测点'), 'p0 零点基准说明缺失')
  assert.ok(has('纸带距离与小车位移的对应关系按实验条件确定'), '模型方向/条件说明缺失')
  assert.ok(has('按毫米刻度估读到 0.01 cm'), '估读位数与虚拟刻度尺规则不一致')
  assert.ok(has('系统不会自动剔除数据点，是否排除由你决定'), '拟合排除规则缺失')
  assert.ok(has('不实现逐差法交互计算器'), '逐差法仅知识卡片边界缺失')
  assert.ok(has('不设考试、评分、成绩或通关判定'), '无评分考试边界缺失')
  assert.ok(has('AND 共同成立') && has('AND 汇合点仅是展示元素，不计入 45 个知识节点'), 'AND 语义受损')
  assert.ok(has('跳转不会确认实验步骤或学生读数'), '知识跳转不改变实验状态说明缺失')
  assert.ok(has('知识地图不可绕过该门禁'), '阶段四门禁说明缺失')
  assert.ok(has('（见教学参考资料 [E11]、[R6]）'), '原始资料引用编号丢失')
  assert.ok(has('外推至计时起点 t = 0 的初速度估计'), '拟合截距时间基准说明缺失')
})

test('F3-5 F2a 冻结知识数据与兼容性例外未被误判', () => {
  // 知识图谱原始数据与 TapeResult 兼容分支不在白名单；确认未纳入检查范围
  assert.ok(!WHITELIST.includes('knowledge/knowledgeGraphData.ts'))
  assert.ok(!WHITELIST.includes('components/TapeResult.tsx'))
  assert.ok(!WHITELIST.includes('MeasurementReadOnlyGuard.tsx'))
  // 合法教学代号允许出现
  const all = WHITELIST.flatMap(rel => COPY[rel])
  assert.ok(all.some(t => t.includes('S2 仅作知识拓展与条件对照')))
  assert.ok(all.some(t => t.includes('不设考试、评分、成绩或通关判定')))
})

test('F3-6 检查器有效性：能检出注入的开发术语且排除代码注释与实现属性', () => {
  const bad = extractVisibleCopy(
    "export default function X() { return <p data-e3=\"rawReading\">阶段 E3 的 rawReading 与 CSS 逻辑 px</p> }"
  )
  assert.ok(bad.some(t => /阶段\s*E3/.test(t)), '应检出内部阶段代号')
  assert.ok(bad.some(t => /\brawReading\b/.test(t)), '应检出实现字段名')
  assert.ok(bad.some(t => /CSS\s*逻辑\s*px/.test(t)), '应检出 CSS 术语')
  assert.ok(!bad.some(t => t === 'rawReading'), '不得把 data-* 钩子值当作学生文案')

  const commentOnly = extractVisibleCopy(
    "/** 阶段 C 内部接口说明，rawReading 不进入学生界面 */\nexport default function X() { return <p>学生读数按原文保存</p> }"
  )
  assert.ok(commentOnly.some(t => t.includes('学生读数按原文保存')))
  assert.ok(!commentOnly.some(t => /阶段\s*C|rawReading/.test(t)), '应排除代码注释')

  const clean = extractVisibleCopy(
    "export default function X() { return <p className=\"te-hint\">按毫米刻度估读到 0.01 cm</p> }"
  )
  assert.ok(clean.some(t => t.includes('按毫米刻度估读到 0.01 cm')))
  assert.ok(!clean.some(t => FORBIDDEN.some(r => r.re.test(t))))
})
