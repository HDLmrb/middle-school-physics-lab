/**
 * 三维渲染资源登记与释放。
 *
 * 统一管理几何体、材质、纹理的 dispose，避免页面离开后 WebGL 资源残留；
 * 与具体物理模型无关，供所有三维实验复用。
 */

interface DisposableResource {
  dispose: () => void
}

export class ResourceTracker {
  private readonly items = new Set<DisposableResource>()
  private released = false

  track<T extends DisposableResource>(resource: T): T {
    if (this.released) {
      resource.dispose()
      return resource
    }
    this.items.add(resource)
    return resource
  }

  /** 释放单个资源并从登记表中移除 */
  release(resource: DisposableResource): void {
    if (!this.items.has(resource)) return
    this.items.delete(resource)
    resource.dispose()
  }

  /** 释放全部登记资源；可重复调用且幂等 */
  disposeAll(): void {
    this.released = true
    for (const item of this.items) {
      item.dispose()
    }
    this.items.clear()
  }

  get size(): number {
    return this.items.size
  }

  get isDisposed(): boolean {
    return this.released
  }
}
