const PUBLISHED_LP_ORIGIN = 'https://creax.io';

interface BuildPublishedProjectUrlOptions {
  version?: number;
  cacheBuster?: number | string | null;
}

export function buildPublishedProjectUrl(slug: string, options: BuildPublishedProjectUrlOptions = {}) {
  const params = new URLSearchParams();

  if (typeof options.version === 'number') {
    params.set('v', String(options.version));
  }

  if (options.cacheBuster !== undefined && options.cacheBuster !== null && options.cacheBuster !== '') {
    params.set('t', String(options.cacheBuster));
  }

  const query = params.toString();
  return `${PUBLISHED_LP_ORIGIN}/p/${slug}${query ? `?${query}` : ''}`;
}

export function getPublishedProjectPath(slug: string, version?: number) {
  const suffix = typeof version === 'number' ? `?v=${version}` : '';
  return `creax.io/p/${slug}${suffix}`;
}