/**
 * PaperKnife - The Swiss Army Knife for PDFs
 * Copyright (C) 2026 kalki-kgp
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import {
  AArrowDown, AArrowUp, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, CalendarDays, Check, ChevronLeft, ChevronRight,
  FoldHorizontal, Loader2, Trash2, Type, UnfoldHorizontal, X, ZoomIn, ZoomOut, type LucideIcon
} from 'lucide-react'

import {
  FormField, FormValue, MARK_STROKES, MARK_STROKE_WIDTH, NOTE_FONT_FAMILY, PageNote, ToPdfPoint,
  isRightToLeft, lettersInBoxes, measureText, splitLetters
} from '../../../utils/pdfForm'
import FieldControl from './FieldControl'

/** One place a field appears on a page, in points on the page as displayed. */
export type WidgetBox = { field: FormField, option?: string, fontSize: number, left: number, top: number, width: number, height: number }
export type PageLayout = { width: number, height: number, toPdfPoint: ToPdfPoint, boxes: WidgetBox[] }

type Tool = 'text' | 'tick' | 'cross' | 'date'
type Selection = { kind: 'note', id: number } | { kind: 'field', name: string }
type Drag = { mode: 'move' | 'spread', note: PageNote, startX: number, startY: number, scale: number, moved: boolean }
/** A point on a page, and where on the screen it should end up after the next layout: by default just below the bar. */
type Anchor = { pageIndex: number, x: number, y: number, screen?: { x: number, y: number } }

interface PageEditorProps {
  pages: PageLayout[]
  images: Record<number, string>
  onNeedImage: (pageIndex: number, element: Element) => void
  values: Record<string, FormValue>
  onChange: (name: string, value: FormValue) => void
  notes: PageNote[]
  onNotesChange: (update: (notes: PageNote[]) => PageNote[]) => void
}

const TOOLS: { id: Tool, label: string, icon: LucideIcon }[] = [
  { id: 'text', label: 'Text', icon: Type },
  { id: 'tick', label: 'Tick', icon: Check },
  { id: 'cross', label: 'Cross', icon: X },
  { id: 'date', label: 'Date', icon: CalendarDays }
]

const COMPACT_WIDTH = 700
/** Pixels per point at which 10pt print is comfortable to read and to tap. */
const READABLE_SCALE = 1.4
const MAX_ZOOM = 5
const DRAG_THRESHOLD = 4
const TAP_SLOP = 12
/** How far outside its writing, in pixels, a note still takes a tap or a drag. */
const TAP_REACH = 2
const DRAG_REACH = 8
const HANDLE_ROOM = 36
/** Leaves the printed label above a blank in view, and stays well clear of a phone keyboard. */
const SPOT_BELOW_BAR = 70
const TEXT_SIZE = 11
const MARK_SIZE = 12
const A4_WIDTH = 595

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const percent = (value: number, total: number) => `${(value / total) * 100}%`
/** Scans can have pages many times the size of A4, so "11pt" has to scale with them. */
const pageUnit = (page: PageLayout) => Math.min(page.width, page.height) / A4_WIDTH
const isTyped = (field: FormField) => field.kind === 'text' || field.kind === 'dropdown' || field.kind === 'list'
const isBlank = (note: PageNote) => note.kind === 'text' && !note.text.trim()
const withoutBlanks = (notes: PageNote[]) => notes.some(isBlank) ? notes.filter(note => !isBlank(note)) : notes

/** The month as a word: a phone set to US English would otherwise write 12/26 on a form that expects 26/12. */
const today = () => new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', numberingSystem: 'latn' } as Intl.DateTimeFormatOptions)

const textWidth = (note: PageNote) =>
  note.pitch ? splitLetters(note.text).length * note.pitch : measureText(note.text, note.size)

/** Close around the writing: rows on real forms are often only 13 points apart. */
export const noteBounds = (note: PageNote) => note.kind === 'text'
  ? { left: note.x, top: note.y - note.size * 0.82, width: Math.max(textWidth(note), note.size * 0.5), height: note.size * 1.08 }
  : { left: note.x - note.size * 0.5, top: note.y - note.size * 0.5, width: note.size, height: note.size }

