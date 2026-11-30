import { describe, it, expect, vi, afterEach } from 'vitest'
import { render } from '@testing-library/react'

import { AiOptionIcon } from '@/components/ai/aiOptionIcon'
import type { AiIconName } from '@/services/ai/prompts'
import { OPTIMIZE_ACTIONS, WRITING_STYLES } from '@/services/ai/prompts'

/**
 * AiOptionIcon 是「数据层存 id、组件层选图形」的映射层：
 * 9 种 AiIconName 都必须落到真实 SVG，选项常量引用的 id 也不许指向空映射。
 */

const ALL_NAMES: AiIconName[] = [
  'document',
  'comment',
  'settings',
  'image',
  'book',
  'sparkle',
  'edit',
  'chart',
  'archive',
]

afterEach(() => {
  vi.restoreAllMocks()
})

describe('AiOptionIcon - 图标映射', () => {
  it('9 种 name 都渲染出唯一 SVG 图标', () => {
    for (const name of ALL_NAMES) {
      const { container, unmount } = render(<AiOptionIcon name={name} />)
      const svg = container.querySelector('svg')
      expect(svg, `name=${name} 应渲染出 svg`).not.toBeNull()
      expect(container.childElementCount, `name=${name} 应只有一个根元素`).toBe(1)
      unmount()
    }
  })

  it('不同 name 渲染的图形互不相同（映射没有重复贴错）', () => {
    const rendered = ALL_NAMES.map((name) => {
      const { container, unmount } = render(<AiOptionIcon name={name} />)
      const html = container.innerHTML
      unmount()
      return html
    })
    expect(new Set(rendered).size).toBe(ALL_NAMES.length)
  })

  it('风格/动作选项常量引用的图标 id 全部可渲染', () => {
    const icons = [...WRITING_STYLES, ...OPTIMIZE_ACTIONS].map((option) => option.icon)
    expect(icons.length).toBeGreaterThan(0)
    for (const name of icons) {
      const { container, unmount } = render(<AiOptionIcon name={name} />)
      expect(container.querySelector('svg'), `选项图标 id=${name} 应渲染出 svg`).not.toBeNull()
      unmount()
    }
  })

  it('无效 name 不崩溃，渲染为空（没有残缺图标）', () => {
    // 映射表 miss 时组件返回 undefined；React 19 将其渲染为空而不抛错。
    // 真正的防线是 TS：name 的类型 AiIconName 编译期即挡住无效 id，这里只兜运行时全。
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const rendered = render(<AiOptionIcon name={'不存在的图标' as AiIconName} />)
    expect(rendered.container.innerHTML).toBe('')
    consoleError.mockRestore()
  })
})
