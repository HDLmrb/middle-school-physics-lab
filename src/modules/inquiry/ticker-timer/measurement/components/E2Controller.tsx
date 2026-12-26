/**
 * 阶段 E2 —— 独立运行入口
 *
 * 仅创建一个 useMeasurementData() 实例并注入受控视图 E2MeasurementView，
 * 零 props 的默认导出调用方式保持不变；E3 运行时改用 E3Controller 注入同一实例。
 */

import { useMeasurementData } from '../data/useMeasurementData'
import { E2MeasurementView } from './E2MeasurementView'

export default function E2Controller() {
  const controller = useMeasurementData()
  return <E2MeasurementView controller={controller} />
}
