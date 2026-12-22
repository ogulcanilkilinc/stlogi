import { defineConfig } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';

// Her derlemede servis çalışanının önbellek adı değişir: yeni sürüm baştan önbelleğe alınır, eskisi silinir.
const stampSw = {
  name: 'stamp-sw',
  apply: 'build',
  closeBundle() {
    const sw = readFileSync('dist/sw.js', 'utf8');
    writeFileSync('dist/sw.js', sw.replace(/'stlogi-v\d+'/, `'stlogi-${Date.now().toString(36)}'`));
  },
};

// Göreli yollar: aynı derleme hem localhost'ta hem de bir alt klasörlü barındırmada (GitHub Pages vb.) çalışır.
export default defineConfig({ base: './', plugins: [stampSw] });
