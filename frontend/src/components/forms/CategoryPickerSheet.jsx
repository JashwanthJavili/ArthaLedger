import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, Check, ChevronDown, ChevronRight, Search, X } from 'lucide-react'
import { useI18n } from '../../i18n/core'
import { useKeyboard } from '../../hooks/useKeyboard'

const SHORT = 5
const nameOf = (c) => (typeof c === 'string' ? c : c?.name) || ''
const subsOf = (c) => (c && typeof c === 'object' && Array.isArray(c.subcategories) ? c.subcategories.filter(Boolean) : [])

/**
 * A compact category chip that opens a searchable sheet. Choosing a category
 * that has sub-categories moves on to a second step to pick one (or just the
 * category). onChange(category, subcategory).
 */
export default function CategoryPicker({ value, subcategory = '', categories, top = [], onChange, allowNone = true, label }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={label}
        className="inline-flex min-w-0 max-w-[70%] items-center gap-1 rounded-full border border-[var(--border-card)] bg-[var(--bg-page)] py-1 pl-2.5 pr-2 text-[12px] text-[var(--text-main)] hover:border-[var(--text-subtle)] transition-colors cursor-pointer">
        <span className={`truncate ${value ? '' : 'text-[var(--text-muted)]'}`}>
          {value ? (subcategory ? `${value} · ${subcategory}` : value) : t('sms.noCategory')}
        </span>
        <ChevronDown size={13} className="flex-shrink-0 text-[var(--text-muted)]" />
      </button>
      <CategoryPickerSheet open={open} onClose={() => setOpen(false)} value={value} subcategory={subcategory}
        categories={categories} top={top} allowNone={allowNone} title={label}
        onPick={(c, s = '') => { onChange(c, s); setOpen(false) }} />
    </>
  )
}

