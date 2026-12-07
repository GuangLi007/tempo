import { getDB, notifyDataChanged } from './data/db';

export async function generateTestData() {
  const db = getDB();
  const count = await db.tasks.count();
  if (count > 0) return;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const t = (offsetDays: number, hours: number, minutes: number = 0) => {
    const d = new Date(today);
    d.setDate(d.getDate() + offsetDays);
    d.setHours(hours, minutes, 0, 0);
    return d.toISOString();
  };

  const project1 = {
    id: crypto.randomUUID(),
    user_id: 'local',
    name: 'Work',
    description: 'Work tasks',
    color: '#8b8cf0',
    sort_order: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    deleted_at: null,
    pending_sync: 0 as const,
  };

  await db.projects.put(project1);

  const tasks = [
    // 1. 无时间
    {
      id: crypto.randomUUID(),
      user_id: 'local',
      title: 'Buy milk',
      description: '',
      status: 'todo' as const,
      priority: 'medium' as const,
      project_id: project1.id,
      start_at: null,
      end_at: null,
      due_at: null,
      completed_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      deleted_at: null,
      pending_sync: 0 as const,
    },
    // 2. 有时间 (Today, 10:00 - 11:00)
    {
      id: crypto.randomUUID(),
      user_id: 'local',
      title: 'Morning Meeting',
      description: '',
      status: 'todo' as const,
      priority: 'high' as const,
      project_id: project1.id,
      start_at: t(0, 10, 0),
      end_at: t(0, 11, 0),
      due_at: null,
      completed_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      deleted_at: null,
      pending_sync: 0 as const,
    },
    // 3. 全天 (Today)
    {
      id: crypto.randomUUID(),
      user_id: 'local',
      title: 'Company Holiday',
      description: '',
      status: 'todo' as const,
      priority: 'low' as const,
      project_id: null,
      start_at: t(0, 0, 0),
      end_at: t(1, 0, 0),
      due_at: null,
      completed_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      deleted_at: null,
      pending_sync: 0 as const,
    },
    // 4. 跨天 (Today 20:00 - Tomorrow 10:00)
    {
      id: crypto.randomUUID(),
      user_id: 'local',
      title: 'Overnight deployment',
      description: '',
      status: 'todo' as const,
      priority: 'high' as const,
      project_id: project1.id,
      start_at: t(0, 20, 0),
      end_at: t(1, 10, 0),
      due_at: null,
      completed_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      deleted_at: null,
      pending_sync: 0 as const,
    },
    // 5. 多天 (Yesterday - Tomorrow)
    {
      id: crypto.randomUUID(),
      user_id: 'local',
      title: 'Conference',
      description: '',
      status: 'todo' as const,
      priority: 'medium' as const,
      project_id: project1.id,
      start_at: t(-1, 9, 0),
      end_at: t(1, 18, 0),
      due_at: null,
      completed_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      deleted_at: null,
      pending_sync: 0 as const,
    },
    // 6. 溢出任务1 (Today 14:00 - 15:00)
    {
      id: crypto.randomUUID(), user_id: 'local', title: 'Task 6', description: '', status: 'todo' as const, priority: 'low' as const, project_id: project1.id, start_at: t(0, 14, 0), end_at: t(0, 15, 0), due_at: null, completed_at: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null, pending_sync: 0 as const
    },
    // 7. 溢出任务2 (Today 15:00 - 16:00)
    {
      id: crypto.randomUUID(), user_id: 'local', title: 'Task 7', description: '', status: 'todo' as const, priority: 'low' as const, project_id: project1.id, start_at: t(0, 15, 0), end_at: t(0, 16, 0), due_at: null, completed_at: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null, pending_sync: 0 as const
    },
    // 8. 溢出任务3 (Today 16:00 - 17:00)
    {
      id: crypto.randomUUID(), user_id: 'local', title: 'Task 8', description: '', status: 'todo' as const, priority: 'low' as const, project_id: project1.id, start_at: t(0, 16, 0), end_at: t(0, 17, 0), due_at: null, completed_at: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null, pending_sync: 0 as const
    },
    // 9. 溢出任务4 (Today 17:00 - 18:00)
    {
      id: crypto.randomUUID(), user_id: 'local', title: 'Task 9', description: '', status: 'todo' as const, priority: 'low' as const, project_id: project1.id, start_at: t(0, 17, 0), end_at: t(0, 18, 0), due_at: null, completed_at: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null, pending_sync: 0 as const
    },
    // 10. 重叠事件1 (Today 12:00 - 13:00)
    {
      id: crypto.randomUUID(), user_id: 'local', title: 'Lunch A', description: '', status: 'todo' as const, priority: 'medium' as const, project_id: null, start_at: t(0, 12, 0), end_at: t(0, 13, 0), due_at: null, completed_at: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null, pending_sync: 0 as const
    },
    // 11. 重叠事件2 (Today 12:15 - 13:30)
    {
      id: crypto.randomUUID(), user_id: 'local', title: 'Lunch B', description: '', status: 'todo' as const, priority: 'high' as const, project_id: null, start_at: t(0, 12, 15), end_at: t(0, 13, 30), due_at: null, completed_at: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null, pending_sync: 0 as const
    },
    // 12. 重叠事件3 (Today 12:30 - 14:00)
    {
      id: crypto.randomUUID(), user_id: 'local', title: 'Lunch C', description: '', status: 'todo' as const, priority: 'low' as const, project_id: project1.id, start_at: t(0, 12, 30), end_at: t(0, 14, 0), due_at: null, completed_at: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null, pending_sync: 0 as const
    },
    // 13. 短时间跨度测试 (Today 13:00 - 13:15)
    {
      id: crypto.randomUUID(), user_id: 'local', title: 'Short sync', description: '', status: 'todo' as const, priority: 'low' as const, project_id: null, start_at: t(0, 13, 0), end_at: t(0, 13, 15), due_at: null, completed_at: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null, pending_sync: 0 as const
    }
  ];

  await db.tasks.bulkPut(tasks);
  notifyDataChanged();
  console.log('Test data generated.');
}
