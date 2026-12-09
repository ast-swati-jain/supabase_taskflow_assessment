import { useEffect, useState, type FormEvent } from 'react';
import { Trash2, UserPlus, X } from 'lucide-react';
import type { Task } from '../types/database';
import { validateEmail } from '../lib/validation';

interface ShareTaskModalProps {
  task: Task | null;
  onClose: () => void;
  onShare: (taskId: string, email: string) => Promise<void>;
  onRemoveShare: (shareId: string) => Promise<void>;
}

export function ShareTaskModal({ task, onClose, onShare, onRemoveShare }: ShareTaskModalProps) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  useEffect(() => {
    setEmail('');
    setError(null);
    setSubmitting(false);
    setRemovingId(null);
  }, [task?.id]);

  if (!task) return null;

  const shares = task.task_shares ?? [];

  async function handleShareSubmit(e: FormEvent) {
    e.preventDefault();
    if (!task) return;
    setError(null);

    const emailErr = validateEmail(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }

    setSubmitting(true);
    try {
      await onShare(task.id, email);
      setEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to share task.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemove(shareId: string) {
    setError(null);
    setRemovingId(shareId);
    try {
      await onRemoveShare(shareId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove collaborator.');
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h2 id="share-modal-title" className="text-lg font-semibold text-slate-900">
              Share task
            </h2>
            <p className="text-xs text-slate-500 truncate max-w-xs">{task.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            Invited teammates can view this task and update its status. Only you (the owner) can
            edit details, manage sharing, or delete the task.
          </p>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleShareSubmit} className="flex gap-2" noValidate>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="teammate@company.com"
              aria-label="Teammate email"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60 transition"
            >
              <UserPlus className="h-4 w-4" />
              {submitting ? 'Adding...' : 'Invite'}
            </button>
          </form>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Shared with ({shares.length})
            </h3>
            {shares.length === 0 ? (
              <p className="text-sm text-slate-500 italic">Not shared with anyone yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {shares.map((share) => (
                  <li
                    key={share.id}
                    className="flex items-center justify-between px-3 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 truncate">
                        {share.shared_with?.full_name || share.shared_with?.email || 'Teammate'}
                      </p>
                      {share.shared_with?.email && (
                        <p className="text-xs text-slate-500 truncate">{share.shared_with.email}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemove(share.id)}
                      disabled={removingId === share.id}
                      title="Revoke access"
                      aria-label={`Revoke ${share.shared_with?.email ?? 'collaborator'}`}
                      className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {removingId === share.id ? 'Revoking...' : 'Revoke'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

