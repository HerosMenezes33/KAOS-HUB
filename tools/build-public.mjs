import { cp, mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export const publicEntries = [
  'index.html', 'main.js', 'styles.css', 'favicon.ico', 'robots.txt', 'sitemap.xml',
  'site.webmanifest', 'access-v3', 'workspace', 'media-app', 'assets', 'brand', 'vendor',
];

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await mkdir('public-build', { recursive: true });
  for (const entry of publicEntries) {
    await cp(entry, 'public-build/' + entry, {
      recursive: true,
      filter: (file) => !file.split(/[\\/]/).some((part) => part.startsWith('.')),
    });
  }
}
