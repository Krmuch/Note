import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

import AiWriter from '@/components/ai/AiWriter'
import type { AiError } from '@/types/ai'

/**
 * AiWriter 面板行为测试。
 *
 * useAiWriter 完全 mock：IPC / 流式异步一概不进单测，只验证面板的条件渲染、
 * 生成/取消/重置/插入四条回调接线。
 */

interface HookState {
  status: string
  text: string
  title: string
  error: AiError | null
  model: string
  cached: boolean
  elapsedMs: number
  isStreaming: boolean
}

const DEFAULT_HOOK: HookState = {
  status: 'idle',
  text: '',
  title: '',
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
    title: '',
    error: null,
    model: '',
    cached: false,
    elapsedMs: 0,
    isStreaming: false,
  } as HookState,
  generate: vi.fn(),
  cancel: vi.fn(),
  reset: vi.fn(),
}))

vi.mock('@/hooks/useAiWriter', () => ({
  useAiWriter: () => ({
    ...mocks.state,
    generate: mocks.generate,
    cancel: mocks.cancel,
    reset: mocks.reset,
  }),
}))

function setHook(overrides: Partial<HookState>): void {
  Object.assign(mocks.state, DEFAULT_HOOK, overrides)
}

const noop = (): void => {}

function renderWriter({
  isOpen = true,
  hook = {},
  onClose = noop,
  onInsert = noop,
}: {
  isOpen?: boolean
  hook?: Partial<HookState>
  onClose?: () => void
  onInsert?: (title: string, content: string) => void
} = {}): ReturnType<typeof render> {
  setHook(hook)
  return render(<AiWriter isOpen={isOpen} onClose={onClose} onInsert={onInsert} />)
}

beforeEach(() => {
  vi.clearAllMocks()
  setHook({})
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('AiWriter - 面板显隐与配置项', () => {
  it('isOpen=false 时不渲染面板', () => {
    const { container } = renderWriter({ isOpen: false })
    expect(container.firstChild).toBeNull()
    expect(screen.queryByText('AI 帮你写')).toBeNull()
    expect(screen.queryByPlaceholderText(/请输入你想写的主题/)).toBeNull()
  })

  it('isOpen=true 时显示主题输入框与风格/长度选项', () => {
    renderWriter()
    expect(screen.getByText('AI 帮你写')).toBeInTheDocument()
    expect(screen.getByPlaceholderText(/请输入你想写的主题/)).toBeInTheDocument()
    expect(screen.getByText('写作主题')).toBeInTheDocument()

    // 5 种写作风格 + 3 种内容长度都要有可点选项
    for (const label of ['正式', '轻松', '技术', '创意', '学术']) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
    for (const label of ['简短', '中等', '详细']) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
    // 风格 / 长度选项是按钮，可直接切换
    expect(screen.getAllByRole('button').length).toBeGreaterThan(8)
  })
})

describe('AiWriter - 生成按钮与生成流程', () => {
  it('topic 为空时「开始生成」禁用，填写主题后可生成并带上配置', () => {
    renderWriter()
    const generateBtn = screen.getByRole('button', { name: '开始生成' })
    expect(generateBtn).toBeDisabled()

    fireEvent.change(screen.getByPlaceholderText(/请输入你想写的主题/), {
      target: { value: '如何提高工作效率' },
    })
    expect(generateBtn).not.toBeDisabled()

    fireEvent.click(generateBtn)
    expect(mocks.generate).toHaveBeenCalledTimes(1)
    expect(mocks.generate).toHaveBeenCalledWith(
      expect.objectContaining({
        topic: '如何提高工作效率',
        style: 'formal',
        length: 'medium',
        includeOutline: true,
        includeExamples: true,
      }),
    )
  })

  it('纯空白主题同样视为未填写，按钮保持禁用', () => {
    renderWriter()
    fireEvent.change(screen.getByPlaceholderText(/请输入你想写的主题/), {
      target: { value: '   ' },
    })
    expect(screen.getByRole('button', { name: '开始生成' })).toBeDisabled()
  })

  it('流式中显示「停止生成」，点击调用 cancel', () => {
    renderWriter({ hook: { status: 'streaming', isStreaming: true, text: '已经生成的一段' } })
    expect(screen.getByText('正在生成…')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '停止生成' }))
    expect(mocks.cancel).toHaveBeenCalledTimes(1)
  })

  it('流式结束后显示「重新配置」并可 reset', () => {
    renderWriter({
      hook: { status: 'done', text: '生成的正文', title: '标题', model: 'test-model', elapsedMs: 1200 },
    })
    expect(screen.getByText('生成结果')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '重新配置' }))
    expect(mocks.reset).toHaveBeenCalledTimes(1)
  })

  it('完成后点「插入到文档」以标题+正文回调 onInsert 并关闭', () => {
    const onInsert = vi.fn()
    const onClose = vi.fn()
    renderWriter({
      hook: { status: 'done', text: '  生成的正文  ', title: '  标题  ' },
      onInsert,
      onClose,
    })

    fireEvent.click(screen.getByRole('button', { name: '插入到文档' }))
    expect(onInsert).toHaveBeenCalledWith('标题', '生成的正文')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('标题为空时用「主题 - AI 文档」兜底作为插入标题', () => {
    const onInsert = vi.fn()
    const { rerender } = renderWriter({ onInsert })

    // 配置面板先填主题，再切到结果视图（hook 是 mock，状态由测试驱动）
    fireEvent.change(screen.getByPlaceholderText(/请输入你想写的主题/), {
      target: { value: '旅行计划' },
    })
    setHook({ status: 'done', text: '正文内容', title: '' })
    rerender(<AiWriter isOpen onClose={noop} onInsert={onInsert} />)

    fireEvent.click(screen.getByRole('button', { name: '插入到文档' }))
    expect(onInsert).toHaveBeenCalledWith('旅行计划 - AI 文档', '正文内容')
  })

  it('错误态显示错误码，可重试错误给出「重试」并复用当前配置', () => {
    const { rerender } = renderWriter()
    fireEvent.change(screen.getByPlaceholderText(/请输入你想写的主题/), {
      target: { value: '旅行计划' },
    })

    setHook({
      status: 'error',
      error: { code: 'AI_ERR_NETWORK', message: '网络开小差', retryable: true },
    })
    rerender(<AiWriter isOpen onClose={noop} onInsert={noop} />)

    expect(screen.getByText('AI_ERR_NETWORK')).toBeInTheDocument()
    expect(screen.getByText('网络开小差')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '重试' }))
    expect(mocks.generate).toHaveBeenCalledWith(expect.objectContaining({ topic: '旅行计划' }))
  })
})

describe('AiWriter - 关闭', () => {
  it('点击关闭按钮调用 onClose', () => {
    const onClose = vi.fn()
    renderWriter({ onClose })
    fireEvent.click(screen.getByRole('button', { name: '关闭 AI 写作面板' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('按 Esc 调用 onClose', () => {
    const onClose = vi.fn()
    renderWriter({ onClose })
    fireEvent.keyDown(screen.getByPlaceholderText(/请输入你想写的主题/), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
