# Changelog

All notable changes to **Thoth IDE** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-14

### Added
- **Core Workbench & Branding:** Eclipse Theia + Electron shell with Obsidian & Gold mythological theming, interactive Thoth Sacred Canvas, Crane/Ibis SVG/PNG/ICO branding, and `Help -> About` with author links and minimizable License view.
- **Text Editor & QoL (`@thoth/editor-qol`):** Unified Command Palette, search & replace, Quick Open, live `Help -> Documentation...` and `Help -> Keyboard Shortcuts...` modals, Focused Scribe Mode, text transforms, and improved pane resize handles.
- **Extension Manager & Engines (`@thoth/extension-manager`):** Dynamic extension orchestrator with Subordinate **Conflict Resolution Engine**, **PATH Compiler Detection Engine**, and **Licensor** integration (`ADM-`, `DEV-`, `USER-` + 60-day Trial) persisted encrypted in Windows Registry (`HKCU\Software\ThothIDE\License`) with live, reload-free gating and status bar badges.
- **Language Support:** Built-in Monarch highlighting, snippets, and compiler probes for Java, JS/TS, C/C++, Python, Rust, Go, Markdown (with Live Preview), Kotlin, Scala, Zig, SQL, YAML/TOML, and Shell/PowerShell.
- **Java IDE & Visual Git Studio:** Java/Maven/Gradle project openers, Build/Run/Debug toolbar & JDWP/breakpoint support (`@thoth/java-ide`), plus Visual Git Studio (`@thoth/git-studio`) with `M`/`A`/`D`/`?` staging, diffs, SVG commit tree, branches, and workflow runs.
- **20 Functional & UI Extensions:** 10 functional developer tools (`@thoth/ext-functional`) and 10 UI extensions (`@thoth/ext-ui`).
- **AI / LLM Extensions:** BYOK AI Chat (`@thoth/ai-chat`) powered by the Vercel AI SDK with AES-256-GCM Registry API key storage, model connection testing, reasoning/tool bubbles, click-to-diff, and YOLO mode; plus Antigravity `agy acp` client (`@thoth/ai-antigravity`) with Turbo mode and workspace-scoped chat history.
- **Auto-Updater & Release Pipeline:** `@thoth/updater` (`Help -> Check for Updates...` + startup check with Markdown release notes and download progress bar), NSIS Windows installer (`installer/thoth-installer.nsi`), and GitHub Actions release workflow (`.github/workflows/release.yml`).
