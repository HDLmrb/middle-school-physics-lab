/**
 * force2d 真机验收测试页专用场景数据（开发验收用途，非正式教学模型）。
 *
 * 所有场景数据统一采用 force2d 公共 Scene2D 类型；物理坐标 x 右正、y 上正。
 * 标签锚点为物理坐标，由测试页通过 viewport.toScreen 转换后交给 layoutLabels。
 */

import type {
  AuxLine,
  AngleArc,
  Handle,
  PlaneBounds,
  Scene2D,
  ScreenPoint,
  Vec2,
  VectorSegment,
} from '../../core/force2d'

export type ScenarioId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F'

export interface ScenarioLabelSpec {
  id: string
  text: string
  anchor: Vec2
  priority?: number
  font?: string
  offset?: ScreenPoint
  autoAdjust?: boolean
}

export interface ScenarioDefinition {
  id: ScenarioId
  title: string
  hint: string
  bounds: PlaneBounds
  build: () => { scene: Scene2D; labels: readonly ScenarioLabelSpec[] }
}

const COLORS = {
  blue: '#2563eb',
  red: '#dc2626',
  green: '#16a34a',
  orange: '#ea580c',
  purple: '#7c3aed',
  cyan: '#0891b2',
  amber: '#f59e0b',
  ink: '#0f172a',
  aux: '#64748b',
}

const AXES = {
  show: true,
  origin: { x: 0, y: 0 },
  bounds: { xMin: -8, yMin: -5, xMax: 8, yMax: 5 },
  showArrows: true,
  style: { color: '#334155', lineWidth: 1.4 },
}

const AUX_STYLE = { color: COLORS.aux, lineWidth: 1.4, dash: [6, 5] as readonly number[] }

const ARROW = (color: string, lineWidth = 2.8, head = 12) => ({ color, lineWidth, head })

function vec(
  id: string,
  start: Vec2,
  end: Vec2,
  color: string,
  extra: Partial<VectorSegment> = {},
): VectorSegment {
  return {
    id,
    start,
    end,
    style: { color, lineWidth: 2.6 },
    arrowStyle: ARROW(color, extra.style?.lineWidth ?? 2.8),
    hit: true,
    hitEndpoints: 'none',
    ...extra,
  }
}

function aux(id: string, start: Vec2, end: Vec2, style = AUX_STYLE): AuxLine {
  return { id, start, end, style, hit: false }
}

function handle(id: string, center: Vec2, fill = COLORS.ink, priority = 3): Handle {
  return {
    id,
    center,
    style: { fill, stroke: '#ffffff', radius: 5, lineWidth: 1.5 },
    hit: true,
    priority,
    hitRadius: 22,
  }
}

function arc(
  id: string,
  center: Vec2,
  radius: number,
  startAngle: number,
  endAngle: number,
  anticlockwise: boolean,
  color = COLORS.amber,
): AngleArc {
  return {
    id,
    center,
    radius,
    startAngle,
    endAngle,
    anticlockwise,
    style: { color, lineWidth: 2 },
    hit: true,
    arcSegmentCount: 16,
    hitRadius: 14,
  }
}

const scaleBar = (physicalLength: number, text: string) => ({
  show: true,
  anchor: { x: 16, y: 18 },
  physicalLength,
  text,
  style: { color: COLORS.ink, lineWidth: 2 },
})

