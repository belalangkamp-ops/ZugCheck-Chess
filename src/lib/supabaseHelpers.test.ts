import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSupabaseUrl, resolveSupabaseUrl } from './supabaseUrl';
import { formatSupabaseErrorMessage } from './supabaseError';

test('normalizeSupabaseUrl strips trailing slashes and accidental API subpaths', () => {
  assert.equal(
    normalizeSupabaseUrl('https://abcdef1234.supabase.co/'),
    'https://abcdef1234.supabase.co'
  );
  assert.equal(
    normalizeSupabaseUrl('https://abcdef1234.supabase.co///'),
    'https://abcdef1234.supabase.co'
  );
  assert.equal(
    normalizeSupabaseUrl('https://abcdef1234.supabase.co/rest/v1/'),
    'https://abcdef1234.supabase.co'
  );
  assert.equal(
    normalizeSupabaseUrl('https://abcdef1234.supabase.co/auth/v1/callback?code=123'),
    'https://abcdef1234.supabase.co'
  );
  assert.equal(
    normalizeSupabaseUrl('https://abcdef1234.supabase.co/storage/v1/object/public'),
    'https://abcdef1234.supabase.co'
  );
  assert.equal(
    normalizeSupabaseUrl('  https://abcdef1234.supabase.co/realtime/v1  '),
    'https://abcdef1234.supabase.co'
  );
});

test('normalizeSupabaseUrl rejects empty, placeholder, and non-http URLs', () => {
  assert.equal(normalizeSupabaseUrl(''), null);
  assert.equal(normalizeSupabaseUrl(undefined), null);
  assert.equal(normalizeSupabaseUrl('https://YOUR_PROJECT_REF.supabase.co'), null);
  assert.equal(normalizeSupabaseUrl('javascript:alert(1)'), null);
  assert.equal(normalizeSupabaseUrl('not-a-url'), null);
});

test('resolveSupabaseUrl prefers env over localStorage and falls back cleanly', () => {
  const fakeStorage = {
    getItem: (key: string) =>
      key === 'supabase_url' ? 'https://stored.supabase.co/rest/v1' : null,
  };
  assert.equal(
    resolveSupabaseUrl('https://env.supabase.co/auth/v1', fakeStorage),
    'https://env.supabase.co'
  );
  assert.equal(resolveSupabaseUrl('', fakeStorage), 'https://stored.supabase.co');
  assert.equal(resolveSupabaseUrl('', null), null);
});

test('formatSupabaseErrorMessage keeps concrete PostgREST/Postgres error codes and hints', () => {
  const msg = formatSupabaseErrorMessage(
    {
      code: 'PGRST202',
      message: 'Could not find the function public.join_matchmaking_and_pair',
    },
    'Matchmaking'
  );
  assert.ok(msg.includes('[PGRST202]'));
  assert.ok(msg.includes('join_matchmaking_and_pair'));
  assert.ok(msg.includes('setup.sql'));

  const rls = formatSupabaseErrorMessage(
    { code: '42501', message: 'permission denied for table games' },
    'Spiel speichern'
  );
  assert.ok(rls.includes('[42501]'));
  assert.ok(rls.includes('permission denied'));
});
