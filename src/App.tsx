import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react'
import type { User } from '@supabase/supabase-js'

import {
  deleteAllVaultItems,
  deleteVaultItem,
  fetchVaultItems,
  hasSupabaseConfig,
  insertVaultItem,
  supabase,
} from './lib/supabase'
import type { VaultItem } from './types/vault'

type VaultFormState = {
  title: string
  content: string
}

const emptyForm: VaultFormState = {
  title: '',
  content: '',
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(value))
}

function App() {
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authMode, setAuthMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [authBusy, setAuthBusy] = useState(false)
  const [items, setItems] = useState<VaultItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = window.localStorage.getItem('digital-vault-theme')
    return saved === 'dark' ? 'dark' : 'light'
  })
  const [showSettings, setShowSettings] = useState(false)
  const [activeItem, setActiveItem] = useState<VaultItem | null>(null)
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null)
  const [deleteVaultText, setDeleteVaultText] = useState('')
  const [formState, setFormState] = useState<VaultFormState>(emptyForm)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const vaultId = user?.id ?? ''

  const loadVault = useCallback(async (id: string) => {
    try {
      const data = await fetchVaultItems(id)
      setItems(data)
      setError('')
    } catch (loadError) {
      setError(
        'Unable to load your vault right now. Please check your internet connection and Supabase configuration.',
      )
      console.error(loadError)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (_event === 'SIGNED_OUT' || _event === 'SIGNED_IN') {
        setItems([])
        setActiveItem(null)
        setLoading(_event === 'SIGNED_IN')
      }
      setUser(session?.user ?? null)
      setAuthReady(true)
    })

    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      if (sessionError) setError(sessionError.message)
      setUser(data.session?.user ?? null)
      setAuthReady(true)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!vaultId) {
      return
    }

    let active = true
    const fetchItems = async () => {
      try {
        const data = await fetchVaultItems(vaultId)
        if (active) {
          setItems(data)
          setError('')
        }
      } catch (loadError) {
        if (active) {
          setError('Unable to load your vault right now. Please check your internet connection and Supabase configuration.')
          console.error(loadError)
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void fetchItems()
    return () => {
      active = false
    }
  }, [vaultId])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    window.localStorage.setItem('digital-vault-theme', theme)
  }, [theme])

  useEffect(() => {
    if (!notice) {
      return undefined
    }

    const timeoutId = window.setTimeout(() => setNotice(''), 2200)
    return () => window.clearTimeout(timeoutId)
  }, [notice])

  const filteredItems = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()

    return [...items]
      .filter((item) => {
        if (!normalizedSearch) {
          return true
        }

        return (
          item.title.toLowerCase().includes(normalizedSearch) ||
          item.content.toLowerCase().includes(normalizedSearch)
        )
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
  }, [items, search])

  const handleFormChange = (
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = event.target

    setFormState((current) => ({
      ...current,
      [name]: value,
    }))
  }

  const handleAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setNotice('')

    if (!hasSupabaseConfig) {
      setError('Connect your Supabase project before creating an account.')
      return
    }

    setAuthBusy(true)
    try {
      if (authMode === 'sign-up') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: authEmail.trim(),
          password: authPassword,
        })
        if (signUpError) throw signUpError
        setNotice(data.session ? 'Account created.' : 'Check your email to confirm your account, then sign in.')
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: authEmail.trim(),
          password: authPassword,
        })
        if (signInError) throw signInError
      }
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : 'Authentication failed. Please try again.')
    } finally {
      setAuthBusy(false)
    }
  }

  const handleSignOut = async () => {
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) setError(signOutError.message)
  }

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const trimmedTitle = formState.title.trim()
    const trimmedContent = formState.content.trim()

    if (!trimmedTitle || !trimmedContent) {
      setError('Add a name and content before saving.')
      return
    }

    if (!hasSupabaseConfig) {
      setError('Connect your Supabase project first to save items securely.')
      return
    }

    try {
      const { error: insertError } = await insertVaultItem({
        vault_id: vaultId,
        title: trimmedTitle,
        content: trimmedContent,
        content_type: 'Text',
        tags: [],
      })

      if (insertError) {
        throw insertError
      }

      setError('')
      setNotice('Saved')
      setFormState(emptyForm)
      await loadVault(vaultId)
    } catch (saveError) {
      setError('Your content could not be saved. Please try again.')
      console.error(saveError)
    }
  }

  const handleCopy = async (item: VaultItem) => {
    try {
      await navigator.clipboard.writeText(item.content)
      setNotice('✓ Copied')
    } catch (clipboardError) {
      setError('Copy failed. Your content is still saved in the vault.')
      console.error(clipboardError)
    }
  }

  const handleDeleteItem = async (itemId: string) => {
    try {
      await deleteVaultItem(itemId)
      setDeleteTargetId(null)
      setActiveItem(null)
      setNotice('Deleted')
      await loadVault(vaultId)
    } catch (deleteError) {
      setError('The item could not be deleted. Your data is still stored.')
      console.error(deleteError)
    }
  }

  const handleDeleteVault = async () => {
    if (deleteVaultText !== 'DELETE') {
      setError('Type DELETE to confirm full vault removal.')
      return
    }

    try {
      await deleteAllVaultItems(vaultId)
      setItems([])
      setShowSettings(false)
      setDeleteVaultText('')
      setNotice('Vault deleted')
    } catch (deleteError) {
      setError('The vault could not be deleted. Please try again.')
      console.error(deleteError)
    }
  }

  const handleExport = () => {
    if (items.length === 0) {
      setNotice('No items to export')
      return
    }

    const payload = {
      vault_id: vaultId,
      exported_at: new Date().toISOString(),
      items: items.map((item) => ({
        id: item.id,
        vault_id: item.vault_id,
        title: item.title,
        content: item.content,
        content_type: item.content_type,
        tags: item.tags,
        created_at: item.created_at,
        updated_at: item.updated_at,
      })),
    }

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'digital-vault-export.json'
    link.click()
    URL.revokeObjectURL(url)
    setNotice('Export ready')
  }

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]

    if (!file) {
      return
    }

    try {
      const text = await file.text()
      const parsed = JSON.parse(text) as { items?: Array<Record<string, unknown>> }
      const importList = Array.isArray(parsed.items) ? parsed.items : []

      if (!importList.length) {
        throw new Error('No importable records found in the file.')
      }

      for (const item of importList) {
        const { error } = await insertVaultItem({
          vault_id: vaultId,
          title: String(item.title ?? 'Untitled item'),
          content: String(item.content ?? ''),
          content_type: 'Text',
          tags: [],
        })

        if (error) {
          throw error
        }
      }

      setNotice('Imported')
      await loadVault(vaultId)
    } catch (importError) {
      setError('Import failed. Please check the JSON file and try again.')
      console.error(importError)
    } finally {
      event.target.value = ''
    }
  }

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-100 text-sm text-slate-600 dark:bg-slate-950 dark:text-slate-300">
        Loading your account...
      </div>
    )
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-stone-100 px-4 py-10 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <div className="mx-auto max-w-md">
          <header className="mb-8">
            <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate-500 dark:text-slate-400">Private storage</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">Digital Vault</h1>
          </header>
          <main className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-xl font-semibold">{authMode === 'sign-in' ? 'Sign in' : 'Create your account'}</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Your saved items are private to your account.</p>
            {!hasSupabaseConfig && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">Configure your Supabase project to continue.</p>}
            {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/30 dark:text-red-200">{error}</p>}
            {notice && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">{notice}</p>}
            <form onSubmit={handleAuth} className="mt-5 space-y-4">
              <div>
                <label htmlFor="auth-email" className="mb-1 block text-sm font-medium">Email</label>
                <input id="auth-email" type="email" autoComplete="email" required value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-slate-400 dark:border-slate-700 dark:bg-slate-800" />
              </div>
              <div>
                <label htmlFor="auth-password" className="mb-1 block text-sm font-medium">Password</label>
                <input id="auth-password" type="password" autoComplete={authMode === 'sign-in' ? 'current-password' : 'new-password'} minLength={8} required value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-slate-400 dark:border-slate-700 dark:bg-slate-800" />
              </div>
              <button type="submit" disabled={authBusy || !hasSupabaseConfig} className="w-full rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950">
                {authBusy ? 'Please wait...' : authMode === 'sign-in' ? 'Sign in' : 'Create account'}
              </button>
            </form>
            <button type="button" onClick={() => { setAuthMode((mode) => mode === 'sign-in' ? 'sign-up' : 'sign-in'); setError(''); setNotice('') }} className="mt-4 w-full text-sm font-medium text-slate-600 underline underline-offset-4 dark:text-slate-300">
              {authMode === 'sign-in' ? 'New here? Create an account' : 'Already have an account? Sign in'}
            </button>
          </main>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-stone-100 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
        <header className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/80">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate-500 dark:text-slate-400">
              Private storage
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">Digital Vault</h1>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden max-w-48 truncate text-xs text-slate-500 sm:inline dark:text-slate-400">{user.email}</span>
            <button type="button" onClick={() => void handleSignOut()} className="rounded-full border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">Sign out</button>
            <button
              type="button"
              onClick={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
              className="rounded-full border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </button>
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="rounded-full border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Settings
            </button>
          </div>
        </header>

        {!hasSupabaseConfig && (
          <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            Configure your Supabase project to store items securely.
          </div>
        )}

        {error && (
          <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
            {error}
          </div>
        )}

        {notice && (
          <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
            {notice}
          </div>
        )}

        <main className="space-y-6 rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/80">
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label htmlFor="title" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                Name
              </label>
              <input
                id="title"
                name="title"
                type="text"
                value={formState.title}
                onChange={handleFormChange}
                placeholder="My note / project / link"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="content" className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
                Content
              </label>
              <textarea
                id="content"
                name="content"
                value={formState.content}
                onChange={handleFormChange}
                rows={8}
                placeholder="Write or paste your content here..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
              >
                Save
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/80">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Saved items</p>
              <div className="relative w-full max-w-sm">
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search..."
                  aria-label="Search saved items"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {loading ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-600 dark:text-slate-400">
                Loading your vault...
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-600 dark:text-slate-400">
                No saved items yet.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredItems.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-base font-semibold text-slate-900 dark:text-white">
                          {item.title}
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {formatDate(item.created_at)}
                        </p>
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveItem(item)}
                          className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopy(item)}
                          className="rounded-full bg-slate-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-sky-500 dark:text-slate-950"
                        >
                          Copy
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>

      {activeItem && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-2xl font-semibold dark:text-white">{activeItem.title}</h2>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                className="rounded-full border border-slate-200 px-2.5 py-1.5 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-200"
              >
                Close
              </button>
            </div>

            <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800">
              <pre className="whitespace-pre-wrap break-words font-mono text-sm leading-7 text-slate-800 dark:text-slate-100">
                {activeItem.content}
              </pre>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => void handleCopy(activeItem)}
                className="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white dark:bg-sky-500 dark:text-slate-950"
              >
                Copy
              </button>
              <button
                type="button"
                onClick={() => setDeleteTargetId(activeItem.id)}
                className="rounded-full border border-red-200 px-4 py-2 text-sm font-medium text-red-700 dark:border-red-900 dark:text-red-300"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTargetId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <h3 className="text-xl font-semibold dark:text-white">Delete this item?</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              This will permanently remove it from your Supabase vault.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTargetId(null)}
                className="rounded-full border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleDeleteItem(deleteTargetId)
                }}
                className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-2xl font-semibold dark:text-white">Settings</h3>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="rounded-full border border-slate-200 px-3 py-1.5 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-200"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/80">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Vault ID</p>
                <p className="mt-2 break-all text-xs text-slate-600 dark:text-slate-300">{vaultId}</p>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleExport}
                  className="flex-1 rounded-full border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Export Vault
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 rounded-full border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Import Vault
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={handleImport}
                />
              </div>

              <div className="rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/25">
                <p className="text-sm font-medium text-red-700 dark:text-red-300">Danger Zone</p>
                <input
                  type="text"
                  value={deleteVaultText}
                  onChange={(event) => setDeleteVaultText(event.target.value)}
                  placeholder="Type DELETE to confirm"
                  className="mt-3 w-full rounded-xl border border-red-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-red-400 dark:border-red-900 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    void handleDeleteVault()
                  }}
                  className="mt-3 rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500"
                >
                  Delete Entire Vault
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
