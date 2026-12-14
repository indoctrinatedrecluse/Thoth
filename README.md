# 🪶 Thoth IDE

> **An industry-grade Java IDE forged with exuberant Egyptian & Thoth-inspired mythological theming.**

![Eclipse Theia](https://img.shields.io/badge/Eclipse%20Theia-IDE%20Platform-007ACC?style=for-the-badge&logo=eclipseide&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-Desktop%20Shell-47848F?style=for-the-badge&logo=electron&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-UI%20Layer-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![Monaco Editor](https://img.shields.io/badge/Monaco-Code%20Editor-1E1E1E?style=for-the-badge)
![Java](https://img.shields.io/badge/Java-Eclipse%20JDT.LS-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white)
![WebGL](https://img.shields.io/badge/WebGL%20%2F%20Three.js-Shader%20FX-000000?style=for-the-badge&logo=threedotjs&logoColor=white)
![Open VSX](https://img.shields.io/badge/Open%20VSX-Extensions-C160EF?style=for-the-badge)

---

## 📜 Project Brief

**Thoth IDE** combines full-featured, production-grade Java development tooling with a bold, theatrical visual identity inspired by **Thoth** (Egyptian deity of wisdom, writing, and knowledge). Instead of a sterile dark-gray editor, Thoth embraces **gold-on-obsidian palettes, animated WebGL shaders, reactive build/debug effects, custom iconography, and mythological UI metaphors**—without sacrificing typing responsiveness, refactoring power, or debugger depth.

> **Development Focus:** Thoth is being engineered as a **rock-solid, industry-grade text editor first** (unified Command Palette, workspace-wide search & replace, multi-pane resizing, ConPTY terminal, and QoL text/layout tools). **Language support and syntax highlighting** (via Eclipse JDT.LS, `java-debug`, and Open VSX plugins) are planned for the upcoming **Extensions & Extension Manager** phase.

---

## 🧱 Tech Stack

| Layer | Technologies | Purpose |
| :--- | :--- | :--- |
| 🖥️ **App Shell** | **Electron** (`@theia/electron`) | Cross-platform native desktop container, OS menus, windowing |
| 🧩 **IDE Platform** | **Eclipse Theia** + **InversifyJS** + **Lumino** | Modular workbench, DI container, dockable panels, terminals, Git |
| ✍️ **Editor** | **Monaco Editor** | High-performance code editing, IntelliSense, inline diagnostics |
| 🎨 **Visuals & FX** | **React** + **CSS/SVG** + **WebGL / Three.js** | Custom widgets, animated shaders, particle & status effects |
| ☕ **Java Engine** | **`eclipse.jdt.ls`** + **`java-debug`** + **`vscode-java-test`** | LSP intelligence, refactoring, JDI debugging, JUnit/TestNG, Maven/Gradle |
| 🔌 **Extensions** | **Thoth Extension Manager** + **Open VSX** (`.vsix`) | Unified lifecycle management for UI, theme, and language extensions |

---

## 🏛️ Planned Modular Architecture

Thoth is structured as a **modular monorepo** where core workbench capabilities, visual/shader systems, and language tooling are decoupled. A dedicated **Thoth Extension Manager** sits at the center to discover, load, enable/disable, and isolate both internal **UI/Theme extensions** and external **Language/Tooling extensions** (`.vsix` via Open VSX).

### System Component Diagram (UML)

```mermaid
flowchart TB
    subgraph Shell["🖥️ Electron Desktop Shell"]
        Main["Electron Main Process"]
        Renderer["Renderer Process (Chromium)"]
    end

    subgraph Workbench["🏛️ Eclipse Theia Workbench (InversifyJS DI)"]
        Core["@theia/core & Lumino Shell"]
        Monaco["@theia/monaco Editor"]
        ExtMgr["🔌 Thoth Extension Manager\n(UI + Language Orchestrator)"]
    end

    subgraph UIExts["🎨 UI & Mythos Extensions"]
        Theme["@thoth/theme-obsidian-gold"]
        Shaders["@thoth/shader-fx (WebGL / Three.js)"]
        MythWidgets["@thoth/widgets-mythos\n(Scales Status, Splash, Call Graph)"]
    end

    subgraph LangExts["☕ Language & Build Extensions (.vsix / LSP / DAP)"]
        JDT["eclipse.jdt.ls (LSP)"]
        JDebug["java-debug (DAP)"]
        JTest["vscode-java-test"]
        Build["Maven / Gradle Tooling"]
    end

    subgraph Runtime["⚙️ OS & JVM Processes"]
        JRE["Bundled / Target JRE"]
        OpenVSX["Open VSX Registry"]
    end

    Main <--> Renderer
    Renderer --> Core
    Core --> Monaco
    Core <--> ExtMgr

    ExtMgr -->|Manages Lifecycle| UIExts
    ExtMgr -->|Manages & Isolates| LangExts
    ExtMgr <-->|Fetch / Update| OpenVSX

    UIExts -->|Hooks & Overlays| Core
    UIExts -->|Decorations & Themes| Monaco

    LangExts -->|LSP / DAP over JSON-RPC| JRE
```

### Extension Manager Lifecycle (UML Sequence)

```mermaid
sequenceDiagram
    autonumber
    participant Boot as 🚀 Thoth Boot
    participant Mgr as 🔌 Extension Manager
    participant UI as 🎨 UI Extensions
    participant Lang as ☕ Java / Language Exts
    participant JDT as ⚙️ eclipse.jdt.ls (JVM)

    Boot->>Mgr: Initialize Registry & Manifests
    Mgr->>UI: Load & Activate Theme + Shader FX
    UI-->>Boot: Apply Obsidian/Gold UI & Splash
    Mgr->>Lang: Resolve Java Pack (.vsix) & JRE Path
    Lang->>JDT: Spawn Language Server (LSP / DAP)
    JDT-->>Lang: Workspace Indexed & Ready
    Lang-->>Mgr: Emit Build/Diagnostic Events
    Mgr-->>UI: Trigger Mythos FX (e.g., Clean Build Glow)
```

---

## 📂 Project Documentation

* 📋 **[ROADMAP.md](ROADMAP.md)** — Planned milestones, feature backlog, and active development tracking.
* 📝 **[CHANGELOG.md](CHANGELOG.md)** — Release history following [Keep a Changelog](https://keepachangelog.com/) (automated via GitHub Actions in future releases).
