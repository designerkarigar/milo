// Quill renders its toolbar as icon-only buttons / pickers with no accessible name. Name them after
// init from their format class (`ql-bold`, `ql-list` + value "ordered", `ql-header` picker, …).
const FORMAT_NAMES = {
  bold: "Bold",
  italic: "Italic",
  underline: "Underline",
  strike: "Strikethrough",
  blockquote: "Quote",
  "code-block": "Code block",
  code: "Inline code",
  link: "Insert link",
  image: "Insert image",
  video: "Insert video",
  clean: "Clear formatting",
  header: "Heading",
  size: "Text size",
  font: "Font",
  color: "Text colour",
  background: "Highlight colour",
  align: "Alignment",
  list: "List",
  indent: "Indent",
  script: "Script",
  direction: "Text direction",
};
const VALUE_NAMES = {
  "list:ordered": "Numbered list",
  "list:bullet": "Bulleted list",
  "list:check": "Checklist",
  "indent:-1": "Decrease indent",
  "indent:+1": "Increase indent",
  "script:sub": "Subscript",
  "script:super": "Superscript",
  "direction:rtl": "Right-to-left text",
};

const formatOf = (el) => [...el.classList].map((c) => c.replace(/^ql-/, "")).find((c) => Object.prototype.hasOwnProperty.call(FORMAT_NAMES, c));

export const quillControlName = (format, value) => VALUE_NAMES[`${format}:${value}`] || (value && format === "align" ? `Align ${value}` : FORMAT_NAMES[format] || format);

/** Adds aria-labels to every unnamed button / picker in `toolbarEl` (a `.ql-toolbar`). Safe to call repeatedly. */
export const labelQuillToolbar = (toolbarEl) => {
  if (!toolbarEl) return;
  toolbarEl.querySelectorAll("button").forEach((btn) => {
    if (btn.getAttribute("aria-label")) return;
    const format = formatOf(btn);
    if (format) btn.setAttribute("aria-label", quillControlName(format, btn.value));
  });
  toolbarEl.querySelectorAll(".ql-picker").forEach((picker) => {
    const label = picker.querySelector(".ql-picker-label");
    const format = formatOf(picker);
    if (label && format && !label.getAttribute("aria-label")) label.setAttribute("aria-label", quillControlName(format));
  });
};
