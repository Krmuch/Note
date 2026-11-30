import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ConfirmDialog from '@/components/dialogs/ConfirmDialog'

/**
 * 通用确认弹窗的行为护栏：
 * 标题/消息可见、确认与取消回调、Esc 等同取消、危险变体默认聚焦"取消"防误触。
 */

beforeEach(() => {
  vi.clearAllMocks()
})

describe('ConfirmDialog：确认弹窗', () => {
  it('显示标题与消息文本', () => {
    render(
      <ConfirmDialog title="删除文档" message="删除后可在回收站找回" onConfirm={vi.fn()} onCancel={vi.fn()} />,
    )

    expect(screen.getByRole('dialog', { name: '删除文档' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '删除文档' })).toBeInTheDocument()
    expect(screen.getByText('删除后可在回收站找回')).toBeInTheDocument()
  })

  it('点确认按钮调用 onConfirm（默认文案「确定」）', () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(<ConfirmDialog title="保存更改" message="是否保存当前修改？" onConfirm={onConfirm} onCancel={onCancel} />)

    fireEvent.click(screen.getByRole('button', { name: '确定' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('点取消按钮调用 onCancel', () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(<ConfirmDialog title="保存更改" message="是否保存当前修改？" onConfirm={onConfirm} onCancel={onCancel} />)

    fireEvent.click(screen.getByRole('button', { name: '取消' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('Esc 调用 onCancel（等同取消）', () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(<ConfirmDialog title="保存更改" message="是否保存当前修改？" onConfirm={onConfirm} onCancel={onCancel} />)

    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('自定义按钮文案生效', () => {
    render(
      <ConfirmDialog
        title="清空回收站"
        message="将永久删除回收站中的全部文档"
        confirmText="确认清空"
        cancelText="再想想"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    )

    expect(screen.getByRole('button', { name: '确认清空' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '再想想' })).toBeInTheDocument()
  })

  it('danger 变体默认聚焦「取消」按钮（危险操作落在安全侧）', () => {
    render(
      <ConfirmDialog
        title="永久删除"
        message="此操作不可撤销"
        variant="danger"
        confirmText="确认删除"
        cancelText="取消"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    )

    expect(document.activeElement).toBe(screen.getByRole('button', { name: '取消' }))
  })

  it('点击遮罩关闭（onCancel），点击弹窗内部不关闭', () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(<ConfirmDialog title="删除文档" message="删除后可在回收站找回" onConfirm={onConfirm} onCancel={onCancel} />)

    // 点弹窗内容：不触发取消
    fireEvent.click(screen.getByText('删除后可在回收站找回'))
    expect(onCancel).not.toHaveBeenCalled()

    // 点遮罩（role=dialog 元素本身）：触发取消
    fireEvent.click(screen.getByRole('dialog'))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })
})