/** Runs once, shortly before the element scrolls into view. */
export function useNear(onNear: (element: Element) => void) {
  const ref = useRef<HTMLDivElement>(null)
  const callback = useRef(onNear)
  callback.current = onNear
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      callback.current(element)
    }, { rootMargin: '800px 0px' })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return ref
}

function NoteShape({ note }: { note: PageNote }) {
  if (note.kind !== 'text') {
    return (
      <g fill="none" stroke="#000" strokeWidth={note.size * MARK_STROKE_WIDTH} strokeLinecap="round" strokeLinejoin="round">
        {MARK_STROKES[note.kind].map((stroke, i) => (
          <polyline key={i} points={stroke.map(([dx, dy]) => `${note.x + dx * note.size},${note.y + dy * note.size}`).join(' ')} />
        ))}
      </g>
    )
  }
  const { pitch } = note
  // x is always the left end, which is where right-to-left text ends.
  const direction = !pitch && isRightToLeft(note.text) ? { direction: 'rtl', textAnchor: 'end' as const } : {}
  return (
    <text x={note.x} y={note.y} fontSize={note.size} fontFamily={NOTE_FONT_FAMILY} fill="#000" style={{ whiteSpace: 'pre' }} {...direction}>
      {pitch
        ? lettersInBoxes(note.text).map((letter, i) => <tspan key={i} x={note.x + (i + 0.5) * pitch} textAnchor="middle">{letter}</tspan>)
        : note.text}
    </text>
  )
}

