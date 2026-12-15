# VEILFORGE — Privacy Lab

A browser-only cryptography, integrity, steganography and encoding workspace. This is a fresh implementation with its own name, layout and interaction design; it does not reuse the source repository's interface or branding.

## Features
- **Text vault:** AES-256-GCM encryption/decryption using Web Crypto API, PBKDF2-SHA-256 (310,000 iterations), random 16-byte salt and 12-byte IV. Encrypted packages are JSON and portable.
- **Professional Hash Studio:** multi-algorithm text/file hashes (SHA-256, SHA-384, SHA-512), hash comparison, file integrity verification, HMAC generation/verification, batch file hashing, TXT/CSV export, clipboard copy, and best-effort digest-format suggestions.
- **Image conceal:** LSB message embedding and extraction. The hidden payload is stored in RGB least-significant bits and exported as PNG.
- **Encoding lab:** Base64, URL encoding/decoding, UTF-8 ↔ Hex.

## Run locally
No build step or environment variables are required.
1. Download and extract the ZIP.
2. Open `index.html` in a current browser, or run `npx serve .`.
3. For clipboard and Web Crypto features, use `localhost` or an HTTPS deployment. `crypto.subtle` is restricted in insecure contexts by browsers.

## Deploy to Vercel
1. Push the project folder contents to a new GitHub repository.
2. In Vercel, choose **Add New → Project** and import the repository.
3. Framework preset: **Other**. Build command: leave empty. Output directory: `.`.
4. Deploy. No environment variables are required.

## Security notes and limitations
- All text, passphrases, image pixels and file data are processed client-side. The app does not include an application backend or upload endpoint.
- AES-GCM authenticates encrypted data. If the passphrase is wrong or the package is modified, decryption fails.
- Hashes are one-way digests, not encryption; they cannot be decrypted.
- LSB steganography is educational and fragile. Resizing, recompressing, editing, or converting an image after hiding a message can destroy the payload. It does not encrypt the hidden message; encrypt sensitive content first, then hide the encrypted package text.
- This is an educational portfolio project, not a formally audited security product. Do not rely on it as the sole protection for critical information.
- The browser's Web Crypto API is required. Use a modern browser and HTTPS.
- Google Fonts are an optional external visual resource; the core tools do not depend on them.

## Manual QA checklist
- [ ] Encrypt a sample message and decrypt the resulting complete JSON package using the same passphrase.
- [ ] Confirm a wrong passphrase produces an authentication/decryption error.
- [ ] Generate text and file hashes with SHA-256, SHA-384 and SHA-512.
- [ ] Compare matching and non-matching hash values.
- [ ] Verify a file against a trusted reference digest.
- [ ] Generate and verify HMAC values with a shared secret.
- [ ] Batch-hash multiple files and export CSV.
- [ ] Export text/file hash results and test best-effort hash identification.
- [ ] Hide a short message in an image, download the PNG, reload it, and reveal the message.
- [ ] Verify a too-long message is rejected instead of silently truncated.
- [ ] Test malformed Base64, invalid Hex, and invalid URL sequences.
- [ ] Test mobile layout and keyboard navigation.