export const SCENARIOS: readonly ScenarioDefinition[] = [
  {
    id: 'A',
    title: 'A 基础矢量绘制',
    hint: '检查箭头方向、长度协调、坐标轴方向、标签清晰度与横竖屏是否变形',
    bounds: { xMin: -8, yMin: -5, xMax: 8, yMax: 5 },
    build: () => ({
      scene: {
        axes: AXES,
        vectors: [
          vec('A-horizontal', { x: 0, y: 0 }, { x: 4, y: 0 }, COLORS.blue, { hitEndpoints: 'both', priority: 2 }),
          vec('A-vertical', { x: 0, y: 0 }, { x: 0, y: 3 }, COLORS.red, { hitEndpoints: 'both', priority: 2 }),
          vec('A-diagonal', { x: 0, y: 0 }, { x: 3.4, y: 2.5 }, COLORS.green, { hitEndpoints: 'both' }),
          vec('A-short', { x: -5, y: -2 }, { x: -2.4, y: -2 }, COLORS.orange),
          vec('A-left', { x: 1, y: -1.8 }, { x: -2.2, y: -1.8 }, COLORS.purple),
          vec('A-narrow', { x: -5, y: 1.5 }, { x: -4.4, y: 2.9 }, COLORS.cyan),
        ],
        handles: [handle('A-origin-handle', { x: 0, y: 0 })],
        scaleBar: scaleBar(2, '2 物理单位（屏幕长度随 viewport.scale 变化）'),
      },
      labels: [
        { id: 'L-A-h', text: 'F₁ 水平 4 单位', anchor: { x: 2.2, y: 0.45 }, priority: 5 },
        { id: 'L-A-v', text: 'F₂ 竖直 3 单位', anchor: { x: 0.3, y: 1.8 }, priority: 5 },
        { id: 'L-A-d', text: 'F₃ 斜向', anchor: { x: 2.2, y: 2.2 }, priority: 3 },
        { id: 'L-A-s', text: '短矢量', anchor: { x: -3.5, y: -1.5 }, priority: 1 },
        { id: 'L-A-l', text: '反向', anchor: { x: -0.6, y: -1.3 }, priority: 1 },
        { id: 'L-A-n', text: '近竖直', anchor: { x: -4.4, y: 3.0 }, priority: 0 },
      ],
    }),
  },
  {
    id: 'B',
    title: 'B 平行四边形',
    hint: '检查虚线端点连接、角度弧方向、合力几何关系与 showAux 合并控制',
    bounds: { xMin: -8, yMin: -5, xMax: 8, yMax: 5 },
    build: () => {
      const f1 = { x: 3.5, y: 1.2 }
      const f2 = { x: 1.4, y: 3.0 }
      const r = { x: f1.x + f2.x, y: f1.y + f2.y }
      const a1 = Math.atan2(f1.y, f1.x)
      const aR = Math.atan2(r.y, r.x)
      return {
        scene: {
          axes: AXES,
          auxLines: [
            aux('B-aux-1', f1, r),
            aux('B-aux-2', f2, r),
          ],
          arcs: [
            arc('B-arc-base', { x: 0, y: 0 }, 1.1, 0, a1, true, COLORS.amber),
            arc('B-arc-sum', { x: 0, y: 0 }, 1.6, a1, aR, true, COLORS.cyan),
          ],
          vectors: [
            vec('B-F1', { x: 0, y: 0 }, f1, COLORS.blue, { hitEndpoints: 'both', priority: 2 }),
            vec('B-F2', { x: 0, y: 0 }, f2, COLORS.red, { hitEndpoints: 'both', priority: 2 }),
            vec('B-R', { x: 0, y: 0 }, r, COLORS.green, { hitEndpoints: 'both', priority: 3,
              style: { color: COLORS.green, lineWidth: 3.4 }, arrowStyle: ARROW(COLORS.green, 3.6, 14) }),
          ],
          handles: [handle('B-handle-R', r, COLORS.green)],
          scaleBar: scaleBar(2, '2 物理单位'),
        },
        labels: [
          { id: 'L-B-f1', text: 'F₁', anchor: { x: 2.2, y: 0.75 }, priority: 5 },
          { id: 'L-B-f2', text: 'F₂', anchor: { x: 0.85, y: 2.0 }, priority: 5 },
          { id: 'L-B-r', text: '合力 F', anchor: { x: 4.2, y: 3.9 }, priority: 6 },
          { id: 'L-B-arc', text: '夹角弧', anchor: { x: 1.5, y: 0.4 }, priority: 2 },
        ],
      }
    },
  },
  {
    id: 'C',
    title: 'C 力的分解',
    hint: '检查物理 y 向上到屏幕 y 向下的转换、分量终点、投影辅助线与坐标轴开关',
    bounds: { xMin: -8, yMin: -5, xMax: 8, yMax: 5 },
    build: () => ({
      scene: {
        axes: AXES,
        auxLines: [
          aux('C-proj-x', { x: 4.2, y: 0 }, { x: 4.2, y: 2.8 }),
          aux('C-proj-y', { x: 0, y: 2.8 }, { x: 4.2, y: 2.8 }),
        ],
        arcs: [
          arc('C-arc', { x: 0, y: 0 }, 1.2, 0, Math.atan2(2.8, 4.2), true, COLORS.amber),
        ],
        vectors: [
          vec('C-F', { x: 0, y: 0 }, { x: 4.2, y: 2.8 }, COLORS.blue, { priority: 3,
            style: { color: COLORS.blue, lineWidth: 3.2 }, arrowStyle: ARROW(COLORS.blue, 3.4, 13) }),
          vec('C-Fx', { x: 0, y: 0 }, { x: 4.2, y: 0 }, COLORS.red, { hitEndpoints: 'both' }),
          vec('C-Fy', { x: 0, y: 0 }, { x: 0, y: 2.8 }, COLORS.green, { hitEndpoints: 'both' }),
        ],
        handles: [handle('C-handle-tip', { x: 4.2, y: 2.8 }, COLORS.blue)],
        scaleBar: scaleBar(1, '1 物理单位'),
      },
      labels: [
        { id: 'L-C-f', text: 'F 斜向力', anchor: { x: 2.4, y: 1.9 }, priority: 6 },
        { id: 'L-C-fx', text: 'Fₓ 水平分量', anchor: { x: 2.4, y: -0.45 }, priority: 5 },
        { id: 'L-C-fy', text: 'Fᵧ 竖直分量', anchor: { x: -1.5, y: 1.5 }, priority: 5 },
        { id: 'L-C-p', text: '投影终点 (4.2, 2.8)', anchor: { x: 4.4, y: 3.2 }, priority: 3 },
      ],
    }),
  },
  {
    id: 'D',
    title: 'D 多力矢量',
    hint: '检查绘制层次、标签重叠程度、箭头遮挡与切换场景是否残留旧内容',
    bounds: { xMin: -8, yMin: -5, xMax: 8, yMax: 5 },
    build: () => {
      const p0 = { x: -3, y: -2.2 }
      const p1 = { x: -0.4, y: -0.8 }
      const p2 = { x: 1.0, y: 1.8 }
      const p3 = { x: -1.3, y: 2.6 }
      const p4 = { x: -2.2, y: 0.4 }
      return {
        scene: {
          axes: AXES,
          auxLines: [aux('D-aux-guide', p0, p4)],
          vectors: [
            vec('D-v1', p0, p1, COLORS.blue),
            vec('D-v2', p1, p2, COLORS.red),
            vec('D-v3', p2, p3, COLORS.orange),
            vec('D-v4', p3, p4, COLORS.purple),
            vec('D-mid', p0, p2, COLORS.cyan, {
              style: { color: COLORS.cyan, lineWidth: 1.8, dash: [7, 5] },
              arrowStyle: ARROW(COLORS.cyan, 2.2, 10),
              priority: 1,
            }),
            vec('D-result', p0, p4, COLORS.green, { priority: 4,
              style: { color: COLORS.green, lineWidth: 3.4 }, arrowStyle: ARROW(COLORS.green, 3.6, 14) }),
          ],
          handles: [
            handle('D-handle-p1', p1, COLORS.blue, 2),
            handle('D-handle-p2', p2, COLORS.red, 2),
            handle('D-handle-p3', p3, COLORS.orange, 2),
            handle('D-handle-p4', p4, COLORS.green, 4),
          ],
          scaleBar: scaleBar(2, '2 物理单位'),
        },
        labels: [
          { id: 'L-D-1', text: 'F₁', anchor: { x: -1.6, y: -1.0 }, priority: 3 },
          { id: 'L-D-2', text: 'F₂', anchor: { x: 0.7, y: 0.5 }, priority: 3 },
          { id: 'L-D-3', text: 'F₃', anchor: { x: 0.2, y: 2.5 }, priority: 3 },
          { id: 'L-D-4', text: 'F₄', anchor: { x: -2.0, y: 2.1 }, priority: 3 },
          { id: 'L-D-mid', text: '中间合力', anchor: { x: -0.8, y: 0.6 }, priority: 4 },
          { id: 'L-D-res', text: '最终合力', anchor: { x: -3.2, y: -0.9 }, priority: 7 },
        ],
      }
    },
  },
  {
    id: 'E',
    title: 'E 特殊边界',
    hint: '检查零长度、极短、超长、近水平/竖直、边界、非法箭头几何与安全跳过',
    bounds: { xMin: -8, yMin: -5, xMax: 8, yMax: 5 },
    build: () => ({
      scene: {
        axes: AXES,
        vectors: [
          vec('E-zero', { x: 0, y: 0 }, { x: 0, y: 0 }, COLORS.red, { priority: 5 }),
          vec('E-tiny', { x: 2.0, y: 0 }, { x: 2.06, y: 0.02 }, COLORS.orange, { priority: 5 }),
          vec('E-long', { x: -6.5, y: -3.6 }, { x: 6.5, y: 3.6 }, COLORS.blue),
          vec('E-near-h', { x: -2, y: 2.4 }, { x: 3.2, y: 2.43 }, COLORS.green),
          vec('E-near-v', { x: -3.2, y: -1.5 }, { x: -3.23, y: 3.5 }, COLORS.purple),
          vec('E-edge-1', { x: 7.4, y: 4.4 }, { x: 7.9, y: 4.9 }, COLORS.cyan),
          vec('E-edge-2', { x: -7.9, y: -4.9 }, { x: -7.5, y: -4.5 }, COLORS.cyan),
          // 非法箭头几何输入：projectScene 应安全跳过，不影响其他成员
          vec('E-invalid', { x: Number.NaN, y: 0 }, { x: 2, y: 1 }, COLORS.red),
          // 不提供 arrowStyle：合法的无箭头普通线段（valid-no-arrow）
          {
            id: 'E-plain',
            start: { x: -1.5, y: -3 },
            end: { x: 1.5, y: -3 },
            style: { color: COLORS.ink, lineWidth: 2.4 },
            hit: true,
          },
        ],
        handles: [handle('E-handle-origin', { x: 0, y: 0 })],
        scaleBar: scaleBar(2, '2 物理单位'),
      },
      labels: [
        { id: 'L-E-zero', text: '零长度（跳过）', anchor: { x: 0.1, y: 0.6 }, priority: 6 },
        { id: 'L-E-tiny', text: '极短矢量', anchor: { x: 2.2, y: 0.55 }, priority: 6 },
        { id: 'L-E-long', text: '很长矢量', anchor: { x: -5.2, y: -2.2 }, priority: 4 },
        { id: 'L-E-h', text: '近水平', anchor: { x: 1.4, y: 2.8 }, priority: 3 },
        { id: 'L-E-v', text: '近竖直', anchor: { x: -3.1, y: 1.5 }, priority: 3 },
        { id: 'L-E-plain', text: '无箭头普通线段', anchor: { x: -0.2, y: -3.5 }, priority: 5 },
        { id: 'L-E-invalid', text: '非法几何已跳过', anchor: { x: 4.6, y: -3.8 }, priority: 5 },
      ],
    }),
  },
  {
    id: 'F',
    title: 'F 标签压力测试',
    hint: '检查候选避让、优先级、边界 clamp、超宽/超高标签 crowded 标记与命中矩形一致性',
    bounds: { xMin: -8, yMin: -5, xMax: 8, yMax: 5 },
    build: () => ({
      scene: {
        axes: AXES,
        vectors: [
          vec('F-v1', { x: -1, y: -1 }, { x: 1, y: 0.8 }, COLORS.blue),
          vec('F-v2', { x: -1, y: 1 }, { x: 1, y: -0.8 }, COLORS.red),
          vec('F-v3', { x: -2.5, y: 0 }, { x: 2.5, y: 0 }, COLORS.green),
        ],
        handles: [
          handle('F-handle-1', { x: -1, y: -1 }, COLORS.blue, 2),
          handle('F-handle-2', { x: -1, y: 1 }, COLORS.red, 2),
        ],
        scaleBar: scaleBar(1, '1 物理单位'),
      },
      labels: [
        { id: 'L-F-hi', text: '最高优先级', anchor: { x: 0, y: 0 }, priority: 10 },
        { id: 'L-F-p1', text: '竞争标签 1', anchor: { x: 0.05, y: 0.05 }, priority: 5 },
        { id: 'L-F-p2', text: '竞争标签 2', anchor: { x: -0.05, y: 0.05 }, priority: 5 },
        { id: 'L-F-p3', text: '竞争标签 3', anchor: { x: 0.05, y: -0.05 }, priority: 2 },
        { id: 'L-F-p4', text: '竞争标签 4', anchor: { x: -0.05, y: -0.05 }, priority: 1 },
        { id: 'L-F-edge-r', text: '右边界标签', anchor: { x: 7.6, y: 0 }, priority: 4 },
        { id: 'L-F-edge-t', text: '上边界标签', anchor: { x: 0, y: 4.7 }, priority: 4 },
        { id: 'L-F-edge-l', text: '左边界标签', anchor: { x: -7.6, y: -4.5 }, priority: 3 },
        {
          id: 'L-F-wide',
          text: '超宽标签压力测试：验证 F4 不缩小、不裁切、不隐藏，并且必须标记 crowded 状态且左对齐可用区域边界',
          anchor: { x: 1.5, y: -3.8 },
          priority: 7,
          font: '28px system-ui, sans-serif',
        },
        {
          id: 'L-F-tall',
          text: '超高标签',
          anchor: { x: -4.2, y: 3.0 },
          priority: 8,
          font: '96px system-ui, sans-serif',
        },
      ],
    }),
  },
]

export function getScenario(id: ScenarioId): ScenarioDefinition {
  return SCENARIOS.find((item) => item.id === id) ?? SCENARIOS[0]
}