function FieldBox({ box, page, scale, value, compact, selected, onChange, onActivate }: {
  box: WidgetBox, page: PageLayout, scale: number, value: FormValue, compact: boolean, selected: boolean
  onChange: (value: FormValue) => void, onActivate: () => void
}) {
  const { field } = box
  const title = field.label + (field.required ? ' (required)' : '')
  const fontSize = Math.max(compact ? 1 : 8, box.fontSize * scale)
  // Inline colour: the midnight design repaints text-black and every input as light text, unreadable on the page.
  const style = {
    left: percent(box.left, page.width), top: percent(box.top, page.height),
    width: percent(box.width, page.width), height: percent(box.height, page.height), fontSize, color: '#111'
  }
  // The picture of the page already shows an answer that came with the file; it must not shine through a new one.
  // Fixed colours, because the midnight design makes the named ones see-through.
  const cameFilled = Array.isArray(field.value) || !!field.value
  const base = `absolute border outline-none disabled:bg-gray-100/80 disabled:cursor-not-allowed focus:border-terracotta-500 ${selected ? 'bg-[#fef3c7] border-terracotta-500 ring-2 ring-terracotta-500' : `${cameFilled ? 'bg-[#f0f9ff]' : 'bg-[#f0f9ff]/90'} hover:bg-[#e0f2fe] border-sky-300/70`}`
  const shared = { title, 'aria-label': title, disabled: field.readOnly, onClick: (e: React.MouseEvent) => e.stopPropagation() }

  if (field.kind === 'checkbox' || field.kind === 'radio') {
    const checked = field.kind === 'checkbox' ? value === true : value === box.option
    return (
      <button type="button" {...shared} aria-pressed={checked} style={{ ...style, fontSize: box.height * scale * 0.8 }}
        onClick={(e) => { e.stopPropagation(); onActivate() }}
        className={`${base} flex items-center justify-center font-black leading-none ${field.kind === 'radio' ? 'rounded-full' : 'rounded-sm'}`}>
        {checked && (field.kind === 'checkbox' ? '✓' : '●')}
      </button>
    )
  }
  if (compact) {
    const answer = Array.isArray(value) ? value.join(', ') : value
    return (
      <button type="button" {...shared} dir="auto" aria-label={answer ? `${title}: ${answer}` : title} onClick={(e) => { e.stopPropagation(); onActivate() }} style={style}
        className={`${base} px-px text-start overflow-hidden ${field.multiline ? 'whitespace-pre-wrap leading-tight flex items-start' : 'whitespace-nowrap leading-none flex items-center'}`}>
        {answer}
      </button>
    )
  }
  if (field.kind === 'text') {
    return field.multiline
      ? <textarea {...shared} dir="auto" value={value as string} maxLength={field.maxLength} onChange={(e) => onChange(e.target.value)} style={style} className={`${base} focus:bg-white resize-none px-0.5 leading-tight`} />
      : <input type="text" {...shared} dir="auto" value={value as string} maxLength={field.maxLength} onChange={(e) => onChange(e.target.value)} style={style} className={`${base} px-0.5`} />
  }
  const isList = field.kind === 'list'
  return (
    <select {...shared} multiple={isList && field.multiselect} style={style} className={`${base} px-0.5`}
      value={isList ? (field.multiselect ? value as string[] : (value as string[])[0] ?? '') : value as string}
      onChange={(e) => onChange(isList ? Array.from(e.target.selectedOptions, o => o.value).filter(Boolean) : e.target.value)}>
      {!(isList && field.multiselect) && <option value="">—</option>}
      {field.options.map(option => <option key={option} value={option}>{option}</option>)}
    </select>
  )
}

function PageFrame({ index, page, image, onNeedImage, onTap, onAddByKey, zoom, children }: {
  index: number, page: PageLayout, image?: string, onNeedImage: (pageIndex: number, element: Element) => void
  onTap: (pageIndex: number, event: React.MouseEvent<HTMLDivElement>) => void, onAddByKey: (pageIndex: number, element: Element) => void
  zoom: number, children: React.ReactNode
}) {
  const ref = useNear((element) => onNeedImage(index, element))
  return (
    <div ref={ref} data-page={index} onClick={(e) => onTap(index, e)}
      role="group" tabIndex={0} aria-label={`Page ${index + 1}. Press Enter to add something here.`}
      // Only the keyboard should focus the page: Enter after a click would add a second tick.
      onMouseDown={(e) => { if (e.target === e.currentTarget) e.preventDefault() }}
      onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); onAddByKey(index, e.currentTarget) } }}
      className="relative bg-[#ffffff] shadow-sm rounded-xl overflow-hidden border border-gray-100 dark:border-white/5 cursor-text outline-none focus-visible:ring-2 focus-visible:ring-terracotta-500"
      style={{ width: `${zoom * 100}%`, aspectRatio: `${page.width} / ${page.height}` }}>
      {image
        ? <img src={image} alt={`Page ${index + 1}`} draggable={false} className="absolute inset-0 w-full h-full pointer-events-none select-none" />
        : <div className="absolute inset-0 flex items-center justify-center"><Loader2 className="animate-spin text-terracotta-500" /></div>}
      {children}
    </div>
  )
}

const barButtonClass = 'h-9 min-w-9 px-2 flex items-center justify-center gap-1.5 rounded-lg text-gray-600 dark:text-zinc-300 hover:text-terracotta-500 disabled:opacity-30 transition-colors'

function BarButton({ label, icon: Icon, onClick, disabled }: { label: string, icon: LucideIcon, onClick: () => void, disabled?: boolean }) {
  return (
    // Keeps the phone keyboard open: the text box must not lose focus to a toolbar button.
    <button type="button" title={label} aria-label={label} disabled={disabled} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={onClick} className={barButtonClass}>
      <Icon size={18} />
    </button>
  )
}

