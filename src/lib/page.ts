import { useEffect } from 'react';
import { BRAND } from './types';

const setMeta = (attribute: 'name' | 'property', key: string, content: string) => {
  let node = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  const created = !node;
  if (!node) {
    node = document.createElement('meta');
    node.setAttribute(attribute, key);
    document.head.append(node);
  }
  const previous = node.content;
  node.content = content;
  return () => {
    if (created) node?.remove();
    else if (node) node.content = previous;
  };
};

export function usePage(title: string, privatePage = false, description = `${title}. Tourist visa guidance and application-preparation support from ${BRAND}.`) {
  useEffect(() => {
    const before = document.title;
    document.title = `${title} | ${BRAND}`;
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    const restores = [
      setMeta('name', 'description', description),
      setMeta('property', 'og:title', document.title),
      setMeta('property', 'og:description', description),
      setMeta('property', 'og:type', 'website'),
      setMeta('property', 'og:url', url.href),
      setMeta('property', 'og:image', new URL('/images/meridian-earth.webp', url.origin).href),
      setMeta('name', 'twitter:card', 'summary_large_image'),
    ];
    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const createdCanonical = !canonical;
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.append(canonical);
    }
    const previousCanonical = canonical.href;
    canonical.href = url.href;
    const meta = privatePage ? document.createElement('meta') : null;
    if (meta) { meta.name = 'robots'; meta.content = 'noindex, nofollow'; document.head.append(meta); }
    return () => {
      document.title = before;
      restores.forEach(restore => restore());
      if (createdCanonical) canonical?.remove();
      else if (canonical) canonical.href = previousCanonical;
      meta?.remove();
    };
  }, [title, privatePage, description]);
}