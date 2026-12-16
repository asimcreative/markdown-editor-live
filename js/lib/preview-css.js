/**
 * Styles for rendered Markdown, shared by the live preview and the
 * standalone HTML export so both look the same. Everything is scoped to
 * `.md-body`; the palette switches on `data-theme="light" | "dark" | "auto"`.
 */

const LIGHT = `
  --md-bg: #ffffff;
  --md-text: #1b2420;
  --md-muted: #56665f;
  --md-heading: #0b1a16;
  --md-border: #dbe5e1;
  --md-link: #00785a;
  --md-code-bg: #f1f6f4;
  --md-code-text: #183029;
  --md-pre-bg: #f5f9f7;
  --md-quote: #00a67d;
  --md-row: #f7faf9;
  --md-mark: #00a67d;
  color-scheme: light;`;

const DARK = `
  --md-bg: #07110e;
  --md-text: #dce9e4;
  --md-muted: #93aaa2;
  --md-heading: #f2fbf8;
  --md-border: #1d2f2a;
  --md-link: #00dca0;
  --md-code-bg: #10201c;
  --md-code-text: #c8f5e6;
  --md-pre-bg: #0b1814;
  --md-quote: #00dca0;
  --md-row: #0b1814;
  --md-mark: #00dca0;
  color-scheme: dark;`;

export const PREVIEW_CSS = `
.md-body, .md-body[data-theme="light"] {${LIGHT}
}
.md-body[data-theme="dark"] {${DARK}
}
@media (prefers-color-scheme: dark) {
  .md-body[data-theme="auto"] {${DARK}
  }
}
.md-body {
  background: var(--md-bg);
  color: var(--md-text);
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif;
  font-size: 16px;
  line-height: 1.7;
  overflow-wrap: break-word;
  word-wrap: break-word;
}
.md-body > :first-child { margin-top: 0; }
.md-body > :last-child { margin-bottom: 0; }
.md-body h1, .md-body h2, .md-body h3, .md-body h4, .md-body h5, .md-body h6 {
  color: var(--md-heading);
  line-height: 1.25;
  letter-spacing: -0.015em;
  margin: 1.6em 0 0.6em;
  font-weight: 700;
}
.md-body h1 { font-size: 2em; padding-bottom: 0.3em; border-bottom: 1px solid var(--md-border); }
.md-body h2 { font-size: 1.5em; padding-bottom: 0.25em; border-bottom: 1px solid var(--md-border); }
.md-body h3 { font-size: 1.25em; }
.md-body h4 { font-size: 1.05em; }
.md-body h5 { font-size: 0.95em; }
.md-body h6 { font-size: 0.9em; color: var(--md-muted); }
.md-body p, .md-body ul, .md-body ol, .md-body blockquote, .md-body pre, .md-body .table-wrap { margin: 0 0 1em; }
.md-body a { color: var(--md-link); text-underline-offset: 3px; }
.md-body a:hover { text-decoration-thickness: 2px; }
.md-body strong { font-weight: 700; color: var(--md-heading); }
.md-body del { color: var(--md-muted); }
.md-body img { max-width: 100%; height: auto; border-radius: 8px; }
.md-body hr { height: 0; border: 0; border-top: 2px solid var(--md-border); margin: 2em 0; }
.md-body ul, .md-body ol { padding-left: 1.6em; }
.md-body li + li { margin-top: 0.25em; }
.md-body li > ul, .md-body li > ol { margin: 0.25em 0 0; }
.md-body li > p { margin: 0 0 0.6em; }
.md-body li::marker { color: var(--md-mark); }
.md-body ul.contains-task-list { padding-left: 0.4em; }
.md-body li.task-list-item { list-style: none; }
.md-body li.task-list-item > ul, .md-body li.task-list-item > ol { padding-left: 1.6em; }
.md-body .task-list-item-checkbox {
  width: 1em;
  height: 1em;
  margin: 0 0.45em 0 0;
  vertical-align: -0.12em;
  accent-color: var(--md-mark);
}
.md-body blockquote {
  margin-left: 0;
  margin-right: 0;
  padding: 0.25em 1em;
  color: var(--md-muted);
  border-left: 4px solid var(--md-quote);
}
.md-body blockquote > :last-child { margin-bottom: 0; }
.md-body code {
  font-family: ui-monospace, "Cascadia Code", "SF Mono", Menlo, Consolas, "Liberation Mono", monospace;
  font-size: 0.88em;
  background: var(--md-code-bg);
  color: var(--md-code-text);
  padding: 0.15em 0.4em;
  border-radius: 6px;
}
.md-body pre {
  background: var(--md-pre-bg);
  border: 1px solid var(--md-border);
  border-radius: 10px;
  padding: 14px 16px;
  overflow-x: auto;
  line-height: 1.55;
  tab-size: 4;
}
.md-body pre code { background: none; padding: 0; border-radius: 0; font-size: 0.86em; white-space: pre; }
.md-body .table-wrap { overflow-x: auto; }
.md-body table { border-collapse: collapse; min-width: 50%; font-size: 0.95em; }
.md-body th, .md-body td { border: 1px solid var(--md-border); padding: 0.45em 0.8em; text-align: left; vertical-align: top; }
.md-body th { font-weight: 650; color: var(--md-heading); background: var(--md-row); }
.md-body tbody tr:nth-child(even) { background: var(--md-row); }
`;
