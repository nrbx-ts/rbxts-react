          set -euo pipefail
          # Publish leaf packages before the packages that depend on them.
          publish_order=(
            "@nrbx/scheduler"
            "@nrbx/react-shared"
            "@nrbx/react-globals"
            "@nrbx/react-is"
            "@nrbx/react-tsconfig"
            "@nrbx/react-devtools-core"
            "@nrbx/react-reconciler"
            "@nrbx/react"
            "@nrbx/react-devtools"
            "@nrbx/react-debug-tools"
            "@nrbx/react-roblox"
            "@nrbx/react-builders"
          )
          for name in "${publish_order[@]}"; do
            echo "Publishing $name"
            npm publish --workspace "$name" --access public
          done
