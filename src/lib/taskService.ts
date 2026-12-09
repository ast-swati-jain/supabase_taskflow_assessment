import { requireSupabase } from './supabase';
import { normalizeEmail, validateEmail, validateTaskInput } from './validation';
import type {
  CreateTaskInput,
  Profile,
  StatusFilter,
  Task,
  TaskShare,
  TaskStatus,
  UpdateTaskInput,
} from '../types/database';

const TASK_SELECT = `
  id,
  owner_id,
  title,
  description,
  due_date,
  status,
  priority,
  created_at,
  updated_at,
  owner:profiles!owner_id(id, email, full_name),
  task_shares(
    id,
    task_id,
    shared_with_user_id,
    shared_by_user_id,
    created_at,
    shared_with:profiles!shared_with_user_id(id, email, full_name)
  )
`;

function formatSupabaseError(error: { message: string; code?: string }): Error {
  if (error.code === '42501') {
    return new Error(error.message || 'You do not have permission to perform this action.');
  }
  if (error.code === '23505') {
    return new Error('This task is already shared with that user.');
  }
  return new Error(error.message || 'An unexpected database error occurred.');
}

export async function fetchTasks(statusFilter: StatusFilter = 'All'): Promise<Task[]> {
  const client = requireSupabase();
  let query = client
    .from('tasks')
    .select(TASK_SELECT)
    .order('created_at', { ascending: false });

  if (statusFilter !== 'All') {
    query = query.eq('status', statusFilter);
  }

  const { data, error } = await query;
  if (error) {
    throw formatSupabaseError(error);
  }
  return (data ?? []) as unknown as Task[];
}

export async function createTask(input: CreateTaskInput, ownerId: string): Promise<Task> {
  const validation = validateTaskInput(input);
  if (!validation.valid) {
    const firstError = Object.values(validation.errors)[0];
    throw new Error(firstError);
  }

  const client = requireSupabase();
  const payload = {
    owner_id: ownerId,
    title: input.title.trim(),
    description: input.description?.trim() ? input.description.trim() : null,
    due_date: input.due_date || null,
    status: input.status,
    priority: input.priority,
  };

  const { data, error } = await client
    .from('tasks')
    .insert(payload)
    .select(TASK_SELECT)
    .single();

  if (error) {
    throw formatSupabaseError(error);
  }
  return data as unknown as Task;
}

export async function updateTaskDetails(taskId: string, updates: UpdateTaskInput): Promise<Task> {
  if (updates.title !== undefined) {
    const trimmed = updates.title.trim();
    if (!trimmed) {
      throw new Error('Task title is required.');
    }
    if (trimmed.length > 200) {
      throw new Error('Task title must be 200 characters or fewer.');
    }
  }

  if (updates.description !== undefined && updates.description !== null && updates.description.length > 2000) {
    throw new Error('Description must be 2000 characters or fewer.');
  }

  const client = requireSupabase();
  const payload: UpdateTaskInput = {};
  if (updates.title !== undefined) payload.title = updates.title.trim();
  if (updates.description !== undefined) {
    payload.description = updates.description?.trim() ? updates.description.trim() : null;
  }
  if (updates.due_date !== undefined) payload.due_date = updates.due_date || null;
  if (updates.status !== undefined) payload.status = updates.status;
  if (updates.priority !== undefined) payload.priority = updates.priority;

  const { data, error } = await client
    .from('tasks')
    .update(payload)
    .eq('id', taskId)
    .select(TASK_SELECT)
    .single();

  if (error) {
    throw formatSupabaseError(error);
  }
  return data as unknown as Task;
}

export async function updateTaskStatus(taskId: string, status: TaskStatus): Promise<Task> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('tasks')
    .update({ status })
    .eq('id', taskId)
    .select(TASK_SELECT)
    .single();

  if (error) {
    throw formatSupabaseError(error);
  }
  return data as unknown as Task;
}

export async function deleteTask(taskId: string): Promise<void> {
  const client = requireSupabase();
  const { error, count } = await client
    .from('tasks')
    .delete({ count: 'exact' })
    .eq('id', taskId);

  if (error) {
    throw formatSupabaseError(error);
  }
  if (count === 0) {
    throw new Error('Task not found or you do not have permission to delete it.');
  }
}

export async function findUserByEmail(email: string): Promise<Profile | null> {
  const emailError = validateEmail(email);
  if (emailError) {
    throw new Error(emailError);
  }

  const client = requireSupabase();
  const { data, error } = await client.rpc('find_user_by_email', {
    p_email: normalizeEmail(email),
  });

  if (error) {
    throw formatSupabaseError(error);
  }

  const rows = (data ?? []) as Profile[];
  return rows[0] ?? null;
}

export async function shareTaskWithEmail(
  taskId: string,
  recipientEmail: string,
  currentUserId: string,
): Promise<TaskShare> {
  const recipient = await findUserByEmail(recipientEmail);
  if (!recipient) {
    throw new Error('No registered user found with that email address.');
  }

  if (recipient.id === currentUserId) {
    throw new Error('You already own this task.');
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('task_shares')
    .insert({
      task_id: taskId,
      shared_with_user_id: recipient.id,
      shared_by_user_id: currentUserId,
    })
    .select(`
      id,
      task_id,
      shared_with_user_id,
      shared_by_user_id,
      created_at,
      shared_with:profiles!shared_with_user_id(id, email, full_name)
    `)
    .single();

  if (error) {
    throw formatSupabaseError(error);
  }
  return data as unknown as TaskShare;
}

export async function removeTaskShare(shareId: string): Promise<void> {
  const client = requireSupabase();
  const { error, count } = await client
    .from('task_shares')
    .delete({ count: 'exact' })
    .eq('id', shareId);

  if (error) {
    throw formatSupabaseError(error);
  }
  if (count === 0) {
    throw new Error('Share record not found or you do not have permission to remove it.');
  }
}

