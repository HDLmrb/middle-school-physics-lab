import type { RegistryStatus } from '../../registry'
import { STATUS_LABELS } from '../labels'

/** 状态徽章：统一显示各层级的开放状态 */
export default function StatusBadge({ status }: { status: RegistryStatus }) {
  return <span className={`pl-badge ${status}`}>{STATUS_LABELS[status]}</span>
}
