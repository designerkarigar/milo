export const convertTo64 = async (content) => {
  // btoa is Latin1-only; blog HTML may include Unicode
  return btoa(unescape(encodeURIComponent(content)));
};
