import { useMemo, useState } from 'react'
import type { JSX } from 'react'
import { useShallow } from 'zustand/react/shallow'
import type { RecentView as RecentViewEntry } from '@/types'
import { useNotesStore } from '@/store'
import { EmptyState } from '@/components/common/EmptyState'
import { IconClock, IconClose, IconDocument, IconSearch } from '@/components/common/Icon'
import { formatRelativeTime } from '@/utils/formatters'

/**
 * #11 正文摘要：列表项只显示标题时信息量太低，用户认不出哪篇是哪篇。
 * 剥掉 Markdown 记号后取前 90 字，够认人又不撑爆卡片。
 */
function extractExcerpt(content: string | undefined): string {
  if (!content) return ''
  const plain = content
    .replace(/```[\s\S]*?```/g, ' ') // 代码块整段去掉（对认文档没帮助且占位）
    .replace(/^#{1,6}\s+/gm, '') // 标题记号
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '') // 图片
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // 链接留文字
    .replace(/[*_`>|]/g, '') // 强调/引用/表格记号
    .replace(/\s+/g, ' ')
    .trim()
  return plain.length > 90 ? `${plain.slice(0, 90)}…` : plain
}

interface RecentViewProps {
  recentViews: RecentViewEntry[]
  onViewDoc: (notebookId: string, docId: string) => void
  /** 空态引导：去文档树打开一篇（打开即进入最近列表） */
  onGoToDocs?: () => void
}

/**
 * 跨知识库「最近编辑」视图。
 *
 * 背景：`recentViews` 一直由 App 维护并持久化（最近 50 条，按浏览顺序），
 * 但此前只被开始页取了前几条展示，没有地方能完整查看 —— 数据早就有了，
 * 缺的是一个入口。这里把它做成独立视图：跨库、按最近打开排序、可搜索。
 *
 * 注意：列表里的文档可能已被删除或移动，因此渲染前要按 id 校验存在性，
 * 否则会点出一篇"幽灵文档"。
 */
export default function RecentView({ recentViews, onViewDoc, onGoToDocs }: RecentViewProps): JSX.Element {
  const [searchQuery, setSearchQuery] = useState('')
  const { notebooks, activeDocId } = useNotesStore(useShallow((s) => ({
    notebooks: s.notebooks,
    activeDocId: s.activeDocId,
  })))

  /** id → 文档与所属知识库；一次建表，避免每条最近记录都线性查找 */
  const lookup = useMemo(() => {
    const map = new Map<string, { docId: string; title: string; notebookId: string; notebookTitle: string; updatedAt: string; excerpt: string }>()
    for (const notebook of notebooks) {
      for (const doc of notebook.docs) {
        map.set(`${notebook.id}:${doc.id}`, {
          docId: doc.id,
          title: doc.title || '未命名文档',
          notebookId: notebook.id,
          notebookTitle: notebook.title,
          updatedAt: doc.updatedAt,
          excerpt: extractExcerpt(doc.content),
        })
      }
    }
    return map
  }, [notebooks])

  /** 过滤掉已删除的文档（recentViews 是持久化的历史，不保证仍然有效） */
  const items = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    const resolved: {
      key: string
      docId: string
      notebookId: string
      title: string
      notebookTitle: string
      updatedAt: string
      viewedAt: string
      excerpt: string
    }[] = []

    for (const view of recentViews) {
      const hit = lookup.get(`${view.notebookId}:${view.docId}`)
      if (!hit) continue
      if (query && !hit.title.toLowerCase().includes(query) && !hit.notebookTitle.toLowerCase().includes(query)) {
        continue
      }
      resolved.push({ key: `${view.notebookId}:${view.docId}`, viewedAt: view.viewedAt, ...hit })
    }
    return resolved
  }, [recentViews, lookup, searchQuery])

  const handleOpen = (notebookId: string, docId: string): void => {
    onViewDoc(notebookId, docId)
  }

  /**
   * #2 按浏览时间分组：列表页最有效的视觉锚点 —— 平铺的 N 行看不出
   * 「今天 / 本周 / 更早」的时间结构，用户只能逐行读时间戳。
   * 分组用 viewedAt（最近打开时间），与列表的排序依据一致。
   */
  const grouped = useMemo(() => {
    const now = new Date()
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    const startOfYesterday = startOfToday - 86400000
    const startOfWeek = startOfToday - 6 * 86400000
    const startOfMonth = startOfToday - 29 * 86400000

    const groups: { label: string; items: typeof items }[] = []
    const order = ['今天', '昨天', '本周', '本月', '更早']
    const bucket = new Map<string, typeof items>()

    for (const item of items) {
      const t = new Date(item.viewedAt).getTime()
      const label =
        t >= startOfToday ? '今天'
        : t >= startOfYesterday ? '昨天'
        : t >= startOfWeek ? '本周'
        : t >= startOfMonth ? '本月'
        : '更早'
      const list = bucket.get(label)
      if (list) list.push(item)
      else bucket.set(label, [item])
    }

    for (const label of order) {
      const list = bucket.get(label)
      if (list && list.length > 0) groups.push({ label, items: list })
    }
    return groups
  }, [items])

  return (
    <main className="editor-panel">
      <div className="trash-panel">
        <div className="trash-header">
          <h2><IconClock size={20} /> 最近编辑</h2>
          <span className="trash-hint">
            {recentViews.length > 0
              ? `跨知识库，按最近打开排序（保留最近 ${recentViews.length} 条）`
              : '打开过的文档会出现在这里'}
          </span>
          {items.length > 0 && (
            <div className="trash-search">
              <input
                type="text"
                className="trash-search-input"
                placeholder="搜索最近文档…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="搜索最近文档"
              />
            </div>
          )}
        </div>

        {items.length === 0 ? (
          recentViews.length === 0 ? (
            <EmptyState
              icon={<IconClock size={32} />}
              title="还没有浏览记录"
              description="打开任意一篇文档，它就会出现在这里，方便快速回到刚才的位置"
              actions={
                onGoToDocs
                  ? [{ label: '去打开一篇文档', icon: <IconDocument size={14} />, variant: 'primary', onClick: onGoToDocs }]
                  // 显式空数组：没有 onGoToDocs 回调时无出口可给（而非省略整个字段）
                  : []
              }
            />
          ) : (
            <EmptyState
              icon={<IconSearch size={32} />}
              title="没有匹配的文档"
              description={`最近记录里没有包含「${searchQuery.trim()}」的文档`}
              actions={[{ label: '清除搜索', icon: <IconClose size={14} />, variant: 'secondary', onClick: () => setSearchQuery('') }]}
            />
          )
        ) : (
          <div className="recent-list">
            {grouped.map((group) => (
              <section key={group.label} className="recent-group">
                <h3 className="recent-group-title">
                  <span>{group.label}</span>
                  <span className="recent-group-count">{group.items.length}</span>
                </h3>
                {group.items.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={`recent-item ${activeDocId === item.docId ? 'active' : ''}`}
                    onClick={() => handleOpen(item.notebookId, item.docId)}
                    title={`${item.notebookTitle} › ${item.title}`}
                  >
                    <span className="recent-item-icon" aria-hidden="true"><IconDocument size={16} /></span>
                    <span className="recent-item-main">
                      <span className="recent-item-title">{item.title}</span>
                      {item.excerpt && (
                        <span className="recent-item-excerpt">{item.excerpt}</span>
                      )}
                      <span className="recent-item-meta">
                        {item.notebookTitle} · 打开于 {formatRelativeTime(item.viewedAt)}
                      </span>
                    </span>
                    <span className="recent-item-time">{formatRelativeTime(item.updatedAt)}</span>
                  </button>
                ))}
              </section>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}
