#!/bin/sh
# Legacy copy only (legacy.trucycle.co.uk): keep search engines out.
# Runs after `npm run build`. It changes no app code.
set -eu
printf '/*\n  X-Robots-Tag: noindex, nofollow, noarchive\n' > dist/_headers
printf 'User-agent: *\nDisallow: /\n' > dist/robots.txt
