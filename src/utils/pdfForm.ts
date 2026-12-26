/**
 * PaperKnife - The Swiss Army Knife for PDFs
 * Copyright (C) 2026 kalki-kgp
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import {
  LineCapStyle,
  PDFCheckBox,
  PDFContentStream,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFField,
  PDFFont,
  PDFForm,
  PDFHexString,
  PDFName,
  PDFOptionList,
  PDFRadioGroup,
  PDFRef,
  PDFString,
  PDFTextField,
  StandardFonts,
  TextAlignment,
  degrees,
  drawImage,
  radians,
  rgb
} from 'pdf-lib'
import { loadPdfDocument, pdfHasEncryptionMarker, stripPdfEncryption } from './pdfHelpers'

export type FormFieldKind = 'text' | 'checkbox' | 'radio' | 'dropdown' | 'list'
export type FormValue = string | boolean | string[]

export interface FormWidget {
  pageIndex: number
  /** PDF user-space rectangle [x1, y1, x2, y2]. */
  rect: [number, number, number, number]
  /** Radio buttons only: the option this widget selects. */
  option?: string
  /** Size of an answer that fits, on the screen as well as in the saved file. */
  fontSize: number
}

export interface FormField {
  name: string
  label: string
  kind: FormFieldKind
  value: FormValue
  options: string[]
  multiline: boolean
  maxLength?: number
  readOnly: boolean
  required: boolean
  multiselect: boolean
  editable: boolean
  widgets: FormWidget[]
}

export interface ParsedForm {
  fields: FormField[]
  /** Fields we cannot fill here (signature boxes, push buttons). */
  skippedSignatureFields: number
  hasXfa: boolean
}

export type PreparedForm =
  | { status: 'ready', bytes: Uint8Array }
  | { status: 'needs-password' }

const ANNOT_HIDDEN = 1 << 1
const ANNOT_NO_VIEW = 1 << 5

/**
 * Most fillable government and tax forms carry an owner password that only
 * restricts editing. pdf-lib cannot read encrypted objects at all, so it sees
 * zero fields in those files. Stripping the encryption first (locally, with
 * qpdf) is what makes them fillable.
 */
export const prepareFormBytes = async (file: File, password?: string): Promise<PreparedForm> => {
  const raw = new Uint8Array(await file.arrayBuffer())
  if (!pdfHasEncryptionMarker(raw)) return { status: 'ready', bytes: raw }

  if (!password) {
    try {
      const probe = await loadPdfDocument(file)
      await probe.destroy().catch(() => {})
    } catch (error: any) {
      if (error?.name === 'PasswordException') return { status: 'needs-password' }
      throw error
    }
  }

  return { status: 'ready', bytes: await stripPdfEncryption(file, password) }
}

const decodeTooltip = (field: PDFField): string | undefined => {
  const tu = field.acroField.dict.lookup(PDFName.of('TU'))
  if (tu instanceof PDFString || tu instanceof PDFHexString) {
    const text = tu.decodeText().trim()
    if (text) return text
  }
  return undefined
}

/** "topmostSubform[0].Page1[0].f1_01[0]" -> "f1 01" */
const prettifyName = (name: string): string => {
  const last = name.split('.').pop() || name
  return last.replace(/\[\d+\]$/, '').replace(/[_-]+/g, ' ').trim() || name
}

const kindOf = (field: PDFField): FormFieldKind | null => {
  if (field instanceof PDFTextField) return 'text'
  if (field instanceof PDFCheckBox) return 'checkbox'
  if (field instanceof PDFRadioGroup) return 'radio'
  if (field instanceof PDFDropdown) return 'dropdown'
  if (field instanceof PDFOptionList) return 'list'
  return null
}

/** pdf-lib throws on reading these; the formatted text stays as it is unless the user types a new answer. */
const hasOnlyRichText = (field: PDFTextField) => field.isRichFormatted() && !field.acroField.getValue()

