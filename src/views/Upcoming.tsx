import { useMemo, useState } from 'react'
import { addDays, format, startOfDay } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { CalendarClock, Plus } from 'lucide-react'
import { usePlanner } from '../context/PlannerContext'
import type { Filters, Task } from '../types'
import { applyFilters, countByStatus } from '../lib/taskFilters'
import { isTaskOnDay, toDate } from '../lib/dates'
import { FilterBar, type DateFilter } from '../components/FilterBar'
import { TaskRow } from '../components/TaskRow'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'

export function Upcoming() {
  const { tasks, projectMap, openTask, openQuickAdd } = usePlanner()
  const [filters, setFilters] = useState<Filters>({ status: 'all', priority: 'all' })
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')
  const now = new Date()
  const rangeStart = startOfDay(addDays(now, 1))
  const rangeEnd = startOfDay(addDays(now, 14))

  const upcomingTasks = useMemo(
    () =>
      tasks.filter((task) => {
        const start = toDate(task.start_at)
        const due = toDate(task.due_at)
        return [start, due].some(
          (date) => date && date >= rangeStart && date <= addDays(rangeEnd, 1),
        )
      }),
    [tasks],
  )

  const counts = countByStatus(
    upcomingTasks.filter(
      (task) => filters.priority === 'all' || task.priority === filters.priority,
    ),
  )
  const filtered = applyFilters(upcomingTasks, filters, 'all', now)

  const groups = useMemo(() => {
    const map = new Map<string, Task[]>()
    for (const task of filtered) {
      const anchor = toDate(task.start_at) ?? toDate(task.due_at)
      if (!anchor) continue
      const key = format(anchor, 'yyyy-MM-dd')
      const list = map.get(key) ?? []
      list.push(task)
      map.set(key, list)
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, items]) => ({
        key,
        date: new Date(`${key}T00:00:00`),
        items: items.slice().sort((a, b) => {
          if (a.status === 'done' && b.status !== 'done') return 1
          if (a.status !== 'done' && b.status === 'done') return -1
          return (a.start_at ?? a.due_at ?? '').localeCompare(b.start_at ?? b.due_at ?? '')
        }),
      }))
  }, [filtered])

  return (
    <div className="page list-page">
      <PageHeader
        eyebrow="未来 14 天"
        title="即将到来"
        description="提前看见接下来的安排，给重要的事情留出空间。"
      />

      <FilterBar
        filters={filters}
        onFiltersChange={setFilters}
        dateFilter={dateFilter}
        onDateFilterChange={setDateFilter}
        counts={counts}
        hideDate
      />

      {groups.length === 0 ? (
        <EmptyState
          icon={<CalendarClock size={21} />}
          title="接下来没有安排"
          description="未来两周还很空。提前安排一件想做的事，会让时间更有方向。"
          action={
            <button
              type="button"
              className="button secondary small"
              onClick={() => openQuickAdd()}
            >
              <Plus size={14} />
              添加任务
            </button>
          }
        />
      ) : (
        <div className="upcoming-groups">
          {groups.map(({ key, date, items }) => {
            const isTomorrow =
              format(date, 'yyyy-MM-dd') === format(addDays(now, 1), 'yyyy-MM-dd')
            return (
              <section className="upcoming-group" key={key}>
                <div className="upcoming-group-header">
                  <div className="upcoming-group-date">
                    <strong>{isTomorrow ? '明天' : format(date, 'M 月 d 日', { locale: zhCN })}</strong>
                    <span>{format(date, 'EEEE', { locale: zhCN })}</span>
                  </div>
                  <span className="upcoming-group-line" />
                  <span className="upcoming-group-count">{items.length} 项</span>
                </div>
                <div className="task-list bordered-list">
                  {items.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      project={task.project_id ? projectMap.get(task.project_id) : null}
                      showDate={!isTaskOnDay(task, date)}
                      onClick={() => openTask(task.id)}
                    />
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      )}

      <button type="button" className="add-task-inline" onClick={() => openQuickAdd()}>
        <Plus size={15} />
        添加任务
        <kbd>N</kbd>
      </button>
    </div>
  )
}
