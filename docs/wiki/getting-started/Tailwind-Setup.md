# Tailwind & Style System Setup

This guide walks through configuring the Tailwind-style utility system in `@nrbx/react` — from basic installation to project-wide configuration and advanced customization.

---

## Quick Overview

`@nrbx/react` includes a Tailwind-inspired utility system that compiles class names like `flex p-4 bg-blue-500` into actual Roblox GUI properties (`Size`, `BackgroundColor3`, `BorderSizePixel`, etc.). It provides three main APIs:

| API | Use Case |
|-----|----------|
| `className="flex p-4 bg-blue-500"` | Direct on JSX elements |
| `tw("flex p-4 bg-blue-500")` | Props object for spreading |
| `cn("flex p-4", isActive && "bg-blue-500")` | Conditional class joining |

---

## 1. Project Structure

Place your style configuration in a shared location so it's available to both client and server (if needed):

```
src/
  shared/
    style.config.ts    # ← defineConfig / configureStyles here
  client/
    main.client.tsx    # ← import style config early
  server/
```

---

## 2. Basic Setup

### Install required packages

```bash
# Core packages
yarn add @nrbx/react @nrbx/react-roblox

# Optional: TypeScript config preset
yarn add @nrbx/react-tsconfig
```

### tsconfig.json

Extend the preset (includes JSX, React import source, path aliases):

```json
{
  "extends": "@nrbx/react-tsconfig"
}
```

---

## 3. Global Style Configuration

Create `src/shared/style.config.ts`:

```tsx
// src/shared/style.config.ts
import { defineConfig } from "@nrbx/react";

export default defineConfig({
  // Custom color palette
  colors: {
    brand: {
      50:  "#eff6ff",
      100: "#dbeafe",
      500: "#3b82f6",
      600: "#2563eb",
      900: "#1e3a8a",
    },
    success: {
      500: "#22c55e",
    },
    danger: {
      500: "#ef4444",
    },
  },

  // Custom spacing scale (values in pixels)
  spacing: {
    18: 72,
    22: 88,
    26: 104,
  },

  // Custom font sizes
  fontSizes: {
    xs:   10,
    sm:   12,
    base: 14,
    lg:   16,
    xl:   20,
    "2xl": 24,
    "3xl": 30,
  },

  // Custom border radii
  borderRadii: {
    none: 0,
    sm:   4,
    md:   8,
    lg:   12,
    xl:   16,
    full: 9999,
  },

  // Arbitrary CSS-like classes (merged as-is into props)
  css: {
    "panel-surface": {
      BackgroundColor3: Color3.fromRGB(17, 24, 39),
      BorderSizePixel: 1,
      BorderColor3: Color3.fromRGB(75, 85, 99),
    },
    "btn-primary": {
      BackgroundColor3: Color3.fromRGB(59, 130, 246),
      TextColor3: Color3.fromRGB(255, 255, 255),
      Font: Enum.Font.GothamBold,
    },
  },

  // Custom resolver for one-off utilities
  resolve(className) {
    if (className === "safe-area") {
      return {
        Position: UDim2.fromOffset(12, 12),
        Size: UDim2.new(1, -24, 1, -24),
      };
    }
    if (className === "glass") {
      return {
        BackgroundTransparency: 0.2,
        BorderSizePixel: 1,
        BorderColor3: Color3.fromRGB(255, 255, 255),
      };
    }
    return undefined;
  },
});
```

---

## 4. Load Config at App Entry

Import your style config **before** any components render:

```tsx
// src/client/main.client.tsx
import React from "@nrbx/react";
import { createRoot } from "@nrbx/react-roblox";

// Import style config FIRST (registers global config)
import "./shared/style.config";

import { App } from "./App";

const container = script.Parent!.WaitForChild("ScreenGui") as ScreenGui;
const root = createRoot(container);
root.render(<App />);
```

---

## 4. Using the Utilities

### `className` on elements (most common)

