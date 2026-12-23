import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';

// Collect all CSS files referenced by the web index.html
const webDir = join(process.cwd(), 'web');
const indexHtml = readFileSync(join(webDir, 'index.html'), 'utf8');
const cssRefs = [...indexHtml.matchAll(/href="([^"]+\.css)"/g)].map((m) => m[1]);

if (cssRefs.length === 0) {
  console.log('No CSS imports in index.html, nothing to do.');
  process.exit(0);
}

mkdirSync(join(webDir, 'dist'), { recursive: true });
const joined = cssRefs.map((ref) => readFileSync(join(webDir, ref), 'utf8'));
writeFileSync(join(webDir, 'dist', 'index.css'), joined.join('\n'), 'utf8');
console.log(`Collected ${cssRefs.length} CSS files into web/dist/index.css`);
