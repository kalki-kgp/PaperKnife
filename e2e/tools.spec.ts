/**
 * PaperKnife - The Swiss Army Knife for PDFs
 * Copyright (C) 2026 kalki-kgp
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { expect, test, type Page } from '@playwright/test'
import { fixture } from './fixtures'
import { COMPRESS_TARGETS } from '../src/seo'
import { expectDownloadedFile, expectNoProblems, expectResultScreenWorks, watchPage, type OutputKind } from './helpers'

interface ToolCase {
  path: string
  files: string[]
  /** The button that runs the tool once a file is loaded. */
  action: string
  output: OutputKind[]
  preview: boolean
  prepare?: (page: Page) => Promise<void>
}

const SAMPLE = ['sample.pdf']

const toolCases: ToolCase[] = [
  { path: '/merge', files: ['sample.pdf', 'sample.pdf'], action: 'Merge PDFs', output: ['pdf'], preview: true },
  { path: '/split', files: SAMPLE, action: 'Extract 3 Pages', output: ['pdf'], preview: true },
  { path: '/compress', files: SAMPLE, action: 'Compress PDF', output: ['pdf'], preview: true },
  {
    path: '/protect', files: SAMPLE, action: 'Encrypt & Save', output: ['pdf'], preview: false,
    prepare: async (page) => {
      const passwords = page.locator('input[type=password]')
      await expect(passwords).toHaveCount(2)
      await passwords.nth(0).fill('regression-test')
      await passwords.nth(1).fill('regression-test')
    }
  },
  { path: '/unlock', files: SAMPLE, action: 'Unlock PDF', output: ['pdf'], preview: true },
  { path: '/rotate-pdf', files: SAMPLE, action: 'Save Rotated PDF', output: ['pdf'], preview: true },
  { path: '/crop-pdf', files: SAMPLE, action: 'Crop PDF', output: ['pdf'], preview: true },
  { path: '/rearrange-pdf', files: SAMPLE, action: 'Save New Order', output: ['pdf'], preview: true },
  { path: '/page-numbers', files: SAMPLE, action: 'Add Page Numbers', output: ['pdf'], preview: true },
  { path: '/watermark', files: SAMPLE, action: 'Apply Watermark', output: ['pdf'], preview: true },
  { path: '/metadata', files: SAMPLE, action: 'Update Metadata', output: ['pdf'], preview: true },
  {
    path: '/fill-pdf', files: ['form.pdf'], action: 'Save Filled PDF', output: ['pdf'], preview: true,
    prepare: async (page) => {
      await page.getByRole('textbox', { name: 'name', exact: true }).fill('Ada Lovelace')
    }
  },
  { path: '/grayscale', files: SAMPLE, action: 'Convert to Grayscale', output: ['pdf'], preview: true },
  { path: '/pdf-to-image', files: SAMPLE, action: 'Convert to Images', output: ['zip', 'image'], preview: false },
  { path: '/image-to-pdf', files: ['sample.png'], action: 'Generate PDF', output: ['pdf'], preview: true },
  { path: '/extract-images', files: SAMPLE, action: 'Extract Raw Images', output: ['zip', 'image'], preview: false },
  { path: '/repair', files: SAMPLE, action: 'Attempt Repair', output: ['pdf'], preview: true },
  { path: '/word-to-pdf', files: ['sample.docx'], action: 'Convert to PDF', output: ['pdf'], preview: true }
]

const openTool = async (page: Page, path: string, files: string[]) => {
  await page.goto(path)
  await page.locator('input[type=file]').first().setInputFiles(files.map(fixture))
}

/** What a PDF reader finds on the first page of the saved file. */
const savedPdf = async (page: Page) => {
  const downloadButton = page.getByRole('button', { name: 'Download', exact: true })
  await expect(downloadButton).toBeVisible({ timeout: 60_000 })
  const downloadEvent = page.waitForEvent('download')
  await downloadButton.click()
  const bytes = await expectDownloadedFile(await downloadEvent, ['pdf'])
  const { getDocument, OPS } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const pdf = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise
  const first = await pdf.getPage(1)
  const items = (await first.getTextContent()).items as { str: string, transform: number[] }[]
  const { fnArray, argsArray } = await first.getOperatorList()
  const annotations = await first.getAnnotations()

  // Rows of writing in each picture, and the share of its height they take up.
  const pictures: { rows: number, filled: number }[] = []
  let strokes = 0
  for (let i = 0; i < fnArray.length; i++) {
    if (fnArray[i] === OPS.stroke || (fnArray[i] === OPS.constructPath && argsArray[i][0] === OPS.stroke)) strokes += 1
    if (fnArray[i] !== OPS.paintImageXObject) continue
    const { width, height, data } = await new Promise<any>(resolve => first.objs.get(argsArray[i][0], resolve))
    if (data.length !== width * height * 4) continue
    let rows = 0, inked = 0, inside = false
    for (let y = 0; y < height; y++) {
      let ink = false
      for (let x = 0; x < width && !ink; x++) ink = data[(y * width + x) * 4 + 3] > 128
      if (ink && !inside) rows += 1
      if (ink) inked += 1
      inside = ink
    }
    pictures.push({ rows, filled: inked / height })
  }
  return { items, annotations, strokes, pictures }
}