```tsx
import React from "@nrbx/react";

function Button({ isActive, onClick }: { isActive: boolean; onClick: () => void }) {
  return (
    <textbutton
      className={`
        px-4 py-2 rounded-lg font-bold
        ${isActive ? "bg-brand-600 text-white" : "bg-brand-500 text-white"}
        hover:bg-brand-700
      `}
      Event={{ Activated: onClick }}
    >
      Click me
    </textbutton>
  );
}
```

### `cn()` for conditional classes

```tsx
import React from "@nrbx/react";
import { cn } from "@nrbx/react";

function Badge({ variant }: { variant: "success" | "warning" | "danger" }) {
  return (
    <frame
      className={cn(
        "px-3 py-1 rounded-full text-sm font-bold",
        variant === "success" && "bg-success-500 text-white",
        variant === "warning" && "bg-yellow-500 text-black",
        variant === "danger" && "bg-danger-500 text-white",
      )}
    />
  );
}
```

### `tw()` for reusable props objects

```tsx
import React from "@nrbx/react";
import { tw } from "@nrbx/react";

const panelProps = tw("flex flex-col gap-4 p-6 bg-gray-900 rounded-xl shadow-lg");

function Panel({ children }: { children: React.ReactNode }) {
  return <frame {...panelProps}>{children}</frame>;
}
```

---

## 5. Advanced: Scoped Style Systems

For plugins, menus, or libraries that need isolation:

```tsx
import React from "@nrbx/react";
import { createStyleSystem } from "@nrbx/react";

const inventoryStyles = createStyleSystem({
  colors: {
    panel: { 500: "#1f2937" },
    accent: { 500: "#fbbf24" },
  },
  spacing: { 14: 14 },
});

function InventoryPanel() {
  const { tw, cn } = inventoryStyles;
  return (
    <frame {...tw("bg-panel-500 p-4 rounded-lg")}>
      <textlabel {...tw("text-white text-lg font-bold")}>Inventory</textlabel>
    </frame>
  );
}
```

---

## 5. Runtime Configuration

For theme switching or dynamic tokens:

```tsx
import React, { useState, useEffect } from "@nrbx/react";
import { configureStyles } from "@nrbx/react";

function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<"light" | "dark">("dark");

  useEffect(() => {
    if (mode === "dark") {
      configureStyles({
        colors: { bg: { 900: "#0f172a" }, text: { 100: "#f8fafc" } },
      });
    } else {
      configureStyles({
        colors: { bg: { 100: "#f8fafc" }, text: { 900: "#0f172a" } },
      });
    }
  }, [mode]);

  return <>{children}</>;
}
```

---

## 6. Reference Links

- [Full Utility Classes Reference](../features/tailwind/Utility-Classes)
- [Hover Variants & State Modifiers](../features/tailwind/Hover-Variants)
- [Arbitrary Values (`#hex`, `px`, etc.)](../features/tailwind/Arbitrary-Values)
- [Configuration Deep Dive](../features/tailwind/Configuration)
- [Custom Style Systems](../features/tailwind/Custom-Style-Systems)
- [Full Component Examples](../features/tailwind/Examples)

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| `className` not working | Ensure style config is imported **before** components render |
| Colors not applying | Check `defineConfig` import path and that `colors` object matches format |
| Arbitrary values failing | Use `bg-[#hex]`, `w-[200px]`, `text-[14px]` syntax |
| Hover not working | Wrap in `<frame Event={{ MouseEnter: ..., MouseLeave: ... }}>` or use `hover:` prefix on supported elements |
| Config not merging | `defineConfig` merges; call once at app start. Use `configureStyles` for runtime overrides |

---

## Next Steps

1. Read [Utility Classes Reference](../features/tailwind/Utility-Classes) for all available classes
2. Explore [Configuration](../features/tailwind/Configuration) for advanced config options
3. Check [Examples](../features/tailwind/Examples) for real component patterns