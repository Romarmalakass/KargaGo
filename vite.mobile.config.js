import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const TEXT_EXTS = new Set(['.js', '.jsx', '.ts', '.tsx', '.css', '.html', '.json', '.svg', '.md', '.webmanifest']);

function walkSortedFiles(dir, baseDir) {
    if (!fs.existsSync(dir)) return [];
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            out.push(...walkSortedFiles(full, baseDir));
        } else if (entry.isFile()) {
            out.push({
                rel: path.relative(baseDir, full).replace(/\\/g, '/'),
                full,
            });
        }
    }
    return out.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
}

function computeDeterministicOtaMeta(rootDir) {
    const cfgPath = path.join(rootDir, 'ota-config.json');
    const cfg = fs.existsSync(cfgPath) ? JSON.parse(fs.readFileSync(cfgPath, 'utf8')) : {};
    const hasher = crypto.createHash('sha256');

    const inputDirs = ['resources/js', 'resources/css'];
    const inputFiles = [
        'index.html',
        'package.json',
        'vite.mobile.config.js',
        'ota-config.json',
        'public/og-share.png',
    ];

    const items = [];
    for (const relDir of inputDirs) {
        items.push(...walkSortedFiles(path.join(rootDir, relDir), rootDir));
    }
    for (const relFile of inputFiles) {
        const full = path.join(rootDir, relFile);
        if (fs.existsSync(full) && fs.statSync(full).isFile()) {
            items.push({ rel: relFile, full });
        }
    }
    items.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));

    for (const item of items) {
        hasher.update(item.rel);
        hasher.update('\0');
        const ext = path.extname(item.full).toLowerCase();
        const buf = fs.readFileSync(item.full);
        if (TEXT_EXTS.has(ext)) {
            hasher.update(buf.toString('utf8').replace(/\r\n/g, '\n'));
        } else {
            hasher.update(buf);
        }
        hasher.update('\0');
    }

    const hash = hasher.digest('hex').slice(0, 12);
    return {
        version: String(cfg.version || '1.1.0'),
        hash,
        notes: String(cfg.notes || 'Latest KargaGo updates & bug fixes.'),
        required: Boolean(cfg.required),
        minNativeVersionCode: Number(cfg.minNativeVersionCode || 1),
    };
}

function kargaGoOtaPlugin(meta) {
    return {
        name: 'kargago-package-ota',
        async closeBundle() {
            const rootDir = import.meta.dirname;
            const outDir = path.resolve(rootDir, 'dist');

            const copyFiles = [
                ['public/og-share.png', 'og-share.png'],
                ['public/manifest.webmanifest', 'manifest.webmanifest'],
            ];
            for (const [srcRel, dstRel] of copyFiles) {
                const src = path.resolve(rootDir, srcRel);
                const dst = path.resolve(outDir, dstRel);
                if (fs.existsSync(src)) {
                    fs.cpSync(src, dst, { force: true });
                }
            }

            const zip = new JSZip();
            const distFiles = walkSortedFiles(outDir, outDir);
            for (const file of distFiles) {
                if (file.rel.startsWith('ota/')) continue;
                zip.file(file.rel, fs.readFileSync(file.full));
            }

            const zipBuf = await zip.generateAsync({
                type: 'nodebuffer',
                compression: 'DEFLATE',
                compressionOptions: { level: 6 },
            });

            const otaDir = path.join(outDir, 'ota');
            fs.mkdirSync(otaDir, { recursive: true });
            fs.writeFileSync(path.join(otaDir, 'bundle.zip'), zipBuf);

            const remoteManifest = {
                version: meta.version,
                hash: meta.hash,
                notes: meta.notes,
                required: meta.required,
                minNativeVersionCode: meta.minNativeVersionCode,
                zipUrl: 'https://karga-go.vercel.app/ota/bundle.zip',
                zipSizeBytes: zipBuf.length,
            };
            fs.writeFileSync(path.join(otaDir, 'version.json'), `${JSON.stringify(remoteManifest, null, 2)}\n`, 'utf8');
        },
    };
}

const otaMeta = computeDeterministicOtaMeta(import.meta.dirname);

export default defineConfig({
    define: {
        __KARGAGO_OTA_HASH__: JSON.stringify(otaMeta.hash),
        __KARGAGO_OTA_VERSION__: JSON.stringify(otaMeta.version),
    },
    plugins: [react(), tailwindcss(), kargaGoOtaPlugin(otaMeta)],
    resolve: {
        alias: {
            '@': path.resolve(import.meta.dirname, 'resources/js'),
        },
    },
    publicDir: false,
    build: {
        outDir: 'dist',
        emptyOutDir: true,
    },
});
