import { addDays, addHours, startOfDay } from 'date-fns'
import type { Project, Task, TaskInput } from '../types'
import {
  getDB,
  getMeta,
  getSession,
  isCloudSession,
  notifyDataChanged,
  setMeta,
} from './db'

function at(dayOffset: number, hour: number, minute = 0): Date {
  return addHours(startOfDay(addDays(new Date(), dayOffset)), hour + minute / 60)
}

function makeTask(
  projects: Record<string, Project>,
  input: TaskInput & {
    start?: Date | null
    end?: Date | null
    due?: Date | null
    completed?: Date | null
    createdDaysAgo?: number
  },
): Task {
  const now = new Date()
  const created = addDays(now, -(input.createdDaysAgo ?? 1))
  const status = input.status ?? 'todo'
  return {
    id: crypto.randomUUID(),
    user_id: 'local',
    title: input.title ?? '未命名任务',
    description: input.description ?? '',
    status,
    priority: input.priority ?? 'medium',
    project_id: input.project_id ?? null,
    start_at: input.start ? input.start.toISOString() : null,
    end_at: input.end ? input.end.toISOString() : null,
    due_at: input.due ? input.due.toISOString() : null,
    completed_at:
      status === 'done' ? (input.completed ?? now).toISOString() : null,
    created_at: created.toISOString(),
    updated_at: now.toISOString(),
    deleted_at: null,
    pending_sync: 0,
  }
}

