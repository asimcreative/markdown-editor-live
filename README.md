# Markdown Editor Live: free online Markdown editor with live preview

Markdown Editor Live is a free, open-source online Markdown editor for writers and developers with a live side-by-side preview: write on the left, read on the right, then download a clean `.md` file or a standalone `.html` page. No sign-up, no server, works offline. Built by [Muhammad Asim Saleem](https://www.asimsaleem.dev).

**Live demo:** https://asimcreative.github.io/markdown-editor-live/

[![CI](https://github.com/asimcreative/markdown-editor-live/actions/workflows/ci.yml/badge.svg)](https://github.com/asimcreative/markdown-editor-live/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-00a67d.svg)](LICENSE) ![No dependencies](https://img.shields.io/badge/dependencies-0-00a67d.svg) ![Runs in the browser](https://img.shields.io/badge/runs-in%20your%20browser-00a67d.svg)

![Markdown Editor Live with the Markdown source on the left, the rendered preview on the right, and word count and export buttons below](docs/screenshot.png)

## Features

- **Live preview** that updates as you type, with **scroll sync** between the editor and the preview (mapped per block, so long code blocks and images stay aligned).
- **Its own Markdown renderer**, close to CommonMark: ATX and setext headings, emphasis and strong emphasis (with the real flanking rules), strikethrough, inline and reference links, images, autolinks and bare URLs, nested ordered and bullet lists, **task lists**, fenced code with a `language-*` class, indented code, block quotes, horizontal rules and **GFM tables** with column alignment.
- **Safe output.** Raw HTML is never passed through: `<script>` and friends show up as text. Link and image URLs are checked after entity decoding, so `javascript:`, `vbscript:`, `data:` links and SVG data images are dropped. All text and attributes are escaped. A randomized test throws 1,500 mixes of hostile fragments at the renderer.
- **Toolbar and shortcuts:** bold, italic, strikethrough, heading levels, quotes, bulleted, numbered and task lists, inline code, code blocks, links, images, tables and rules. `Ctrl`/`Cmd` + `B`, `I`, `K`, `E`, `H`. `Enter` continues a list; on an empty item it ends the list. Toolbar actions keep the browser's undo history.
- **Word count, character count, line count and reading time** in the status bar.
- **Autosave** to `localStorage` on this device, with a clear status and a fallback message when storage is blocked. `Ctrl`/`Cmd` + `S` saves right away.
- **Export** to `.md` or to a **standalone `.html`** page with the styles inline and a Content-Security-Policy that blocks scripts. **Copy HTML** for pasting into a CMS.
- **Open** a `.md` or `.txt` file, or drop it onto the editor.
- **Dark and light themes** for the page, plus a separate preview theme (auto, light or dark) that the HTML export also uses.
- **Split, Write and Preview layouts.** Panes stack on small screens; tested down to 360 px wide.
- **Accessible:** labelled controls, a proper ARIA toolbar and radio group with arrow-key navigation, visible focus, a skip link, `aria-live` announcements, no keyboard trap in the editor (Tab leaves it) and `prefers-reduced-motion` support.
- **Private by design.** Plain HTML, CSS and JavaScript modules. No build step, no CDN, no analytics, no cookies. Nothing you type leaves your browser.

## Run locally

The page uses JavaScript modules, which browsers do not load from `file://`, so serve the folder with any static server:

```bash
git clone https://github.com/asimcreative/markdown-editor-live.git
cd markdown-editor-live
npx serve .
```

Then open the address it prints. `python -m http.server` works too.

### Tests

The renderer and all other pure logic are covered by Node's built-in test runner. No packages to install.

```bash
npm test
```

Node 20 or newer is required.

## Project structure

```
index.html              Page markup, SEO tags and the how-to section
css/style.css           Page styles (themes, layout, responsive rules)
assets/                 Favicon and social preview image
docs/screenshot.png     Screenshot used in this README
js/main.js              Wires the page together
js/lib/                 Pure logic, no DOM: tested with node:test
  escape.js             HTML escaping, entity decoding, URL safety checks
  inline.js             Inline parser: emphasis, code, links, images, autolinks
  markdown.js           Block parser and HTML renderer
  stats.js              Word, character and reading-time counts
  format.js             Toolbar text operations and list continuation
  export.js             Standalone HTML export and file names
  preview-css.js        Rendered Markdown styles, shared by preview and export
  scroll.js             Anchor-based scroll mapping
  storage.js            Draft autosave helpers
  sample.js             The welcome document
js/ui/                  Browser-only modules (toolbar, scroll sync, theme, options)
tests/                  Unit tests
```

## How the renderer stays safe

1. The block parser never emits HTML from the source; it builds a small tree of headings, paragraphs, lists and so on.
2. Every piece of text goes through `escapeHtml()` on the way out, including attribute values such as titles, alt text and code languages.
3. Link and image destinations are unescaped and entity-decoded first, then checked by `sanitizeUrl()`, which ignores whitespace and control characters when reading the scheme, the same way browsers do. Unsafe links keep their text but lose the `<a>`.
4. The exported HTML file adds a `Content-Security-Policy` meta tag with `default-src 'none'`, so even a hand-edited export cannot run scripts.

## FAQ

### Is this Markdown editor free?

Yes. It is free and open source under the MIT license, with no sign-up, no ads and no tracking. It is a single static page that runs in your browser.

### Is my text uploaded anywhere?

No. The Markdown is parsed and rendered by JavaScript in the page. There is no server, no analytics and no tracking, and you can disconnect from the internet and keep writing.

### Where is my draft stored?

In your browser's `localStorage` on this device only. Clearing site data removes it, so download a `.md` copy of anything important.

### Does it support GitHub-flavored Markdown?

It supports the GitHub-style extras most people use: tables with column alignment, task lists, strikethrough, fenced code blocks and bare URLs as links. Raw HTML is shown as text rather than rendered, for safety.

### Can I export Markdown to HTML?

Yes. Download a standalone `.html` page with the styles inline, or copy the rendered HTML into a CMS or email. The exported page loads nothing from the internet apart from images you linked and blocks scripts with a Content-Security-Policy.

## Contributing

Issues and pull requests are welcome.

1. Fork the repo and create a branch.
2. Keep the code dependency-free and the page working without a build step.
3. Put new parsing or text logic in `js/lib/` and add tests in `tests/`.
4. Run `npm test` and check the page in a browser at desktop and phone widths.
5. Open a pull request describing the change.

## License

[MIT](LICENSE) © 2026 Muhammad Asim Saleem

Built by [Muhammad Asim Saleem](https://www.asimsaleem.dev).