export default function PageEditor({ pages, images, onNeedImage, values, onChange, notes, onNotesChange }: PageEditorProps) {
  const barRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<Drag | null>(null)
  // The browser sends a click after a drag; it must not count as a tap.
  const justDraggedRef = useRef(false)
  const anchorRef = useRef<Anchor | null>(null)
  const pickedZoomRef = useRef(false)
  // Phones move a tap to the nearest thing that reacts to one, so a tap on an
  // empty row would land on the text above it. Touch events keep the real spot.
  const touchRef = useRef<{ x: number, y: number } | null>(null)
  const [tool, setTool] = useState<Tool>('text')
  const [selection, setSelection] = useState<Selection | null>(null)
  const [zoom, setZoom] = useState(1)
  const [width, setWidth] = useState(0)
  const [textSize, setTextSize] = useState(TEXT_SIZE)
  const [markSize, setMarkSize] = useState(MARK_SIZE)

  const compact = width > 0 && width < COMPACT_WIDTH
  const scaleOf = (page: PageLayout) => (width * zoom) / page.width
  const selectedNote = selection?.kind === 'note' ? notes.find(note => note.id === selection.id) : undefined
  // One stop per field, even when the form repeats it on several pages.
  const typedBoxes = useMemo(() => {
    const seen = new Set<FormField>()
    return pages.flatMap((page, pageIndex) => page.boxes.flatMap(box => {
      if (!isTyped(box.field) || box.field.readOnly || seen.has(box.field)) return []
      seen.add(box.field)
      return [{ box, pageIndex }]
    }))
  }, [pages])
  const fieldPosition = selection?.kind === 'field' ? typedBoxes.findIndex(({ box }) => box.field.name === selection.name) : -1
  const selectedField = typedBoxes[fieldPosition]

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [])

  useEffect(() => () => onNotesChange(withoutBlanks), [])

  useLayoutEffect(() => {
    const anchor = anchorRef.current
    const scroller = scrollerRef.current
    const element = scroller?.querySelector(`[data-page="${anchor?.pageIndex}"]`)
    if (!anchor || !scroller || !element) return
    anchorRef.current = null
    const rect = element.getBoundingClientRect()
    const scale = rect.width / pages[anchor.pageIndex].width
    const view = scroller.getBoundingClientRect(), bar = barRef.current
    const barBottom = bar ? parseFloat(getComputedStyle(bar).top) + bar.offsetHeight : 0
    const target = anchor.screen ?? { x: view.left + view.width * 0.25, y: barBottom + SPOT_BELOW_BAR }
    scroller.scrollLeft += rect.left + anchor.x * scale - target.x
    window.scrollBy(0, rect.top + anchor.y * scale - target.y)
  }, [zoom, selection, pages])

  /** On a phone the whole page is too small to read, so working on a spot zooms to it. */
  const showSpot = (pageIndex: number, x: number, y: number, { typing }: { typing: boolean }) => {
    if (!compact) return
    const page = pages[pageIndex]
    const readable = READABLE_SCALE * page.width / pageUnit(page) / width
    const target = pickedZoomRef.current ? zoom : clamp(Math.max(zoom, readable), 1, MAX_ZOOM)
    // While typing, the spot also has to stay clear of the keyboard, so it always moves up.
    if (!typing && target === zoom) return
    anchorRef.current = { pageIndex, x, y }
    setZoom(target)
  }

  const zoomBy = (factor: number) => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const screenX = scroller.getBoundingClientRect().left + scroller.clientWidth / 2, screenY = window.innerHeight / 2
    const element = Array.from(scroller.querySelectorAll<HTMLElement>('[data-page]')).find(el => el.getBoundingClientRect().bottom > screenY)
    if (element) {
      const rect = element.getBoundingClientRect()
      const pageIndex = Number(element.dataset.page)
      const scale = rect.width / pages[pageIndex].width
      anchorRef.current = { pageIndex, x: (screenX - rect.left) / scale, y: (screenY - rect.top) / scale, screen: { x: screenX, y: screenY } }
    }
    const next = clamp(zoom * factor, 1, MAX_ZOOM)
    // Zoomed all the way out is for finding a spot, so the next tap may zoom in again.
    pickedZoomRef.current = next > 1
    setZoom(next)
  }

  const focusBar = () => {
    const input = barRef.current?.querySelector<HTMLElement>('input, textarea, select')
    input?.focus({ preventScroll: true })
  }

  const focusOnPage = (selector: string) => scrollerRef.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true })

  /** Text boxes left empty disappear as soon as the user moves on. */
  const select = (next: Selection | null, { focus = false } = {}) => {
    // Synchronous, because phones only open the keyboard for a focus() inside the tap itself.
    flushSync(() => {
      setSelection(next)
      onNotesChange(current => {
        const kept = current.filter(note => !isBlank(note) || (next?.kind === 'note' && next.id === note.id))
        return kept.length === current.length ? current : kept
      })
    })
    if (focus) focusBar()
  }

  const updateNote = (id: number, change: (note: PageNote) => Partial<PageNote>) =>
    onNotesChange(current => current.map(note => note.id === id ? { ...note, ...change(note) } : note))

  const moveNote = (note: PageNote, x: number, y: number) => {
    const page = pages[note.pageIndex]
    updateNote(note.id, () => ({ x: clamp(x, 0, page.width), y: clamp(y, 0, page.height) }))
  }

  const removeNote = (note: PageNote) => {
    onNotesChange(current => current.filter(other => other.id !== note.id))
    setSelection(null)
    if (!compact) focusOnPage(`[data-page="${note.pageIndex}"]`)
  }

  const addNote = (pageIndex: number, x: number, y: number) => {
    const unit = pageUnit(pages[pageIndex])
    const id = notes.reduce((highest, note) => Math.max(highest, note.id), 0) + 1
    const isMark = tool === 'tick' || tool === 'cross'
    const size = (isMark ? markSize : textSize) * unit
    const note: PageNote = isMark
      ? { id, pageIndex, kind: tool, text: '', x, y, size }
      // The tap marks the middle of the writing, not its baseline.
      : { id, pageIndex, kind: 'text', text: tool === 'date' ? today() : '', x, y: y + size * 0.35, size }
    showSpot(pageIndex, x, y, { typing: !isMark })
    onNotesChange(current => [...current, note])
    select({ kind: 'note', id }, { focus: tool === 'text' })
    if (tool === 'date') setTool('text')
  }

  /** In the part of the page that is on screen; the arrow keys take it from there. */
  const addByKey = (pageIndex: number, element: Element) => {
    const rect = element.getBoundingClientRect()
    const barBottom = barRef.current?.getBoundingClientRect().bottom ?? 0
    const middle = (Math.max(rect.top, barBottom) + Math.min(rect.bottom, window.innerHeight)) / 2
    addNote(pageIndex, pages[pageIndex].width * 0.25, (middle - rect.top) / scaleOf(pages[pageIndex]))
  }

  const activateBox = (box: WidgetBox, pageIndex: number) => {
    const { field } = box
    showSpot(pageIndex, box.left, box.top + box.height / 2, { typing: isTyped(field) })
    if (isTyped(field)) {
      select({ kind: 'field', name: field.name }, { focus: true })
      return
    }
    select(null)
    if (field.kind === 'checkbox') onChange(field.name, values[field.name] !== true)
    else onChange(field.name, values[field.name] === box.option ? '' : box.option ?? '')
  }

  const handleTap = (pageIndex: number, event: React.MouseEvent<HTMLDivElement>) => {
    if (justDraggedRef.current) return
    const page = pages[pageIndex]
    const rect = event.currentTarget.getBoundingClientRect()
    const scale = rect.width / page.width
    const point = touchRef.current ?? { x: event.clientX, y: event.clientY }
    const x = (point.x - rect.left) / scale, y = (point.y - rect.top) / scale

    const reach = TAP_REACH / scale
    const tapped = [...notes].reverse().find(note => {
      const { left, top, width, height } = noteBounds(note)
      return note.pageIndex === pageIndex && x >= left - reach && x <= left + width + reach && y >= top - reach && y <= top + height + reach
    })
    if (tapped) {
      showSpot(pageIndex, tapped.x, tapped.y, { typing: tapped.kind === 'text' })
      select({ kind: 'note', id: tapped.id }, { focus: tapped.kind === 'text' })
      return
    }

    if (compact) {
      const distance = (box: WidgetBox) => Math.hypot(
        Math.max(box.left - x, 0, x - box.left - box.width), Math.max(box.top - y, 0, y - box.top - box.height))
      const nearest = page.boxes.filter(box => !box.field.readOnly)
        .reduce<WidgetBox | null>((best, box) => !best || distance(box) < distance(best) ? box : best, null)
      if (nearest && distance(nearest) * scale <= TAP_SLOP) {
        activateBox(nearest, pageIndex)
        return
      }
    }
    addNote(pageIndex, x, y)
  }

  const startDrag = (event: React.PointerEvent<HTMLElement>, note: PageNote, mode: Drag['mode']) => {
    // A finger on an unselected note may be starting to scroll the page.
    if (event.pointerType === 'touch' && selectedNote?.id !== note.id) return
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { mode, note, startX: event.clientX, startY: event.clientY, scale: scaleOf(pages[note.pageIndex]), moved: false }
  }

  const continueDrag = (event: React.PointerEvent) => {
    const drag = dragRef.current
    if (!drag) return
    const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
    if (!drag.moved && selectedNote?.id !== drag.note.id) select({ kind: 'note', id: drag.note.id })
    drag.moved = true
    if (drag.mode === 'move') moveNote(drag.note, drag.note.x + dx / drag.scale, drag.note.y + dy / drag.scale)
    else setSpread(drag.note, textWidth(drag.note) + dx / drag.scale)
  }

  const endDrag = (event: React.PointerEvent) => {
    const drag = dragRef.current
    justDraggedRef.current = !!drag?.moved
    dragRef.current = null
    // Typing goes on after a mouse drag. A finger drag must not call up the keyboard.
    if (drag?.moved && drag.note.kind === 'text' && event.pointerType !== 'touch') focusBar()
  }

  const setSpread = (note: PageNote, total: number) => {
    const natural = measureText(note.text, note.size)
    const count = splitLetters(note.text).length
    if (count) updateNote(note.id, () => ({ pitch: total > natural * 1.02 ? total / count : undefined }))
  }

  const spreadBy = (note: PageNote, step: number) =>
    setSpread(note, textWidth(note) + step * pageUnit(pages[note.pageIndex]) * splitLetters(note.text).length)

  const resize = (note: PageNote, step: number) => {
    const unit = pageUnit(pages[note.pageIndex])
    const size = clamp(note.size / unit + step, 4, 60)
    updateNote(note.id, () => ({ size: size * unit }))
    if (note.kind === 'text') setTextSize(size)
    else setMarkSize(size)
  }

  const nudge = (note: PageNote, dx: number, dy: number) => {
    const step = Math.max(0.5 * pageUnit(pages[note.pageIndex]), 1 / scaleOf(pages[note.pageIndex]))
    moveNote(note, note.x + dx * step, note.y + dy * step)
  }

  const handleNoteKey = (event: React.KeyboardEvent, note: PageNote) => {
    const step = event.shiftKey ? 20 : 1
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    if (arrows[event.key]) nudge(note, ...arrows[event.key])
    else if (event.key === 'Delete' || event.key === 'Backspace') removeNote(note)
    else if (event.key === 'Enter') select({ kind: 'note', id: note.id }, { focus: true })
    else return
    event.preventDefault()
  }

  const goToField = (step: number) => {
    const next = typedBoxes[fieldPosition + step]
    if (next) activateBox(next.box, next.pageIndex)
  }

  const handleBarKey = (event: React.KeyboardEvent) => {
    // Enter also picks a word in the Hindi, Chinese or Japanese input methods.
    if (event.nativeEvent.isComposing) return
    if (event.key !== 'Escape' && !(event.key === 'Enter' && event.target instanceof HTMLInputElement)) return
    event.preventDefault()
    const left = selectedNote
    select(null)
    // Without this the next Tab would start from the top of the page again.
    if (left && !compact) focusOnPage(isBlank(left) ? `[data-page="${left.pageIndex}"]` : `[data-note="${left.id}"]`)
  }

  const doneButton = (
    <button type="button" onClick={() => select(null)} className="h-11 md:h-9 px-4 shrink-0 bg-terracotta-500 text-white rounded-xl text-xs font-black uppercase tracking-widest">Done</button>
  )

  return (
    <div>
      <div ref={barRef} className="sticky top-16 md:top-20 z-30 -mx-4 md:mx-0 px-3 py-2 mb-4 md:rounded-2xl border-y md:border border-gray-100 dark:border-white/5 shadow-lg bg-[#fffdfc] [[data-design=midnight]_&]:bg-[#14141f]">
        <div className="flex items-center justify-between gap-1">
          <div className="flex gap-1" role="group" aria-label="What to add">
            {TOOLS.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" aria-pressed={tool === id} onClick={() => setTool(id)}
                className={`h-9 px-2.5 flex items-center gap-1.5 rounded-lg text-xs font-bold transition-colors ${tool === id ? 'bg-terracotta-500 text-white' : 'text-gray-600 dark:text-zinc-300 hover:text-terracotta-500'}`}>
                <Icon size={16} /> {label}
              </button>
            ))}
          </div>
          <div className="flex">
            <BarButton label="Zoom out" icon={ZoomOut} onClick={() => zoomBy(1 / 1.4)} disabled={zoom <= 1} />
            <BarButton label="Zoom in" icon={ZoomIn} onClick={() => zoomBy(1.4)} disabled={zoom >= MAX_ZOOM} />
          </div>
        </div>

        {/* A fixed height on wide screens, so the page does not jump under the pointer. */}
        <div className="mt-2 md:min-h-11 flex flex-col md:flex-row md:items-center gap-2" onKeyDown={handleBarKey}>
          {selectedNote ? (
            <>
              <div className="flex gap-2 md:flex-1">
                {selectedNote.kind === 'text' && (
                  <input type="text" dir="auto" aria-label="Text on the page" placeholder="Type here" autoComplete="off" value={selectedNote.text}
                    onChange={(e) => { const text = e.target.value; updateNote(selectedNote.id, () => ({ text })) }}
                    className="min-w-0 flex-1 h-11 md:h-9 bg-gray-50 dark:bg-black rounded-xl px-3 border border-gray-100 dark:border-white/5 focus:border-terracotta-500 outline-none font-medium text-base md:text-sm dark:text-white" />
                )}
                {doneButton}
              </div>
              <div className="flex items-center justify-between md:justify-start">
                <BarButton label="Smaller" icon={AArrowDown} onClick={() => resize(selectedNote, -1)} />
                <BarButton label="Bigger" icon={AArrowUp} onClick={() => resize(selectedNote, 1)} />
                {selectedNote.kind === 'text' && (
                  <>
                    <BarButton label="Letters closer" icon={FoldHorizontal} onClick={() => spreadBy(selectedNote, -0.25)} disabled={!selectedNote.pitch} />
                    <BarButton label="Letters apart" icon={UnfoldHorizontal} onClick={() => spreadBy(selectedNote, 0.25)} disabled={!selectedNote.text} />
                  </>
                )}
                <BarButton label="Move left" icon={ArrowLeft} onClick={() => nudge(selectedNote, -1, 0)} />
                <BarButton label="Move up" icon={ArrowUp} onClick={() => nudge(selectedNote, 0, -1)} />
                <BarButton label="Move down" icon={ArrowDown} onClick={() => nudge(selectedNote, 0, 1)} />
                <BarButton label="Move right" icon={ArrowRight} onClick={() => nudge(selectedNote, 1, 0)} />
                <BarButton label="Delete" icon={Trash2} onClick={() => removeNote(selectedNote)} />
              </div>
            </>
          ) : selectedField ? (
            <>
              <p className="md:hidden px-1 text-xs font-bold text-gray-700 dark:text-zinc-200 truncate">{fieldPosition + 1} of {typedBoxes.length} · {selectedField.box.field.label}{selectedField.box.field.required && ' *'}</p>
              <div className="flex items-center gap-1 md:flex-1">
                <BarButton label="Previous field" icon={ChevronLeft} onClick={() => goToField(-1)} disabled={fieldPosition === 0} />
                <div className="flex-1 min-w-0">
                  <FieldControl key={selectedField.box.field.name} field={selectedField.box.field} value={values[selectedField.box.field.name]} onChange={(value) => onChange(selectedField.box.field.name, value)} />
                </div>
                <BarButton label="Next field" icon={ChevronRight} onClick={() => goToField(1)} disabled={fieldPosition === typedBoxes.length - 1} />
                {doneButton}
              </div>
            </>
          ) : (
            <p className="px-1 text-xs text-gray-500 dark:text-zinc-400">
              {typedBoxes.length > 0
                ? 'Fill in the blue boxes, or tap anywhere else on the page to add your own text.'
                : 'Tap the page where you want to write. One box per letter? Drag the round handle to spread your text over the boxes.'}
            </p>
          )}
        </div>
      </div>

      <div ref={scrollerRef} onPointerDownCapture={() => { justDraggedRef.current = false; touchRef.current = null }}
        onTouchStartCapture={(e) => { touchRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }}
        className="overflow-x-auto space-y-6">
        {pages.map((page, pageIndex) => {
          const scale = scaleOf(page)
          return (
            <PageFrame key={pageIndex} index={pageIndex} page={page} image={images[pageIndex]} onNeedImage={onNeedImage} onTap={handleTap} onAddByKey={addByKey} zoom={zoom}>
              {page.boxes.map((box, i) => (
                <FieldBox key={i} box={box} page={page} scale={scale} compact={compact} value={values[box.field.name]}
                  selected={compact && selection?.kind === 'field' && selection.name === box.field.name}
                  onChange={(value) => onChange(box.field.name, value)} onActivate={() => activateBox(box, pageIndex)} />
              ))}
              <svg viewBox={`0 0 ${page.width} ${page.height}`} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden>
                {notes.filter(note => note.pageIndex === pageIndex).map(note => <NoteShape key={note.id} note={note} />)}
              </svg>
              {notes.filter(note => note.pageIndex === pageIndex).map(note => {
                const bounds = noteBounds(note)
                const active = selectedNote?.id === note.id
                const reach = active ? DRAG_REACH : TAP_REACH
                const roomRight = (page.width - bounds.left - bounds.width) * scale
                const roomBelow = (page.height - bounds.top - bounds.height) * scale
                const handlePlace = roomRight >= HANDLE_ROOM
                  ? { right: -28, top: '50%', transform: 'translateY(-50%)' }
                  : { right: Math.max(0, reach - roomRight), [roomBelow >= HANDLE_ROOM ? 'top' : 'bottom']: '100%' }
                return (
                  <div key={note.id} data-note={note.id} role="button" tabIndex={0} aria-label={note.kind === 'text' ? note.text || 'New text' : note.kind}
                    onMouseDown={(e) => { if (note.kind === 'text') e.preventDefault() }}
                    onPointerDown={(e) => startDrag(e, note, 'move')} onPointerMove={continueDrag} onPointerUp={endDrag} onPointerCancel={endDrag}
                    onKeyDown={(e) => handleNoteKey(e, note)}
                    className={`absolute cursor-move select-none outline-none ${active ? 'touch-none' : 'hover:bg-sky-300/20 focus-visible:ring-2 focus-visible:ring-sky-400'}`}
                    style={{
                      left: `calc(${percent(bounds.left, page.width)} - ${reach}px)`, top: `calc(${percent(bounds.top, page.height)} - ${reach}px)`,
                      width: `calc(${percent(bounds.width, page.width)} + ${reach * 2}px)`, height: `calc(${percent(bounds.height, page.height)} + ${reach * 2}px)`
                    }}>
                    {active && <span className="absolute inset-1.5 border border-dashed border-terracotta-500 rounded-sm pointer-events-none" />}
                    {active && note.kind === 'text' && <span className="absolute top-2 bottom-2 right-2 w-0.5 bg-terracotta-500 animate-pulse pointer-events-none" />}
                    {active && note.kind === 'text' && splitLetters(note.text).length > 1 && (
                      <span title="Drag to spread the letters over boxes"
                        onPointerDown={(e) => startDrag(e, note, 'spread')} onPointerMove={(e) => { e.stopPropagation(); continueDrag(e) }} onClick={(e) => e.stopPropagation()}
                        style={handlePlace} className="absolute w-9 h-9 flex items-center justify-center touch-none cursor-ew-resize">
                        <span className="w-4 h-4 rounded-full bg-terracotta-500 border-2 border-[#ffffff] shadow" />
                      </span>
                    )}
                  </div>
                )
              })}
            </PageFrame>
          )
        })}
      </div>
    </div>
  )
}
