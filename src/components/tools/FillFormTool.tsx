import { useState, useRef, useEffect, useMemo, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2, Lock, FormInput, FileWarning, LayoutList, FileText, Pencil, X, PenTool } from 'lucide-react'
import { toast } from 'sonner'

import { loadPdfDocument, renderPageThumbnail } from '../../utils/pdfHelpers'
import { FormField, FormValue, PageNote, ParsedForm, fillForm, parseForm, prepareFormBytes } from '../../utils/pdfForm'
import { addActivity } from '../../utils/recentActivity'
import { usePipeline } from '../../utils/pipelineContext'
import { useObjectURL } from '../../utils/useObjectURL'
import SuccessState from './shared/SuccessState'
import ToolSeoContent from './shared/ToolSeoContent'
import { NativeToolLayout } from './shared/NativeToolLayout'
import FieldControl from './fill/FieldControl'
import PageEditor, { PageLayout, WidgetBox, noteBounds, useNear } from './fill/PageEditor'

type ViewMode = 'page' | 'list'

const initialValues = (fields: FormField[]) =>
  Object.fromEntries(fields.map(field => [field.name, field.value])) as Record<string, FormValue>

const shorten = (text: string) => text.length > 40 ? `${text.slice(0, 40)}…` : text

/** How far outside the screen an element is, up or down. */
const distanceFromScreen = (element: Element) => {
  if (!element.isConnected) return Infinity
  const { top, bottom } = element.getBoundingClientRect()
  return Math.max(0, top - window.innerHeight, -bottom)
}

const readLayout = async (pdf: any, fields: FormField[]): Promise<PageLayout[]> => {
  const pages: PageLayout[] = []
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum)
    const viewport = page.getViewport({ scale: 1 })
    const boxes: WidgetBox[] = []
    for (const field of fields) {
      for (const widget of field.widgets) {
        if (widget.pageIndex !== pageNum - 1) continue
        // convertToViewportRectangle applies the page's rotation and crop-box offset.
        const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(widget.rect)
        const width = Math.abs(x2 - x1), height = Math.abs(y2 - y1)
        if (width < 1 || height < 1) continue
        boxes.push({ field, option: widget.option, fontSize: widget.fontSize, left: Math.min(x1, x2), top: Math.min(y1, y2), width, height })
      }
    }
    pages.push({ width: viewport.width, height: viewport.height, boxes, toPdfPoint: (x, y) => viewport.convertToPdfPoint(x, y) })
  }
  return pages
}

/** The part of the page around a field. Its name alone is often something like "Text77". */
function FieldSnippet({ box, page, pageIndex, image, onNeedImage }: { box: WidgetBox, page: PageLayout, pageIndex: number, image?: string, onNeedImage: (pageIndex: number, element: Element) => void }) {
  const ref = useNear((element) => onNeedImage(pageIndex, element))
  const width = Math.min(page.width, page.width * 0.55), height = width * 0.2
  // More room on the left and above, which is where forms print their labels.
  const x = Math.max(0, Math.min(page.width - width, box.left - width * 0.4))
  const y = Math.max(0, Math.min(page.height - height, box.top + Math.min(box.height, height) - height * 0.8))
  return (
    <div ref={ref} className="mb-2 rounded-lg overflow-hidden border border-gray-100 dark:border-white/5 bg-[#ffffff]" style={{ aspectRatio: `${width} / ${height}` }}>
      {image && (
        <svg viewBox={`${x} ${y} ${width} ${height}`} className="block w-full h-full" aria-hidden>
          <image href={image} width={page.width} height={page.height} preserveAspectRatio="none" />
          <rect x={box.left} y={box.top} width={box.width} height={box.height} fill="#38bdf8" fillOpacity={0.25} stroke="#0ea5e9" />
        </svg>
      )}
    </div>
  )
}

