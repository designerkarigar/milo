import React, { useEffect, useRef } from "react";
import Quill from "quill";
import "quill/dist/quill.snow.css";

/**
 * Read-only rendering of Quill (blog) HTML. Uses Quill itself — the same library the admin editor uses — so the
 * HTML is cleaned to Quill's formats exactly as the editor would, and the markup / `.ql-*` styles match.
 * (Replaces react-quill, whose findDOMNode use is deprecated in React 18.3 and removed in React 19.)
 */
export const QuillViewer = ({ html, id, className }) => {
  const hostRef = useRef(null);
  const quillRef = useRef(null);

  useEffect(() => {
    if (!quillRef.current && hostRef.current) {
      quillRef.current = new Quill(hostRef.current, { theme: "snow", readOnly: true, modules: { toolbar: false } });
    }
    // setContents (not dangerouslyPasteHTML): that one also sets the selection, which focuses and scrolls to the viewer.
    const quill = quillRef.current;
    if (quill) quill.setContents(quill.clipboard.convert(html || ""), "silent");
  }, [html]);

  // Quill adds its container classes to this element; the wrapper keeps React's tree separate from Quill's DOM.
  return (
    <div id={id} className={className}>
      <div ref={hostRef} />
    </div>
  );
};

export default QuillViewer;
