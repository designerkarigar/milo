/**
 * Prepares stored blog HTML (Quill output) for display on the post page:
 *  - the post title is the page's only <h1>, so headings inside the post move down one level (h1→h2 … h5→h6);
 *  - images without alt text get one derived from the post title (authors can't set alt in the editor).
 * Works on a detached document (DOMParser), so nothing in the stored content is executed.
 */
export const prepareBlogHtml = (html, title) => {
  if (!html || typeof html !== "string" || typeof DOMParser === "undefined") return html || "";
  const doc = new DOMParser().parseFromString(`<div id="root">${html}</div>`, "text/html");
  const root = doc.getElementById("root");
  if (!root) return html;

  for (let level = 5; level >= 1; level--) {
    root.querySelectorAll(`h${level}`).forEach((heading) => {
      const next = doc.createElement(`h${level + 1}`);
      [...heading.attributes].forEach((attr) => next.setAttribute(attr.name, attr.value));
      next.innerHTML = heading.innerHTML;
      heading.replaceWith(next);
    });
  }

  const label = String(title || "").trim();
  root.querySelectorAll("img").forEach((img, index) => {
    if (!img.hasAttribute("alt") || !img.getAttribute("alt").trim()) {
      img.setAttribute("alt", label ? `Illustration ${index + 1} for “${label}”` : `Blog illustration ${index + 1}`);
    }
  });
  return root.innerHTML;
};
