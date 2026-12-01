// Copies the barcode scanner's WebAssembly file into public/vendor so it's served by the app itself
// (no third-party CDN, works offline, allowed by our Content-Security-Policy). Runs before dev/build.
import { copyFile, mkdir } from "node:fs/promises";

await mkdir("public/vendor", { recursive: true });
await copyFile("node_modules/zxing-wasm/dist/reader/zxing_reader.wasm", "public/vendor/zxing_reader.wasm");
