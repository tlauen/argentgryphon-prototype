#!/bin/zsh
cd -- "$(dirname -- "$0")" || exit 1
print 'The Argent Library — local prototype'
print 'Open http://127.0.0.1:8765 in your browser.'
print 'Keep this window open. Press Ctrl+C to stop.'
python3 -m http.server 8765 --bind 127.0.0.1
