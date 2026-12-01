/**
 * PaperKnife - The Swiss Army Knife for PDFs
 * Copyright (C) 2026 kalki-kgp
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { countsVisits, isInstalledApp } from '../utils/usagePing'

const VISITED_KEY = 'pk-visited'
const SEEN_KEY = 'pk-seen'

const externalReferrerHost = (): string => {
  try {
    const host = document.referrer ? new URL(document.referrer).hostname : ''
    return host === location.hostname ? '' : host
  } catch {
    return ''
  }
}

// A page already controlled by the service worker was installed on an earlier
// visit, which also covers devices from before SEEN_KEY existed.
const seenBefore = (): boolean => {
  let seen = false
  try {
    seen = localStorage.getItem(SEEN_KEY) === '1'
    localStorage.setItem(SEEN_KEY, '1')
  } catch {
    seen = false
  }
  return seen || Boolean(navigator.serviceWorker?.controller)
}

/**
 * Anonymous page count, same-origin only (the CSP allows nothing else).
 * Sends the route, the linking site's hostname on the first page of a tab,
 * whether this device has opened PaperKnife before, and whether the app is
 * installed — never anything about files or the visitor.
 * Only the production host counts, and automated browsers are skipped.
 */
export function VisitPing() {
  const { pathname } = useLocation()

  useEffect(() => {
    if (!countsVisits()) return
    let first = false
    try {
      first = !sessionStorage.getItem(VISITED_KEY)
      sessionStorage.setItem(VISITED_KEY, '1')
    } catch {
      first = false
    }
    fetch('/api/ping', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: pathname,
        kind: first ? 'visit' : 'view',
        ref: first ? externalReferrerHost() : '',
        returning: first ? seenBefore() : undefined,
        installed: isInstalledApp()
      })
    }).catch(() => {})
  }, [pathname])

  return null
}