export async function seedIfEmpty(): Promise<void> {
  const db = getDB()
  const session = getSession()
  if (session.cloud) return
  const seeded = await getMeta('seed_initialized')
  const count = await db.tasks.count()
  if (seeded || count > 0) return

  const now = new Date()
  const projectRows: Project[] = [
    {
      id: crypto.randomUUID(),
      user_id: session.userId,
      name: '工作',
      description: '产品、协作与日常推进',
      color: '#8b8cf0',
      sort_order: 0,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
      deleted_at: null,
      pending_sync: 0,
    },
    {
      id: crypto.randomUUID(),
      user_id: session.userId,
      name: '学习',
      description: '阅读、课程与长期积累',
      color: '#64b5a3',
      sort_order: 1,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
      deleted_at: null,
      pending_sync: 0,
    },
    {
      id: crypto.randomUUID(),
      user_id: session.userId,
      name: '生活',
      description: '运动、家务与生活琐事',
      color: '#e0a06d',
      sort_order: 2,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
      deleted_at: null,
      pending_sync: 0,
    },
    {
      id: crypto.randomUUID(),
      user_id: session.userId,
      name: '个人项目',
      description: '想做的、正在做的事',
      color: '#ce8ccf',
      sort_order: 3,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
      deleted_at: null,
      pending_sync: 0,
    },
  ]

  const projects: Record<string, Project> = Object.fromEntries(
    projectRows.map((project) => [project.name, project]),
  )

  const tasks: Task[] = [
    makeTask(projects, {
      title: '梳理第四季度产品路线图',
      description:
        '把已确认的方向整理成一页路线图，标注每个阶段的核心目标和里程碑。\n\n重点：\n- 11 月：同步与协作体验\n- 12 月：移动端打磨\n- 1 月：回顾与规划',
      status: 'in_progress',
      priority: 'high',
      project_id: projects['工作'].id,
      start: at(0, 9),
      end: at(0, 10, 30),
      due: at(0, 18),
      createdDaysAgo: 3,
    }),
    makeTask(projects, {
      title: '与设计团队同步首页改版',
      description: '带上上周的可用性测试结论，确认信息层级和空状态方案。',
      status: 'todo',
      priority: 'high',
      project_id: projects['工作'].id,
      start: at(0, 11),
      end: at(0, 11, 45),
      createdDaysAgo: 2,
    }),
    makeTask(projects, {
      title: '回复客户邮件并确认交付时间',
      description: '',
      status: 'todo',
      priority: 'medium',
      project_id: projects['工作'].id,
      start: at(0, 11, 15),
      end: at(0, 11, 50),
      due: at(0, 13),
      createdDaysAgo: 1,
    }),
    makeTask(projects, {
      title: '阅读《Shape Up》第 4 章',
      description: '记录关于 appetite 和 scope hammering 的笔记。',
      status: 'todo',
      priority: 'medium',
      project_id: projects['学习'].id,
      start: at(0, 14),
      end: at(0, 15, 30),
      createdDaysAgo: 4,
    }),
    makeTask(projects, {
      title: '预约周末的羽毛球场地',
      description: '',
      status: 'todo',
      priority: 'low',
      project_id: projects['生活'].id,
      start: at(0, 16),
      end: at(0, 16, 30),
      due: at(0, 17),
      createdDaysAgo: 1,
    }),
    makeTask(projects, {
      title: '跑步 5 公里',
      description: '轻松跑，不追配速。',
      status: 'todo',
      priority: 'low',
      project_id: projects['生活'].id,
      start: at(0, 19),
      end: at(0, 20),
      createdDaysAgo: 2,
    }),
    makeTask(projects, {
      title: '梳理今日待办',
      description: '',
      status: 'done',
      priority: 'low',
      project_id: projects['个人项目'].id,
      start: at(0, 8, 15),
      end: at(0, 8, 45),
      completed: at(0, 8, 40),
      createdDaysAgo: 1,
    }),
    makeTask(projects, {
      title: '参加团队晨会',
      description: '',
      status: 'done',
      priority: 'medium',
      project_id: projects['工作'].id,
      start: at(0, 10),
      end: at(0, 10, 30),
      completed: at(0, 10, 35),
      createdDaysAgo: 3,
    }),
    makeTask(projects, {
      title: '更新项目周报',
      description: '补上本周的风险项和下周计划。',
      status: 'in_progress',
      priority: 'high',
      project_id: projects['工作'].id,
      due: at(-1, 18),
      createdDaysAgo: 6,
    }),
    makeTask(projects, {
      title: '准备设计评审材料',
      description: '整理三个方案的关键差异，准备一页对比图。',
      status: 'todo',
      priority: 'high',
      project_id: projects['工作'].id,
      start: at(1, 10),
      end: at(1, 12),
      due: at(1, 15),
      createdDaysAgo: 1,
    }),
    makeTask(projects, {
      title: '学习 TypeScript 类型体操',
      description: '完成第 3 组练习：Conditional Types。',
      status: 'todo',
      priority: 'medium',
      project_id: projects['学习'].id,
      start: at(1, 15),
      end: at(1, 16, 30),
      createdDaysAgo: 5,
    }),
    makeTask(projects, {
      title: '整理《纳瓦尔宝典》读书笔记',
      description: '',
      status: 'todo',
      priority: 'medium',
      project_id: projects['学习'].id,
      start: at(2, 9, 30),
      end: at(2, 11),
      createdDaysAgo: 7,
    }),
    makeTask(projects, {
      title: '给家里打电话',
      description: '',
      status: 'todo',
      priority: 'low',
      project_id: projects['生活'].id,
      due: at(2, 20),
      createdDaysAgo: 2,
    }),
    makeTask(projects, {
      title: '规划 12 月个人项目',
      description: '从三个想法里选一个，写下最小可交付版本。',
      status: 'todo',
      priority: 'medium',
      project_id: projects['个人项目'].id,
      due: at(4, 21),
      createdDaysAgo: 3,
    }),
    makeTask(projects, {
      title: '开始写年度回顾',
      description: '',
      status: 'todo',
      priority: 'low',
      project_id: projects['个人项目'].id,
      start: at(6, 15),
      end: at(6, 17),
      due: at(6, 22),
      createdDaysAgo: 4,
    }),
    makeTask(projects, {
      title: '更新简历与作品集',
      description: '',
      status: 'done',
      priority: 'medium',
      project_id: projects['工作'].id,
      completed: at(-1, 17),
      createdDaysAgo: 10,
    }),
    makeTask(projects, {
      title: '整理下周的阅读清单',
      description: '从待读列表里挑出三篇真正想读的文章。',
      status: 'todo',
      priority: 'low',
      start: at(3, 21),
      end: at(3, 21, 45),
      createdDaysAgo: 1,
    }),
  ]

  await db.transaction('rw', db.projects, db.tasks, db.meta, async () => {
    await db.projects.bulkAdd(projectRows)
    await db.tasks.bulkAdd(tasks)
    await db.meta.put({ key: 'seed_initialized', value: new Date().toISOString() })
  })
}

export async function resetDemoData(): Promise<void> {
  const db = getDB()
  await db.transaction('rw', db.projects, db.tasks, db.meta, async () => {
    await db.tasks.clear()
    await db.projects.clear()
    await db.meta.delete('seed_initialized')
  })
  await seedIfEmpty()
  notifyDataChanged()
}

export async function clearAllData(): Promise<void> {
  const db = getDB()
  if (isCloudSession()) {
    // In cloud mode keep tombstones so the deletion propagates to other devices
    // instead of the next pull resurrecting cleared rows.
    const now = new Date().toISOString()
    await db.transaction('rw', db.projects, db.tasks, db.meta, async () => {
      await db.tasks.toCollection().modify((task) => {
        task.deleted_at = now
        task.updated_at = now
        task.pending_sync = 1
      })
      await db.projects.toCollection().modify((project) => {
        project.deleted_at = now
        project.updated_at = now
        project.pending_sync = 1
      })
    })
  } else {
    await db.transaction('rw', db.projects, db.tasks, db.meta, async () => {
      await db.tasks.clear()
      await db.projects.clear()
    })
  }
  await setMeta('seed_initialized', new Date().toISOString())
  notifyDataChanged()
}
