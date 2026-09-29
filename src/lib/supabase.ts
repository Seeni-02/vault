import { createClient } from '@supabase/supabase-js'

import type { VaultItem } from '../types/vault'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? ''
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''

export const hasSupabaseConfig = Boolean(
  supabaseUrl && supabaseAnonKey && !supabaseUrl.includes('placeholder'),
)

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-key',
  {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  },
)

export const CONTENT_TYPE_OPTIONS = [
  'Text',
  'Note',
  'Code',
  'URL',
  'JSON',
  'HTML',
  'CSS',
  'JavaScript',
  'Python',
  'SQL',
  'Command',
  'Markdown',
  'Other',
] as const

export function formatContentType(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase()
}

export async function fetchVaultItems(vaultId: string): Promise<VaultItem[]> {
  if (!hasSupabaseConfig) {
    return []
  }

  const { data, error } = await supabase
    .from('vault_items')
    .select('*')
    .eq('vault_id', vaultId)
    .order('created_at', { ascending: false })

  if (error) {
    throw error
  }

  return (data ?? []) as VaultItem[]
}

export async function insertVaultItem(
  input: Omit<VaultItem, 'id' | 'created_at' | 'updated_at'>,
) {
  if (!hasSupabaseConfig) {
    throw new Error('Supabase is not configured yet.')
  }

  return supabase.from('vault_items').insert({ ...input }).select().single()
}

export async function updateVaultItem(
  id: string,
  updates: Partial<Pick<VaultItem, 'title' | 'content' | 'content_type' | 'tags' | 'updated_at'>>,
) {
  if (!hasSupabaseConfig) {
    throw new Error('Supabase is not configured yet.')
  }

  return supabase
    .from('vault_items')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()
}

export async function deleteVaultItem(id: string) {
  if (!hasSupabaseConfig) {
    throw new Error('Supabase is not configured yet.')
  }

  return supabase.from('vault_items').delete().eq('id', id)
}

export async function deleteAllVaultItems(vaultId: string) {
  if (!hasSupabaseConfig) {
    throw new Error('Supabase is not configured yet.')
  }

  return supabase.from('vault_items').delete().eq('vault_id', vaultId)
}