const tapPage = (page: Page, x: number, y: number) =>
  page.locator('[data-page="0"]').click({ position: { x, y } })

// The header's tool switcher shares its label with some action buttons.
const actionButton = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).filter({ hasNot: page.locator('.lucide-chevron-down') }).last()

for (const tool of toolCases) {
  test(`${tool.path} produces a downloadable, previewable result`, async ({ page }) => {
    const problems = await watchPage(page)
    await openTool(page, tool.path, tool.files)
    await tool.prepare?.(page)
    await actionButton(page, tool.action).click()
    await expectResultScreenWorks(page, tool.output, { preview: tool.preview })
    expectNoProblems(problems)
  })
}

test('/fill-pdf types onto a form with no fields, at the spot that was tapped', async ({ page }) => {
  const problems = await watchPage(page)
  await openTool(page, '/fill-pdf', SAMPLE)
  const sheet = page.locator('[data-page="0"]')
  await expect(sheet.locator('img')).toBeVisible({ timeout: 30_000 })
  const scale = (await sheet.boundingBox())!.width / 612

  await tapPage(page, 100 * scale, 300 * scale)
  await page.getByLabel('Text on the page').fill('Ada Lovelace')
  await page.getByRole('button', { name: 'Tick', exact: true }).click()
  await tapPage(page, 400 * scale, 300 * scale)
  await actionButton(page, 'Save Filled PDF').click()

  const saved = await savedPdf(page)
  const typed = saved.items.find(item => item.str === 'Ada Lovelace')
  expect(typed, 'the typed text is in the file').toBeTruthy()
  // The sample page is 792pt high; PDF measures from the bottom, and the tap marks mid-letter height.
  expect(typed!.transform[4]).toBeCloseTo(100, -1)
  expect(typed!.transform[5]).toBeCloseTo(792 - 300, -1)
  expect(saved.strokes, 'the tick has two strokes').toBe(2)
  expectNoProblems(problems)
})

test('/fill-pdf spreads letters over a row of boxes', async ({ page }) => {
  await openTool(page, '/fill-pdf', SAMPLE)
  const sheet = page.locator('[data-page="0"]')
  await expect(sheet.locator('img')).toBeVisible({ timeout: 30_000 })
  const scale = (await sheet.boundingBox())!.width / 612

  await tapPage(page, 100 * scale, 300 * scale)
  await page.getByLabel('Text on the page').fill('PUNE')
  const handle = (await page.getByTitle('Drag to spread the letters over boxes').boundingBox())!
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  await page.mouse.move(handle.x + handle.width / 2 + 100 * scale, handle.y + handle.height / 2, { steps: 5 })
  await page.mouse.up()
  await actionButton(page, 'Save Filled PDF').click()

  const saved = await savedPdf(page)
  const letters = ['P', 'U', 'N', 'E'].map(letter => saved.items.find(item => item.str === letter)!.transform[4])
  const gaps = letters.slice(1).map((x, i) => x - letters[i])
  for (const gap of gaps) expect(gap).toBeGreaterThan(25)
  expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(3)
})

test('/fill-pdf saves Hindi in a field, locked or still editable', async ({ page }) => {
  const problems = await watchPage(page)
  const name = 'आशा कुलकर्णी ₹500'
  await openTool(page, '/fill-pdf', ['form.pdf'])
  await page.getByRole('textbox', { name: 'name', exact: true }).fill(name)
  await actionButton(page, 'Save Filled PDF').click()
  const locked = await savedPdf(page)
  expect(locked.pictures).toHaveLength(1)
  expect(locked.pictures[0].rows, 'the answer is drawn on the page').toBeGreaterThan(0)

  await page.getByRole('button', { name: 'Keep editing' }).click()
  await page.getByLabel(/Lock answers into the page/).uncheck()
  await actionButton(page, 'Save Filled PDF').click()
  const editable = await savedPdf(page)
  expect(editable.annotations.find((a: any) => a.fieldName === 'applicant.name')?.fieldValue).toBe(name)
  expect(editable.pictures[0].rows, 'the answer also shows while the field stays editable').toBeGreaterThan(0)
  expectNoProblems(problems)
})