const readValue = (field: PDFField, kind: FormFieldKind): FormValue => {
  switch (kind) {
    case 'text': return hasOnlyRichText(field as PDFTextField) ? '' : (field as PDFTextField).getText() ?? ''
    case 'checkbox': return (field as PDFCheckBox).isChecked()
    case 'radio': return (field as PDFRadioGroup).getSelected() ?? ''
    case 'dropdown': return (field as PDFDropdown).getSelected()[0] ?? ''
    case 'list': return (field as PDFOptionList).getSelected()
  }
}

const readOptions = (field: PDFField, kind: FormFieldKind): string[] => {
  if (kind === 'radio') return (field as PDFRadioGroup).getOptions()
  if (kind === 'dropdown') return (field as PDFDropdown).getOptions()
  if (kind === 'list') return (field as PDFOptionList).getOptions()
  return []
}

export const parseForm = async (bytes: Uint8Array): Promise<ParsedForm> => {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false })
  const form = doc.getForm()

  // Widgets often lack a /P back-reference, so map them from the pages' /Annots.
  const pageOfAnnot = new Map<string, number>()
  doc.getPages().forEach((page, pageIndex) => {
    const annots = page.node.Annots()
    if (!annots) return
    for (let i = 0; i < annots.size(); i++) {
      const ref = annots.get(i)
      if (ref instanceof PDFRef) pageOfAnnot.set(ref.toString(), pageIndex)
    }
  })

  const fields: FormField[] = []
  let skippedSignatureFields = 0

  for (const field of form.getFields()) {
    const kind = kindOf(field)
    if (!kind) {
      skippedSignatureFields += 1
      continue
    }

    const options = readOptions(field, kind)
    const widgets: FormWidget[] = []
    field.acroField.getWidgets().forEach((widget, index) => {
      if (widget.hasFlag(ANNOT_HIDDEN) || widget.hasFlag(ANNOT_NO_VIEW)) return
      const ref = doc.context.getObjectRef(widget.dict)
      const parentRef = widget.P()
      const pageIndex = (ref && pageOfAnnot.get(ref.toString()))
        ?? (parentRef ? doc.getPages().findIndex(p => p.ref === parentRef) : -1)
      if (pageIndex === undefined || pageIndex < 0) return
      const { x, y, width, height } = widget.getRectangle()
      widgets.push({
        pageIndex,
        rect: [x, y, x + width, y + height],
        // pdf-lib lists radio options in widget order, so the index lines up.
        option: kind === 'radio' ? options[index] : undefined,
        fontSize: startingFontSize(field, widget)
      })
    })

    const name = field.getName()
    const textField = kind === 'text' ? field as PDFTextField : null
    const choiceField = kind === 'dropdown' || kind === 'list' ? field as PDFDropdown | PDFOptionList : null

    fields.push({
      name,
      label: decodeTooltip(field) ?? prettifyName(name),
      kind,
      value: readValue(field, kind),
      options,
      multiline: textField?.isMultiline() ?? false,
      maxLength: textField?.getMaxLength(),
      readOnly: field.isReadOnly(),
      required: field.isRequired(),
      multiselect: choiceField?.isMultiselect() ?? false,
      editable: kind === 'dropdown' && (field as PDFDropdown).isEditable(),
      widgets
    })
  }

  return { fields, skippedSignatureFields, hasXfa: form.hasXFA() }
}

const sameValue = (a: FormValue, b: FormValue) =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((v, i) => v === b[i])
    : a === b

/** Something typed or ticked straight onto the page rather than into a form field. */
export interface PageNote {
  id: number
  pageIndex: number
  kind: 'text' | 'tick' | 'cross'
  text: string
  /**
   * Text: the left end of the baseline. Marks: the centre.
   * Measured in points on the page as displayed, so y grows downwards.
   */
  x: number
  y: number
  size: number
  /** Width of one letter box, when the letters are spread over a row of boxes. */
  pitch?: number
}

/** Maps a point on the displayed page to PDF user space (rotation, crop box and scale). */
export type ToPdfPoint = (x: number, y: number) => number[]

