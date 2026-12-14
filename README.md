# 🪶 Thoth IDE

> **An industry-grade Java & polyglot IDE forged with exuberant Egyptian & Thoth-inspired mythological theming.**

![Eclipse Theia](https://img.shields.io/badge/Eclipse%20Theia-1.78-007ACC?style=for-the-badge&logo=eclipseide&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-Desktop%20Shell-47848F?style=for-the-badge&logo=electron&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![Monaco Editor](https://img.shields.io/badge/Monaco-Code%20Editor-1E1E1E?style=for-the-badge)
![Vercel AI SDK](https://img.shields.io/badge/Vercel%20AI%20SDK-7.x-000000?style=for-the-badge&logo=vercel&logoColor=white)
![Java](https://img.shields.io/badge/Java-JDK%20%2F%20Maven%20%2F%20Gradle-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white)
![Licensor](https://img.shields.io/badge/Licensor-HWID%20%26%20Gating-D4AF37?style=for-the-badge)

---

## 📜 Project Brief

**Thoth IDE** combines full-featured Java and polyglot development tooling with a bold visual identity inspired by **Thoth** (Egyptian deity of wisdom, writing, and knowledge). Built on a 19-package modular Eclipse Theia & Electron monorepo, Thoth pairs **Obsidian & Gold themes, hardware-decoded video/particle canvases, and custom Crane/Ibis branding** with an industry-grade editor, **ConPTY** terminal, **Visual Git Studio**, **Java/Maven/Gradle Build/Run/Debug**, **13+ built-in language extensions**, **20 functional & UI extensions**, **BYOK AI Chat + Antigravity (`agy acp`)**, **Licensor HWID licensing**, and a built-in **Auto-Updater**.

---

## 🧱 Tech Stack

| Layer | Technologies | Purpose |
| :--- | :--- | :--- |
| 🖥️ **App Shell** | **Electron** (`@theia/electron`) + **NSIS** | Cross-platform native desktop container, custom Windows installer & portable builds |
| 🧩 **IDE Platform** | **Eclipse Theia 1.78** + **InversifyJS** + **Lumino** | Modular workbench, DI container, dockable/resizable panes, `node-pty` ConPTY terminal |
| ✍️ **Editor & QoL** | **Monaco Editor** + **`@thoth/editor-qol`** | Search & replace, Quick Open, Command Palette, Zen mode, line transforms, Help modals |
| 🎨 **Visuals & FX** | **React 19** + **CSS/SVG** + **HTML5 Video / Canvas** | Obsidian/Gold/Lapis/Papyrus themes, low-RAM looping video/particle canvas, 10 UI extensions |
| ☕ **Java & Git** | **`@thoth/java-ide`** + **`@thoth/git-studio`** | Maven/Gradle/`javac` build/run/JDWP debug, M/A/D staging, diffs, SVG commit tree, `gh` workflows |
| 🌐 **Languages** | **Monarch + Snippets** (`@thoth/lang-*`) | Java, JS/TS, C/C++, Python, Rust, Go, Markdown (+ Live Preview), Kotlin, Scala, Zig, SQL, YAML, Shell |
| 🤖 **AI / LLM** | **Vercel AI SDK (`ai`)** + **`agy acp`** | BYOK streaming chat (Gemini, OpenAI, Claude, DeepSeek, OpenRouter, Ollama) & Antigravity ACP client |
| 🔌 **Extensions & Auth** | **`@thoth/extension-manager`** + **Licensor** + **Auto-Updater** | Conflict Resolution, PATH Compiler Detection, AES-256-GCM Registry licensing, GitHub Releases updater |

---

## 🏛️ Modular Architecture

Thoth is structured as a **19-package npm workspaces monorepo** (`packages/*`, `apps/electron-app`). A central **Thoth Extension Manager** orchestrates dynamic extension registration, **Conflict Resolution**, **OS PATH Compiler Detection**, and **Licensor** entitlement gating (live, without reloads).

### System Component Diagram (UML)

```mermaid
flowchart TB
    subgraph Shell["🖥️ Electron Desktop Shell"]
        Main["Electron Main Process"]
        Renderer["Renderer Process (Chromium)"]
        Updater["🔄 @thoth/updater\n(GitHub Releases + NSIS)"]
    end

    subgraph Workbench["🏛️ Eclipse Theia Workbench (InversifyJS DI)"]
        Core["@theia/core, Monaco & Lumino"]
        Qol["@thoth/editor-qol & ConPTY Terminal"]
        ExtMgr["🔌 @thoth/extension-manager\n(Registry, Conflict Engine, Compiler Engine, Licensor Gate)"]
    end

    subgraph PaidExts["🎨 UI, Studios & AI (Paid-Gated UI / Studios)"]
        UIExts["@thoth/theme-obsidian-gold & @thoth/ext-ui (10 UI Exts)"]
        GitStudio["@thoth/git-studio (SVG Tree, M/A/D, Workflows)"]
        AI["@thoth/ai-chat (Vercel AI SDK) & @thoth/ai-antigravity (agy acp)"]
    end

    subgraph FreeExts["☕ Languages & Core Dev Tools (Always Unlocked)"]
        Langs["@thoth/lang-* (Java, JS/TS, C/C++, Py, Rust, Go, MD, Kotlin, Scala, Zig, SQL, YAML, Shell)"]
        JavaIDE["@thoth/java-ide (Maven / Gradle / javac / JDWP)"]
        FuncExts["@thoth/ext-functional (10 Functional Tools)"]
    end

    subgraph Backend["⚙️ Node.js Backend & OS Services"]
        Registry["Windows Registry (HKCU\\Software\\ThothIDE)\nAES-256-GCM Secrets & License"]
        Licensor["Licensor Cloud API (HWID)"]
        Toolchains["OS PATH Compilers & Git / gh"]
    end

    Main <--> Renderer
    Renderer --> Core
    Core --> Qol
    Core <--> ExtMgr
    Main --> Updater

    ExtMgr -->|Live Gating & Lifecycle| PaidExts
    ExtMgr -->|Manages & Probes| FreeExts
    ExtMgr <-->|Encrypted Lease| Registry
    ExtMgr <-->|Activate / Validate| Licensor
    ExtMgr <-->|Scan PATH| Toolchains
    AI <-->|Encrypted API Keys| Registry
    JavaIDE <--> Toolchains
    GitStudio <--> Toolchains
```

### Extension Manager Lifecycle (UML Sequence)

```mermaid
sequenceDiagram
    autonumber
    participant Boot as 🚀 Thoth Boot
    participant Mgr as 🔌 Extension Manager
    participant Lic as 🔐 Licensor / Registry
    participant Eng as ⚙️ Conflict & Compiler Engines
    participant Exts as 🧩 UI, Language & Studio Exts

    Boot->>Mgr: Collect ThothExtensionContribution Manifests
    Mgr->>Lic: Validate HWID / Paid Key or 60-Day Trial
    Lic-->>Mgr: Active Tier (TRIAL / USER / DEV / ADMIN / EXPIRED)
    Mgr->>Eng: Scan OS PATH Compilers & Analyze Parser Conflicts
    Eng-->>Mgr: Detected Toolchains & Resolved Winners
    Mgr->>Exts: Activate Eligible Extensions (Languages Always Unlocked)
    Exts-->>Boot: Ready (Live Re-Sync on License Change, No Reload)
```

---

## 📂 Project Documentation

* 📋 **[ROADMAP.md](ROADMAP.md)** — Planned milestones, feature backlog, and active development tracking.
* 📝 **[CHANGELOG.md](CHANGELOG.md)** — Release history following [Keep a Changelog](https://keepachangelog.com/) (automated via `.github/workflows/release.yml`).
* 📜 **[LICENSE](LICENSE)** — Proprietary software license terms.
