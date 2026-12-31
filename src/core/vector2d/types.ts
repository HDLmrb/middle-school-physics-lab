/**
 * 通用二维向量类型（纯数学，与具体场景、React、Canvas、DOM 解耦）。
 *
 * 坐标约定：x 向右为正、y 向上为正；方向角采用弧度，
 * 以 +x 轴为基准、逆时针为正。
 */

export interface Vec2 {
  x: number
  y: number
}