/** Unit strokes of a mark, as offsets from its centre in multiples of its size. */
export const MARK_STROKES: Record<'tick' | 'cross', [number, number][][]> = {
  tick: [[[-0.42, 0.04], [-0.12, 0.36], [0.46, -0.38]]],
  cross: [[[-0.36, -0.36], [0.36, 0.36]], [[0.36, -0.36], [-0.36, 0.36]]]
}
export const MARK_STROKE_WIDTH = 0.13

export const NOTE_FONT_FAMILY = 'Helvetica, Arial, "Liberation Sans", sans-serif'
const MEASURE_SIZE = 100

let measuringContext: CanvasRenderingContext2D | null = null

export const measureText = (text: string, size: number): number => {
  measuringContext ??= document.createElement('canvas').getContext('2d')
  if (!measuringContext) return text.length * size * 0.5
  measuringContext.font = `${MEASURE_SIZE}px ${NOTE_FONT_FAMILY}`
  return measuringContext.measureText(text).width * size / MEASURE_SIZE
}

/** Letters as a reader counts them: a Hindi consonant and its vowel sign are one. */
export const splitLetters = (text: string): string[] => {
  const Segmenter = (Intl as any).Segmenter
  return Segmenter
    ? Array.from(new Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (part: any) => part.segment)
    : Array.from(text)
}

const RTL_LETTER_RE = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u
const LTR_LETTER_RE = /[\p{Script=Latin}\p{N}]/u

/** The first letter decides, which is also what dir="auto" does on the screen. */
export const isRightToLeft = (text: string): boolean => RTL_LETTER_RE.test(/\p{L}/u.exec(text)?.[0] ?? '')

/** The letters from left to right, as they stand in a row of boxes. */
export const lettersInBoxes = (text: string): string[] => {
  const letters = splitLetters(text)
  if (!isRightToLeft(text)) return letters
  // Numbers and Latin words inside Arabic still read from left to right.
  const groups: string[][] = []
  let previousIsLtr = false
  for (const letter of letters) {
    const isLtr = LTR_LETTER_RE.test(letter)
    if (isLtr && previousIsLtr) groups[0].push(letter)
    else groups.unshift([letter])
    previousIsLtr = isLtr
  }
  return groups.flat()
}

interface TextRun {
  text: string
  x: number
  y: number
  align?: CanvasTextAlign
  rightToLeft?: boolean
}

const IMAGE_PIXELS_PER_POINT = 5
const IMAGE_MAX_PIXELS = 4096
/** The colour pdf-lib uses for the chosen rows of a list. */
const SELECTED_OPTION_COLOR = 'rgb(153, 193, 218)'

interface Band { top: number, height: number }

