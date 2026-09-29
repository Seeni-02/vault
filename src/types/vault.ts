export type VaultItem = {
  id: string
  vault_id: string
  title: string
  content: string
  content_type: string
  tags: string[]
  created_at: string
  updated_at: string
}

export type VaultFormState = {
  title: string
  content: string
  content_type: string
  tags: string
}

export type SortMode = 'newest' | 'oldest' | 'updated' | 'alphabetical'
