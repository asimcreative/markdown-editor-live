# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## Unreleased

### Fixed

- A tab you had not edited could overwrite a newer draft. The draft was saved every time a tab was hidden or closed, so switching away from an older editor tab replaced the text saved from another one. It is now saved on hide only if that tab has unsaved edits.

## 1.0.1 - 2026-12-21

### Fixed

- Heading ids are now always unique. A heading whose own text produced an id that an earlier duplicate heading already had (`# Intro`, `# Intro`, `# Intro 1` gave `intro-1` twice) now gets the next free id (`intro-1-1`), so in-page links in the preview and in exported HTML point to the right heading.
- An empty list item followed by a blank line no longer splits the list. `1. one`, `2.`, blank line, `3. three` was rendered as two lists, so the second one lost its place in the numbering; it is one list now, as CommonMark defines it.
- Text right after a block quote or list item that ends in a heading, a rule or a code block is no longer pulled into it. `> # Note` followed by `text` put the text inside the quote, and text after a quoted code block became part of the quote as well. Only an unfinished paragraph continues without the `>` or the indent, as in CommonMark.

## 1.0.0 - 2026-12-16

### Added

- Split-pane Markdown editor with a live preview and Split, Write and Preview layouts.
- Markdown renderer close to CommonMark: headings, emphasis, strikethrough, inline and reference links, images, autolinks, bare URLs, nested lists, task lists, fenced and indented code, block quotes, horizontal rules and GFM tables with alignment.
- Strict HTML escaping with no raw HTML passthrough and URL checks that block `javascript:`, `vbscript:` and `data:` links.
- Scroll sync between the editor and the preview based on source line anchors.
- Formatting toolbar, keyboard shortcuts and list continuation on Enter.
- Word, character and line counts with reading time.
- Autosave to `localStorage` with save status.
- Export to `.md` and to a standalone `.html` page with inline styles and a script-blocking Content-Security-Policy; Copy HTML.
- Open or drop `.md` and `.txt` files.
- Dark and light page themes and a separate preview theme.
- Unit tests for the renderer, escaping, formatting operations, stats, export, scroll mapping and storage.
