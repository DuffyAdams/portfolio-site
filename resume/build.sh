#!/usr/bin/env bash
# Rebuilds the resume PDF from resume.html. Set CHROME to any Chrome or Chromium binary.
set -euo pipefail
cd "$(dirname "$0")"
CHROME="${CHROME:-$(command -v google-chrome || command -v chromium || ls "$HOME"/.cache/ms-playwright/chromium-*/chrome-linux64/chrome | tail -1)}"
"$CHROME" --headless --no-sandbox --disable-gpu --no-pdf-header-footer \
  --print-to-pdf=../static/assets/Duffy-Adams-Resume.pdf "file://$PWD/resume.html"
