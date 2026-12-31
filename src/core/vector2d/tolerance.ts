/**
 * 二维向量数值容差：全项目唯一定义，数值与用途沿用 V1.2 §3.2，不新增、不修改。
 *
 * 公共函数不做单位换算；调用方须保证输入向量与容差采用同一数值单位
 * （力模型场景为 N，方向共线判据为无量纲）。
 */

/** 零力容差（力模型单位 N；仅供力学语义层使用，通用 vector2d 不据此判零方向） */
export const F_ZERO_EPS = 1e-9

/** ray 语义下非负系数浮点边界容差（力模型单位 N） */
export const COEF_ZERO_EPS = 1e-9

/** 方向平行 / 归一化垂直残差判定阈值（无量纲） */
export const DIR_PARALLEL_EPS = 1e-6

/** 近平行警告阈值（无量纲） */
export const NEAR_PARALLEL_WARN = 1e-2

/** 病态条件警告阈值（无量纲） */
export const ILL_CONDITIONED_WARN = 1e-3

/** 矢量闭合判据绝对下限（力模型单位 N） */
export const CLOSURE_ABS_EPS = 1e-6

/** 矢量闭合判据相对系数（无量纲） */
export const CLOSURE_REL_EPS = 1e-6
