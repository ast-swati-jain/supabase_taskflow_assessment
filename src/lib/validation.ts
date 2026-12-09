import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type CreateTaskInput,
  type TaskPriority,
  type TaskStatus,
} from '../types/database';

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateEmail(email: string): string | null {
  const normalized = normalizeEmail(email);
  if (!normalized) {
    return 'Email address is required.';
  }
  if (!EMAIL_REGEX.test(normalized)) {
    return 'Please enter a valid email address.';
  }
  return null;
}

export function validatePassword(password: string): string | null {
  if (!password) {
    return 'Password is required.';
  }
  if (password.length < 6) {
    return 'Password must be at least 6 characters.';
  }
  return null;
}

export function isTaskStatus(value: string): value is TaskStatus {
  return (TASK_STATUSES as readonly string[]).includes(value);
}

export function isTaskPriority(value: string): value is TaskPriority {
  return (TASK_PRIORITIES as readonly string[]).includes(value);
}

export function validateTaskInput(input: CreateTaskInput): ValidationResult {
  const errors: Record<string, string> = {};
  const trimmedTitle = input.title.trim();

  if (!trimmedTitle) {
    errors.title = 'Task title is required.';
  } else if (trimmedTitle.length > 200) {
    errors.title = 'Task title must be 200 characters or fewer.';
  }

  if (input.description && input.description.length > 2000) {
    errors.description = 'Description must be 2000 characters or fewer.';
  }

  if (input.due_date) {
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(input.due_date);
    if (!parsed || Number.isNaN(Date.parse(input.due_date))) {
      errors.due_date = 'Please provide a valid due date.';
    }
  }

  if (!isTaskStatus(input.status)) {
    errors.status = 'Invalid task status.';
  }

  if (!isTaskPriority(input.priority)) {
    errors.priority = 'Invalid task priority.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

