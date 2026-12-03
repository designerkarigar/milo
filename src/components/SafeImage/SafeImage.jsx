import React, { useEffect, useState } from "react";

/**
 * <img> that falls back when the file can't be loaded (deleted / blocked upload): renders the same-sized placeholder
 * the cards already use for "no photo" (`<div className={className} aria-hidden>`), or nothing when
 * `hideOnError` is set (e.g. a large photo in a details modal). No src → the same fallback.
 */
export const SafeImage = ({ src, alt = "", className, hideOnError = false, ...rest }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return hideOnError ? null : <div className={className} aria-hidden="true" />;
  return <img src={src} alt={alt} className={className} onError={() => setFailed(true)} {...rest} />;
};

export default SafeImage;
