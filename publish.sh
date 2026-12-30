#!/usr/bin/env bash
set -euo pipefail
# Publish leaf packages before the packages that depend on them.
publish_order=(
  "@nrbx/react-globals"
  "@nrbx/react-shared"
  "@nrbx/scheduler"
  "@nrbx/react-is"
  "@nrbx/react-tsconfig"
  "@nrbx/react"
  "@nrbx/react-reconciler"
  "@nrbx/react-debug-tools"
  "@nrbx/react-devtools-core"
  "@nrbx/react-devtools"
  "@nrbx/react-roblox"
  "@nrbx/react-builders"
)
node scripts/rewrite-package-imports.js
for name in "${publish_order[@]}"; do
  echo "Publishing $name"
  npm publish "./out/${name#@nrbx/}" --access public
done
