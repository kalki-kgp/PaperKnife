/**
 * PaperKnife - The Swiss Army Knife for PDFs
 * Copyright (C) 2026 kalki-kgp
 *
 * Derived from PaperKnife by potatameister, licensed AGPL-3.0:
 * https://github.com/potatameister/PaperKnife
 * Copyright (C) 2026 potatameister
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { useState, useEffect, Suspense, lazy, useCallback } from 'react'
import {
  Layers, Scissors, Zap, Lock, Unlock,
  RotateCw, Type, Hash, Tags, FileText, ArrowUpDown, PenTool,
  Wrench, ImagePlus, FileImage, Palette, X, ChevronDown, GitCompare, Crop as CropIcon, FileType2, FormInput
} from 'lucide-react'
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom'
import { RouteSeo } from './components/RouteSeo'
import { VisitPing } from './components/VisitPing'
import { Toaster, toast } from 'sonner'
import { Tool } from './types'
import Layout from './components/Layout'
import LayoutMidnight from './components/midnight/LayoutMidnight'
import WebViewMidnight from './components/midnight/WebViewMidnight'
import { PipelineProvider, usePipeline } from './utils/pipelineContext'
import { clearActivity, updateLastSeen, getLastSeen } from './utils/recentActivity'
import { useDesignVariant } from './utils/designVariant'
import {
  consumePendingSharedPdfFile,
  isPdfFile,
  subscribeToLaunchedFiles,
  subscribeToSharedFileReady
} from './utils/externalFileIntake'
import ScrollToTop from './components/ScrollToTop'
import { COMPRESS_TARGETS } from './seo'

import WebView from './components/WebView'
import About from './components/About'
import Thanks from './components/Thanks'
import PrivacyPolicy from './components/PrivacyPolicy'
import SettingsView from './components/Settings'
import Feedback from './components/Feedback'
const PdfPreview = lazy(() => import('./components/PdfPreview'))

const MergeTool = lazy(() => import('./components/tools/MergeTool'))
const SplitTool = lazy(() => import('./components/tools/SplitTool'))
const ProtectTool = lazy(() => import('./components/tools/ProtectTool'))
const CompressTool = lazy(() => import('./components/tools/CompressTool'))
const UnlockTool = lazy(() => import('./components/tools/UnlockTool'))
const PdfToImageTool = lazy(() => import('./components/tools/PdfToImageTool'))
const RotateTool = lazy(() => import('./components/tools/RotateTool'))
const PdfToTextTool = lazy(() => import('./components/tools/PdfToTextTool'))
const RearrangeTool = lazy(() => import('./components/tools/RearrangeTool'))
const WatermarkTool = lazy(() => import('./components/tools/WatermarkTool'))
const PageNumberTool = lazy(() => import('./components/tools/PageNumberTool'))
const MetadataTool = lazy(() => import('./components/tools/MetadataTool'))
const ImageToPdfTool = lazy(() => import('./components/tools/ImageToPdfTool'))
const SignatureTool = lazy(() => import('./components/tools/SignatureTool'))
const FillFormTool = lazy(() => import('./components/tools/FillFormTool'))
const RepairTool = lazy(() => import('./components/tools/RepairTool'))
const ExtractImagesTool = lazy(() => import('./components/tools/ExtractImagesTool'))
const GrayscaleTool = lazy(() => import('./components/tools/GrayscaleTool'))
const CompareTool = lazy(() => import('./components/tools/CompareTool'))
const CropTool = lazy(() => import('./components/tools/CropTool'))
const WordToPdfTool = lazy(() => import('./components/tools/WordToPdfTool'))

const tools: Tool[] = [
  { title: 'Merge PDF', desc: 'Combine multiple PDF files into one document.', icon: Layers, implemented: true, path: '/merge', category: 'Edit', color: 'text-terracotta-500', bg: 'bg-terracotta-50 dark:bg-terracotta-900/20' },
  { title: 'Split PDF', desc: 'Visually extract specific pages or ranges.', icon: Scissors, implemented: true, path: '/split', category: 'Edit', color: 'text-blue-500', bg: 'bg-blue-50 dark:bg-blue-900/20' },
  { title: 'Compress PDF', desc: 'Optimize your file size for easier sharing.', icon: Zap, implemented: true, path: '/compress', category: 'Optimize', color: 'text-amber-500', bg: 'bg-amber-50 dark:bg-amber-900/20' },
  { title: 'Protect PDF', desc: 'Secure your documents with strong encryption.', icon: Lock, implemented: true, path: '/protect', category: 'Secure', color: 'text-indigo-500', bg: 'bg-indigo-50 dark:bg-indigo-900/20' },
  { title: 'Unlock PDF', desc: 'Remove passwords from your protected files.', icon: Unlock, implemented: true, path: '/unlock', category: 'Secure', color: 'text-violet-500', bg: 'bg-violet-50 dark:bg-violet-900/20' },
  { title: 'Rotate PDF', desc: 'Fix page orientation permanently.', icon: RotateCw, implemented: true, path: '/rotate-pdf', category: 'Edit', color: 'text-orange-500', bg: 'bg-orange-50 dark:bg-orange-900/20' },
  { title: 'Crop PDF', desc: 'Trim margins with a local hard-crop rebuild.', icon: CropIcon, implemented: true, path: '/crop-pdf', category: 'Edit', color: 'text-rose-500', bg: 'bg-rose-50 dark:bg-rose-900/20' },
  { title: 'Rearrange PDF', desc: 'Drag and drop pages to reorder them.', icon: ArrowUpDown, implemented: true, path: '/rearrange-pdf', category: 'Edit', color: 'text-emerald-500', bg: 'bg-emerald-50 dark:bg-emerald-900/20' },
  { title: 'Page Numbers', desc: 'Add numbering to your documents automatically.', icon: Hash, implemented: true, path: '/page-numbers', category: 'Edit', color: 'text-sky-500', bg: 'bg-sky-50 dark:bg-sky-900/20' },
  { title: 'Watermark', desc: 'Overlay custom text for branding or security.', icon: Type, implemented: true, path: '/watermark', category: 'Edit', color: 'text-purple-500', bg: 'bg-purple-50 dark:bg-purple-900/20' },
  { title: 'Metadata', desc: 'Edit document properties for better privacy.', icon: Tags, implemented: true, path: '/metadata', category: 'Secure', color: 'text-cyan-500', bg: 'bg-cyan-50 dark:bg-cyan-900/20' },
  { title: 'Signature', desc: 'Add your electronic signature to any document.', icon: PenTool, implemented: true, path: '/signature', category: 'Edit', color: 'text-pink-500', bg: 'bg-pink-50 dark:bg-pink-900/20' },
  { title: 'Fill PDF Form', desc: 'Type into form fields, then save or sign.', icon: FormInput, implemented: true, path: '/fill-pdf', category: 'Edit', color: 'text-sky-600', bg: 'bg-sky-50 dark:bg-sky-900/20' },
  { title: 'Grayscale', desc: 'Convert all document pages to black and white.', icon: Palette, implemented: true, path: '/grayscale', category: 'Optimize', color: 'text-zinc-500', bg: 'bg-zinc-50 dark:bg-zinc-900/20' },
  { title: 'PDF to Image', desc: 'Convert document pages into high-quality images.', icon: FileImage, implemented: true, path: '/pdf-to-image', category: 'Convert', color: 'text-lime-500', bg: 'bg-lime-50 dark:bg-lime-900/20' },
  { title: 'Image to PDF', desc: 'Convert JPG, PNG, and WebP into a professional PDF.', icon: ImagePlus, implemented: true, path: '/image-to-pdf', category: 'Convert', color: 'text-teal-500', bg: 'bg-teal-50 dark:bg-teal-900/20' },
  { title: 'Extract Images', desc: 'Pull out all original images embedded in a PDF.', icon: FileImage, implemented: true, path: '/extract-images', category: 'Convert', color: 'text-yellow-500', bg: 'bg-yellow-50 dark:bg-yellow-900/20' },
  { title: 'PDF to Text', desc: 'Extract plain text from your PDF documents.', icon: FileText, implemented: true, path: '/pdf-to-text', category: 'Convert', color: 'text-blue-600', bg: 'bg-blue-100 dark:bg-blue-900/20' },
  { title: 'Word to PDF', desc: 'Convert Word (.docx) documents into a shareable PDF.', icon: FileType2, implemented: true, path: '/word-to-pdf', category: 'Convert', color: 'text-blue-500', bg: 'bg-blue-50 dark:bg-blue-900/20' },
  { title: 'Repair PDF', desc: 'Attempt to fix corrupted or unreadable documents.', icon: Wrench, implemented: true, path: '/repair', category: 'Optimize', color: 'text-red-500', bg: 'bg-red-50 dark:bg-red-900/20' },
  { title: 'Compare PDFs', desc: 'Spot differences between two documents, side by side.', icon: GitCompare, implemented: true, path: '/compare', category: 'Edit', color: 'text-rose-500', bg: 'bg-rose-50 dark:bg-rose-900/20' },
]

export const IS_OCR_DISABLED = import.meta.env.VITE_DISABLE_OCR === 'true'
export const activeTools = IS_OCR_DISABLED
  ? tools.filter(t => t.path !== '/pdf-to-text')
  : tools

function QuickDropModal({ file, onClear, onBack }: { file: File, onClear: () => void, onBack?: () => void }) {
  const navigate = useNavigate()
  const { setPipelineFile } = usePipeline()
  const [showMore, setShowMore] = useState(false)

  const essentials = activeTools.slice(0, 4)
  const otherTools = activeTools.slice(4)

  const handleAction = async (path: string, title: string) => {
    toast.loading(`Importing ${file.name}...`, { id: 'quick-load' })

    try {
      const buffer = await file.arrayBuffer()
      setPipelineFile({
        buffer: new Uint8Array(buffer),
        name: file.name,
        type: file.type || (file.name.endsWith('.zip') ? 'application/zip' : 'application/pdf')
      })

      onClear()
      navigate(path)
      toast.success(`Opened in ${title}`, { id: 'quick-load' })
    } catch {
      toast.error('Failed to process file', { id: 'quick-load' })
    }
  }

  return (
    <div className="fixed inset-0 z-[600] flex items-end sm:items-center justify-center p-0 sm:p-6 bg-black/60 backdrop-blur-md animate-in fade-in duration-300">
      <div className="w-full max-w-md bg-[#FFF3F0] dark:bg-zinc-950 rounded-t-[2.5rem] sm:rounded-[2.5rem] shadow-2xl overflow-hidden border-t border-x border-white/10 sm:border animate-in slide-in-from-bottom-full duration-500 ease-out">

        <div className="p-6 pb-2">
          <div className="flex items-center justify-between mb-6">
             <div className="flex items-center gap-3">
                {onBack && (
                  <button onClick={onBack} aria-label="Go back" className="p-2 -ml-2 text-gray-400 hover:text-terracotta-500 transition-colors">
                    <ChevronDown className="rotate-90" size={20} />
                  </button>
                )}
                <div className="w-10 h-10 bg-terracotta-500 text-white rounded-xl flex items-center justify-center shadow-lg shadow-terracotta-500/20">
                   <FileText size={20} />
                </div>
                <div className="min-w-0">
                   <h3 className="text-lg font-black dark:text-white truncate max-w-[200px] leading-none mb-1">{file.name}</h3>
                   <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{(file.size / (1024*1024)).toFixed(2)} MB • PDF Document</p>
                </div>
             </div>
             <button onClick={onClear} aria-label="Close" className="p-2 bg-gray-100 dark:bg-zinc-900 rounded-full text-gray-400 hover:text-terracotta-500 transition-colors"><X size={18}/></button>
          </div>
        </div>

        <div className="px-6 pb-6 space-y-4 max-h-[60vh] overflow-y-auto scrollbar-hide">
           <div>
              <h4 className="text-[10px] font-black text-gray-400 dark:text-zinc-500 uppercase tracking-[0.2em] mb-3 ml-1">Essentials</h4>
              <div className="grid grid-cols-2 gap-2.5">
                 {essentials.map(tool => (
                   <button
                     key={tool.title}
                     onClick={() => tool.path && handleAction(tool.path, tool.title)}
                     className="flex items-center gap-3 p-3 bg-white dark:bg-zinc-900 rounded-2xl border border-gray-100 dark:border-white/5 active:bg-gray-50 dark:active:bg-zinc-800 active:scale-95 transition-all shadow-sm group"
                   >
                     <div className={`p-2 rounded-xl ${tool.bg} ${tool.color} group-active:scale-110 transition-transform`}>
                       <tool.icon size={18} strokeWidth={2.5} />
                     </div>
                     <span className="text-xs font-bold text-gray-900 dark:text-zinc-200">{tool.title}</span>
                   </button>
                 ))}
              </div>
           </div>

           <div>
              <button
                onClick={() => setShowMore(!showMore)}
                className="w-full flex items-center justify-between p-4 bg-white dark:bg-zinc-900 border border-gray-100 dark:border-white/5 rounded-2xl text-[10px] font-black uppercase tracking-widest text-gray-500 hover:text-terracotta-500 transition-colors shadow-sm"
              >
                <span>Full Tool Catalog</span>
                <ChevronDown size={14} className={`transition-transform duration-300 ${showMore ? 'rotate-180' : ''}`} />
              </button>

              {showMore && (
                <div className="grid grid-cols-2 gap-2.5 mt-3 animate-in slide-in-from-top-2 duration-300 pb-2">
                   {otherTools.map(tool => (
                     <button
                       key={tool.title}
                       onClick={() => tool.path && handleAction(tool.path, tool.title)}
                       className="flex items-center gap-3 p-3 bg-white dark:bg-zinc-900 rounded-2xl border border-gray-100 dark:border-white/5 active:bg-gray-50 dark:active:bg-zinc-800 active:scale-95 transition-all shadow-sm group"
                     >
                       <div className={`p-2 rounded-xl ${tool.bg} ${tool.color} group-active:scale-110 transition-transform`}>
                         <tool.icon size={18} strokeWidth={2.5} />
                       </div>
                       <span className="text-xs font-bold text-gray-900 dark:text-zinc-200">{tool.title}</span>
                     </button>
                   ))}
                </div>
              )}
           </div>
        </div>
      </div>
    </div>
  )
}

function App() {
  const [droppedFile, setDroppedFile] = useState<File | null>(null)
  const [showQuickDrop, setShowQuickDrop] = useState(false)
  const [designVariant, setDesignVariant] = useDesignVariant()

  const openExternalFile = useCallback((file: File) => {
    if (!isPdfFile(file)) {
      toast.error('Please open a valid PDF file.')
      return
    }

    setDroppedFile(file)
    setShowQuickDrop(false)
  }, [])

  useEffect(() => {
    const isAutoWipeEnabled = localStorage.getItem('autoWipe') === 'true'
    const timerMinutes = parseInt(localStorage.getItem('autoWipeTimer') || '15')
    const lastSeen = getLastSeen()
    const now = Date.now()

    if (isAutoWipeEnabled) {
      const elapsedMinutes = (now - lastSeen) / (1000 * 60)
      if (timerMinutes === 0 || (lastSeen > 0 && elapsedMinutes >= timerMinutes)) {
        clearActivity().then(() => {
          console.log(`Auto-Wipe triggered (${elapsedMinutes.toFixed(1)}m inactivity).`)
        })
      }
    }

    updateLastSeen()
    const interval = setInterval(updateLastSeen, 30000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    const root = window.document.documentElement
    root.classList.remove('dark')
    root.style.colorScheme = 'light'
  }, [])

  useEffect(() => {
    const handleGlobalTrigger = (e: CustomEvent<{ file: File }>) => {
      if (e.detail?.file) {
        setDroppedFile(e.detail.file)
        setShowQuickDrop(true)
      }
    }
    window.addEventListener('open-quick-drop', handleGlobalTrigger as EventListener)
    return () => window.removeEventListener('open-quick-drop', handleGlobalTrigger as EventListener)
  }, [])

  useEffect(() => {
    let isCancelled = false
    let isDraining = false

    const drainPendingSharedFile = async () => {
      if (isCancelled || isDraining) return
      isDraining = true

      try {
        const file = await consumePendingSharedPdfFile()
        if (!isCancelled && file) openExternalFile(file)
      } catch (error) {
        console.error('Shared PDF intake failed:', error)
        if (!isCancelled) toast.error('Could not open the shared PDF.')
      } finally {
        isDraining = false
      }
    }

    const drainOnFocus = () => {
      void drainPendingSharedFile()
    }

    const drainOnVisibility = () => {
      if (document.visibilityState === 'visible') void drainPendingSharedFile()
    }

    const unsubscribeLaunchQueue = subscribeToLaunchedFiles(openExternalFile)
    const unsubscribeSharedReady = subscribeToSharedFileReady(drainOnFocus)

    void drainPendingSharedFile()
    window.addEventListener('focus', drainOnFocus)
    window.addEventListener('pageshow', drainOnFocus)
    document.addEventListener('visibilitychange', drainOnVisibility)

    return () => {
      isCancelled = true
      unsubscribeLaunchQueue()
      unsubscribeSharedReady()
      window.removeEventListener('focus', drainOnFocus)
      window.removeEventListener('pageshow', drainOnFocus)
      document.removeEventListener('visibilitychange', drainOnVisibility)
    }
  }, [openExternalFile])

  const LoadingSpinner = () => (
    <div className="h-full w-full flex items-center justify-center bg-[#FFF3F0] dark:bg-black min-h-[60vh]">
      <div className="w-8 h-8 border-4 border-terracotta-500 border-t-transparent rounded-full animate-spin"></div>
    </div>
  )

  const handleGlobalDrop = (files: FileList) => {
    const file = files[0]
    if (!file || !isPdfFile(file)) {
      toast.error('Please drop a valid PDF file.')
      return
    }
    setDroppedFile(file)
    setShowQuickDrop(false)
  }

  const ShellComponent: React.ComponentType<React.ComponentProps<typeof Layout>> =
    designVariant === 'midnight' ? LayoutMidnight : Layout
  const HomeView =
    designVariant === 'midnight'
      ? <WebViewMidnight tools={activeTools} />
      : <WebView tools={activeTools} />

  return (
    <BrowserRouter>
      <RouteSeo />
      <VisitPing />
      <ScrollToTop />
      <PipelineProvider>
        <ShellComponent
          theme="light"
          toggleTheme={() => {}}
          tools={activeTools}
          onFileDrop={handleGlobalDrop}
          variant={designVariant}
          onChangeVariant={setDesignVariant}
        >
          <Toaster
            position="top-center"
            expand={true}
            richColors
            duration={2000}
            toastOptions={{
              className: 'dark:bg-zinc-900 dark:text-white dark:border-white/10 mt-12',
              style: { zIndex: 1000 }
            }}
          />

          {droppedFile && (
            <Suspense fallback={<LoadingSpinner />}>
              <PdfPreview
                file={droppedFile}
                onClose={() => {
                  setDroppedFile(null)
                  setShowQuickDrop(false)
                }}
                onProcess={() => setShowQuickDrop(true)}
              />
            </Suspense>
          )}

          {droppedFile && showQuickDrop && (
            <QuickDropModal
              file={droppedFile}
              onClear={() => {
                setDroppedFile(null)
                setShowQuickDrop(false)
              }}
              onBack={() => setShowQuickDrop(false)}
            />
          )}

          <Suspense fallback={<LoadingSpinner />}>
            <Routes>
              <Route path="/" element={HomeView} />
              <Route path="/merge" element={<MergeTool />} />
              <Route path="/split" element={<SplitTool />} />
              <Route path="/protect" element={<ProtectTool />} />
              <Route path="/unlock" element={<UnlockTool />} />
              <Route path="/compress" element={<CompressTool />} />
              {COMPRESS_TARGETS.map((target) => (
                <Route key={target.path} path={target.path} element={<CompressTool target={target} />} />
              ))}
              <Route path="/pdf-to-image" element={<PdfToImageTool />} />
              <Route path="/rotate-pdf" element={<RotateTool />} />
              <Route path="/crop-pdf" element={<CropTool />} />
              {!IS_OCR_DISABLED && <Route path="/pdf-to-text" element={<PdfToTextTool />} />}
              <Route path="/rearrange-pdf" element={<RearrangeTool />} />
              <Route path="/watermark" element={<WatermarkTool />} />
              <Route path="/page-numbers" element={<PageNumberTool />} />
              <Route path="/metadata" element={<MetadataTool />} />
              <Route path="/image-to-pdf" element={<ImageToPdfTool />} />
              <Route path="/signature" element={<SignatureTool />} />
              <Route path="/fill-pdf" element={<FillFormTool />} />
              <Route path="/repair" element={<RepairTool />} />
              <Route path="/extract-images" element={<ExtractImagesTool />} />
              <Route path="/grayscale" element={<GrayscaleTool />} />
              <Route path="/compare" element={<CompareTool />} />
              <Route path="/word-to-pdf" element={<WordToPdfTool />} />
              <Route path="/about" element={<About />} />
              <Route path="/privacy" element={<PrivacyPolicy />} />
              <Route path="/feedback" element={<Feedback tools={activeTools} />} />
              <Route path="/settings" element={<SettingsView />} />
              <Route path="/thanks" element={<Thanks />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </ShellComponent>
      </PipelineProvider>
    </BrowserRouter>
  )
}

export default App
