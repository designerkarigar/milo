// DOM lookups for markup that Testing Library's role/label queries can't reach: cards with no landmark role, hidden
// file pickers opened by an icon button, and fields whose caption is a <span> rather than a <label>.
// Test files use these instead of calling element.closest / querySelector themselves, so each lookup is named,
// documented and shared. Prefer getByRole / getByLabelText whenever the markup allows it.

/** The nearest ancestor of `element` matching `selector` (e.g. the card that holds a heading). */
export const containerOf = (element, selector) => {
  const container = element.closest(selector);
  if (!container) throw new Error(`No ancestor matching "${selector}"`);
  return container;
};

/** Every <input type="file"> on the page, in document order (camera first, then gallery, where both exist). */
export const fileInputs = () => Array.from(document.querySelectorAll('input[type="file"]'));

/** The input / select / textarea inside the `containerSelector` block whose caption is `captionElement`. */
export const fieldOf = (captionElement, containerSelector) => {
  const control = containerOf(captionElement, containerSelector).querySelector("input, select, textarea");
  if (!control) throw new Error(`No form control in "${containerSelector}"`);
  return control;
};

/** First element matching `selector` (for elements with no role, label or text, e.g. a modal backdrop), or null. */
export const elementBySelector = (selector) => document.querySelector(selector);

/** Every element matching `selector`, anywhere in the document (including <head>, e.g. JSON-LD scripts). */
export const elementsBySelector = (selector) => Array.from(document.querySelectorAll(selector));

/** Direct children of a <ul>/<ol> that aren't <li> (invalid list markup that breaks screen-reader list navigation). */
export const nonListItemChildren = (list) => Array.from(list.children).filter((child) => child.tagName !== "LI");

/** The element an in-page link (`href="#id"`) jumps to, or null. */
export const anchorTarget = (href) => document.getElementById(decodeURIComponent(href.replace(/^#/, "")));