const renderRuns = async (runs: TextRun[], size: number, width: number, height: number, bands: Band[] = []): Promise<Uint8Array> => {
  const scale = Math.min(IMAGE_PIXELS_PER_POINT, IMAGE_MAX_PIXELS / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil(width * scale))
  canvas.height = Math.max(1, Math.ceil(height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas context not available')
  context.scale(scale, scale)
  context.font = `${size}px ${NOTE_FONT_FAMILY}`
  context.fillStyle = SELECTED_OPTION_COLOR
  for (const band of bands) context.fillRect(0, band.top, width, band.height)
  context.fillStyle = '#000000'
  for (const run of runs) {
    context.textAlign = run.align ?? 'left'
    context.direction = run.rightToLeft ? 'rtl' : 'ltr'
    context.fillText(run.text, run.x, run.y)
  }
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('Could not draw the text.')
  return new Uint8Array(await blob.arrayBuffer())
}

const canEncode = (font: PDFFont, text: string): boolean => {
  try {
    font.encodeText(text)
    return true
  } catch {
    return false
  }
}

/** Draws the notes into the page content, on top of everything already there. */
const drawNotes = async (doc: PDFDocument, notes: PageNote[], pages: ToPdfPoint[]) => {
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const color = rgb(0, 0, 0)

  for (const note of notes) {
    const toPdfPoint = pages[note.pageIndex]
    const page = doc.getPage(note.pageIndex)
    const at = (x: number, y: number) => {
      const [pdfX, pdfY] = toPdfPoint(x, y)
      return { x: pdfX, y: pdfY }
    }
    // The page may be rotated or use a custom unit, so both come from the mapping itself.
    const origin = at(0, 0), right = at(1, 0)
    const unit = Math.hypot(right.x - origin.x, right.y - origin.y)
    const rotate = radians(Math.atan2(right.y - origin.y, right.x - origin.x))
    const { size } = note

    if (note.kind !== 'text') {
      for (const stroke of MARK_STROKES[note.kind]) {
        for (let i = 1; i < stroke.length; i++) {
          page.drawLine({
            start: at(note.x + stroke[i - 1][0] * size, note.y + stroke[i - 1][1] * size),
            end: at(note.x + stroke[i][0] * size, note.y + stroke[i][1] * size),
            thickness: size * MARK_STROKE_WIDTH * unit,
            lineCap: LineCapStyle.Round,
            color
          })
        }
      }
      continue
    }

    const { pitch } = note
    const letters = pitch ? lettersInBoxes(note.text) : []

    if (canEncode(font, note.text)) {
      if (pitch) {
        letters.forEach((letter, i) => {
          const left = note.x + (i + 0.5) * pitch - font.widthOfTextAtSize(letter, size) / 2
          page.drawText(letter, { ...at(left, note.y), size: size * unit, font, color, rotate })
        })
      } else {
        page.drawText(note.text, { ...at(note.x, note.y), size: size * unit, font, color, rotate })
      }
      continue
    }

    // Vowel signs and diacritics reach well outside the Latin line box.
    const side = size * 0.5, above = size * 1.5, below = size * 0.9
    const textWidth = pitch ? letters.length * pitch : measureText(note.text, size)
    const width = textWidth + side * 2, height = above + below
    const runs: TextRun[] = pitch
      ? letters.map((text, i) => ({ text, x: side + (i + 0.5) * pitch, y: above, align: 'center' }))
      : [{ text: note.text, x: side, y: above, rightToLeft: isRightToLeft(note.text) }]
    const image = await doc.embedPng(await renderRuns(runs, size, width, height))
    page.drawImage(image, { ...at(note.x - side, note.y + below), width: width * unit, height: height * unit, rotate })
  }
}

type AnswerField = PDFTextField | PDFDropdown | PDFOptionList

const isAnswerField = (field: PDFField): field is AnswerField =>
  field instanceof PDFTextField || field instanceof PDFDropdown || field instanceof PDFOptionList

const FONT_SIZE_RE = /(?:^|\s)(\d*\.?\d+)\s+Tf/
const MAX_AUTO_FONT_SIZE = 12
const AUTO_FONT_SIZE_WITH_LINES = 10
const MIN_FONT_SIZE = 4
const FIELD_PADDING = 2

type Widget = ReturnType<PDFTextField['acroField']['getWidgets']>[number]

/** The size the form asks for. 0 means automatic. The widget's own setting wins, as it does in pdf-lib. */
const declaredFontSize = (field: PDFField, widget: Widget): number => {
  const sizeIn = (appearance?: string) => FONT_SIZE_RE.exec(appearance ?? '')?.[1]
  return Number(sizeIn(widget.getDefaultAppearance()) ?? sizeIn(field.acroField.getDefaultAppearance()) ?? 0)
}

/**
 * Left to itself, pdf-lib makes text as big as an automatic box is high, so a
 * name on a two-line-high blank comes out like a headline.
 */
const startingFontSize = (field: PDFField, widget: Widget): number => {
  const hasLines = field instanceof PDFOptionList || (field instanceof PDFTextField && field.isMultiline())
  return declaredFontSize(field, widget) || (hasLines ? AUTO_FONT_SIZE_WITH_LINES : Math.min(MAX_AUTO_FONT_SIZE, uprightSize(widget).height * 0.65))
}

const setFontSize = (field: AnswerField, fittedSize: number) => {
  const size = Math.round(fittedSize * 100) / 100
  const holders = [field.acroField, ...field.acroField.getWidgets()].filter(holder => FONT_SIZE_RE.test(holder.getDefaultAppearance() ?? ''))
  if (!holders.length) field.acroField.setDefaultAppearance(`0 g /Helv ${size} Tf`)
  for (const holder of holders) holder.setDefaultAppearance(holder.getDefaultAppearance()!.replace(FONT_SIZE_RE, ` ${size} Tf`))
}

/** Width and height of the box as the reader sees it, whichever way the widget is turned. */
const uprightSize = (widget: Widget) => {
  const { width, height } = widget.getRectangle()
  const sideways = Math.abs(widget.getAppearanceCharacteristics()?.getRotation() ?? 0) % 180 === 90
  return sideways ? { width: height, height: width } : { width, height }
}

interface Line { text: string, rightToLeft: boolean }

/** Breaks between words, and inside a word only where asked to and only when it is wider than the box by itself. */
const wrapText = (text: string, width: number, measure: (text: string) => number, { breakWords }: { breakWords: boolean }): Line[] =>
  text.split(/\r\n|\r|\n/).flatMap(paragraph => {
    const lines: string[] = []
    let line = ''
    for (const word of paragraph.split(' ')) {
      const next = line ? `${line} ${word}` : word
      if (measure(next) <= width) { line = next; continue }
      if (line) lines.push(line)
      line = word
      if (!breakWords || measure(word) <= width) continue
      line = ''
      for (const letter of splitLetters(word)) {
        if (line && measure(line + letter) > width) { lines.push(line); line = '' }
        line += letter
      }
    }
    const rightToLeft = isRightToLeft(paragraph)
    return [...lines, line].map(text => ({ text, rightToLeft }))
  })

/** The largest size, from `start` down, at which the answer fits its box. */
const fitFontSize = (start: number, fits: (size: number) => boolean): { size: number, fits: boolean } => {
  const smallest = Math.min(start, MIN_FONT_SIZE)
  for (let size = start; size > smallest; size -= 0.5) if (fits(size)) return { size, fits: true }
  return { size: smallest, fits: fits(smallest) }
}

/** pdf-lib's own line spacing and padding, needed to predict what it will draw. */
const PDF_LIB_LINE_HEIGHT = 1.11
const PDF_LIB_PADDING = 1

/**
 * The screen lets people type more than a box can print. pdf-lib would cut the
 * rest off without a word, so the text gets smaller until all of it shows, as
 * in Acrobat. Returns false when even the smallest size is too big.
 */
const shrinkToFit = (field: AnswerField, font: PDFFont): boolean => {
  const isList = field instanceof PDFOptionList
  const text = isList ? field.getOptions().join('\n') : field instanceof PDFDropdown ? field.getSelected()[0] : field.getText()
  if (!text || (field instanceof PDFTextField && field.isCombed())) return true
  const multiline = field instanceof PDFTextField && field.isMultiline()

  const results = field.acroField.getWidgets().map(widget => {
    const inset = ((widget.getBorderStyle()?.getWidth() ?? 0) + PDF_LIB_PADDING) * 2 + 0.5
    const box = uprightSize(widget)
    const width = box.width - inset, height = box.height - inset
    return fitFontSize(startingFontSize(field, widget), size => {
      const measure = (part: string) => font.widthOfTextAtSize(part, size)
      const lines = multiline ? wrapText(text, width, measure, { breakWords: false }).map(line => line.text) : text.split('\n')
      return lines.every(line => measure(line) <= width) && (!multiline || lines.length * size * PDF_LIB_LINE_HEIGHT <= height)
    })
  })

  if (results.length) setFontSize(field, Math.min(...results.map(result => result.size)))
  return results.every(result => result.fits)
}

/**
 * The PDF's built-in fonts cover Latin text only. For every other script the
 * field keeps the real text as its value, and its appearance is a picture of
 * the text drawn by the browser, which has the fonts and the shaping rules.
 */
const drawAnswerAsImage = async (doc: PDFDocument, form: PDFForm, field: AnswerField, font: PDFFont): Promise<boolean> => {
  const textField = field instanceof PDFTextField ? field : null
  const selected = field instanceof PDFTextField ? [] : field.getSelected()
  const text = textField ? textField.getText() ?? '' : selected.join(', ')
  const listOptions = field instanceof PDFOptionList ? field.getOptions() : null
  const cells = textField?.isCombed() ? textField.getMaxLength() : undefined
  const alignment = textField?.getAlignment() ?? TextAlignment.Left
  let allFit = true

  // An empty answer first: that draws the field's own background and border.
  // A list draws all its options, chosen or not, so those step aside as well.
  const { dict } = field.acroField
  const optionsKey = PDFName.of('Opt'), options = dict.get(optionsKey)
  if (textField) textField.setText(undefined)
  else (field as PDFDropdown | PDFOptionList).clear()
  dict.delete(optionsKey)
  // pdf-lib also stores the size it picks for the empty answer, which can be huge.
  const holders = [field.acroField, ...field.acroField.getWidgets()].map(holder => ({ holder, appearance: holder.getDefaultAppearance() }))
  field.defaultUpdateAppearances(font)
  for (const { holder, appearance } of holders) if (appearance) holder.setDefaultAppearance(appearance)
  if (options) dict.set(optionsKey, options)

  for (const widget of field.acroField.getWidgets()) {
    const stream = widget.getAppearances()?.normal
    if (!(stream instanceof PDFContentStream)) continue

    const { width, height } = uprightSize(widget)
    if (width < 1 || height < 1) continue

    const available = width - FIELD_PADDING * 2
    const place = (line: Line, y: number): TextRun => {
      const side = alignment === TextAlignment.Center ? 'center' : alignment === TextAlignment.Right || line.rightToLeft ? 'right' : 'left'
      return { ...line, y, align: side, x: side === 'center' ? width / 2 : side === 'right' ? width - FIELD_PADDING : FIELD_PADDING }
    }
    let size = startingFontSize(field, widget)
    let runs: TextRun[]
    let bands: Band[] = []

    if (listOptions) {
      size = Math.min(size, ...listOptions.map(option => size * available / Math.max(1, measureText(option, size))))
      const rowHeight = size * 1.3
      const rows = Math.max(1, Math.floor((height - FIELD_PADDING) / rowHeight))
      const firstChosen = listOptions.findIndex(option => selected.includes(option))
      const shown = listOptions.slice(firstChosen < rows ? 0 : firstChosen)
      runs = shown.map((option, i) => place({ text: option, rightToLeft: isRightToLeft(option) }, FIELD_PADDING + rowHeight * i + size))
      bands = shown.flatMap((option, i) => selected.includes(option) ? [{ top: FIELD_PADDING + rowHeight * i, height: rowHeight }] : [])
    } else if (textField?.isMultiline()) {
      const linesAt = (fontSize: number) => wrapText(text, available, part => measureText(part, fontSize), { breakWords: true })
      const fitted = fitFontSize(size, fontSize =>
        FIELD_PADDING + fontSize * (0.15 + linesAt(fontSize).length * 1.3) <= height)
      size = fitted.size
      allFit &&= fitted.fits
      runs = linesAt(size).map((line, i) => place(line, FIELD_PADDING + size * (1.1 + i * 1.3)))
    } else if (cells) {
      const letters = lettersInBoxes(text), cell = width / cells
      const firstCell = isRightToLeft(text) ? cells - letters.length : 0
      runs = letters.map((letter, i) => ({ text: letter, x: (firstCell + i + 0.5) * cell, y: height / 2 + size * 0.35, align: 'center' }))
    } else {
      size = Math.min(size, size * available / Math.max(1, measureText(text, size)))
      runs = [place({ text, rightToLeft: isRightToLeft(text) }, height / 2 + size * 0.35)]
    }

    const image = await doc.embedPng(await renderRuns(runs, size, width, height, bands))
    stream.dict.lookup(PDFName.of('Resources'), PDFDict).set(PDFName.of('XObject'), doc.context.obj({ Answer: image.ref }))
    stream.push(...drawImage('Answer', { x: 0, y: 0, width, height, rotate: degrees(0), xSkew: degrees(0), ySkew: degrees(0) }))
  }

  if (textField) textField.acroField.setValue(PDFHexString.fromText(text))
  else (field as PDFDropdown | PDFOptionList).select(selected)
  // The appearance above is final; saving must not redraw it with the Latin font.
  form.markFieldAsClean(field.ref)
  return allFit
}

const UNSUPPORTED_CHARACTER_RE = /WinAnsi cannot encode/

/** Returns false when part of the answer does not fit its box. */
const updateAppearance = async (doc: PDFDocument, form: PDFForm, field: AnswerField, font: PDFFont): Promise<boolean> => {
  try {
    const fits = shrinkToFit(field, font)
    field.defaultUpdateAppearances(font)
    return fits
  } catch (error: any) {
    if (!UNSUPPORTED_CHARACTER_RE.test(error?.message ?? '')) throw error
    return drawAnswerAsImage(doc, form, field, font)
  }
}

/** Returns the names of the fields whose answer is too long for the box. */
const writeAnswers = async (doc: PDFDocument, fields: FormField[], values: Record<string, FormValue>): Promise<string[]> => {
  const form = doc.getForm()

  // Viewers that understand XFA show its copy of the data and ignore ours.
  if (form.hasXFA()) form.deleteXFA()

  for (const field of fields) {
    const next = values[field.name]
    if (next === undefined || field.readOnly || sameValue(next, field.value)) continue

    switch (field.kind) {
      case 'text':
        form.getTextField(field.name).setText((next as string) || undefined)
        break
      case 'checkbox':
        if (next) form.getCheckBox(field.name).check()
        else form.getCheckBox(field.name).uncheck()
        break
      case 'radio':
        if (next) form.getRadioGroup(field.name).select(next as string)
        else form.getRadioGroup(field.name).clear()
        break
      case 'dropdown':
        if (next) form.getDropdown(field.name).select(next as string)
        else form.getDropdown(field.name).clear()
        break
      case 'list':
        if ((next as string[]).length) form.getOptionList(field.name).select(next as string[])
        else form.getOptionList(field.name).clear()
        break
    }
  }

  // Covers the answers above and any older ones the file has no appearance for.
  const font = form.getDefaultFont()
  const tooLong: string[] = []
  for (const field of form.getFields()) {
    if (!isAnswerField(field) || !field.needsAppearancesUpdate()) continue
    if (field instanceof PDFTextField && hasOnlyRichText(field)) continue
    if (!await updateAppearance(doc, form, field, font)) tooLong.push(field.getName())
  }
  return tooLong
}

interface FillOptions {
  flatten: boolean
  notes?: PageNote[]
  pages?: ToPdfPoint[]
}

export const fillForm = async (
  bytes: Uint8Array,
  fields: FormField[],
  values: Record<string, FormValue>,
  { flatten, notes = [], pages = [] }: FillOptions
): Promise<{ bytes: Uint8Array, flattened: boolean, tooLong: string[] }> => {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false })
  const tooLong = fields.length ? await writeAnswers(doc, fields, values) : []

  const finish = async (target: PDFDocument) => {
    if (notes.length) await drawNotes(target, notes, pages)
    return target.save()
  }
  if (!flatten || !fields.length) return { bytes: await finish(doc), flattened: !fields.length, tooLong }

  // Flatten a fresh copy: flatten() mutates as it goes, and when malformed
  // widgets make it throw halfway the document is left with fields missing.
  try {
    const flatDoc = await PDFDocument.load(await doc.save(), { updateMetadata: false })
    flatDoc.getForm().flatten()
    return { bytes: await finish(flatDoc), flattened: true, tooLong }
  } catch (error) {
    console.warn('Flatten failed, keeping fields editable:', error)
    return { bytes: await finish(doc), flattened: false, tooLong }
  }
}
