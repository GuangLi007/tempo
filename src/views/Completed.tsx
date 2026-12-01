import { useMemo, useState } from 'react'
import { addDays, format, isSameDay, startOfWeek } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { CheckCheck, ChevronDown, CircleCheck } from 'lucide-react'
import { usePlanner } from '../context/PlannerContext'
import type { Priority, Task } from '../types'
import { formatLongDate, toDate } from '../lib/dates'
import { TaskRow } from '../components/TaskRow'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'

type CompletedRange = 'all' | 'today' | 'week'

export function Completed() {
  const { tasks, projectMap, openTask } = usePlanner()
  const [priority, setPriority] = useState<Priority | 'all'>('all')
  const [range, setRange] = useState<CompletedRange>('all')
  const now = new Date()
  const weekFrom = startOfWeek(now, { weekStartsOn: 1 })

  const completedTasks = useMemo(
    () =>
      tasks
        .filter((task) => task.status === 'done' && task.completed_at)
        .slice()
        .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? '')),
    [tasks],
  )

  const filtered = completedTasks.filter((task) => {
    if (priority !== 'all' && task.priority !== priority) return false
    if (range === 'all') return true
    const completed = toDate(task.completed_at)
    if (!completed) return false
    if (range === 'today') return isSameDay(completed, now)
    return completed >= weekFrom && completed <= addDays(weekFrom, 7)
  })

  const groups = useMemo(() => {
    const map = new Map<string, Task[]>()
    for (const task of filtered) {
      const key = format(toDate(task.completed_at) ?? now, 'yyyy-MM-dd')
      const list = map.get(key) ?? []
      list.push(task)
      map.set(key, list)
    }
    return Array.from(map.entries()).sort(([a], [b]) => b.localeCompare(a))
  }, [filtered])

  const thisWeekDone = completedTasks.filter((task) => {
    const completed = toDate(task.completed_at)
    return completed && completed >= weekFrom && completed <= addDays(weekFrom, 7)
  }).length
  const todayDone = completedTasks.filter((task) =>
    isSameDay(toDate(task.completed_at) ?? new Date(0), now),
  ).length

  return (
    <div className="page list-page">
      <PageHeader
        eyebrow={`${completedTasks.length} 项已完成`}
        title="已完成"
        description="记录你已经走了多远。点击任务左侧的圆圈，可以恢复为待办。"
      />

      <div className="completed-stats">
        <div className="completed-stat">
          <span className="completed-stat-icon">
            <CheckCheck size={16} />
          </span>
          <div>
            <strong>{todayDone}</strong>
            <span>今天完成</span>
          </div>
        </div>
        <div className="completed-stat">
          <span className="completed-stat-icon week">
            <CircleCheck size={16} />
          </span>
          <div>
            <strong>{thisWeekDone}</strong>
            <span>本周完成</span>
          </div>
        </div>
        <div className="completed-note">
          每一次勾选，都是朝着重要方向的一次微小推进。
        </div>
      </div>

      <div className="completed-toolbar">
        <div className="completed-range">
          {(['all', 'today', 'week'] as CompletedRange[]).map((item) => (
            <button
              key={item}
              type="button"
              className={range === item ? 'active' : ''}
              onClick={() => setRange(item)}
            >
              {item === 'all' ? '全部' : item === 'today' ? '今天' : '本周'}
            </button>
          ))}
        </div>
        <label className="select-shell filter-select">
          <select
            value={priority}
            onChange={(event) => setPriority(event.target.value as Priority | 'all')}
            aria-label="按优先级筛选"
          >
            <option value="all">所有优先级</option>
            <option value="high">高优先级</option>
            <option value="medium">中优先级</option>
            <option value="low">低优先级</option>
          </select>
          <ChevronDown size={12} className="select-chevron" />
        </label>
      </div>

      {groups.length === 0 ? (
        <EmptyState
          icon={<CircleCheck size={21} />}
          title="还没有已完成的任务"
          description="完成一项任务后，它会出现在这里。每一个小小的勾选都值得记录。"
        />
      ) : (
        <div className="completed-groups">
          {groups.map(([key, items]) => {
            const date = new Date(`${key}T00:00:00`)
            const label = isSameDay(date, now)
              ? `今天 · ${formatLongDate(now)}`
              : isSameDay(date, addDays(now, -1))
                ? '昨天'
                : format(date, 'M 月 d 日 EEEE', { locale: zhCN })
            return (
              <section key={key} className="completed-group">
                <div className="completed-group-header">
                  <span>{label}</span>
                  <span className="completed-group-count">{items.length}</span>
                </div>
                <div className="task-list bordered-list muted-list">
                  {items.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      project={task.project_id ? projectMap.get(task.project_id) : null}
                      onClick={() => openTask(task.id)}
                    />
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
