import { useEffect } from "react";
import { matchPath, useLocation } from "react-router-dom";
import { DEFAULT_DESCRIPTION, findPageMeta, withSite } from "../../utils/Constants/pageMeta";

const setDescription = (content) => {
  let el = document.querySelector('meta[name="description"]');
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("name", "description");
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
};

/**
 * Sets the page <title> and meta description from PAGE_META on every navigation, so a page never keeps the
 * previous page's title. Rendered before <Routes>: a page's own <SEO /> effect runs after this one and wins.
 * Routes with title null (home) are left to their page's <SEO />.
 */
export const RouteMeta = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    const meta = findPageMeta(pathname, matchPath);
    if (meta && meta.title === null) return;
    document.title = withSite(meta ? meta.title : "Page not found");
    setDescription((meta && meta.description) || DEFAULT_DESCRIPTION);
  }, [pathname]);
  return null;
};

export default RouteMeta;
