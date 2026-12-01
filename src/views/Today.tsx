import { useMemo, useState } from 'react'
import { CalendarDays, Check, Plus, Sun } from 'lucide-react'
import { usePlanner } from '../context/PlannerContext'
import type { Filters, Task } from '../types'
import { applyFilters, countByStatus } from '../lib/taskFilters'
import {
  formatLongDate,
  formatTime,
  isTaskOnDay,
  toDate,
} from '../lib/dates'
import { FilterBar, type DateFilter } from '../components/FilterBar'
import { TaskRow } from '../components/TaskRow'
import { EmptyState } from '../components/EmptyState'

type Bucket = '上午' | '下午' | '晚上' | '其他'

function bucketFor(task: Task): Bucket {
  const date = toDate(task.start_at) ?? toDate(task.due_at)
  if (!date) return '其他'
  const hour = date.getHours()
  if (hour < 12) return '上午'
  if (hour < 18) return '下午'
  return '晚上'
}

const BUCKETS: Bucket[] = ['上午', '下午', '晚上', '其他']

export function Today() {
  const { tasks, projectMap, openTask, openQuickAdd } = usePlanner()
  const now = new Date()
  const [filters, setFilters] = useState<Filters>({ status: 'all', priority: 'all' })
  const [dateFilter, setDateFilter] = useState<DateFilter>('today')

  const todayTasks = useMemo(
    () =>
      tasks
        .filter((task) => isTaskOnDay(task, now))
        .slice()
        .sort((a, b) => {
          if (a.status === 'done' && b.status !== 'done') return 1
          if (a.status !== 'done' && b.status === 'done') return -1
          return (a.start_at ?? a.due_at ?? '9999').localeCompare(
            b.start_at ?? b.due_at ?? '9999',
          )
        }),
    [tasks],
  )

  const counts = countByStatus(
    todayTasks.filter(
      (task) => filters.priority === 'all' || task.priority === filters.priority,
    ),
  )
  const filtered = applyFilters(todayTasks, filters, 'today', now)
  const doneCount = todayTasks.filter((task) => task.status === 'done').length
  const rate = todayTasks.length ? Math.round((doneCount / todayTasks.length) * 100) : 0

  const groups = BUCKETS.map((bucket) => ({
    bucket,
    items: filtered.filter((task) => bucketFor(task) === bucket),
  })).filter((group) => group.items.length > 0)

  return (
    <div className="page list-page">
      <header className="today-header">
        <div>
          <div className="eyebrow">{formatLongDate(now)}</div>
          <h1 className="today-title">
            今天<span className="title-period">。</span>
          </h1>
          <p className="today-subtitle">
            {todayTasks.length
              ? `共 ${todayTasks.length} 项安排，${doneCount ? `已完成 ${doneCount} 项` : '从最重要的一项开始'}。`
              : '把注意力留给真正重要的事。'}
          </p>
        </div>
        <div className="today-progress-card">
          <div className="today-progress-top">
            <span>
              <Sun size={15} />
              今日进度
            </span>
            <strong>{rate}%</strong>
          </div>
          <div className="today-progress-track">
            <span style={{ width: `${rate}%` }} />
          </div>
          <div className="today-progress-bottom">
            <span>
              <Check size={12} /> {doneCount} 已完成
            </span>
            <span>{todayTasks.length - doneCount} 待完成</span>
          </div>
        </div>
      </header>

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
          icon={<CalendarDays size={21} />}
          title={todayTasks.length ? '没有符合条件的任务' : '今天还没有安排'}
          description={
            todayTasks.length
              ? '试试切换上方筛选条件，或添加一项新的任务。'
              : '给今天留一点空间。添加一件真正重要的小事，然后开始。'
          }
          action={
            <button
              type="button"
              className="button primary small"
              onClick={() => openQuickAdd({ date: new Date().toISOString().slice(0, 10) })}
            >
              <Plus size={14} />
              添加今天的任务
            </button>
          }
        />
      ) : (
        <div className="task-groups">
          {groups.map((group) => (
            <section className="task-group" key={group.bucket}>
              <div className="task-group-header">
                <span>{group.bucket}</span>
                <span className="task-group-count">{group.items.length}</span>
                {group.items.length > 0 && group.bucket !== '其他' && (
                  <span className="task-group-time">
                    {formatTime(group.items[0].start_at ?? group.items[0].due_at)}
                  </span>
                )}
              </div>
              <div className="task-list">
                {group.items.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    project={task.project_id ? projectMap.get(task.project_id) : null}
                    onClick={() => openTask(task.id)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <button
        type="button"
        className="add-task-inline"
        onClick={() => openQuickAdd({ date: new Date().toISOString().slice(0, 10) })}
      >
        <Plus size={15} />
        添加任务
        <kbd>N</kbd>
      </button>
    </div>
  )
}
