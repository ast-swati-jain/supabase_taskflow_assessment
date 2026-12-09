export const TASK_STATUSES = ['To do', 'In progress', 'Done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ['Low', 'Medium', 'High'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
}

export interface TaskShare {
  id: string;
  task_id: string;
  shared_with_user_id: string;
  shared_by_user_id: string;
  created_at: string;
  shared_with?: Profile | null;
}

export interface Task {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  created_at: string;
  updated_at: string;
  owner?: Profile | null;
  task_shares?: TaskShare[];
}

export interface CreateTaskInput {
  title: string;
  description?: string;
  due_date?: string | null;
  status: TaskStatus;
  priority: TaskPriority;
}

export interface UpdateTaskInput {
  title?: string;
  description?: string | null;
  due_date?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
}

export type OwnershipFilter = 'All' | 'Mine' | 'Shared';
export type StatusFilter = 'All' | TaskStatus;

