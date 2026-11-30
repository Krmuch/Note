import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, within } from '@testing-library/react'
import { useToast } from '@/components/common/Toast'
import { ToastContainer } from '@/components/common/ToastView'
import { showToast, hideToast } from '@/services/toast'
import type { JSX } from 'react'
import type { ToastMessage, ToastAction } from '@/services/toast'

/**
 * Toast 双层结构（services/toast 发射器 + useToast 订阅 + ToastView 渲染）的行为护栏：
 * 消息可见、到时自动消失、多条共存、可点击关闭。
 * 发射器用真实实现（不 mock），验证发射 → 渲染的完整链路。
 */

interface HarnessItem {
  message: string
  type?: ToastMessage['type']
  duration?: number
  action?: ToastAction
}

function ToastHost({ items }: { items: HarnessItem[] }): JSX.Element {
  const { toasts, removeToast, addToast } = useToast()
  return (
    <div>
      {items.map((item) => (
        <button
          key={item.message}
          type="button"
          onClick={() =>
            addToast({
              type: item.type ?? 'info',
              message: item.message,
              duration: item.duration,
              action: item.action,
            })
          }
        >
          {`发送-${item.message}`}
        </button>
      ))}
      <ToastContainer toasts={toasts} onClose={removeToast} />
    </div>
  )
}

beforeEach(() => {
  vi.clearAllMocks()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('Toast：消息提示', () => {
  it('显示 toast 消息文本', () => {
    render(<ToastHost items={[{ message: '文档已保存提示' }]} />)
    fireEvent.click(screen.getByRole('button', { name: '发送-文档已保存提示' }))

    expect(screen.getByText('文档已保存提示')).toBeInTheDocument()
    // 非错误提示进入 polite 播报区（role=status）
    expect(within(screen.getByRole('status')).getByText('文档已保存提示')).toBeInTheDocument()
  })

  it('services/toast 全局发射器可触发显示，hideToast 能按 id 提前关闭', () => {
    render(<ToastHost items={[]} />)

    let id = ''
    act(() => {
      id = showToast({ type: 'success', message: '全局发射提示' })
    })
    expect(screen.getByText('全局发射提示')).toBeInTheDocument()
    expect(id).not.toBe('')

    act(() => {
      hideToast(id)
    })
    expect(screen.queryByText('全局发射提示')).toBeNull()
  })

  it('多条 toast 同时显示', () => {
    render(
      <ToastHost
        items={[{ message: '第一条提示' }, { message: '第二条提示' }, { message: '第三条提示' }]}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: '发送-第一条提示' }))
    fireEvent.click(screen.getByRole('button', { name: '发送-第二条提示' }))
    fireEvent.click(screen.getByRole('button', { name: '发送-第三条提示' }))

    expect(screen.getByText('第一条提示')).toBeInTheDocument()
    expect(screen.getByText('第二条提示')).toBeInTheDocument()
    expect(screen.getByText('第三条提示')).toBeInTheDocument()
  })

  it('到时自动消失（duration 到点 + 退出动画后移除）', () => {
    vi.useFakeTimers()
    render(<ToastHost items={[{ message: '自动消失提示', duration: 800 }]} />)
    fireEvent.click(screen.getByRole('button', { name: '发送-自动消失提示' }))
    expect(screen.getByText('自动消失提示')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(700)
    })
    expect(screen.getByText('自动消失提示')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(100 + 200)
    })
    expect(screen.queryByText('自动消失提示')).toBeNull()
  })

  it('点击关闭按钮立即关闭', () => {
    vi.useFakeTimers()
    render(<ToastHost items={[{ message: '可点击关闭提示', duration: 60000 }]} />)
    fireEvent.click(screen.getByRole('button', { name: '发送-可点击关闭提示' }))

    fireEvent.click(screen.getByRole('button', { name: '关闭提示' }))
    act(() => {
      vi.advanceTimersByTime(200)
    })
    expect(screen.queryByText('可点击关闭提示')).toBeNull()
  })

  it('错误提示进 assertive 播报区（role=alert），普通提示进 polite 区', () => {
    render(
      <ToastHost
        items={[
          { message: '删除失败错误提示', type: 'error' },
          { message: '普通信息提示', type: 'info' },
        ]}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: '发送-删除失败错误提示' }))
    fireEvent.click(screen.getByRole('button', { name: '发送-普通信息提示' }))

    expect(within(screen.getByRole('alert')).getByText('删除失败错误提示')).toBeInTheDocument()
    expect(within(screen.getByRole('status')).getByText('普通信息提示')).toBeInTheDocument()
    expect(within(screen.getByRole('alert')).queryByText('普通信息提示')).toBeNull()
  })

  it('带操作按钮的提示：点击按钮执行动作并关闭', () => {
    vi.useFakeTimers()
    const onUndo = vi.fn()
    render(
      <ToastHost
        items={[{ message: '已删除，可撤销提示', type: 'success', action: { label: '撤销', onClick: onUndo } }]}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: '发送-已删除，可撤销提示' }))

    fireEvent.click(screen.getByRole('button', { name: '撤销' }))
    expect(onUndo).toHaveBeenCalledTimes(1)
    act(() => {
      vi.advanceTimersByTime(200)
    })
    expect(screen.queryByText('已删除，可撤销提示')).toBeNull()
  })
})
