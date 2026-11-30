import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

import AiSelectionMenu from '@/components/ai/AiSelectionMenu'
import type { AiError } from '@/types/ai'
import { uiActions } from '@/hooks/useUIState'

/**
 * 编辑器选区 AI 浮层测试。
 *
 * useAiTaskStream 完全 mock：流式状态由测试驱动（改 mock 状态 + rerender），
 * 只验证动作按钮 → 任务派发、视图切换、停止/重试/替换四条回调接线。
 */

interface HookState {
  status: string
  text: string
  error: AiError | null
  model: string
  cached: boolean
  elapsedMs: number
  isStreaming: boolean
}

const DEFAULT_HOOK: HookState = {
  status: 'idle',
  text: '',
  error: null,
  model: '',
  cached: false,
  elapsedMs: 0,
  isStreaming: false,
}

const mocks = vi.hoisted(() => ({
  state: {
    status: 'idle',
    text: '',
    error: null,
    model: '',
    cached: false,
    elapsedMs: 0,
    isStreaming: false,
  } as HookState,
  run: vi.fn(),
  stop: vi.fn(),
  reset: vi.fn(),
}))

vi.mock('@/hooks/useAiTaskStream', () => ({
  useAiTaskStream: () => ({
    ...mocks.state,
    title: '',
    run: mocks.run,
    stop: mocks.stop,
    reset: mocks.reset,
  }),
}))

function setHook(overrides: Partial<HookState>): void {
  Object.assign(mocks.state, DEFAULT_HOOK, overrides)
}

const noop = (): void => {}

const selection = { start: 0, end: 4, text: '原文内容' }
const position = { top: 10, left: 20 }

function makeProps(onApply: (replacement: string) => void = noop, onClose: () => void = noop) {
  return { selection, position, onApply, onClose }
}

function renderMenu(props: ReturnType<typeof makeProps> = makeProps()): ReturnType<typeof render> {
  setHook({})
  return render(<AiSelectionMenu {...props} />)
}

beforeEach(() => {
  vi.clearAllMocks()
  setHook({})
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('AiSelectionMenu - 操作按钮', () => {
  it('显示润色/改写/扩写/总结与风格转换入口', () => {
    renderMenu()
    expect(screen.getByRole('dialog', { name: 'AI 文本处理' })).toBeInTheDocument()
    for (const label of ['润色', '改写', '扩写', '总结', '风格转换']) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
    expect(screen.getByText(/已选中 4 字符/)).toBeInTheDocument()
  })

  it('点击动作按钮以选中文本发起对应优化任务', () => {
    renderMenu()
    fireEvent.click(screen.getByText('润色'))
    expect(mocks.run).toHaveBeenCalledTimes(1)
    expect(mocks.run).toHaveBeenCalledWith({
      capability: 'optimize',
      action: 'polish',
      text: '原文内容',
      instructions: undefined,
    })

    fireEvent.click(screen.getByText('扩写'))
    expect(mocks.run).toHaveBeenLastCalledWith(
      expect.objectContaining({ capability: 'optimize', action: 'expand', text: '原文内容' }),
    )
  })

  it('风格转换后点击具体风格以 transform 任务发起', () => {
    renderMenu()
    fireEvent.click(screen.getByText('风格转换'))
    fireEvent.click(screen.getByText('正式'))
    expect(mocks.run).toHaveBeenCalledWith({
      capability: 'transform',
      text: '原文内容',
      targetStyle: 'formal',
      instructions: undefined,
    })
  })

  it('完成后点「替换选中文本」以生成结果回调 onApply', () => {
    const onApply = vi.fn()
    const props = makeProps(onApply)
    const { rerender } = renderMenu(props)

    setHook({ status: 'done', text: '润色后的文本' })
    rerender(<AiSelectionMenu {...props} />)

    fireEvent.click(screen.getByRole('button', { name: /替换选中文本/ }))
    expect(onApply).toHaveBeenCalledWith('润色后的文本')
  })
})

describe('AiSelectionMenu - 视图切换', () => {
  it('「风格转换」进入风格视图，「返回」切回动作视图', () => {
    renderMenu()

    fireEvent.click(screen.getByText('风格转换'))
    for (const label of ['正式', '轻松', '技术', '创意', '学术']) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
    expect(screen.queryByText('润色')).toBeNull()

    // 返回按钮的可访问名是「←返回」（图标位是文本箭头），按可见标签定位
    fireEvent.click(screen.getByText('返回'))
    expect(screen.getByText('润色')).toBeInTheDocument()
    expect(screen.queryByText('正式')).toBeNull()
  })
})

describe('AiSelectionMenu - 流式与错误', () => {
  it('流式中显示「停止」按钮，点击调用 stop', () => {
    const props = makeProps()
    const { rerender } = renderMenu(props)

    setHook({ status: 'streaming', isStreaming: true, text: '部分结果' })
    rerender(<AiSelectionMenu {...props} />)

    fireEvent.click(screen.getByRole('button', { name: '停止' }))
    expect(mocks.stop).toHaveBeenCalledTimes(1)
  })

  it('可重试错误显示「重试」，点击以同一任务重新发起', () => {
    const props = makeProps()
    const { rerender } = renderMenu(props)

    fireEvent.click(screen.getByText('润色'))
    setHook({
      status: 'error',
      error: { code: 'AI_ERR_NETWORK', message: '网络开小差', retryable: true },
    })
    rerender(<AiSelectionMenu {...props} />)

    expect(screen.getByText('AI_ERR_NETWORK')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '重试' }))
    expect(mocks.run).toHaveBeenCalledTimes(2)
    expect(mocks.run).toHaveBeenLastCalledWith(
      expect.objectContaining({ capability: 'optimize', action: 'polish', text: '原文内容' }),
    )
  })

  it('不可重试错误不显示「重试」', () => {
    const props = makeProps()
    const { rerender } = renderMenu(props)

    fireEvent.click(screen.getByText('润色'))
    setHook({
      status: 'error',
      error: { code: 'AI_ERR_CONTENT_FILTER', message: '内容被拦截', retryable: false },
    })
    rerender(<AiSelectionMenu {...props} />)

    expect(screen.getByText('内容被拦截')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '重试' })).toBeNull()
  })

  it('设置类错误提供「去设置」并让位关闭浮层', () => {
    const openSettings = vi.spyOn(uiActions, 'openSettings').mockImplementation(() => {})
    const onClose = vi.fn()
    const props = makeProps(noop, onClose)
    const { rerender } = renderMenu(props)

    fireEvent.click(screen.getByText('润色'))
    setHook({
      status: 'error',
      error: { code: 'AI_ERR_NOT_CONFIGURED', message: '尚未配置 AI', retryable: false },
    })
    rerender(<AiSelectionMenu {...props} />)

    fireEvent.click(screen.getByRole('button', { name: '去设置' }))
    expect(openSettings).toHaveBeenCalledWith('ai')
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('AiSelectionMenu - 关闭', () => {
  it('Esc 与点击浮层外部都会调用 onClose', () => {
    const onClose = vi.fn()
    renderMenu(makeProps(noop, onClose))

    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)

    fireEvent.mouseDown(document.body)
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('在浮层内部按下鼠标不关闭', () => {
    const onClose = vi.fn()
    renderMenu(makeProps(noop, onClose))

    fireEvent.mouseDown(screen.getByRole('dialog', { name: 'AI 文本处理' }))
    expect(onClose).not.toHaveBeenCalled()
  })
})
