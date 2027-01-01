#!/usr/bin/env bash
# The color tokens have names, not numbers (app/globals.css): theme-main,
# theme-pale, gray, gray-light and gray-pale. Tailwind has its own gray-100 to
# gray-900, so a numbered gray would build without an error in the wrong color.
set -uo pipefail

hits=$(grep -rnE '\b(main|gray)-[0-9]{2,3}\b' app components features lib \
  --include='*.ts' --include='*.tsx' --include='*.css' 2>/dev/null || true)

if [ -n "$hits" ]; then
  echo "✖ numbered color tokens:"
  echo ""
  printf '%s\n' "$hits" | sed 's/^/    /'
  echo ""
  echo "  Use theme-main, theme-pale, gray, gray-light or gray-pale."
  exit 1
fi

echo "✓ color tokens used by name"

# The smallest type is 10px (review): anything under it fails, unless the
# line says why with `allow-small-text` — the rare real exception.
small=$(grep -rnE 'text-\[[0-9]px\]|fontSize: ?[0-9](px)?[^0-9]' app features components \
  --include='*.tsx' --include='*.ts' 2>/dev/null | grep -v 'allow-small-text' || true)
if [ -n "$small" ]; then
  echo "✖ type under 10px:"
  echo ""
  printf '%s\n' "$small" | sed 's/^/    /'
  echo ""
  echo "  The smallest size is text-[10px]. A genuine exception carries"
  echo "  an allow-small-text comment saying why."
  exit 1
fi

echo "✓ no type under 10px"
