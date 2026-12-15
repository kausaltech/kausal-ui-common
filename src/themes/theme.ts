import { getAssetPrefix } from '@common/env';

export function formatStaticUrl(url: string) {
  if (!url) return url;
  if (url.startsWith('/')) {
    const pathPrefix = getAssetPrefix() || '';
    return `${pathPrefix}${url}`;
  }
  return url;
}

// External SVG <use> references must stay on the page's origin, even with a CDN.
export function getThemeStaticPath(path: string) {
  return `/static/themes/${path}`;
}

export function getThemeStaticURL(path: string) {
  return formatStaticUrl(getThemeStaticPath(path));
}
