import { useMemo, useState } from 'react'
import { Inbox as InboxIcon, Plus } from 'lucide-react'
import { usePlanner } from '../context/PlannerContext'
import type { Filters, Priority } from '../types'
import { applyFilters, countByStatus } from '../lib/taskFilters'
import { FilterBar, type DateFilter } from '../components/FilterBar'
import { TaskRow } from '../components/TaskRow'
import { EmptyState } from '../components/EmptyState'
import { PageHeader } from '../components/PageHeader'

const PRIORITY_ORDER: Record<Priority, number> = { high: 0, medium: 1, low: 2 }

export function Inbox() {
  const { tasks, openTask, openQuickAdd } = usePlanner()
  const [filters, setFilters] = useState<Filters>({ status: 'all', priority: 'all' })
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')

  const inboxTasks = useMemo(
    () =>
      tasks
        .filter((task) => !task.project_id)
        .slice()
        .sort((a, b) => {
          if (a.status === 'done' && b.status !== 'done') return 1
          if (a.status !== 'done' && b.status === 'done') return -1
          if (a.priority !== b.priority)
            return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
          return (a.start_at ?? a.due_at ?? '9999').localeCompare(
            b.start_at ?? b.due_at ?? '9999',
          )
        }),
    [tasks],
  )

  const counts = countByStatus(
    applyFilters(inboxTasks, { ...filters, status: 'all' }, dateFilter),
  )
  const filtered = applyFilters(inboxTasks, filters, dateFilter)

  return (
    <div className="page list-page">
      <PageHeader
        eyebrow="项目之外"
        title="未归类"
        description="还没有归入任何项目的任务，会先安静地待在这里。"
      />

      <FilterBar
        filters={filters}
        onFiltersChange={setFilters}
        dateFilter={dateFilter}
        onDateFilterChange={setDateFilter}
        counts={counts}
      />

      {filtered.length === 0 ? (
        <EmptyState
          icon={<InboxIcon size={21} />}
          title={inboxTasks.length ? '没有符合条件的任务' : '没有未归类的任务'}
          description={
            inboxTasks.length
              ? '换个筛选条件看看，或者记录一件新的事。'
              : '所有任务都已经归入项目。随手记下的新任务会先出现在这里。'
          }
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
        <div className="task-list bordered-list">
          {filtered.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              showProject={false}
              showDate
              onClick={() => openTask(task.id)}
            />
          ))}
        </div>
      )}

      <button type="button" className="add-task-inline" onClick={() => openQuickAdd()}>
        <Plus size={15} />
        捕捉一个想法
        <kbd>N</kbd>
      </button>
    </div>
  )
}
