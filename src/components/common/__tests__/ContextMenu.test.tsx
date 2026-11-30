import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ContextMenu } from '@/components/common/ContextMenu'
import type { ContextMenuItem } from '@/components/common/ContextMenu'

/**
 * 共享右键/下拉菜单的行为护栏：
 * items 渲染、选中回调、外部点击/Esc 关闭、disabled 不可点、键盘可达性。
 */

const baseProps = { x: 100, y: 80, ariaLabel: '文档操作菜单' }

function makeItems(): ContextMenuItem[] {
  return [
    { id: 'del', label: '删除', disabled: true, onSelect: vi.fn() },
    { id: 'rename', label: '重命名', onSelect: vi.fn() },
    { id: 'copy', label: '复制', onSelect: vi.fn() },
  ]
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('ContextMenu：右键 / 下拉菜单', () => {
  it('按 items 渲染菜单项（role=menu / menuitem）', () => {
    const items = [
      { id: 'rename', label: '重命名', onSelect: vi.fn() },
      { id: 'copy', label: '复制', onSelect: vi.fn() },
      { id: 'del', label: '删除', danger: true, onSelect: vi.fn() },
    ]
    render(<ContextMenu {...baseProps} items={items} onClose={vi.fn()} />)

    const menu = screen.getByRole('menu', { name: '文档操作菜单' })
    expect(menu).toBeInTheDocument()
    const labels = screen.getAllByRole('menuitem').map((el) => el.textContent)
    expect(labels).toEqual(['重命名', '复制', '删除'])
  })

  it('点击菜单项触发 onSelect 并关闭菜单', () => {
    const onSelect = vi.fn()
    const onClose = vi.fn()
    render(<ContextMenu {...baseProps} items={[{ id: 'rename', label: '重命名', onSelect }]} onClose={onClose} />)

    fireEvent.click(screen.getByRole('menuitem', { name: '重命名' }))
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('点击菜单外部关闭菜单，点击菜单内部不关闭', () => {
    const onClose = vi.fn()
    render(<ContextMenu {...baseProps} items={makeItems()} onClose={onClose} />)

    fireEvent.mouseDown(screen.getByRole('menuitem', { name: '复制' }))
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.mouseDown(document.body)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('Esc 关闭菜单', () => {
    const onClose = vi.fn()
    render(<ContextMenu {...baseProps} items={makeItems()} onClose={onClose} />)

    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('disabled 项不可点击：不触发 onSelect 也不关闭菜单', () => {
    const items = makeItems()
    const onClose = vi.fn()
    render(<ContextMenu {...baseProps} items={items} onClose={onClose} />)

    const disabledItem = screen.getByRole('menuitem', { name: '删除' })
    expect(disabledItem).toBeDisabled()

    fireEvent.click(disabledItem)
    expect(items[0].onSelect).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('打开时聚焦首个可选项（跳过 disabled）', () => {
    render(<ContextMenu {...baseProps} items={makeItems()} onClose={vi.fn()} />)

    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: '重命名' }))
  })

  it('方向键在可选项间循环移动焦点', () => {
    render(<ContextMenu {...baseProps} items={makeItems()} onClose={vi.fn()} />)
    const menu = screen.getByRole('menu')

    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: '复制' }))

    // 再按向下回到首个可选项（循环）
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: '重命名' }))
  })
})
