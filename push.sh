#!/bin/sh
# publish the current version from package.json to npm
set -e
cd "$(dirname "$0")"

# npm ignores a custom browser command and always calls xdg-open, so shadow it
# with the script that shows the login url as a qr code
bin=$(mktemp -d)
trap 'rm -rf "$bin"' EXIT
ln -s "$HOME/bin/qr-browser.js" "$bin/xdg-open"
export PATH="$bin:$PATH"

npm whoami > /dev/null 2>&1 || npm login
npm publish --access public
