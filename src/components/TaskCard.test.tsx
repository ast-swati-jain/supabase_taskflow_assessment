import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TaskCard } from './TaskCard';
import type { Task } from '../types/database';

const baseTask: Task = {
  id: 'task-1',
  owner_id: 'owner-1',
  title: 'Prepare the launch checklist',
  description: 'Confirm database migrations and test sharing',
  due_date: '2026-12-20',
  status: 'To do',
  priority: 'High',
  created_at: '2026-12-09T00:00:00Z',
  updated_at: '2026-12-09T00:00:00Z',
  owner: {
    id: 'owner-1',
    email: 'owner@example.com',
    full_name: 'Owner User',
  },
  task_shares: [],
};

describe('TaskCard', () => {
  it('shows Edit, Share, and Delete controls for the task owner', () => {
    render(
      <TaskCard
        task={baseTask}
        currentUserId="owner-1"
        onStatusChange={vi.fn().mockResolvedValue(undefined)}
        onEdit={vi.fn()}
        onShare={vi.fn()}
        onDelete={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    expect(screen.getByText('Owner')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /share prepare the launch checklist/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /edit prepare the launch checklist/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /delete prepare the launch checklist/i })).toBeInTheDocument();
  });

  it('restricts invited collaborators to viewing and updating status only', async () => {
    const onStatusChange = vi.fn().mockResolvedValue(undefined);

    render(
      <TaskCard
        task={baseTask}
        currentUserId="teammate-2"
        onStatusChange={onStatusChange}
        onEdit={vi.fn()}
        onShare={vi.fn()}
        onDelete={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    expect(screen.getByText(/shared by owner@example\.com/i)).toBeInTheDocument();
    expect(screen.getByText(/status updates only/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /share/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();

    const select = screen.getByLabelText('Task status');
    fireEvent.change(select, { target: { value: 'In progress' } });
    await waitFor(() => {
      expect(onStatusChange).toHaveBeenCalledWith('task-1', 'In progress');
      expect(select).not.toBeDisabled();
    });
  });
});

