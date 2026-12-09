import { describe, expect, it } from 'vitest';
import { validateEmail, validatePassword, validateTaskInput } from './validation';

describe('validateEmail', () => {
  it('accepts valid emails', () => {
    expect(validateEmail('Alice@Example.com ')).toBeNull();
  });

  it('rejects empty or malformed emails', () => {
    expect(validateEmail('')).toBe('Email address is required.');
    expect(validateEmail('not-an-email')).toBe('Please enter a valid email address.');
  });
});

describe('validatePassword', () => {
  it('requires at least 6 characters', () => {
    expect(validatePassword('12345')).toBe('Password must be at least 6 characters.');
    expect(validatePassword('123456')).toBeNull();
  });
});

describe('validateTaskInput', () => {
  it('accepts a valid task payload', () => {
    const result = validateTaskInput({
      title: 'Prepare the launch checklist',
      description: 'Verify RLS policies before release',
      due_date: '2026-12-20',
      status: 'To do',
      priority: 'High',
    });
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual({});
  });

  it('rejects blank title and oversized description', () => {
    const result = validateTaskInput({
      title: '   ',
      description: 'x'.repeat(2001),
      due_date: 'invalid-date',
      status: 'To do',
      priority: 'Medium',
    });
    expect(result.valid).toBe(false);
    expect(result.errors.title).toBeDefined();
    expect(result.errors.description).toBeDefined();
    expect(result.errors.due_date).toBeDefined();
  });
});