function CategoryPickerSheet({ open, onClose: close, value, subcategory, categories, top, allowNone, title, onPick: pick }) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const [all, setAll] = useState(false)
  const [step, setStep] = useState(null) // category name whose sub-categories are showing
  const reset = () => { setQuery(''); setAll(false); setStep(null) }
  const onClose = () => { reset(); close() }
  const onPick = (c, s) => { reset(); pick(c, s) }
  const listRef = useRef(null)
  const keyboard = useKeyboard()
  const frame = keyboard.open ? { top: keyboard.top, height: keyboard.height, bottom: 'auto' } : undefined

  const subMap = useMemo(() => new Map(categories.map((c) => [nameOf(c), subsOf(c)])), [categories])
  // The current choice is always offered, even if it isn't in the saved list
  const names = useMemo(() => [...new Set([...categories.map(nameOf), value].filter(Boolean))], [categories, value])
  const noneLabel = t('sms.noCategory')
  const showNone = allowNone && !names.includes(noneLabel)
  const short = useMemo(() => [...new Set([value, ...top.filter((n) => names.includes(n)), ...names].filter(Boolean))].slice(0, SHORT), [value, top, names])
  const q = query.trim().toLowerCase()
  const shown = q ? names.filter((n) => n.toLowerCase().includes(q)) : all ? names : short
  const more = !all && !q && names.length > short.length
  const stepSubs = step ? subMap.get(step) || [] : []

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') { if (step) setStep(null); else onClose() } }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    requestAnimationFrame(() => listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'center' }))
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [open, step]) // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (n) => {
    const subs = subMap.get(n) || []
    if (subs.length) { setQuery(''); setStep(n) } else onPick(n, '')
  }

  const item = (key, text, selected, onClick, { muted = false, subs = 0 } = {}) => (
    <li key={key}>
      <button type="button" role="option" aria-selected={selected} onClick={onClick}
        className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14px] transition-colors cursor-pointer ${selected ? 'bg-[var(--gold-light)] font-semibold text-[var(--gold-primary)]' : `${muted ? 'text-[var(--text-muted)]' : 'text-[var(--text-main)]'} hover:bg-[var(--border-subtle)]`}`}>
        <span className="min-w-0 flex-1">
          <span className="block truncate">{text}</span>
          {subs > 0 && <span className="block truncate text-[11.5px] font-normal text-[var(--text-subtle)]">{t('sms.subCount', { count: subs })}</span>}
        </span>
        {selected && <Check size={16} className="flex-shrink-0" />}
        {subs > 0 && <ChevronRight size={16} className="flex-shrink-0 text-[var(--text-subtle)]" />}
      </button>
    </li>
  )

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-4" style={frame}>
          <motion.div className="absolute inset-0 bg-black/45" onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.div role="dialog" aria-modal="true" aria-label={title}
            initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', damping: 30, stiffness: 340 }}
            style={keyboard.open ? { maxHeight: keyboard.height - 8 } : undefined}
            className="relative flex max-h-[78vh] w-full max-w-md flex-col rounded-t-3xl border border-[var(--border-card)] bg-[var(--bg-page)] pb-[env(safe-area-inset-bottom)] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.45)] sm:rounded-3xl">
            <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-4">
              <div className="flex min-w-0 items-center gap-2">
                {step && (
                  <button type="button" onClick={() => setStep(null)} aria-label={t('common.back')}
                    className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--border-subtle)] cursor-pointer">
                    <ArrowLeft size={17} />
                  </button>
                )}
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold text-[var(--text-main)]">{step || title}</p>
                  {step && <p className="truncate text-[11.5px] text-[var(--text-muted)]">{t('sms.chooseSub')}</p>}
                </div>
              </div>
              <button type="button" onClick={onClose} aria-label={t('common.close')}
                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--border-subtle)] cursor-pointer">
                <X size={16} />
              </button>
            </div>

            {step ? (
              <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
                <button type="button" onClick={() => onPick(step, '')}
                  className="flex w-full items-center gap-3 rounded-2xl border border-[var(--gold-primary)]/40 bg-[var(--gold-light)] px-4 py-3 text-left text-[14px] font-semibold text-[var(--gold-primary)] transition active:scale-[0.99] cursor-pointer">
                  <span className="min-w-0 flex-1 truncate">{t('sms.justCategory', { category: step })}</span>
                  {value === step && !subcategory && <Check size={16} className="flex-shrink-0" />}
                </button>
                <div role="listbox" className="mt-3 flex flex-wrap gap-2">
                  {stepSubs.map((s) => {
                    const on = value === step && subcategory === s
                    return (
                      <button key={s} type="button" role="option" aria-selected={on} onClick={() => onPick(step, s)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[13px] transition active:scale-[0.97] cursor-pointer ${on ? 'border-[var(--gold-primary)] bg-[var(--gold-primary)] font-semibold text-white' : 'border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-main)] hover:border-[var(--gold-primary)]'}`}>
                        {on && <Check size={13} strokeWidth={3} />}{s}
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : (
              <>
                {all && names.length > SHORT && (
                  <div className="px-4 pb-2">
                    <label className="flex items-center gap-2 rounded-xl border border-[var(--border-card)] bg-[var(--bg-page)] px-3 py-2.5 focus-within:border-[var(--gold-primary)]">
                      <Search size={15} className="flex-shrink-0 text-[var(--text-muted)]" />
                      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('sms.searchCategory')}
                        aria-label={t('sms.searchCategory')} enterKeyHint="done"
                        onKeyDown={(e) => { if (e.key === 'Enter' && q && shown.length) choose(shown[0]) }}
                        className="min-w-0 flex-1 bg-transparent text-[14px] text-[var(--text-main)] outline-none" />
                    </label>
                  </div>
                )}
                <ul ref={listRef} role="listbox" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3">
                  {showNone && !q && all && item('__none', noneLabel, !value, () => onPick('', ''), { muted: true })}
                  {shown.map((n) => item(n, n, n === value, () => choose(n), { subs: (subMap.get(n) || []).length }))}
                  {more && (
                    <li>
                      <button type="button" onClick={() => setAll(true)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-3 text-[13.5px] font-semibold text-[var(--gold-primary)] hover:bg-[var(--border-subtle)] cursor-pointer">
                        {t('sms.seeMoreCategories', { count: names.length })} <ChevronDown size={15} />
                      </button>
                    </li>
                  )}
                  {q && !shown.length && <li className="px-3 py-6 text-center text-[13px] text-[var(--text-muted)]">{t('sms.noCategoryMatch')}</li>}
                </ul>
              </>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
