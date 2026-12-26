/**
 * PaperKnife - The Swiss Army Knife for PDFs
 * Copyright (C) 2026 kalki-kgp
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { COMPRESS_TARGETS } from './seo'

/**
 * The explainer under each tool (what it does, how it works, FAQ). One source
 * for both the React section and the static HTML the build writes into each
 * route's page, so crawlers read it without running JavaScript.
 */
export interface ToolFaq {
  q: string
  a: string
}

export interface ToolSeoText {
  title: string
  headline: string
  description: string
  benefits: string[]
  howItWorks: string[]
  faqs: ToolFaq[]
}

const compressTargetContent = (label: string): ToolSeoText => ({
  title: `Compress PDF to ${label}`,
  headline: `Get a PDF under ${label} without uploading it`,
  description: `Many application forms, exam portals and government sites only accept PDFs under ${label}. Pick the limit and PaperKnife compresses each file to the highest quality that still fits. It all happens on your device, so ID cards, certificates and marksheets never leave it.`,
  benefits: [
    `Aims for the limit: it keeps as much quality as ${label} allows instead of crushing every page.`,
    'Tries smaller settings by itself if the first pass is still too big.',
    'Your documents stay on your device. Nothing is uploaded, so it is safe for ID proofs and certificates.',
    'Free, no account, no watermark, and it works offline once the page has loaded.'
  ],
  howItWorks: [
    'Choose or drop your PDF.',
    `"Fit under ${label}" is already picked. Choose another limit if your form asks for one.`,
    'Click Compress. PaperKnife works out the best quality that fits.',
    'Download the file and upload it to your form.'
  ],
  faqs: [
    { q: `What if my PDF can't get under ${label}?`, a: 'Long documents with many pages may not fit. PaperKnife then gives you the smallest version it can make and tells you its size. Splitting the PDF or removing pages usually gets it under the limit.' },
    { q: 'Will the text still be readable?', a: `PaperKnife uses the highest quality that fits under ${label}, and you can compare the result with the original before downloading. For one or two page documents such as certificates the text normally stays sharp.` },
    { q: 'Is it safe to compress ID cards and marksheets here?', a: 'Yes. Your browser processes the file on your own device and never uploads it. You can even go offline after the page loads and it still works.' },
    { q: 'Can I still select the text after compressing?', a: 'Not when the file has to shrink a lot. To reach small sizes the pages are saved as images, so the text can no longer be selected or searched. If a lossless rebuild already fits, the text is kept.' }
  ]
})