test('/fill-pdf on a phone shows the page and edits a field in the bar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await openTool(page, '/fill-pdf', ['form.pdf'])
  await page.locator('[data-page="0"]').getByRole('button', { name: 'name', exact: true }).click()
  const input = page.getByRole('textbox', { name: 'name', exact: true })
  await expect(input).toBeFocused()
  await input.fill('Ada Lovelace')
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await actionButton(page, 'Save Filled PDF').click()
  expect((await savedPdf(page)).items.map(item => item.str)).toContain('Ada Lovelace')
})

test('/fill-pdf keeps writing after a drag, and after saving', async ({ page }) => {
  await openTool(page, '/fill-pdf', SAMPLE)
  const sheet = page.locator('[data-page="0"]')
  await expect(sheet.locator('img')).toBeVisible({ timeout: 30_000 })
  const scale = (await sheet.boundingBox())!.width / 612

  await tapPage(page, 100 * scale, 300 * scale)
  await page.keyboard.type('Ada Lovelacee')
  const note = (await page.getByRole('button', { name: 'Ada Lovelacee' }).boundingBox())!
  await page.mouse.move(note.x + 20, note.y + note.height / 2)
  await page.mouse.down()
  await page.mouse.move(note.x + 20 + 50 * scale, note.y + note.height / 2 + 40 * scale, { steps: 5 })
  await page.mouse.up()
  await page.keyboard.press('Backspace')
  await expect(page.getByLabel('Text on the page')).toHaveValue('Ada Lovelace')

  await actionButton(page, 'Save Filled PDF').click()
  const moved = (await savedPdf(page)).items.find(item => item.str === 'Ada Lovelace')!
  expect(moved.transform[4]).toBeCloseTo(150, -1)
  expect(moved.transform[5]).toBeCloseTo(792 - 340, -1)

  await page.getByRole('button', { name: 'Keep editing' }).click()
  await page.getByRole('button', { name: 'Cross', exact: true }).click()
  await tapPage(page, 400 * scale, 300 * scale)
  await actionButton(page, 'Save Filled PDF').click()
  const again = await savedPdf(page)
  expect(again.items.map(item => item.str)).toContain('Ada Lovelace')
  expect(again.strokes, 'the cross has two strokes').toBe(2)
})

test('/fill-pdf writes upright on a sideways page, in Latin and Hindi', async ({ page }) => {
  await openTool(page, '/fill-pdf', ['rotated.pdf'])
  const sheet = page.locator('[data-page="0"]')
  await expect(sheet.locator('img')).toBeVisible({ timeout: 30_000 })
  // Turned by 90 degrees, the 560 x 700 crop box shows as 700 x 560.
  const scale = (await sheet.boundingBox())!.width / 700

  await tapPage(page, 200 * scale, 150 * scale)
  await page.getByLabel('Text on the page').fill('Ada')
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await tapPage(page, 200 * scale, 250 * scale)
  await page.getByLabel('Text on the page').fill('आशा')
  await actionButton(page, 'Save Filled PDF').click()

  const saved = await savedPdf(page)
  const [a, b, c, d, x, y] = saved.items.find(item => item.str === 'Ada')!.transform
  expect(Math.abs(a) + Math.abs(d), 'the text is turned with the page').toBeLessThan(0.01)
  expect(b).toBeGreaterThan(0)
  expect(c).toBeLessThan(0)
  expect(x).toBeCloseTo(20 + 150, -1)
  expect(y).toBeCloseTo(30 + 200, -1)
  expect(saved.pictures.map(picture => picture.rows > 0)).toEqual([true])
})

test('/fill-pdf shows the whole answer in the saved file, or says that it cannot', async ({ page }) => {
  await openTool(page, '/fill-pdf', ['tricky-form.pdf'])
  const address = page.getByRole('textbox', { name: 'address', exact: true })
  const words = 'Flat 12 Lotus Apartments near the old post office Mahatma Gandhi Road Shivajinagar Pune Maharashtra 411005'
  await address.fill(words)
  await page.getByRole('textbox', { name: 'account', exact: true }).first().fill('30012345678')
  await actionButton(page, 'Save Filled PDF').click()
  const written = (await savedPdf(page)).items.filter(item => item.str.trim())
  expect(written.find(item => item.str === '30012345678')!.transform[0], 'an automatic size stays the size of ordinary print').toBeLessThanOrEqual(12)
  const latin = written.filter(item => item.str !== '30012345678')
  expect(latin.map(item => item.str.trim()).join(' ')).toBe(words)
  for (const item of latin) expect(item.transform[5], `"${item.str}" is inside the box`).toBeGreaterThan(600)

  await page.getByRole('button', { name: 'Keep editing' }).click()
  await address.fill('北京市朝阳区建国门外大街一号国贸大厦三层三零五室北京市朝阳区建国门外大街')
  await actionButton(page, 'Save Filled PDF').click()
  expect((await savedPdf(page)).pictures[0].rows, 'text without spaces wraps').toBeGreaterThan(1)

  await page.getByRole('button', { name: 'Keep editing' }).click()
  await address.fill(`${words} `.repeat(8))
  await actionButton(page, 'Save Filled PDF').click()
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Too long for the box' })).toContainText('“address”')
})

