import { ChevronDown, SlidersHorizontal } from 'lucide-react'
import type { Filters, Priority, TaskStatus } from '../types'
import { STATUS_META } from '../lib/constants'

export type DateFilter = 'all' | 'today' | 'week' | 'unscheduled' | 'overdue'

const DATE_LABELS: Record<DateFilter, string> = {
  all: '全部日期',
  today: '今天',
  week: '本周',
  unscheduled: '未安排',
  overdue: '已逾期',
}

const STATUS_OPTIONS: Array<TaskStatus | 'all'> = ['all', 'todo', 'in_progress', 'done']

export function FilterBar({
  filters,
  onFiltersChange,
  dateFilter,
  onDateFilterChange,
  counts,
  hideDate = false,
}: {
  filters: Filters
  onFiltersChange: (next: Filters) => void
  dateFilter: DateFilter
  onDateFilterChange: (next: DateFilter) => void
  counts: Record<TaskStatus | 'all', number>
  hideDate?: boolean
}) {
  return (
    <div className="filter-bar">
      <div className="filter-statuses" role="tablist" aria-label="按状态筛选">
        {STATUS_OPTIONS.map((status) => (
          <button
            key={status}
            type="button"
            role="tab"
            aria-selected={filters.status === status}
            className={`filter-tab${filters.status === status ? ' active' : ''}`}
            onClick={() => onFiltersChange({ ...filters, status })}
          >
            {status === 'all' ? '全部' : STATUS_META[status].label}
            <span className="filter-count">{counts[status]}</span>
          </button>
        ))}
      </div>

      <div className="filter-selects">
        <label className="select-shell filter-select">
          <SlidersHorizontal size={13} />
          <select
            aria-label="按优先级筛选"
            value={filters.priority}
            onChange={(event) =>
              onFiltersChange({
                ...filters,
                priority: event.target.value as Priority | 'all',
              })
            }
          >
            <option value="all">所有优先级</option>
            <option value="high">高优先级</option>
            <option value="medium">中优先级</option>
            <option value="low">低优先级</option>
          </select>
          <ChevronDown size={12} className="select-chevron" />
        </label>

        {!hideDate && (
          <label className="select-shell filter-select">
            <select
              aria-label="按日期筛选"
              value={dateFilter}
              onChange={(event) =>
                onDateFilterChange(event.target.value as DateFilter)
              }
            >
              {Object.entries(DATE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <ChevronDown size={12} className="select-chevron" />
          </label>
        )}
      </div>
    </div>
  )
}
