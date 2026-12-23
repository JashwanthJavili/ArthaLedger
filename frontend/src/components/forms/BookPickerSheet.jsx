import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { BookOpen, Check, ChevronDown, FolderOpen, X } from 'lucide-react'
import { useI18n } from '../../i18n/core'

/**
 * Book chooser: a card showing the current book that opens a bottom sheet with
 * the books grouped under their projects. groups: [{ project, books }].
 * value is "projectId/bookId".
 */
export default function BookPicker({ value, groups, onChange, label, placeholder }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)

  const current = groups.flatMap((g) => g.books.map((b) => ({ g, b, key: `${g.project.id}/${b.id}` }))).find((x) => x.key === value)

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    requestAnimationFrame(() => document.querySelector('[data-book-sheet] [aria-selected="true"]')?.scrollIntoView({ block: 'center' }))
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [open])

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={label}
        className="flex w-full items-center gap-3 rounded-2xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3.5 py-3 text-left transition-colors hover:border-[var(--text-subtle)] focus-visible:border-[var(--gold-primary)] cursor-pointer">
        <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-[var(--gold-light)] text-[var(--gold-primary)]">
          <BookOpen size={17} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[14.5px] font-semibold ${current ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)]'}`}>
            {current ? current.b.name : placeholder}
          </span>
          {current && <span className="block truncate text-[11.5px] text-[var(--text-muted)]">{current.g.project.name}</span>}
        </span>
        <ChevronDown size={17} className="flex-shrink-0 text-[var(--text-subtle)]" />
      </button>

      {createPortal(
        <AnimatePresence>
          {open && (
            <div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-4">
              <motion.div className="absolute inset-0 bg-black/45" onClick={() => setOpen(false)}
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
              <motion.div role="dialog" aria-modal="true" aria-label={label} data-book-sheet
                initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
                transition={{ type: 'spring', damping: 30, stiffness: 340 }}
                className="relative flex max-h-[78vh] w-full max-w-md flex-col rounded-t-3xl border border-[var(--border-card)] bg-[var(--bg-page)] pb-[env(safe-area-inset-bottom)] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.45)] sm:rounded-3xl">
                <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-4">
                  <p className="text-[15px] font-semibold text-[var(--text-main)]">{label}</p>
                  <button type="button" onClick={() => setOpen(false)} aria-label={t('common.close')}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--border-subtle)] cursor-pointer">
                    <X size={16} />
                  </button>
                </div>
                <div role="listbox" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4">
                  {groups.map((g) => (
                    <section key={g.project.id} className="mt-2">
                      <p className="flex items-center gap-1.5 px-2 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-subtle)]">
                        <FolderOpen size={12} className="flex-shrink-0" /> <span className="truncate">{g.project.name}</span>
                      </p>
                      <ul className="space-y-1">
                        {g.books.map((b) => {
                          const key = `${g.project.id}/${b.id}`
                          const on = key === value
                          return (
                            <li key={b.id}>
                              <button type="button" role="option" aria-selected={on} onClick={() => { onChange(key); setOpen(false) }}
                                className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14px] transition active:scale-[0.99] cursor-pointer ${on ? 'bg-[var(--gold-light)] font-semibold text-[var(--gold-primary)]' : 'text-[var(--text-main)] hover:bg-[var(--border-subtle)]'}`}>
                                <BookOpen size={16} className="flex-shrink-0 opacity-70" />
                                <span className="min-w-0 flex-1 truncate">{b.name}</span>
                                {on && <Check size={16} className="flex-shrink-0" />}
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </section>
                  ))}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}
