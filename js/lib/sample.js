/** The document shown on a first visit and by the "Sample" button. */
export const SAMPLE = `# Welcome to Markdown Editor Live

Write on the left, read on the right. The preview updates **as you type**, and your draft is
saved in this browser, so you can close the tab and pick up where you left off.

> Everything happens on your device. Nothing you type is uploaded.

## Formatting

You can write *italic*, **bold**, ***both***, ~~strikethrough~~ and \`inline code\`.
Links look like [this one](https://www.asimsaleem.dev "Asim Saleem"), and plain URLs such as
https://github.com/asimcreative turn into links on their own.

## Lists

- Plan the post
- Write a first draft
  - Keep sentences short
  - One idea per paragraph
- Edit and publish

1. Open a \`.md\` file or paste your text
2. Check the preview
3. Download \`.md\` or \`.html\`

### Tasks

- [x] Live preview
- [x] Tables and task lists
- [ ] Your next great document

## Code

\`\`\`js
// Fenced code keeps its spacing and gets a language class.
function greet(name) {
  return \`Hello, \${name}!\`;
}
\`\`\`

## Tables

| Feature        | Shortcut     | Notes                     |
| :------------- | :----------: | ------------------------: |
| Bold           | Ctrl+B       | Cmd+B on a Mac            |
| Italic         | Ctrl+I       | Wraps the selection       |
| Link           | Ctrl+K       | Selected text is the label |
| Heading        | Ctrl+H       | Cycles H1, H2, H3         |

---

Raw HTML such as <script>alert("hi")</script> is shown as text, never run.
`;