export default function FillFormTool() {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const { consumePipelineFile, setPipelineFile } = usePipeline()
  const { objectUrl, createUrl, clearUrls } = useObjectURL()

  const [file, setFile] = useState<File | null>(null)
  const [needsPassword, setNeedsPassword] = useState(false)
  const [password, setPassword] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)
  const [bytes, setBytes] = useState<Uint8Array | null>(null)
  const [form, setForm] = useState<ParsedForm | null>(null)
  const [pages, setPages] = useState<PageLayout[]>([])
  const [images, setImages] = useState<Record<number, string>>({})
  const [notes, setNotes] = useState<PageNote[]>([])
  const [values, setValues] = useState<Record<string, FormValue>>({})
  const [view, setView] = useState<ViewMode>('page')
  const [flatten, setFlatten] = useState(true)
  const [customFileName, setCustomFileName] = useState('paperknife-filled')
  const [result, setResult] = useState<Uint8Array | null>(null)
  const loadIdRef = useRef(0)
  const pdfRef = useRef<any>(null)
  const requestedImagesRef = useRef(new Set<number>())
  const waitingImagesRef = useRef<{ pageIndex: number, element: Element }[]>([])
  const drawingRef = useRef(false)
  const mountedRef = useRef(true)

  const closePdf = () => {
    pdfRef.current?.destroy().catch(() => {})
    pdfRef.current = null
    requestedImagesRef.current.clear()
    waitingImagesRef.current = []
  }

  useEffect(() => {
    mountedRef.current = true
    const pipelined = consumePipelineFile()
    if (pipelined) handleFile(new File([pipelined.buffer as any], pipelined.name, { type: 'application/pdf' }))
    return () => { mountedRef.current = false; closePdf() }
  }, [])

  const reset = () => {
    loadIdRef.current += 1
    setFile(null); setNeedsPassword(false); setPassword(''); setBytes(null); setForm(null); setPages([]); setImages({}); setNotes([]); setValues({}); setResult(null); setView('page'); setFlatten(true); clearUrls(); closePdf()
  }

  /** Draws pages one at a time, and of those asked for always the one closest to the screen first. */
  const needImage = useCallback(async (pageIndex: number, element: Element) => {
    if (!pdfRef.current || requestedImagesRef.current.has(pageIndex)) return
    requestedImagesRef.current.add(pageIndex)
    waitingImagesRef.current.push({ pageIndex, element })
    if (drawingRef.current) return
    drawingRef.current = true
    while (waitingImagesRef.current.length) {
      const pdf = pdfRef.current
      const next = waitingImagesRef.current.reduce((best, page) => distanceFromScreen(page.element) < distanceFromScreen(best.element) ? page : best)
      waitingImagesRef.current = waitingImagesRef.current.filter(page => page !== next)
      const image = await renderPageThumbnail(pdf, next.pageIndex + 1, 1.0, 1600)
      if (pdfRef.current === pdf) setImages(current => ({ ...current, [next.pageIndex]: image }))
    }
    drawingRef.current = false
  }, [])

  const openForm = async (selected: File, pass?: string) => {
    const loadId = ++loadIdRef.current
    const isCurrent = () => mountedRef.current && loadId === loadIdRef.current
    let opened: any = null
    setIsProcessing(true)
    try {
      const prepared = await prepareFormBytes(selected, pass)
      if (!isCurrent()) return
      if (prepared.status === 'needs-password') { setNeedsPassword(true); return }
      const parsed = await parseForm(prepared.bytes)
      if (!isCurrent()) return
      if (parsed.fields.length || !parsed.hasXfa) {
        opened = await loadPdfDocument(new File([prepared.bytes.slice() as any], 'form.pdf', { type: 'application/pdf' }))
        const layout = await readLayout(opened, parsed.fields)
        if (!isCurrent()) return
        closePdf()
        pdfRef.current = opened
        setPages(layout)
      }
      setNeedsPassword(false); setBytes(prepared.bytes); setForm(parsed); setValues(initialValues(parsed.fields))
    } catch (error: any) {
      if (!isCurrent()) return
      if (pass) toast.error('Incorrect password, or the file could not be decrypted.')
      else {
        toast.error(error?.message || 'Could not read this PDF.')
        reset()
        setIsProcessing(false)
      }
    } finally {
      if (opened && opened !== pdfRef.current) opened.destroy().catch(() => {})
      if (loadId === loadIdRef.current) setIsProcessing(false)
    }
  }

  const handleFile = (selected: File) => {
    if (selected.type !== 'application/pdf' && !selected.name.toLowerCase().endsWith('.pdf')) return
    reset()
    setFile(selected)
    setCustomFileName(`${selected.name.replace(/\.pdf$/i, '')}-filled`)
    void openForm(selected)
  }

  const setValue = (name: string, value: FormValue) => setValues(prev => ({ ...prev, [name]: value }))

  const missingRequired = useMemo(() => (form?.fields ?? []).filter(field => {
    if (!field.required || field.readOnly) return false
    const value = values[field.name]
    return Array.isArray(value) ? value.length === 0 : value === '' || value === false
  }), [form, values])

  const written = notes.filter(note => note.kind !== 'text' || note.text.trim())

  const save = async () => {
    if (!bytes || !form) return
    if (!form.fields.length && !written.length) { toast.info('Tap the page and type something first.'); return }
    if (missingRequired.length) toast.warning(`${missingRequired.length} required field${missingRequired.length > 1 ? 's are' : ' is'} still empty.`)
    setIsProcessing(true)
    try {
      const output = await fillForm(bytes, form.fields, values, { flatten, notes: written, pages: pages.map(page => page.toPdfPoint) })
      if (flatten && !output.flattened) toast.warning('This form could not be flattened, so its fields stay editable. Your answers are saved.')
      if (output.tooLong.length) {
        const labels = form.fields.filter(field => output.tooLong.includes(field.name)).map(field => `“${field.label}”`)
        toast.warning(`Too long for the box, so the end is cut off: ${labels.join(', ')}. Shorten it, or tap the page and type it where there is room.`, { duration: 10_000 })
      }
      const offPage = written.filter(note => {
        const { left, width } = noteBounds(note)
        return left + width > pages[note.pageIndex].width
      })
      if (offPage.length) toast.warning(`Runs off the edge of page ${offPage[0].pageIndex + 1}, so the end is cut off: “${shorten(offPage[0].text)}”. Make it smaller or split it over two lines.`, { duration: 10_000 })
      const blob = new Blob([output.bytes as any], { type: 'application/pdf' })
      const url = createUrl(blob)
      setResult(output.bytes)
      addActivity({ name: `${customFileName || 'filled'}.pdf`, tool: 'Fill Form', size: blob.size, resultUrl: url })
    } catch (error: any) {
      toast.error(error?.message || 'Could not save the form.')
    } finally { setIsProcessing(false) }
  }

  const sendToSignature = () => {
    if (!result) return
    setPipelineFile({ buffer: result, name: `${customFileName || 'filled'}.pdf`, type: 'application/pdf', sourceTool: 'Fill Form' })
    navigate('/signature')
  }

  const fieldsByPage = useMemo(() => {
    const groups = new Map<number, FormField[]>()
    for (const field of form?.fields ?? []) {
      const pageIndex = field.widgets[0]?.pageIndex ?? -1
      groups.set(pageIndex, [...(groups.get(pageIndex) ?? []), field])
    }
    return [...groups.entries()].sort(([a], [b]) => a - b)
  }, [form])

  const hasFields = !!form && form.fields.length > 0
  const ready = hasFields || pages.length > 0
  const ActionButton = () => (
    <button onClick={save} disabled={isProcessing} className="w-full bg-terracotta-500 hover:bg-terracotta-600 text-white font-black uppercase tracking-widest transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-3 shadow-xl shadow-terracotta-500/20 py-4 rounded-2xl text-sm md:p-6 md:rounded-3xl md:text-xl">
      {isProcessing ? <Loader2 className="animate-spin" /> : <><FormInput size={20} /> Save Filled PDF</>}
    </button>
  )

  return (
    <NativeToolLayout title="Fill PDF Form" description="Type into any PDF form, even a scan, then save or sign it. Processed locally." actions={ready && !objectUrl && <ActionButton />}>
      <input type="file" accept=".pdf" className="hidden" ref={fileInputRef} onChange={(e) => { const picked = e.target.files?.[0]; e.target.value = ''; if (picked) handleFile(picked) }} />

      {!file ? (
        <button onClick={() => fileInputRef.current?.click()} className="w-full border-2 border-dashed border-terracotta-300 dark:border-terracotta-800 rounded-[2.5rem] p-12 md:p-16 text-center bg-white dark:bg-zinc-900/60 hover:bg-terracotta-50 dark:hover:bg-terracotta-900/10 hover:border-terracotta-400 transition-all cursor-pointer group shadow-clay-sm dark:shadow-none">
          <div className="w-20 h-20 bg-terracotta-50 dark:bg-terracotta-900/20 text-terracotta-500 rounded-full flex items-center justify-center mx-auto mb-6 group-hover:scale-110 transition-transform"><FormInput size={32} /></div>
          <h3 className="text-xl font-bold dark:text-white mb-2">Select a PDF Form</h3>
          <p className="text-sm text-gray-400 font-medium">Tap to browse or drag and drop here</p>
          <span className="mt-4 inline-flex items-center gap-2 px-6 py-2.5 bg-terracotta-500 text-white rounded-full text-xs font-black uppercase tracking-widest shadow-lg shadow-terracotta-500/20 group-hover:shadow-xl group-hover:scale-105 transition-all">Choose File</span>
        </button>
      ) : objectUrl ? (
        <>
          <SuccessState
            message="Form Filled!"
            downloadUrl={objectUrl}
            fileName={`${customFileName || 'filled'}.pdf`}
            onStartOver={reset}
            nextAction={{ label: 'Sign this PDF', icon: PenTool, onClick: sendToSignature }}
          />
          <button onClick={() => { setResult(null); clearUrls() }} className="mt-3 w-full p-3 flex items-center justify-center gap-2 text-xs font-black uppercase tracking-widest text-gray-500 hover:text-terracotta-500 transition-colors"><Pencil size={14} /> Keep editing</button>
        </>
      ) : (
        <div className="space-y-6 animate-in fade-in duration-500">
          <div className="bg-white dark:bg-zinc-900 p-4 md:p-6 rounded-3xl border border-gray-100 dark:border-white/5 flex items-center gap-4 shadow-sm">
            <div className="w-12 h-12 bg-terracotta-50 dark:bg-terracotta-900/20 text-terracotta-500 rounded-xl flex items-center justify-center shrink-0"><FileText size={20} /></div>
            <div className="flex-1 min-w-0">
              <h3 className="font-bold text-sm truncate dark:text-white">{file.name}</h3>
              <p className="text-[10px] text-gray-400 uppercase font-black tracking-widest">
                {hasFields ? `${form.fields.length} fillable field${form.fields.length === 1 ? '' : 's'}` : form ? `${pages.length} page${pages.length === 1 ? '' : 's'}` : needsPassword ? 'Password required' : 'Reading form…'}
              </p>
            </div>
            <button onClick={reset} aria-label="Close file" className="p-2 text-gray-400 hover:text-terracotta-500 transition-colors"><X size={20} /></button>
          </div>

          {needsPassword ? (
            <div className="max-w-md mx-auto p-8 bg-white dark:bg-zinc-900 rounded-3xl border border-gray-100 dark:border-white/5 text-center space-y-4">
              <Lock size={32} className="mx-auto text-terracotta-500" />
              <p className="text-sm text-gray-500 dark:text-zinc-400">This form needs a password to open.</p>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && password) void openForm(file, password) }} className="w-full bg-gray-50 dark:bg-black rounded-xl px-4 py-4 border border-transparent focus:border-terracotta-500 outline-none font-bold text-lg text-center dark:text-white" placeholder="••••••••" autoFocus />
              <button onClick={() => void openForm(file, password)} disabled={!password || isProcessing} className="w-full p-4 bg-terracotta-500 text-white rounded-xl font-black uppercase tracking-widest text-sm disabled:opacity-50 flex items-center justify-center gap-2">
                {isProcessing ? <Loader2 className="animate-spin" size={18} /> : 'Unlock'}
              </button>
            </div>
          ) : !form ? (
            <div className="flex items-center justify-center py-16"><Loader2 className="animate-spin text-terracotta-500" size={32} /></div>
          ) : !ready ? (
            <div className="max-w-lg mx-auto p-8 bg-white dark:bg-zinc-900 rounded-3xl border border-gray-100 dark:border-white/5 text-center space-y-3">
              <FileWarning size={32} className="mx-auto text-terracotta-500" />
              <h3 className="font-bold dark:text-white">This is an Adobe XFA form</h3>
              <p className="text-sm text-gray-500 dark:text-zinc-400">XFA forms (made with Adobe LiveCycle) can only be filled in Adobe Acrobat or Acrobat Reader. Once filled there, you can sign it here with the Signature tool.</p>
              <button onClick={() => { if (bytes) setPipelineFile({ buffer: bytes, name: file.name, type: 'application/pdf' }); navigate('/signature') }} className="mt-2 inline-flex items-center gap-2 px-6 py-3 bg-terracotta-500 text-white rounded-full text-xs font-black uppercase tracking-widest">
                <PenTool size={14} /> Open in Signature
              </button>
            </div>
          ) : (
            <>
              {hasFields && <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex p-1 bg-white dark:bg-zinc-900 rounded-2xl border border-gray-100 dark:border-white/5 shadow-sm">
                  {([['page', FileText, 'On page'], ['list', LayoutList, 'As list']] as const).map(([mode, Icon, label]) => (
                    <button key={mode} onClick={() => setView(mode)} aria-pressed={view === mode} className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-colors ${view === mode ? 'bg-terracotta-500 text-white' : 'text-gray-400 hover:text-terracotta-500'}`}>
                      <Icon size={14} /> {label}
                    </button>
                  ))}
                </div>
                {missingRequired.length > 0 && <p className="text-[10px] font-black uppercase tracking-widest text-amber-600">{missingRequired.length} required left</p>}
              </div>}

              {view === 'page' ? (
                <PageEditor pages={pages} images={images} onNeedImage={needImage} values={values} onChange={setValue} notes={notes} onNotesChange={setNotes} />
              ) : (
                <div className="space-y-6">
                  {fieldsByPage.map(([pageIndex, fields]) => (
                    <div key={pageIndex} className="bg-white dark:bg-zinc-900 p-6 rounded-[2rem] border border-gray-100 dark:border-white/5 shadow-sm space-y-5">
                      <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-400">{pageIndex >= 0 ? `Page ${pageIndex + 1}` : 'Other fields'}</h4>
                      {fields.map(field => {
                        const box = pages[pageIndex]?.boxes.find(candidate => candidate.field === field)
                        return <div key={field.name}>
                          <label className="block text-xs font-bold text-gray-700 dark:text-zinc-200 mb-2">
                            {field.label}{field.required && <span className="text-terracotta-500"> *</span>}
                          </label>
                          {box && <FieldSnippet box={box} page={pages[pageIndex]} pageIndex={pageIndex} image={images[pageIndex]} onNeedImage={needImage} />}
                          <FieldControl field={field} value={values[field.name]} onChange={(value) => setValue(field.name, value)} />
                        </div>
                      })}
                    </div>
                  ))}
                </div>
              )}

              {form.skippedSignatureFields > 0 && (
                <p className="text-xs text-gray-500 dark:text-zinc-400 text-center">This form has {form.skippedSignatureFields === 1 ? 'a signature box' : `${form.skippedSignatureFields} signature boxes`}. Save first, then choose “Sign this PDF”.</p>
              )}

              <div className="bg-white dark:bg-zinc-900 p-6 rounded-[2rem] border border-gray-100 dark:border-white/5 shadow-sm space-y-5">
                {hasFields && <label className="flex items-start gap-3 cursor-pointer">
                  <input type="checkbox" checked={flatten} onChange={(e) => setFlatten(e.target.checked)} className="mt-0.5 w-5 h-5 accent-terracotta-500 shrink-0" />
                  <span>
                    <span className="block text-sm font-bold dark:text-white">Lock answers into the page</span>
                    <span className="block text-xs text-gray-500 dark:text-zinc-400">Recommended before sending. Untick to keep the fields editable so you can finish later.</span>
                  </span>
                </label>}
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-3 px-1">Output Filename</label>
                  <input type="text" value={customFileName} onChange={(e) => setCustomFileName(e.target.value)} className="w-full bg-gray-50 dark:bg-black rounded-xl px-4 py-3 border border-transparent focus:border-terracotta-500 outline-none font-bold text-sm dark:text-white" />
                </div>
              </div>
            </>
          )}
        </div>
      )}

      <ToolSeoContent route="/fill-pdf" />
    </NativeToolLayout>
  )
}
