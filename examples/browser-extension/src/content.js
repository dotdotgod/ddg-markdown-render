import { openMarkdownReader } from '@dotdotgod/markdown-reader';

// Retain the first module closure across bundled IIFE reinjections in this isolated world.
const readerGlobal = /** @type {typeof globalThis & { __dotdotgodMarkdownReaderOpen?: typeof openMarkdownReader }} */ (globalThis);
readerGlobal.__dotdotgodMarkdownReaderOpen ??= openMarkdownReader;
readerGlobal.__dotdotgodMarkdownReaderOpen();
