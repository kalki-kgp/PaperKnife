/**
 * PaperKnife - The Swiss Army Knife for PDFs
 * Copyright (C) 2026 kalki-kgp
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

export type UseEvent = 'done' | 'saved'

export const countsVisits = (): boolean =>
  location.hostname === 'paperknife.app' && !navigator.webdriver

export const isInstalledApp = (): boolean => matchMedia('(display-mode: standalone)').matches

/**
 * Anonymous daily count of a tool producing a result ('done') or the result being
 * downloaded or shared ('saved'). Sends only the tool's route and the event name,
 * never anything about the file.
 */
export const recordUse = (event: UseEvent): void => {
  if (!countsVisits()) return
  fetch('/api/use', {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: location.pathname, event, installed: isInstalledApp() })
  }).catch(() => {})
}
