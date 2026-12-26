/**
 * PaperKnife - The Swiss Army Knife for PDFs
 * Copyright (C) 2026 kalki-kgp
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'
import { PDFDocument, PDFHexString, PDFName, StandardFonts, degrees, rgb } from 'pdf-lib'

export const FIXTURE_DIR = join(dirname(fileURLToPath(import.meta.url)), '.fixtures')
export const fixture = (name: string) => join(FIXTURE_DIR, name)

const pngChunk = (type: string, data: Buffer) => {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), body.length + 4)
  return out
}

// A gradient big enough that pdf.js keeps it as an image XObject rather than
// inlining it, so Extract Images has something real to find.
const makePng = (size: number) => {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header.set([8, 2, 0, 0, 0], 8)
  const rows = Buffer.alloc(size * (size * 3 + 1))
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) rows.set([x % 256, y % 256, 128], y * (size * 3 + 1) + 1 + x * 3)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(rows)),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}

const PNG = makePng(200)

// Photo-like (smooth shading plus grain) and far over the size limits users
// pick, so "fit under" has to rasterize and step down to get there.
const makeScanPng = (width: number, height: number) => {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 2, 0, 0, 0], 8)
  const stride = width * 3 + 1
  const rows = Buffer.alloc(height * stride)
  let seed = 7
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      const grain = (seed % 41) - 20
      const base = 128 + 60 * Math.sin(x / 37) * Math.cos(y / 53)
      const v = Math.max(0, Math.min(255, Math.round(base + grain)))
      rows.set([v, Math.max(0, v - 30), Math.min(255, v + 20)], y * stride + 1 + x * 3)
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(rows)),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}

const scanPdf = async () => {
  const doc = await PDFDocument.create()
  const image = await doc.embedPng(makeScanPng(1240, 1754))
  const page = doc.addPage([595, 842])
  page.drawImage(image, { x: 0, y: 0, width: 595, height: 842 })
  return doc.save()
}

const samplePdf = async () => {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const image = await doc.embedPng(PNG)
  for (let i = 1; i <= 3; i++) {
    const page = doc.addPage([612, 792])
    page.drawText(`PaperKnife regression fixture, page ${i}`, { x: 72, y: 700, size: 18, font })
    page.drawImage(image, { x: 72, y: 500, width: 120, height: 120 })
    page.drawRectangle({ x: 300, y: 500, width: 120, height: 120, color: rgb(0.9, 0.4, 0.3) })
  }
  return doc.save()
}

const formPdf = async () => {
  const doc = await PDFDocument.create()
  const page = doc.addPage([612, 792])
  const form = doc.getForm()
  const name = form.createTextField('applicant.name')
  name.addToPage(page, { x: 72, y: 680, width: 300, height: 24 })
  const agree = form.createCheckBox('applicant.agree')
  agree.addToPage(page, { x: 72, y: 640, width: 16, height: 16 })
  return doc.save()
}

// Everything about real forms that has gone wrong in Fill PDF: a field printed
// on two pages, a small address box, list options pdf-lib has no font for, and
// formatted text it refuses to read.
const trickyFormPdf = async () => {
  const doc = await PDFDocument.create()
  const first = doc.addPage([612, 792]), second = doc.addPage([612, 792])
  const form = doc.getForm()
  const account = form.createTextField('account')
  account.addToPage(first, { x: 72, y: 700, width: 200, height: 20 })
  account.addToPage(second, { x: 72, y: 700, width: 200, height: 20 })
  account.acroField.setDefaultAppearance('/Helv 0 Tf 0 g')
  const address = form.createTextField('address')
  address.enableMultiline()
  address.addToPage(first, { x: 72, y: 600, width: 160, height: 40 })
  form.createTextField('branch').addToPage(second, { x: 72, y: 600, width: 200, height: 20 })
  const remarks = form.createTextField('remarks')
  remarks.addToPage(second, { x: 72, y: 500, width: 200, height: 20 })
  remarks.enableRichFormatting()
  const state = form.createOptionList('state')
  state.addToPage(first, { x: 72, y: 500, width: 160, height: 60 })
  state.acroField.setDefaultAppearance('/Helv 0 Tf 0 g')
  state.acroField.dict.set(PDFName.of('Opt'), doc.context.obj(['महाराष्ट्र', 'गुजरात'].map(option => PDFHexString.fromText(option))))
  return doc.save()
}

const rotatedPdf = async () => {
  const doc = await PDFDocument.create()
  const page = doc.addPage([612, 792])
  page.drawText('A page scanned sideways', { x: 72, y: 700, size: 18 })
  page.setCropBox(20, 30, 560, 700)
  page.setRotation(degrees(90))
  return doc.save()
}

const sampleDocx = async () => {
  const zip = new JSZip()
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
  zip.file('word/document.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>PaperKnife regression fixture</w:t></w:r></w:p></w:body></w:document>')
  return zip.generateAsync({ type: 'uint8array' })
}

export const writeFixtures = async () => {
  mkdirSync(FIXTURE_DIR, { recursive: true })
  writeFileSync(fixture('sample.pdf'), await samplePdf())
  writeFileSync(fixture('form.pdf'), await formPdf())
  writeFileSync(fixture('tricky-form.pdf'), await trickyFormPdf())
  writeFileSync(fixture('rotated.pdf'), await rotatedPdf())
  writeFileSync(fixture('broken.pdf'), '%PDF-1.7 and then nothing a reader could use')
  writeFileSync(fixture('sample.png'), PNG)
  writeFileSync(fixture('sample.docx'), await sampleDocx())
  writeFileSync(fixture('scan.pdf'), await scanPdf())
}