test('/fill-pdf says so when text runs off the page', async ({ page }) => {
  await openTool(page, '/fill-pdf', SAMPLE)
  const sheet = page.locator('[data-page="0"]')
  await expect(sheet.locator('img')).toBeVisible({ timeout: 30_000 })
  const { width, height } = (await sheet.boundingBox())!
  await sheet.click({ position: { x: width * 0.9, y: height * 0.3 } })
  await page.getByLabel('Text on the page').fill('Mahatma Gandhi Road, Shivajinagar, Pune')
  const handle = (await page.getByTitle('Drag to spread the letters over boxes').boundingBox())!
  expect(handle.x + handle.width, 'the handle stays on the page').toBeLessThanOrEqual((await sheet.boundingBox())!.x + width + 1)
  await actionButton(page, 'Save Filled PDF').click()
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Runs off the edge of page 1' })).toBeVisible()
})

test('/fill-pdf can be used with the keyboard alone', async ({ page }) => {
  await openTool(page, '/fill-pdf', SAMPLE)
  const sheet = page.locator('[data-page="0"]')
  await expect(sheet.locator('img')).toBeVisible({ timeout: 30_000 })
  await sheet.focus()
  await page.keyboard.press('Enter')
  await page.keyboard.type('Ada')
  await page.keyboard.press('Enter')
  const note = page.getByRole('button', { name: 'Ada', exact: true })
  await expect(note).toBeFocused()
  const before = (await note.boundingBox())!.y
  await page.keyboard.press('Shift+ArrowDown')
  await expect.poll(async () => (await note.boundingBox())!.y).toBeGreaterThan(before + 5)
  await page.keyboard.press('Delete')
  await expect(note).toHaveCount(0)
  await expect(sheet).toBeFocused()
})

test.describe('with a finger', () => {
  test.use({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true })

  test('/fill-pdf keeps rows and boxes 13 points apart separate', async ({ page }) => {
    await openTool(page, '/fill-pdf', SAMPLE)
    const sheet = page.locator('[data-page="0"]')
    await expect(sheet.locator('img')).toBeVisible({ timeout: 30_000 })
    // The page zooms and scrolls after a tap, so every tap measures it again.
    const touch = async (x: number, y: number) => {
      const box = (await sheet.boundingBox())!
      await page.touchscreen.tap(box.x + x * box.width / 612, box.y + y * box.width / 612)
    }
    const items = sheet.locator('[data-note]')

    await touch(100, 300)
    await page.keyboard.type('Ramesh Kulkarni')
    await touch(110, 313)
    await page.keyboard.type('Flat 12')
    await expect(items).toHaveCount(2)
    await expect(sheet.getByRole('button', { name: 'Ramesh Kulkarni', exact: true })).toHaveCount(1)

    await page.getByRole('button', { name: 'Tick', exact: true }).click()
    for (const [i, x] of [100, 113, 126].entries()) {
      await touch(x, 340)
      await expect(items).toHaveCount(3 + i)
    }
    // On the writing itself, a tap still picks it up.
    await touch(120, 299)
    await expect(items).toHaveCount(5)
    await expect(page.getByLabel('Text on the page')).toHaveValue('Ramesh Kulkarni')
  })
})

test('/fill-pdf saves a list whose options are in Hindi', async ({ page }) => {
  const problems = await watchPage(page)
  await openTool(page, '/fill-pdf', ['tricky-form.pdf'])
  const list = page.getByLabel('state', { exact: true })
  await expect(list).toHaveValue('')
  await list.selectOption('गुजरात')
  await actionButton(page, 'Save Filled PDF').click()
  const [picture] = (await savedPdf(page)).pictures
  expect(picture.filled).toBeGreaterThan(0.2)
  expect(picture.filled, 'two rows of ordinary size leave part of the box empty').toBeLessThan(0.6)
  expectNoProblems(problems)
})

