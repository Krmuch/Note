import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import LinkDialog from '@/components/dialogs/LinkDialog'

/**
 * 插入链接弹窗的行为护栏：
 * 文本/URL 输入可见、确认回调 URL、取消与 Esc 关闭、空 URL 禁用「插入」、Enter 提交。
 */

beforeEach(() => {
  vi.clearAllMocks()
})

describe('LinkDialog：插入链接弹窗', () => {
  it('显示文本与 URL 输入框', () => {
    render(<LinkDialog initialText="官方文档" onConfirm={vi.fn()} onCancel={vi.fn()} />)

    expect(screen.getByRole('dialog', { name: '插入链接' })).toBeInTheDocument()
    expect(screen.getByLabelText('文本')).toHaveValue('官方文档')
    const urlInput = screen.getByLabelText('地址')
    expect(urlInput).toHaveValue('')
    expect(urlInput).toHaveAttribute('placeholder', 'https://example.com')
  })

  it('确认时回调 URL 与文本（URL 去除首尾空白）', () => {
    const onConfirm = vi.fn()
    render(<LinkDialog initialText="官方文档" onConfirm={onConfirm} onCancel={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('地址'), { target: { value: '  https://example.com/page  ' } })
    fireEvent.click(screen.getByRole('button', { name: '插入' }))

    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onConfirm).toHaveBeenCalledWith('官方文档', 'https://example.com/page')
  })

  it('文本为空时用 URL 兜底作为链接文本', () => {
    const onConfirm = vi.fn()
    render(<LinkDialog initialText="" onConfirm={onConfirm} onCancel={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('地址'), { target: { value: 'https://a.cn' } })
    fireEvent.click(screen.getByRole('button', { name: '插入' }))

    expect(onConfirm).toHaveBeenCalledWith('https://a.cn', 'https://a.cn')
  })

  it('点取消按钮调用 onCancel', () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(<LinkDialog initialText="文本" onConfirm={onConfirm} onCancel={onCancel} />)

    fireEvent.click(screen.getByRole('button', { name: '取消' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('Esc 调用 onCancel（等同取消）', () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(<LinkDialog initialText="文本" onConfirm={onConfirm} onCancel={onCancel} />)

    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('空 URL 时「插入」按钮禁用，填入后启用', () => {
    render(<LinkDialog initialText="文本" onConfirm={vi.fn()} onCancel={vi.fn()} />)
    const confirmBtn = screen.getByRole('button', { name: '插入' })
    const urlInput = screen.getByLabelText('地址')

    expect(confirmBtn).toBeDisabled()

    // 仅空白也视为无效
    fireEvent.change(urlInput, { target: { value: '   ' } })
    expect(confirmBtn).toBeDisabled()

    fireEvent.change(urlInput, { target: { value: 'https://example.com' } })
    expect(confirmBtn).toBeEnabled()
  })

  it('在 URL 输入框按 Enter 提交', () => {
    const onConfirm = vi.fn()
    render(<LinkDialog initialText="文本" onConfirm={onConfirm} onCancel={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('地址'), { target: { value: 'https://example.com' } })
    fireEvent.keyDown(screen.getByLabelText('地址'), { key: 'Enter' })

    expect(onConfirm).toHaveBeenCalledWith('文本', 'https://example.com')
  })
})
