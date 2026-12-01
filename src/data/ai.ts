import type { Project, Task } from '../types'
import type { AiOperation, AiPlan } from '../lib/ai'
import { createTask, deleteTask, updateTask } from './models'

export interface AiPlanIssue {
  index: number
  message: string
}

export interface AiResolvedOperation {
  operation: AiOperation
  projectId: string | null
}

export interface AiPlanValidation {
  resolved: AiResolvedOperation[]
  issues: AiPlanIssue[]
}

function resolveProjectId(
  operation: Pick<AiOperation, 'type'> & {
    project_id?: string | null
    project_name?: string
  },
  projects: Project[],
): string | null {
  if (operation.project_id) {
    if (projects.some((project) => project.id === operation.project_id)) {
      return operation.project_id
    }
  }
  if (operation.project_name) {
    const byName = projects.find(
      (project) =>
        project.name.toLocaleLowerCase() === operation.project_name!.toLocaleLowerCase(),
    )
    if (byName) return byName.id
  }
  return null
}

export function validateAiPlan(
  plan: AiPlan,
  tasks: Task[],
  projects: Project[],
): AiPlanValidation {
  const taskIds = new Set(tasks.map((task) => task.id))
  const issues: AiPlanIssue[] = []
  const resolved: AiResolvedOperation[] = []

  plan.operations.forEach((operation, index) => {
    if (operation.type === 'create') {
      resolved.push({
        operation,
        projectId: resolveProjectId(operation, projects),
      })
      return
    }
    if (!taskIds.has(operation.id)) {
      issues.push({ index, message: `找不到任务 ID：${operation.id}` })
      return
    }
    resolved.push({
      operation,
      projectId:
        operation.type === 'update'
          ? resolveProjectId(operation, projects)
          : null,
    })
  })

  return { resolved, issues }
}

export interface AiApplyResult {
  applied: number
  created: number
  updated: number
  completed: number
  deleted: number
}

export async function applyAiPlan(
  plan: AiPlan,
  tasks: Task[],
  projects: Project[],
): Promise<AiApplyResult> {
  const validation = validateAiPlan(plan, tasks, projects)
  if (validation.issues.length > 0) {
    throw new Error(validation.issues[0].message)
  }

  const result: AiApplyResult = {
    applied: 0,
    created: 0,
    updated: 0,
    completed: 0,
    deleted: 0,
  }

  for (const { operation, projectId } of validation.resolved) {
    if (operation.type === 'create') {
      await createTask({
        title: operation.title,
        description: operation.description,
        priority: operation.priority,
        project_id: projectId,
        start_at: operation.start_at,
        end_at: operation.end_at,
        due_at: operation.due_at,
      })
      result.created += 1
    } else if (operation.type === 'update') {
      await updateTask(operation.id, {
        ...('title' in operation ? { title: operation.title } : {}),
        ...('description' in operation ? { description: operation.description } : {}),
        ...('priority' in operation ? { priority: operation.priority } : {}),
        ...('project_id' in operation || 'project_name' in operation
          ? { project_id: projectId }
          : {}),
        ...('start_at' in operation ? { start_at: operation.start_at } : {}),
        ...('end_at' in operation ? { end_at: operation.end_at } : {}),
        ...('due_at' in operation ? { due_at: operation.due_at } : {}),
      })
      result.updated += 1
    } else if (operation.type === 'complete') {
      await updateTask(operation.id, { status: 'done' })
      result.completed += 1
    } else if (operation.type === 'delete') {
      await deleteTask(operation.id)
      result.deleted += 1
    }
    result.applied += 1
  }

  return result
}