export const toolSeoContent: Record<string, ToolSeoText> = {
  ...Object.fromEntries(COMPRESS_TARGETS.map(({ path, label }) => [path, compressTargetContent(label)])),
  "/compare": {
    "title": "Compare PDFs",
    "headline": "Compare two PDFs and see exactly what changed",
    "description": "Drop two PDF files and PaperKnife highlights every word-level edit or visual tweak, page by page. Everything runs locally in your browser — no uploads, no servers, no tracking.",
    "benefits": [
      "Catch silent edits to contracts, invoices, and reports before you sign or send.",
      "Toggle between word-level text diff and full-page visual diff with one tap.",
      "Works on color scans and layout changes thanks to the pixel-matched visual mode.",
      "Keeps your documents private: comparison happens entirely on your device."
    ],
    "howItWorks": [
      "Drop or select the original PDF on the left.",
      "Drop or select the revised PDF on the right.",
      "Flip between Text and Visual modes and page through the document.",
      "Scan the highlighted additions, removals, and modifications."
    ],
    "faqs": [
      {
        "q": "Does Text mode work on scanned PDFs?",
        "a": "No — Text mode relies on selectable text embedded in the PDF. For image-only scans, use Visual mode which compares the rendered pixels directly."
      },
      {
        "q": "How are \"modified\" words detected?",
        "a": "When a removed word sits right next to an added word in the diff stream, PaperKnife treats the pair as a modification and paints both sides amber."
      },
      {
        "q": "What if the documents have different page counts?",
        "a": "Pages are compared strictly one-to-one. Any page that only exists in one document is shown on its side with a \"No matching page\" placeholder on the other side."
      },
      {
        "q": "Will the comparison catch font or layout changes?",
        "a": "Text mode focuses on word changes, so it ignores cosmetic re-layouts. Switch to Visual mode to see any visible difference, including font, layout, color, and image edits."
      }
    ]
  },
  "/compress": {
    "title": "Compress PDF",
    "headline": "Compress PDF Files Without Losing Quality",
    "description": "Reduce your PDF file size for easier sharing and storage. PaperKnife's compression tool analyzes each document the moment you upload it, shows you exactly how small it can go, and never returns a file bigger than the one you gave it — all in your browser, with no uploads.",
    "benefits": [
      "Per-file analysis: we probe your PDF and project the output size live as you move the slider.",
      "Guaranteed non-bloat: if compression would make the file bigger, we keep your original automatically.",
      "Lossless mode for text-heavy PDFs — structure is re-packed without touching quality.",
      "100% local processing: your documents are never uploaded to any server."
    ],
    "howItWorks": [
      "Upload the PDF you want to compress.",
      "Wait a second while PaperKnife measures how much it can shrink.",
      "Drag the quality slider — see the projected size update instantly.",
      "Click 'Compress' and download the smaller PDF."
    ],
    "faqs": [
      {
        "q": "Why did another tool make my PDF bigger?",
        "a": "Many compressors always re-render every page as a JPEG. For text-heavy PDFs, that's much larger than the original compact text. PaperKnife detects this and falls back to a lossless re-pack — or keeps your original if nothing helps."
      },
      {
        "q": "What does the slider actually do?",
        "a": "It picks the render scale and JPEG quality used when images need to be downsampled. Left = smaller file, more visible compression. Right = larger file, near-original quality. The projected size updates live."
      },
      {
        "q": "Can I compress password-protected PDFs?",
        "a": "Yes. Enter the password when prompted and the tool will compress it while keeping the encryption settings."
      },
      {
        "q": "Is this better than online compression tools?",
        "a": "For privacy, absolutely. Unlike online tools that upload your files to their servers, PaperKnife compresses everything locally. Your sensitive documents never leave your device."
      }
    ]
  },
  "/crop-pdf": {
    "title": "Crop PDF",
    "headline": "Crop PDF Margins Without Uploading",
    "description": "Remove unwanted white space, scanner borders, and presentation margins from every page. PaperKnife rebuilds the PDF locally with the selected area as the new page size.",
    "benefits": [
      "Crop all pages or only the page ranges you choose.",
      "Hard-crop rebuild creates new page dimensions instead of only hiding margins.",
      "Useful for scanned notes, slides, receipts, and documents with large borders.",
      "100% local: your PDF never leaves your device."
    ],
    "howItWorks": [
      "Upload the PDF you want to crop.",
      "Choose margin presets or fine-tune top, right, bottom, and left margins.",
      "Preview the kept area on the first page.",
      "Download the rebuilt cropped PDF."
    ],
    "faqs": [
      {
        "q": "Does Crop PDF apply to every page?",
        "a": "By default, yes. You can switch to Specific mode and enter ranges like 1, 3-5, 9 to crop only those pages."
      },
      {
        "q": "Is this a real crop or just hidden margins?",
        "a": "PaperKnife rebuilds pages from the selected area so the output page size matches the kept region. It is not only setting a viewer crop box."
      },
      {
        "q": "Will annotations or form fields survive?",
        "a": "Hard-cropping may flatten or drop annotations and form fields because pages are rebuilt from their visible content. Normal text and images are preserved."
      },
      {
        "q": "Can I crop one page differently?",
        "a": "You can crop only selected pages, but the same crop rectangle is used for every selected page in this version."
      }
    ]
  },
  "/extract-images": {
    "title": "Extract Images",
    "headline": "Extract All Images From PDF Documents",
    "description": "Pull out every embedded image from a PDF file. PaperKnife extracts original image assets — photos, graphics, logos — from your PDF documents and packages them as a ZIP download. All processing runs locally in your browser.",
    "benefits": [
      "Extract all embedded images from any PDF document.",
      "Get original image files — not screenshots, but the actual embedded assets.",
      "Downloaded as a convenient ZIP file with all images organized.",
      "Recover images from documents, presentations, and reports."
    ],
    "howItWorks": [
      "Upload the PDF containing images you want to extract.",
      "PaperKnife scans the document for all embedded image objects.",
      "Click to extract and package all images.",
      "Download the ZIP file containing all extracted images."
    ],
    "faqs": [
      {
        "q": "What image formats are extracted?",
        "a": "Images are extracted in their original embedded format, typically JPEG or PNG depending on how they were embedded in the PDF."
      },
      {
        "q": "Can I extract images from specific pages?",
        "a": "Currently, images are extracted from all pages. Split the PDF first if you only need images from specific pages."
      },
      {
        "q": "Will the extracted images be high quality?",
        "a": "Yes. PaperKnife extracts the original embedded image data, so quality matches what was stored in the PDF."
      },
      {
        "q": "What if my PDF has no images?",
        "a": "If the PDF contains only text and vector graphics (no raster images), the extraction may return few or no results."
      }
    ]
  },
  "/fill-pdf": {
    "title": "Fill PDF Form",
    "headline": "Fill In PDF Forms Online, Privately",
    "description": "Type into any PDF form, then download the completed copy or sign it. If the form has fields, fill them in. If it is a scan or a plain printed page, tap where you want to write and type there. Everything runs in your browser, so the form and your answers never leave your device.",
    "benefits": [
      "Write on any PDF, including scans and forms with no fields.",
      "Fill text fields, checkboxes, radio buttons and dropdowns.",
      "Type in any language your device can show, including Hindi and Arabic.",
      "Works with forms that block editing, such as many tax and government forms.",
      "Lock your answers into the page before sending, or keep them editable.",
      "Go straight from a filled form to adding your signature."
    ],
    "howItWorks": [
      "Open a PDF form.",
      "Fill in the blue boxes, or tap anywhere on the page to add text, a tick or the date.",
      "Save the filled PDF.",
      "Download or share it, or choose “Sign this PDF” to add your signature."
    ],
    "faqs": [
      {
        "q": "Are my answers uploaded anywhere?",
        "a": "No. The form is read and filled entirely in your browser. Nothing you type is sent to a server."
      },
      {
        "q": "Can I fill a scanned form, or one with no fields?",
        "a": "Yes. Tap the page where you want to write and type. You can drag the text into place, change its size, and add ticks, crosses or today's date."
      },
      {
        "q": "The form has one box for each letter. How do I line up my text?",
        "a": "Type your text and drag its left edge to the first box. Then drag the round handle on the right until the letters sit in their boxes."
      },
      {
        "q": "What is an XFA form?",
        "a": "XFA is an older Adobe format used by some government agencies. Only Adobe Acrobat and Acrobat Reader can fill these. Most modern fillable PDFs use standard fields and work here."
      },
      {
        "q": "What does “Lock answers into the page” do?",
        "a": "It flattens the form: your answers become part of the page, so they look the same in every viewer and can't be changed by accident. Untick it if you want to come back and edit later."
      }
    ]
  },
  "/grayscale": {
    "title": "Grayscale PDF",
    "headline": "Convert PDF to Black and White",
    "description": "Convert your color PDF documents to grayscale (black and white). PaperKnife renders each page in grayscale for reduced file size and print-friendly output. All processing happens locally in your browser.",
    "benefits": [
      "Convert color PDFs to grayscale for cheaper black-and-white printing.",
      "Reduce file size by removing color information from images.",
      "Create consistent, professional-looking documents for formal submissions.",
      "Adjustable quality settings for optimal output."
    ],
    "howItWorks": [
      "Upload the color PDF you want to convert.",
      "Adjust the quality slider for your preferred output.",
      "Click to convert all pages to grayscale.",
      "Download the black-and-white PDF."
    ],
    "faqs": [
      {
        "q": "Will converting to grayscale reduce file size?",
        "a": "Often yes. Removing color information from images can significantly reduce file size, especially for image-heavy documents."
      },
      {
        "q": "Can I convert back to color?",
        "a": "No. Grayscale conversion removes color information permanently. Keep your original color PDF if you might need it later."
      },
      {
        "q": "Does grayscale affect text readability?",
        "a": "No. Black text on white background looks identical in grayscale. Only colored text and images are affected by the conversion."
      },
      {
        "q": "Is this useful for printing?",
        "a": "Yes. Converting to grayscale before printing ensures your document looks as intended on black-and-white printers and reduces ink costs."
      }
    ]
  },
  "/image-to-pdf": {
    "title": "Image to PDF",
    "headline": "Convert Images to PDF Documents",
    "description": "Combine JPG, PNG, and WebP images into a single PDF document. PaperKnife packs your images into a clean, shareable PDF entirely in your browser — no uploads, no account needed. Perfect for creating photo albums, portfolios, and document scans.",
    "benefits": [
      "Convert JPG, PNG, and WebP images into a single PDF document.",
      "Combine multiple images into one organized PDF file.",
      "Perfect for portfolios, photo collections, and scanned document assembly.",
      "No server uploads — your images stay private on your device."
    ],
    "howItWorks": [
      "Select or drag multiple image files (JPG, PNG, WebP).",
      "Images are automatically arranged in the order you add them.",
      "Click 'Convert' to pack images into a PDF.",
      "Download your image-based PDF document."
    ],
    "faqs": [
      {
        "q": "What image formats can I convert?",
        "a": "PaperKnife supports JPG/JPEG, PNG, and WebP image formats for conversion to PDF."
      },
      {
        "q": "Is there a limit on the number of images?",
        "a": "No hard limit. You can add as many images as your device's memory allows."
      },
      {
        "q": "Will image quality be preserved?",
        "a": "Yes. Images are embedded in the PDF at their original resolution without additional compression."
      },
      {
        "q": "Can I reorder images before converting?",
        "a": "Images are arranged in the order they're added. Add them in your preferred sequence for the desired page order."
      }
    ]
  },
  "/merge": {
    "title": "Merge PDF",
    "headline": "Combine Multiple PDFs Into One Document",
    "description": "PaperKnife's Merge PDF tool lets you combine two or more PDF files into a single document — completely in your browser. No uploads, no cloud processing, no accounts. Drag and drop your files, reorder pages, and download the merged result instantly.",
    "benefits": [
      "Combine unlimited PDF files into one document with no file size restrictions.",
      "Drag and drop to reorder files before merging — get the exact page sequence you need.",
      "100% private: your documents never leave your browser. No server uploads, ever.",
      "Works offline — merge PDFs even without an internet connection."
    ],
    "howItWorks": [
      "Upload or drag multiple PDF files into the merge area.",
      "Reorder files by dragging them into your preferred sequence.",
      "Click 'Merge' to combine all files into one PDF.",
      "Download your merged document or share it directly."
    ],
    "faqs": [
      {
        "q": "How many PDFs can I merge at once?",
        "a": "There's no limit. You can merge as many PDF files as your device's memory allows. Most users merge 2-50 files without any issues."
      },
      {
        "q": "Will merging reduce the quality of my PDFs?",
        "a": "No. PaperKnife performs a lossless merge — it combines the original page data without re-encoding or compressing. Your fonts, images, and formatting remain identical."
      },
      {
        "q": "Can I reorder pages from different PDFs?",
        "a": "Yes. After adding your files, you can drag and drop to reorder them. The final merged PDF will follow your custom sequence."
      },
      {
        "q": "Is it safe to merge sensitive documents?",
        "a": "Absolutely. All processing happens locally in your browser using JavaScript. No file data is ever sent to a server. You can even disconnect from the internet before merging."
      }
    ]
  },
  "/metadata": {
    "title": "PDF Metadata",
    "headline": "View and Clean PDF Metadata",
    "description": "Inspect and remove hidden metadata from your PDF files. PDFs contain invisible information like author names, software used, creation dates, and edit history. PaperKnife's metadata tool lets you view and wipe this data for maximum privacy — all locally in your browser.",
    "benefits": [
      "View hidden metadata: author, creator software, dates, and document properties.",
      "Clean metadata to remove identifying information before sharing.",
      "Protect your privacy by removing digital fingerprints from documents.",
      "Essential for legal, medical, and confidential document handling."
    ],
    "howItWorks": [
      "Upload the PDF you want to inspect.",
      "View all hidden metadata properties in the document.",
      "Click 'Clean' to strip all metadata from the PDF.",
      "Download the clean, metadata-free document."
    ],
    "faqs": [
      {
        "q": "What metadata do PDFs contain?",
        "a": "PDFs can store author name, creation/modification dates, software used to create the document, company name, keywords, and other properties. This information is invisible but can reveal sensitive details."
      },
      {
        "q": "Why should I clean metadata?",
        "a": "Metadata can reveal who created a document, when, and with what software. For privacy-sensitive documents, cleaning metadata prevents unintended information disclosure."
      },
      {
        "q": "Does cleaning metadata affect the document content?",
        "a": "No. Only the hidden metadata properties are removed. All visible content — text, images, formatting — remains unchanged."
      },
      {
        "q": "Is metadata cleaning important for legal documents?",
        "a": "Yes. Legal and compliance requirements often mandate metadata sanitization before sharing documents externally to prevent data leakage."
      }
    ]
  },
  "/page-numbers": {
    "title": "Page Numbers",
    "headline": "Add Page Numbers to PDF Documents",
    "description": "Stamp page numbers onto every page of your PDF. Choose your preferred font size and let PaperKnife add sequential numbering automatically. Everything processes locally — your document never leaves your browser.",
    "benefits": [
      "Add sequential page numbers to any PDF automatically.",
      "Customizable font size to match your document's style.",
      "Professional numbering for reports, manuals, and presentations.",
      "100% local processing with no server uploads."
    ],
    "howItWorks": [
      "Upload the PDF you want to number.",
      "Adjust the font size to your preference.",
      "Click to add page numbers to all pages.",
      "Download the numbered PDF."
    ],
    "faqs": [
      {
        "q": "Where are the page numbers placed?",
        "a": "Page numbers are placed at the bottom center of each page in a clean, readable format."
      },
      {
        "q": "Can I start numbering from a specific page?",
        "a": "Currently, numbering starts from page 1 and continues sequentially through all pages."
      },
      {
        "q": "Will page numbers overlap existing content?",
        "a": "Page numbers are placed in the bottom margin area. If your document has content in that area, there may be some overlap."
      },
      {
        "q": "Can I change the number format?",
        "a": "Currently, PaperKnife uses simple numeric formatting (1, 2, 3...). Custom formats like Roman numerals are not yet supported."
      }
    ]
  },
  "/pdf-to-image": {
    "title": "PDF to Image",
    "headline": "Convert PDF Pages to High-Quality Images",
    "description": "Export PDF pages as JPG or PNG images. PaperKnife renders each page at high resolution directly in your browser — no server uploads, no quality loss. Perfect for social media, presentations, and web use.",
    "benefits": [
      "Convert each PDF page into a high-quality JPG or PNG image.",
      "Adjustable resolution quality for the perfect balance of size and clarity.",
      "Multiple pages exported as a convenient ZIP download.",
      "Ideal for sharing on social media, embedding in presentations, or web publishing."
    ],
    "howItWorks": [
      "Upload the PDF you want to convert.",
      "Adjust the resolution quality slider.",
      "Click 'Convert' to render pages as images.",
      "Download individual images or all pages as a ZIP file."
    ],
    "faqs": [
      {
        "q": "What image formats are supported?",
        "a": "PaperKnife exports PDF pages as high-quality PNG or JPG images, depending on your preference."
      },
      {
        "q": "Can I convert specific pages only?",
        "a": "Currently, all pages are converted. You can split the PDF first to extract specific pages, then convert them."
      },
      {
        "q": "What resolution are the exported images?",
        "a": "The quality slider controls the rendering resolution. Higher quality settings produce larger, sharper images suitable for printing. Lower settings are optimized for web use."
      },
      {
        "q": "Will text remain sharp in the images?",
        "a": "Yes. PaperKnife renders pages at high resolution, maintaining crisp text and clear graphics."
      }
    ]
  },
  "/pdf-to-text": {
    "title": "PDF to Text",
    "headline": "Extract Text From PDF Documents",
    "description": "Convert PDF content to plain text. PaperKnife extracts all selectable text from your PDF documents for easy copying, editing, and analysis. Processing runs entirely in your browser — your documents remain private.",
    "benefits": [
      "Extract all readable text from PDF documents instantly.",
      "Copy text for use in documents, emails, or other applications.",
      "Preview extracted text before downloading.",
      "Works with text-based PDFs and OCR-processed documents."
    ],
    "howItWorks": [
      "Upload the PDF you want to extract text from.",
      "PaperKnife reads all text layers in the document.",
      "Preview the extracted text in the sidebar.",
      "Download the text content as a plain text file."
    ],
    "faqs": [
      {
        "q": "Does this work with scanned PDFs?",
        "a": "PaperKnife extracts embedded text layers. For scanned documents without a text layer, OCR processing may be available depending on your configuration."
      },
      {
        "q": "Will formatting be preserved?",
        "a": "Text is extracted as plain text without formatting. Headings, bold, italic, and layout structure are not preserved in the output."
      },
      {
        "q": "Can I extract text from specific pages?",
        "a": "Currently, text is extracted from all pages. Use the Split tool first if you need text from specific pages only."
      },
      {
        "q": "What about tables and columns?",
        "a": "Complex layouts like tables and multi-column text may not extract perfectly. Text is extracted in reading order as best determined by the PDF structure."
      }
    ]
  },
  "/protect": {
    "title": "Protect PDF",
    "headline": "Password Protect Your PDF Documents",
    "description": "Secure your PDF files with strong password encryption. PaperKnife encrypts your documents entirely in your browser — the password and your files never touch a server. Add a layer of security before sharing sensitive documents.",
    "benefits": [
      "Encrypt PDFs with a password to prevent unauthorized access.",
      "Industry-standard encryption applied entirely in your browser.",
      "Perfect for contracts, financial documents, medical records, and legal files.",
      "Zero server contact: your password and files stay on your device."
    ],
    "howItWorks": [
      "Upload the PDF you want to protect.",
      "Enter your desired password.",
      "Click 'Protect' to encrypt the document.",
      "Download your password-protected PDF."
    ],
    "faqs": [
      {
        "q": "How strong is the encryption?",
        "a": "PaperKnife uses standard PDF encryption. The security level depends on the complexity of your password — use a strong, unique password for best protection."
      },
      {
        "q": "Can I remove the password later?",
        "a": "Yes. Use PaperKnife's Unlock PDF tool to remove the password protection if you know the original password."
      },
      {
        "q": "Will the recipient need special software?",
        "a": "No. Any standard PDF reader (Adobe Reader, Chrome, Preview, etc.) can open password-protected PDFs. The recipient just needs to enter the password."
      },
      {
        "q": "Is my password stored anywhere?",
        "a": "No. Your password is used locally to encrypt the file and is never stored, transmitted, or logged anywhere."
      }
    ]
  },
  "/rearrange-pdf": {
    "title": "Rearrange PDF",
    "headline": "Reorder PDF Pages by Reversing Page Order",
    "description": "Reverse the page order of your PDF document instantly. PaperKnife's rearrange tool flips your entire document so the last page becomes the first — useful for reversing scan orders, presentations, and print jobs. Everything runs locally in your browser.",
    "benefits": [
      "Reverse page order instantly — last page becomes first, and vice versa.",
      "Fix documents scanned in reverse order without re-scanning.",
      "Perfect for presentations, reports, and batch-scanned documents.",
      "Lossless operation: page content, quality, and formatting are preserved."
    ],
    "howItWorks": [
      "Upload the PDF whose pages you want to rearrange.",
      "Click 'Rearrange' to reverse the page order.",
      "Download the rearranged PDF."
    ],
    "faqs": [
      {
        "q": "Can I rearrange specific pages?",
        "a": "The rearrange tool reverses the entire page order. For custom page reordering, use the Merge tool which supports drag-and-drop page sequencing."
      },
      {
        "q": "Will rearranging affect page content?",
        "a": "No. Only the page order changes — all content, images, fonts, and formatting remain identical."
      },
      {
        "q": "Can I rearrange a large PDF?",
        "a": "Yes. The tool handles large documents efficiently since it only modifies page order metadata without re-processing page content."
      }
    ]
  },
  "/repair": {
    "title": "Repair PDF",
    "headline": "Fix Corrupted or Broken PDF Files",
    "description": "Attempt to repair damaged, corrupted, or unreadable PDF documents. PaperKnife re-processes the file structure to fix common PDF issues — all locally in your browser. No uploads, no data exposure.",
    "benefits": [
      "Fix PDFs that won't open, display errors, or have corrupted pages.",
      "Re-process internal PDF structure to resolve common file issues.",
      "Recover access to important documents that other readers can't open.",
      "100% local repair — your damaged files stay private."
    ],
    "howItWorks": [
      "Upload the corrupted or problematic PDF file.",
      "PaperKnife attempts to parse and reconstruct the document.",
      "If successful, a repaired version is generated.",
      "Download the fixed PDF document."
    ],
    "faqs": [
      {
        "q": "Can PaperKnife fix any corrupted PDF?",
        "a": "PaperKnife can fix many common PDF issues like broken cross-references, incomplete file structures, and minor corruption. Severely damaged files with destroyed page data may not be fully recoverable."
      },
      {
        "q": "Will repair change my document content?",
        "a": "No. The repair process fixes structural issues without modifying visible content. Text, images, and formatting are preserved."
      },
      {
        "q": "What if the repair fails?",
        "a": "If the PDF is too severely corrupted to parse, PaperKnife will notify you. In such cases, try opening the file in different PDF readers, as some are more tolerant of corruption."
      },
      {
        "q": "Should I keep a backup of the original?",
        "a": "Always recommended. Keep your original file in case you need to try different recovery methods."
      }
    ]
  },
  "/rotate-pdf": {
    "title": "Rotate PDF",
    "headline": "Rotate PDF Pages to the Correct Orientation",
    "description": "Fix wrongly oriented PDF pages by rotating them 90, 180, or 270 degrees. PaperKnife rotates pages permanently in your browser — no uploads, no cloud processing. Perfect for scanned documents that came out sideways or upside down.",
    "benefits": [
      "Rotate pages by 90, 180, or 270 degrees to fix any orientation issue.",
      "Permanent rotation saved directly in the PDF — not just a viewer setting.",
      "Fix scanned documents, photos, and presentations with wrong orientation.",
      "100% local: your documents stay on your device."
    ],
    "howItWorks": [
      "Upload the PDF with pages that need rotating.",
      "Select your desired rotation angle (90, 180, or 270 degrees).",
      "Click 'Rotate' to apply the rotation permanently.",
      "Download the corrected PDF."
    ],
    "faqs": [
      {
        "q": "Does rotation affect all pages?",
        "a": "Yes, the selected rotation is applied to all pages in the document. For rotating specific pages only, you can split the PDF, rotate individual files, and merge them back."
      },
      {
        "q": "Is the rotation permanent?",
        "a": "Yes. Unlike some PDF viewers that only rotate the display, PaperKnife modifies the actual page rotation in the PDF structure. The change persists in all applications."
      },
      {
        "q": "Can I rotate landscape to portrait?",
        "a": "Yes. A 90 or 270 degree rotation will switch between landscape and portrait orientation."
      },
      {
        "q": "Will rotating affect text or image quality?",
        "a": "No. Rotation is a lossless operation that changes the page orientation metadata without re-encoding any content."
      }
    ]
  },
  "/signature": {
    "title": "PDF Signature",
    "headline": "Add Electronic Signatures to PDF Documents",
    "description": "Sign your PDF documents by drawing your signature or uploading an image of it, then dragging it into place on any page. Everything happens in your browser. No account needed, no data uploaded, fully private.",
    "benefits": [
      "Add your signature to contracts, forms, and documents instantly.",
      "Draw with your finger, mouse or stylus, or upload a PNG or JPG.",
      "Place and resize the signature on any page.",
      "100% private: your signature and documents stay on your device."
    ],
    "howItWorks": [
      "Upload the PDF you want to sign.",
      "Draw your signature, or upload an image of it.",
      "Pick the page, then drag and resize the signature into place.",
      "Click Sign & Save and download your signed document."
    ],
    "faqs": [
      {
        "q": "Is this a legally binding signature?",
        "a": "PaperKnife places an image of your signature on the page. Legal validity depends on your jurisdiction and the type of document. For digital signatures backed by a certificate, specialized software may be required."
      },
      {
        "q": "Can I place the signature on a specific page?",
        "a": "Yes. Use the page arrows above the preview to pick a page — it opens on the last page, where signature lines usually are — then drag the signature where you want it."
      },
      {
        "q": "Can I use a handwritten signature image?",
        "a": "Yes. Upload a photo or scan of your signature as PNG or JPG. A PNG with a transparent background looks best."
      },
      {
        "q": "Is my signature data stored?",
        "a": "No. Your signature is used only during the current session to stamp the PDF. It is never stored, transmitted, or logged."
      }
    ]
  },
  "/split": {
    "title": "Split PDF",
    "headline": "Split PDF Pages Into Separate Files",
    "description": "Extract individual pages from any PDF document. PaperKnife's Split PDF tool separates each page into its own PDF file, packaged as a convenient ZIP download. Everything runs locally in your browser — your documents stay private.",
    "benefits": [
      "Extract every page as a separate PDF file — perfect for organizing multi-page documents.",
      "Download all split pages as a single ZIP file for easy handling.",
      "No file size limits — split large documents with hundreds of pages.",
      "Completely private: your PDF never leaves your device."
    ],
    "howItWorks": [
      "Upload the PDF file you want to split.",
      "Click 'Split' to separate each page into individual PDFs.",
      "Download the ZIP file containing all separated pages."
    ],
    "faqs": [
      {
        "q": "Can I split specific pages instead of all pages?",
        "a": "Currently, PaperKnife splits every page into its own PDF. For extracting specific page ranges, you can use the split tool and then merge only the pages you need."
      },
      {
        "q": "What format are the split files in?",
        "a": "Each page becomes its own PDF file. All split pages are packaged into a ZIP file for easy download."
      },
      {
        "q": "Is there a page limit for splitting?",
        "a": "No hard limit. The tool can handle PDFs with hundreds of pages. Processing time depends on your device's performance."
      },
      {
        "q": "Are the split pages the same quality as the original?",
        "a": "Yes. Splitting is lossless — each page retains its original quality, fonts, images, and formatting."
      }
    ]
  },
  "/unlock": {
    "title": "Unlock PDF",
    "headline": "Remove Password Protection From PDFs",
    "description": "Unlock password-protected PDF files locally in your browser. Enter the existing password to remove the protection and download an unprotected copy. Your password and document never leave your device.",
    "benefits": [
      "Remove password restrictions from PDFs you have authorized access to.",
      "Create unprotected copies for easier sharing and editing.",
      "All decryption happens locally — your password is never sent anywhere.",
      "Works with standard PDF encryption formats."
    ],
    "howItWorks": [
      "Upload the password-protected PDF.",
      "Enter the existing password for the document.",
      "Click 'Unlock' to remove the protection.",
      "Download the unprotected PDF."
    ],
    "faqs": [
      {
        "q": "Can I unlock a PDF without the password?",
        "a": "No. You must know the correct password to unlock the file. PaperKnife does not crack or bypass PDF encryption — it removes protection using the authorized password."
      },
      {
        "q": "Is it legal to unlock PDFs?",
        "a": "Yes, if you have the right to access the document. Unlocking your own password-protected files or files you've been given the password for is perfectly legal."
      },
      {
        "q": "Will unlocking affect the PDF content?",
        "a": "No. The content, formatting, images, and fonts remain identical. Only the password protection is removed."
      },
      {
        "q": "What if the password doesn't work?",
        "a": "Make sure you're entering the correct password including any uppercase letters, numbers, or special characters. PDF passwords are case-sensitive."
      }
    ]
  },
  "/watermark": {
    "title": "Watermark PDF",
    "headline": "Add Text Watermarks to PDF Documents",
    "description": "Overlay custom text watermarks on every page of your PDF. Perfect for marking documents as 'CONFIDENTIAL', 'DRAFT', or adding branding. PaperKnife applies watermarks entirely in your browser — your documents stay private.",
    "benefits": [
      "Add custom text watermarks like CONFIDENTIAL, DRAFT, or your company name.",
      "Applied to every page for consistent document marking.",
      "Protect intellectual property and mark document status clearly.",
      "No server uploads — your sensitive documents remain private."
    ],
    "howItWorks": [
      "Upload the PDF you want to watermark.",
      "Enter your watermark text (e.g., CONFIDENTIAL, DRAFT).",
      "Click to apply the watermark to all pages.",
      "Download the watermarked PDF."
    ],
    "faqs": [
      {
        "q": "Can I customize the watermark appearance?",
        "a": "You can set the watermark text. The watermark is applied as a semi-transparent diagonal overlay on each page for maximum visibility without obscuring content."
      },
      {
        "q": "Can I remove a watermark later?",
        "a": "Watermarks added by PaperKnife are embedded in the PDF. To remove them, you would need to use the original unwatermarked file."
      },
      {
        "q": "Will the watermark appear when printed?",
        "a": "Yes. The watermark is embedded in the PDF page content and will appear in both digital viewing and print."
      },
      {
        "q": "Can I watermark a password-protected PDF?",
        "a": "Yes. Enter the document password when prompted, and the watermark will be applied while maintaining the document's structure."
      }
    ]
  },
  "/word-to-pdf": {
    "title": "Word to PDF",
    "headline": "Convert Word Documents to PDF",
    "description": "Turn Microsoft Word (.docx) documents into clean, shareable PDFs right in your browser. PaperKnife parses and renders your document entirely on-device — no uploads, no account, no waiting. Ideal for sending résumés, reports, and letters as tamper-resistant PDFs.",
    "benefits": [
      "Convert .docx files to PDF without installing Microsoft Word.",
      "Everything runs locally — your document never leaves your device.",
      "Preserves the visual layout of typical text documents.",
      "Free, private, and works offline once loaded."
    ],
    "howItWorks": [
      "Select or drop a Word (.docx) document.",
      "Preview how the document will look as a PDF.",
      "Click 'Convert to PDF' to generate the file on your device.",
      "Download or share your new PDF."
    ],
    "faqs": [
      {
        "q": "Which Word formats are supported?",
        "a": "PaperKnife supports the modern .docx format. Legacy .doc files should be re-saved as .docx in Word or Google Docs first."
      },
      {
        "q": "Is the PDF text selectable?",
        "a": "Your choice. 'Faithful' mode renders each page as a high-resolution image that matches Word's layout exactly (text is not selectable). 'Selectable text' mode rebuilds the document with real, searchable, copy-pasteable text and a smaller file size, at the cost of some layout precision."
      },
      {
        "q": "Will my formatting be preserved?",
        "a": "Typical documents — headings, paragraphs, lists, and images — render closely to the original. Complex tables, multi-column layouts, and embedded fonts may differ slightly."
      },
      {
        "q": "Are my files uploaded anywhere?",
        "a": "No. Parsing and conversion happen entirely in your browser. No file bytes are ever sent to a server."
      }
    ]
  }
}
