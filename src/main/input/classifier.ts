import { UiohookKey } from 'uiohook-napi'
import type { KeyCategory } from '@shared/ipc'

/**
 * THE PRIVACY BOUNDARY.
 *
 * This module is the only place in the app that ever sees a raw keycode. It maps
 * one to a coarse KeyCategory and returns that; the keycode is never stored,
 * logged, forwarded over IPC, or written to disk. Five categories is enough to
 * drive every reaction the duck has and far too coarse to reconstruct text.
 *
 * Keep this file pure and Electron-free — the unit tests depend on it, and so
 * does the guarantee above being auditable at a glance.
 */

/** The shape we need from a uiohook keyboard event, minus everything else. */
export interface KeyEventLike {
  keycode: number
  ctrlKey: boolean
  altKey: boolean
  metaKey: boolean
  shiftKey: boolean
}

const MODIFIER_KEYS: ReadonlySet<number> = new Set([
  UiohookKey.Ctrl,
  UiohookKey.CtrlRight,
  UiohookKey.Alt,
  UiohookKey.AltRight,
  UiohookKey.Shift,
  UiohookKey.ShiftRight,
  UiohookKey.Meta,
  UiohookKey.MetaRight,
  UiohookKey.CapsLock,
  UiohookKey.NumLock,
  UiohookKey.ScrollLock
])

const DELETE_KEYS: ReadonlySet<number> = new Set([
  UiohookKey.Backspace,
  UiohookKey.Delete,
  UiohookKey.NumpadDelete
])

const NEWLINE_KEYS: ReadonlySet<number> = new Set([UiohookKey.Enter, UiohookKey.NumpadEnter])

const NAV_KEYS: ReadonlySet<number> = new Set([
  UiohookKey.Tab,
  UiohookKey.Escape,
  UiohookKey.Home,
  UiohookKey.End,
  UiohookKey.PageUp,
  UiohookKey.PageDown,
  UiohookKey.ArrowLeft,
  UiohookKey.ArrowRight,
  UiohookKey.ArrowUp,
  UiohookKey.ArrowDown,
  UiohookKey.Insert,
  UiohookKey.PrintScreen,
  UiohookKey.NumpadHome,
  UiohookKey.NumpadEnd,
  UiohookKey.NumpadPageUp,
  UiohookKey.NumpadPageDown,
  UiohookKey.NumpadArrowLeft,
  UiohookKey.NumpadArrowRight,
  UiohookKey.NumpadArrowUp,
  UiohookKey.NumpadArrowDown,
  UiohookKey.NumpadInsert,
  ...Array.from({ length: 24 }, (_, i) => UiohookKey[`F${i + 1}` as keyof typeof UiohookKey])
])

/**
 * Reduces a keystroke to what the duck is allowed to know about it.
 *
 * Shift is deliberately not treated as a command modifier: shift+letter is a
 * capital letter, which is still typing. Ctrl/Alt/Meta mean the keystroke is a
 * command rather than text, so it counts as navigation — otherwise every Ctrl+S
 * would read as productive typing.
 */
export function classify(event: KeyEventLike): KeyCategory {
  const { keycode } = event

  // Checked first: pressing Ctrl itself arrives with ctrlKey already true.
  if (MODIFIER_KEYS.has(keycode)) return 'modifier'

  // Before the shortcut check on purpose — Ctrl+Backspace deletes a word, and
  // that is still deletion.
  if (DELETE_KEYS.has(keycode)) return 'delete'

  if (event.ctrlKey || event.altKey || event.metaKey) return 'nav'

  if (NEWLINE_KEYS.has(keycode)) return 'newline'
  if (NAV_KEYS.has(keycode)) return 'nav'

  return 'type'
}
