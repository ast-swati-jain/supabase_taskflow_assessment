import { useState } from 'react';
import { Calendar, Edit2, Share2, Trash2, Users } from 'lucide-react';
import { TASK_STATUSES, type Task, type TaskPriority, type TaskStatus } from '../types/database';

interface TaskCardProps {
  task: Task;
  currentUserId: string;
  onStatusChange: (taskId: string, nextStatus: TaskStatus) => Promise<void>;
  onEdit: (task: Task) => void;
  onShare: (task: Task) => void;
  onDelete: (taskId: string) => Promise<void>;
}

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  Low: 'bg-slate-100 text-slate-700 border-slate-200',
  Medium: 'bg-amber-50 text-amber-800 border-amber-200',
  High: 'bg-rose-50 text-rose-700 border-rose-200',
};

const STATUS_STYLES: Record<TaskStatus, string> = {
  'To do': 'border-slate-300 bg-slate-50 text-slate-800',
  'In progress': 'border-indigo-300 bg-indigo-50 text-indigo-800',
  Done: 'border-emerald-300 bg-emerald-50 text-emerald-800',
};

export function TaskCard({
  task,
  currentUserId,
  onStatusChange,
  onEdit,
  onShare,
  onDelete,
}: TaskCardProps) {
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const isOwner = task.owner_id === currentUserId;
  const shareCount = task.task_shares?.length ?? 0;

  async function handleStatusSelect(nextStatus: TaskStatus) {
    if (nextStatus === task.status) return;
    setUpdatingStatus(true);
    try {
      await onStatusChange(task.id, nextStatus);
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await onDelete(task.id);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <article className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs hover:border-slate-300 transition">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${PRIORITY_STYLES[task.priority]}`}
            >
              {task.priority} priority
            </span>

            {isOwner ? (
              <span className="inline-flex items-center rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                Owner
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-xs font-medium text-sky-700">
                <Users className="h-3 w-3" />
                Shared by {task.owner?.email ?? 'teammate'}
              </span>
            )}

            {isOwner && shareCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                <Users className="h-3 w-3" />
                Shared with {shareCount}
              </span>
            )}
          </div>

          <h3
            className={`text-base font-semibold ${
              task.status === 'Done' ? 'line-through text-slate-400' : 'text-slate-900'
            }`}
          >
            {task.title}
          </h3>

          {task.description && (
            <p className="text-sm text-slate-600 whitespace-pre-line">{task.description}</p>
          )}

          {task.due_date && (
            <div className="inline-flex items-center gap-1.5 text-xs text-slate-500 pt-1">
              <Calendar className="h-3.5 w-3.5" />
              <span>Due {task.due_date}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap sm:flex-col items-center sm:items-end gap-2 shrink-0">
          <label className="sr-only" htmlFor={`status-${task.id}`}>
            Task status
          </label>
          <select
            id={`status-${task.id}`}
            value={task.status}
            disabled={updatingStatus}
            onChange={(e) => handleStatusSelect(e.target.value as TaskStatus)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60 ${STATUS_STYLES[task.status]}`}
          >
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {isOwner ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onShare(task)}
                title="Share task"
                aria-label={`Share ${task.title}`}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
              >
                <Share2 className="h-3.5 w-3.5" />
                Share
              </button>
              <button
                type="button"
                onClick={() => onEdit(task)}
                title="Edit task"
                aria-label={`Edit ${task.title}`}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
              >
                <Edit2 className="h-3.5 w-3.5" />
                Edit
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                title="Delete task"
                aria-label={`Delete ${task.title}`}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 transition"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deleting ? '...' : 'Delete'}
              </button>
            </div>
          ) : (
            <span className="text-[11px] text-slate-400">Status updates only</span>
          )}
        </div>
      </div>
    </article>
  );
}

