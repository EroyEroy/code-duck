import { describe, expect, it } from 'vitest'
import { UiohookKey } from 'uiohook-napi'
import { classify, type KeyEventLike } from './classifier'
import { KEY_CATEGORIES } from '@shared/ipc'

const key = (keycode: number, mods: Partial<KeyEventLike> = {}): KeyEventLike => ({
  keycode,
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  shiftKey: false,
  ...mods
})

describe('classify', () => {
  it('counts letters, digits, punctuation and space as typing', () => {
    for (const code of [
      UiohookKey.A,
      UiohookKey.Z,
      UiohookKey[0],
      UiohookKey[9],
      UiohookKey.Space,
      UiohookKey.Comma,
      UiohookKey.Semicolon,
      UiohookKey.BracketLeft,
      UiohookKey.Numpad5
    ]) {
      expect(classify(key(code))).toBe('type')
    }
  })

  it('treats shift+letter as typing, since that is just a capital', () => {
    expect(classify(key(UiohookKey.A, { shiftKey: true }))).toBe('type')
  })

  it('does not count shortcuts as typing', () => {
    // Ctrl+S is a command. Counting it as productive typing would inflate every
    // stat and make the duck celebrate saving a file.
    expect(classify(key(UiohookKey.S, { ctrlKey: true }))).toBe('nav')
    expect(classify(key(UiohookKey.Tab, { altKey: true }))).toBe('nav')
    expect(classify(key(UiohookKey.A, { metaKey: true }))).toBe('nav')
  })

  it('classifies deletion, including the delete-a-word shortcut', () => {
    expect(classify(key(UiohookKey.Backspace))).toBe('delete')
    expect(classify(key(UiohookKey.Delete))).toBe('delete')
    expect(classify(key(UiohookKey.Backspace, { ctrlKey: true }))).toBe('delete')
  })

  it('classifies newlines', () => {
    expect(classify(key(UiohookKey.Enter))).toBe('newline')
  })

  it('classifies navigation', () => {
    for (const code of [
      UiohookKey.ArrowLeft,
      UiohookKey.ArrowDown,
      UiohookKey.Home,
      UiohookKey.PageUp,
      UiohookKey.Tab,
      UiohookKey.Escape,
      UiohookKey.F5
    ]) {
      expect(classify(key(code))).toBe('nav')
    }
  })

  it('classifies modifier keys pressed on their own', () => {
    // Ctrl arrives with ctrlKey already true, so ordering inside classify matters.
    expect(classify(key(UiohookKey.Ctrl, { ctrlKey: true }))).toBe('modifier')
    expect(classify(key(UiohookKey.Shift, { shiftKey: true }))).toBe('modifier')
    expect(classify(key(UiohookKey.Alt, { altKey: true }))).toBe('modifier')
    expect(classify(key(UiohookKey.CapsLock))).toBe('modifier')
  })

  describe('privacy boundary', () => {
    // The point of the whole design: whatever comes in, only a category comes
    // out. If this ever fails, the renderer can start reconstructing text.
    it('returns only a known category, for every possible keycode', () => {
      const categories = new Set<string>(KEY_CATEGORIES)
      for (let code = 0; code <= 65535; code++) {
        const result: string = classify(key(code))
        expect(categories.has(result)).toBe(true)
      }
    })

    it('never returns anything derived from the keycode itself', () => {
      for (let code = 0; code <= 65535; code++) {
        const result = classify(key(code))
        expect(result).not.toContain(String(code))
        expect(typeof result).toBe('string')
      }
    })

    it('maps distinct printable keys onto one indistinguishable category', () => {
      // 'a' and 'b' must be observationally identical downstream.
      const typed = [UiohookKey.A, UiohookKey.B, UiohookKey.C, UiohookKey[7]].map((c) =>
        classify(key(c))
      )
      expect(new Set(typed).size).toBe(1)
    })

    it('renders a real captured session unreadable', () => {
      // These keycodes are a genuine recording off the global hook: someone typed
      // "hello duck", hit backspace twice, pressed Enter, then Ctrl+S. The raw
      // stream spells the words out — which is exactly why nothing downstream is
      // allowed to see it.
      const recorded: KeyEventLike[] = [
        key(35), // h
        key(18), // e
        key(38), // l
        key(38), // l
        key(24), // o
        key(57), // space
        key(32), // d
        key(22), // u
        key(46), // c
        key(37), // k
        key(14), // backspace
        key(14), // backspace
        key(28), // enter
        key(29, { ctrlKey: true }), // ctrl
        key(31, { ctrlKey: true }) // s -> ctrl+s
      ]

      const categories = recorded.map(classify)

      expect(categories).toEqual([
        ...Array<string>(10).fill('type'),
        'delete',
        'delete',
        'newline',
        'modifier',
        'nav'
      ])

      // The ten letters of "hello duck" collapse to ten identical values; the
      // word is not recoverable from the output.
      expect(new Set(categories.slice(0, 10)).size).toBe(1)
    })
  })
})
