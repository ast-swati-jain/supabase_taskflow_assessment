import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckSquare, LogOut, Plus, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  createTask,
  deleteTask,
  fetchTasks,
  removeTaskShare,
  shareTaskWithEmail,
  updateTaskDetails,
  updateTaskStatus,
} from '../lib/taskService';
import {
  TASK_STATUSES,
  type CreateTaskInput,
  type OwnershipFilter,
  type StatusFilter,
  type Task,
  type TaskStatus,
} from '../types/database';
import { ShareTaskModal } from './ShareTaskModal';
import { TaskCard } from './TaskCard';
import { TaskFormModal } from './TaskFormModal';

const STATUS_FILTERS: StatusFilter[] = ['All', ...TASK_STATUSES];

export function Dashboard() {
  const { user, signOut } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [sharingTaskId, setSharingTaskId] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTasks(statusFilter);
      setTasks(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tasks.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const visibleTasks = useMemo(() => {
    if (!user) return [];
    if (ownershipFilter === 'Mine') {
      return tasks.filter((t) => t.owner_id === user.id);
    }
    if (ownershipFilter === 'Shared') {
      return tasks.filter((t) => t.owner_id !== user.id);
    }
    return tasks;
  }, [tasks, ownershipFilter, user]);

  const sharingTask = useMemo(
    () => tasks.find((t) => t.id === sharingTaskId) ?? null,
    [tasks, sharingTaskId],
  );

  async function handleSaveTask(input: CreateTaskInput, existingTaskId?: string) {
    if (!user) return;
    if (existingTaskId) {
      const updated = await updateTaskDetails(existingTaskId, input);
      setTasks((prev) => {
        const replaced = prev.map((t) => (t.id === updated.id ? updated : t));
        return statusFilter === 'All'
          ? replaced
          : replaced.filter((t) => t.status === statusFilter);
      });
    } else {
      const created = await createTask(input, user.id);
      if (statusFilter === 'All' || created.status === statusFilter) {
        setTasks((prev) => [created, ...prev]);
      } else {
        setStatusFilter('All');
      }
    }
  }

  async function handleStatusChange(taskId: string, nextStatus: TaskStatus) {
    setError(null);
    try {
      const updated = await updateTaskStatus(taskId, nextStatus);
      setTasks((prev) => {
        const replaced = prev.map((t) => (t.id === updated.id ? updated : t));
        return statusFilter === 'All'
          ? replaced
          : replaced.filter((t) => t.status === statusFilter);
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update task status.');
    }
  }

  async function handleDeleteTask(taskId: string) {
    setError(null);
    try {
      await deleteTask(taskId);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete task.');
    }
  }

  async function handleShareTask(taskId: string, email: string) {
    if (!user) return;
    const share = await shareTaskWithEmail(taskId, email, user.id);
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? { ...t, task_shares: [...(t.task_shares ?? []), share] }
          : t,
      ),
    );
  }

  async function handleRemoveShare(shareId: string) {
    await removeTaskShare(shareId);
    setTasks((prev) =>
      prev.map((t) => ({
        ...t,
        task_shares: (t.task_shares ?? []).filter((s) => s.id !== shareId),
      })),
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <CheckSquare className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-slate-900 leading-tight">TaskFlow</h1>
              <p className="text-xs text-slate-500">Signed in as {user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700 transition"
            >
              <Plus className="h-4 w-4" />
              New task
            </button>
            <button
              type="button"
              onClick={() => signOut()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <section className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
            {STATUS_FILTERS.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  statusFilter === status
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg bg-slate-100 p-1" role="group" aria-label="Filter by ownership">
              {(['All', 'Mine', 'Shared'] as OwnershipFilter[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setOwnershipFilter(tab)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    ownershipFilter === tab
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab === 'Mine' ? 'My tasks' : tab === 'Shared' ? 'Shared with me' : 'All'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={loadTasks}
              disabled={loading}
              title="Refresh tasks"
              aria-label="Refresh tasks"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-50 transition"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse"
              />
            ))}
          </div>
        ) : visibleTasks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <h2 className="text-base font-semibold text-slate-900">No tasks found</h2>
            <p className="mt-1 text-sm text-slate-500">
              {statusFilter !== 'All' || ownershipFilter !== 'All'
                ? 'Try clearing your filters or create a new task.'
                : 'Create your first task and share it with a teammate.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setFormOpen(true);
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 transition"
            >
              <Plus className="h-4 w-4" />
              Create task
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleTasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                currentUserId={user.id}
                onStatusChange={handleStatusChange}
                onEdit={(t) => {
                  setEditingTask(t);
                  setFormOpen(true);
                }}
                onShare={(t) => setSharingTaskId(t.id)}
                onDelete={handleDeleteTask}
              />
            ))}
          </div>
        )}
      </main>

      <TaskFormModal
        open={formOpen}
        initialTask={editingTask}
        onClose={() => {
          setFormOpen(false);
          setEditingTask(null);
        }}
        onSave={handleSaveTask}
      />

      <ShareTaskModal
        task={sharingTask}
        onClose={() => setSharingTaskId(null)}
        onShare={handleShareTask}
        onRemoveShare={handleRemoveShare}
      />
    </div>
  );
}

