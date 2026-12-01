import { Download, Eye, CheckCircle2, Share2, RotateCcw, X, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { downloadFile, shareFile } from '../../../utils/pdfHelpers'
import PdfPreview from '../../PdfPreview'
import { recordUse } from '../../../utils/usagePing'

interface SuccessStateProps {
  message: string
  downloadUrl: string
  fileName: string
  onStartOver: () => void
  showPreview?: boolean
  /** Hands the result to the natural next tool, e.g. Fill Form -> Signature. */
  nextAction?: { label: string, icon: LucideIcon, onClick: () => void }
}

export default function SuccessState({ message, downloadUrl, fileName, onStartOver, showPreview = true, nextAction }: SuccessStateProps) {
  const [internalPreviewFile, setInternalPreviewFile] = useState<File | null>(null)
  const [promoVisible, setPromoVisible] = useState(true)

  useEffect(() => {
    recordUse('done')
  }, [downloadUrl])

  useEffect(() => {
    // Auto-Download Logic
    const shouldAutoDownload = localStorage.getItem('autoDownload') === 'true'
    if (shouldAutoDownload) {
      const triggerAutoDownload = async () => {
        try {
          const response = await fetch(downloadUrl)
          const blob = await response.blob()
          const buffer = await blob.arrayBuffer()
          const mimeType = fileName.endsWith('.zip') ? 'application/zip' : 'application/pdf'
          await downloadFile(new Uint8Array(buffer), fileName, mimeType)
          toast.success(`Auto-saved as ${fileName}`)
        } catch (e) {
          console.error('Auto-download failed:', e)
        }
      }
      triggerAutoDownload()
    }
  }, [downloadUrl, fileName])

  const handleDownload = async (e: React.MouseEvent) => {
    e.preventDefault()
    try {
      toast.loading(`Saving ${fileName}...`, { id: 'save-action' })
      const response = await fetch(downloadUrl)
      const blob = await response.blob()
      const buffer = await blob.arrayBuffer()
      const mimeType = fileName.endsWith('.zip') ? 'application/zip' : 'application/pdf'
      
      await downloadFile(new Uint8Array(buffer), fileName, mimeType)
      toast.success(`Saved to Documents as ${fileName}`, { id: 'save-action' })
    } catch (err) {
      toast.error('Failed to save file', { id: 'save-action' })
    }
  }

  const handleShare = async (e: React.MouseEvent) => {
    e.preventDefault()
    try {
      toast.loading('Preparing to share...', { id: 'share-action' })
      const response = await fetch(downloadUrl)
      const blob = await response.blob()
      const buffer = await blob.arrayBuffer()
      const mimeType = fileName.endsWith('.zip') ? 'application/zip' : 'application/pdf'
      
      await shareFile(new Uint8Array(buffer), fileName, mimeType)
      toast.dismiss('share-action')
    } catch (err) {
      toast.error('Failed to share file', { id: 'share-action' })
    }
  }

  const handlePreview = async () => {
    try {
      toast.loading('Loading preview...', { id: 'preview-load' })
      const response = await fetch(downloadUrl)
      const blob = await response.blob()
      const mimeType = fileName.endsWith('.zip') ? 'application/zip' : 'application/pdf'
      const file = new File([blob], fileName, { type: mimeType })
      setInternalPreviewFile(file)
      toast.dismiss('preview-load')
    } catch (e) {
      toast.error('Failed to open preview', { id: 'preview-load' })
    }
  }

  return (
    <div className="animate-in slide-in-from-bottom duration-500 fade-in space-y-6">
      {internalPreviewFile && (
        <PdfPreview 
          file={internalPreviewFile} 
          onClose={() => setInternalPreviewFile(null)} 
          onProcess={() => {
            const file = internalPreviewFile;
            setInternalPreviewFile(null);
            // Handoff to global Quick Drop selector after unmounting internal preview
            setTimeout(() => {
              window.dispatchEvent(new CustomEvent('open-quick-drop', { 
                detail: { file } 
              }))
            }, 100);
          }} 
        />
      )}

      <div className="bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 p-3 md:p-4 rounded-2xl flex items-center justify-center gap-2 font-bold text-xs md:text-sm border border-green-100 dark:border-green-900/30">
        <CheckCircle2 size={16} /> {message}
      </div>
      
      <div className="flex flex-col gap-3">
        <div className="flex gap-3">
          {showPreview && (
            <button 
              onClick={handlePreview}
              className="flex-1 bg-white dark:bg-zinc-900 text-gray-900 dark:text-white border border-gray-200 dark:border-zinc-800 p-4 rounded-2xl md:rounded-3xl shadow-sm font-black text-sm md:text-xl tracking-tight transition-all hover:bg-gray-50 active:scale-95 flex items-center justify-center gap-2"
            >
              <Eye size={20} /> Preview
            </button>
          )}
          
          <button 
            onClick={handleShare}
            className="flex-1 bg-terracotta-50 dark:bg-terracotta-900/20 text-terracotta-500 border border-terracotta-100 dark:border-terracotta-900/30 p-4 rounded-2xl md:rounded-3xl shadow-sm font-black text-sm md:text-xl tracking-tight transition-all active:scale-95 flex items-center justify-center gap-2"
          >
            <Share2 size={20} /> Share
          </button>
        </div>
        
        <button 
          onClick={handleDownload}
          className="w-full bg-gray-900 dark:bg-white text-white dark:text-black p-4 md:p-6 rounded-2xl md:rounded-3xl shadow-xl font-black text-lg md:text-xl tracking-tight transition-all hover:scale-[1.01] active:scale-95 flex items-center justify-center gap-3"
        >
          <Download size={24} /> Download
        </button>

        {nextAction && (
          <button
            onClick={nextAction.onClick}
            className="w-full bg-terracotta-500 hover:bg-terracotta-600 text-white p-4 md:p-5 rounded-2xl md:rounded-3xl shadow-lg shadow-terracotta-500/20 font-black text-sm md:text-lg tracking-tight transition-all active:scale-95 flex items-center justify-center gap-2"
          >
            <nextAction.icon size={20} /> {nextAction.label}
          </button>
        )}
      </div>


      {promoVisible && (
        <div className="relative mt-2 rounded-2xl bg-[#0d0e14] border border-white/10 p-5 overflow-hidden">
          <button
            onClick={() => setPromoVisible(false)}
            className="absolute top-3 right-3 w-6 h-6 rounded-full bg-white/10 flex items-center justify-center text-white/50 hover:text-white transition-colors"
            aria-label="Dismiss"
          >
            <X size={12} />
          </button>
          <div className="flex items-center gap-4 pr-6">
            <img src="/logos/stash-icon.png" alt="" width={48} height={48} className="w-12 h-12 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-white mb-0.5">Stash: clipboard history for Mac</p>
              <p className="text-xs text-white/60 leading-relaxed">
                Also by PaperKnife. If you use a Mac, everything you copy is one shortcut away. Free, 18 MB, nothing leaves your Mac.
              </p>
            </div>
          </div>
          <a
            href="https://stash.paperknife.app"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-2 px-4 py-2 bg-[#3b82f6] text-white font-bold text-xs uppercase tracking-wider rounded-xl shadow-md shadow-[#3b82f6]/25 hover:-translate-y-0.5 hover:shadow-lg transition-all duration-300 no-underline"
          >
            Get Stash, free
          </a>
        </div>
      )}

      <button
        onClick={onStartOver}
        className="w-full mt-6 py-4 bg-gray-50 dark:bg-zinc-900 text-gray-400 hover:text-terracotta-500 dark:hover:text-terracotta-500 rounded-2xl border border-gray-100 dark:border-white/5 font-black text-[10px] uppercase tracking-[0.2em] transition-all flex items-center justify-center gap-2 active:scale-95 shadow-sm"
      >
        <RotateCcw size={14} /> Start New Session
      </button>
    </div>
  )
}