test('/fill-pdf on a phone steps through every field once', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await openTool(page, '/fill-pdf', ['tricky-form.pdf'])
  await page.locator('[data-page="0"]').getByRole('button', { name: 'account', exact: true }).click()
  const next = page.getByRole('button', { name: 'Next field' })
  for (const [i, name] of ['account', 'address', 'state', 'branch', 'remarks'].entries()) {
    await expect(page.getByText(`${i + 1} of 5 · ${name}`)).toBeVisible()
    if (i < 4) await next.click()
  }
  await expect(next).toBeDisabled()
})

test('/fill-pdf goes back to the start when a file cannot be read', async ({ page }) => {
  await openTool(page, '/fill-pdf', ['broken.pdf'])
  await expect(page.locator('[data-sonner-toast]')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Select a PDF Form' })).toBeVisible()
})

test('/signature: drawn ink is visible on the pad, and the signed PDF downloads', async ({ page }) => {
  const problems = await watchPage(page)
  await openTool(page, '/signature', SAMPLE)
  await page.getByRole('button', { name: /Draw Signature/ }).click()

  const pad = page.locator('canvas')
  const box = (await pad.boundingBox())!
  await page.mouse.move(box.x + 40, box.y + 100)
  await page.mouse.down()
  for (let i = 0; i <= 20; i++) await page.mouse.move(box.x + 40 + i * 12, box.y + 90 + Math.sin(i / 3) * 40)
  await page.mouse.up()

  // The ink is near-black, so the pad must stay light in every design variant.
  for (const design of ['default', 'midnight']) {
    await page.evaluate((d) => {
      if (d === 'midnight') document.documentElement.dataset.design = 'midnight'
      else delete document.documentElement.dataset.design
    }, design)
    const background = await pad.evaluate(el => getComputedStyle(el).backgroundColor)
    const [r, g, b] = background.match(/\d+/g)!.map(Number)
    expect((r + g + b) / 3, `pad background in ${design} design`).toBeGreaterThan(200)
  }

  await page.getByRole('button', { name: 'Use Signature' }).click()
  await page.getByRole('button', { name: /Sign & Save/ }).first().click()
  await expectResultScreenWorks(page, ['pdf'], { preview: true })
  expectNoProblems(problems)
})

test('/pdf-to-text downloads the extracted text', async ({ page }) => {
  const problems = await watchPage(page)
  await openTool(page, '/pdf-to-text', SAMPLE)
  await page.getByRole('button', { name: 'Extract Text', exact: true }).click()

  const downloadButton = page.getByRole('button', { name: 'Download', exact: true })
  await expect(downloadButton).toBeVisible({ timeout: 60_000 })
  const downloadEvent = page.waitForEvent('download')
  await downloadButton.click()
  const bytes = await expectDownloadedFile(await downloadEvent, ['text'])
  expect(bytes.toString('utf8')).toContain('regression fixture')
  expectNoProblems(problems)
})

test('/compare renders a diff and exports the report', async ({ page }) => {
  const problems = await watchPage(page)
  await page.goto('/compare')
  const inputs = page.locator('input[type=file]')
  await inputs.nth(0).setInputFiles(fixture('sample.pdf'))
  await inputs.nth(1).setInputFiles(fixture('sample.pdf'))

  const report = page.getByLabel('Download diff report')
  await expect(report).toBeVisible({ timeout: 60_000 })
  const downloadEvent = page.waitForEvent('download')
  await report.click()
  await expectDownloadedFile(await downloadEvent, ['pdf', 'zip', 'image', 'text'])
  expectNoProblems(problems)
})

test('/compress-pdf-to-200kb brings a large scan under 200,000 bytes', async ({ page }) => {
  test.setTimeout(150_000)
  const target = COMPRESS_TARGETS.find(t => t.path === '/compress-pdf-to-200kb')!
  const problems = await watchPage(page)
  await openTool(page, target.path, ['scan.pdf'])
  await expect(page.getByRole('button', { name: target.label, pressed: true })).toBeVisible({ timeout: 30_000 })
  await actionButton(page, 'Compress PDF').click()

  const downloadButton = page.getByRole('button', { name: 'Download', exact: true })
  await expect(downloadButton).toBeVisible({ timeout: 90_000 })
  await expect(page.getByText(new RegExp(`→ .+ • +under ${target.label}$`))).toBeVisible()
  const downloadEvent = page.waitForEvent('download')
  await downloadButton.click()
  const bytes = await expectDownloadedFile(await downloadEvent, ['pdf'])
  expect(bytes.length).toBeLessThanOrEqual(target.bytes)
  expectNoProblems(problems)
})
