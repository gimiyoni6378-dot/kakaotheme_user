# Microsoft Fluent Emoji — Flat only

Source: https://github.com/microsoft/fluentui-emoji

Pinned revision: `1ffb34c752ecf5d402f04cfb4b392c77f57c54bc`

Only SVGs in `assets/**/Flat/` are included: 3,145 files, including skin-tone variants. No 3D, Color, or High Contrast assets are imported. Original SVG colors are preserved. Local filenames are stable identifiers derived from the original source paths. The import checks each SVG against its upstream Git blob SHA-1.

Copyright (c) Microsoft Corporation. MIT License: see [LICENSE.txt](LICENSE.txt).

Categories and English search keywords derive from Microsoft's metadata. Korean category labels are provided by this editor. Search is scoped to the currently selected category. The picker displays 96 entries at a time; more entries are available through its “더 보기” button. Images are lazy-loaded from this site's own files, without a third-party image API.

Regenerate from the pinned revision with `python tools/sync-fluent-emoji.py` (requires network access). The generated catalog is `fluent-emoji-data.js`. The same MIT notice is included in iOS theme CSS and the Android APK's `assets/fluent-emoji-LICENSE.txt`.
