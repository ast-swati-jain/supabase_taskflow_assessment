// @vitest-environment node
import 'dotenv/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const isConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseServiceRoleKey &&
    !supabaseUrl.includes('your-project-ref') &&
    !supabaseAnonKey.includes('your-supabase-anon-key') &&
    !supabaseServiceRoleKey.includes('your-supabase-service-role-key'),
);

function createAnonClient(): SupabaseClient {
  return createClient(supabaseUrl!, supabaseAnonKey!, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

describe.skipIf(!isConfigured)('Supabase RLS & Task Sharing Access Control', () => {
  let adminClient: SupabaseClient;
  let ownerClient: SupabaseClient;
  let teammateClient: SupabaseClient;
  let strangerClient: SupabaseClient;
  let unauthClient: SupabaseClient;

  let ownerId = '';
  let teammateId = '';
  let strangerId = '';
  let ownerEmail = '';
  let teammateEmail = '';
  let strangerEmail = '';
  let privateTaskId = '';
  let sharedTaskId = '';
  let shareRecordId = '';

  const runSuffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const testPassword = 'TestPassword123!';

  beforeAll(async () => {
    adminClient = createClient(supabaseUrl!, supabaseServiceRoleKey!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    ownerEmail = `rls-owner-${runSuffix}@example.com`;
    teammateEmail = `rls-teammate-${runSuffix}@example.com`;
    strangerEmail = `rls-stranger-${runSuffix}@example.com`;

    const [ownerRes, teammateRes, strangerRes] = await Promise.all([
      adminClient.auth.admin.createUser({
        email: ownerEmail,
        password: testPassword,
        email_confirm: true,
        user_metadata: { full_name: 'Owner User' },
      }),
      adminClient.auth.admin.createUser({
        email: teammateEmail,
        password: testPassword,
        email_confirm: true,
        user_metadata: { full_name: 'Teammate User' },
      }),
      adminClient.auth.admin.createUser({
        email: strangerEmail,
        password: testPassword,
        email_confirm: true,
        user_metadata: { full_name: 'Stranger User' },
      }),
    ]);

    if (ownerRes.error || !ownerRes.data.user) throw ownerRes.error ?? new Error('Failed to create owner');
    if (teammateRes.error || !teammateRes.data.user) throw teammateRes.error ?? new Error('Failed to create teammate');
    if (strangerRes.error || !strangerRes.data.user) throw strangerRes.error ?? new Error('Failed to create stranger');

    ownerId = ownerRes.data.user.id;
    teammateId = teammateRes.data.user.id;
    strangerId = strangerRes.data.user.id;

    ownerClient = createAnonClient();
    teammateClient = createAnonClient();
    strangerClient = createAnonClient();
    unauthClient = createAnonClient();

    const [signInOwner, signInTeammate, signInStranger] = await Promise.all([
      ownerClient.auth.signInWithPassword({ email: ownerEmail, password: testPassword }),
      teammateClient.auth.signInWithPassword({ email: teammateEmail, password: testPassword }),
      strangerClient.auth.signInWithPassword({ email: strangerEmail, password: testPassword }),
    ]);

    if (signInOwner.error) throw signInOwner.error;
    if (signInTeammate.error) throw signInTeammate.error;
    if (signInStranger.error) throw signInStranger.error;
  }, 30000);

  afterAll(async () => {
    if (!adminClient) return;
    await Promise.all([
      ownerId ? adminClient.auth.admin.deleteUser(ownerId) : Promise.resolve(),
      teammateId ? adminClient.auth.admin.deleteUser(teammateId) : Promise.resolve(),
      strangerId ? adminClient.auth.admin.deleteUser(strangerId) : Promise.resolve(),
    ]);
  }, 30000);

  it('blocks unauthenticated requests from reading or writing tasks', async () => {
    const readRes = await unauthClient.from('tasks').select('*');
    expect(readRes.data ?? []).toHaveLength(0);

    const insertRes = await unauthClient.from('tasks').insert({
      title: 'Anonymous task',
      status: 'To do',
      priority: 'Low',
    });
    expect(insertRes.error).not.toBeNull();
  });

  it('allows owner to create a private task and blocks other users from reading, updating, or deleting it', async () => {
    const createRes = await ownerClient
      .from('tasks')
      .insert({
        owner_id: ownerId,
        title: 'Owner private task',
        description: 'Secret launch details',
        status: 'To do',
        priority: 'High',
      })
      .select()
      .single();

    expect(createRes.error).toBeNull();
    expect(createRes.data).toBeTruthy();
    privateTaskId = createRes.data.id;

    // Teammate cannot read private task even by direct ID
    const teammateRead = await teammateClient
      .from('tasks')
      .select('*')
      .eq('id', privateTaskId);
    expect(teammateRead.error).toBeNull();
    expect(teammateRead.data).toHaveLength(0);

    // Teammate cannot update private task
    const teammateUpdate = await teammateClient
      .from('tasks')
      .update({ status: 'Done' }, { count: 'exact' })
      .eq('id', privateTaskId);
    expect(teammateUpdate.count ?? 0).toBe(0);

    // Teammate cannot delete private task
    const teammateDelete = await teammateClient
      .from('tasks')
      .delete({ count: 'exact' })
      .eq('id', privateTaskId);
    expect(teammateDelete.count ?? 0).toBe(0);

    // Teammate cannot share someone else's task
    const teammateShare = await teammateClient.from('task_shares').insert({
      task_id: privateTaskId,
      shared_with_user_id: teammateId,
      shared_by_user_id: teammateId,
    });
    expect(teammateShare.error).not.toBeNull();
  });

  it('allows sharing with a teammate who can view & update status, but not edit details, re-share, or delete', async () => {
    const createRes = await ownerClient
      .from('tasks')
      .insert({
        owner_id: ownerId,
        title: 'Prepare the launch checklist',
        description: 'Initial checklist',
        status: 'To do',
        priority: 'Medium',
      })
      .select()
      .single();

    expect(createRes.error).toBeNull();
    sharedTaskId = createRes.data.id;

    // Owner resolves teammate via RPC and shares task
    const lookupRes = await ownerClient.rpc('find_user_by_email', {
      p_email: teammateEmail,
    });
    expect(lookupRes.error).toBeNull();
    expect(lookupRes.data).toHaveLength(1);

    const shareRes = await ownerClient
      .from('task_shares')
      .insert({
        task_id: sharedTaskId,
        shared_with_user_id: teammateId,
        shared_by_user_id: ownerId,
      })
      .select()
      .single();

    expect(shareRes.error).toBeNull();
    shareRecordId = shareRes.data.id;

    // Teammate can now view the shared task
    const teammateRead = await teammateClient
      .from('tasks')
      .select('*')
      .eq('id', sharedTaskId)
      .single();
    expect(teammateRead.error).toBeNull();
    expect(teammateRead.data.title).toBe('Prepare the launch checklist');

    // Stranger still cannot view the shared task
    const strangerRead = await strangerClient
      .from('tasks')
      .select('*')
      .eq('id', sharedTaskId);
    expect(strangerRead.data).toHaveLength(0);

    // Teammate CAN update status
    const statusUpdate = await teammateClient
      .from('tasks')
      .update({ status: 'In progress' })
      .eq('id', sharedTaskId)
      .select()
      .single();
    expect(statusUpdate.error).toBeNull();
    expect(statusUpdate.data.status).toBe('In progress');

    // Teammate CANNOT update title or priority (DB trigger enforces owner-only edits)
    const detailUpdate = await teammateClient
      .from('tasks')
      .update({ title: 'Tampered title', priority: 'Low' })
      .eq('id', sharedTaskId);
    expect(detailUpdate.error).not.toBeNull();

    // Teammate CANNOT delete the shared task
    const teammateDelete = await teammateClient
      .from('tasks')
      .delete({ count: 'exact' })
      .eq('id', sharedTaskId);
    expect(teammateDelete.count ?? 0).toBe(0);

    // Teammate CANNOT re-share the task with stranger
    const reshareRes = await teammateClient.from('task_shares').insert({
      task_id: sharedTaskId,
      shared_with_user_id: strangerId,
      shared_by_user_id: teammateId,
    });
    expect(reshareRes.error).not.toBeNull();

    // Teammate CANNOT delete the share record
    const removeShareByTeammate = await teammateClient
      .from('task_shares')
      .delete({ count: 'exact' })
      .eq('id', shareRecordId);
    expect(removeShareByTeammate.count ?? 0).toBe(0);
  });

  it('revokes teammate access when owner deletes the share, and allows owner to delete tasks', async () => {
    const unshareRes = await ownerClient
      .from('task_shares')
      .delete({ count: 'exact' })
      .eq('id', shareRecordId);
    expect(unshareRes.error).toBeNull();
    expect(unshareRes.count).toBe(1);

    const teammateReadAfterUnshare = await teammateClient
      .from('tasks')
      .select('*')
      .eq('id', sharedTaskId);
    expect(teammateReadAfterUnshare.data).toHaveLength(0);

    const deleteOwnerTasks = await ownerClient
      .from('tasks')
      .delete({ count: 'exact' })
      .in('id', [privateTaskId, sharedTaskId]);
    expect(deleteOwnerTasks.error).toBeNull();
    expect(deleteOwnerTasks.count).toBe(2);
  });
});

