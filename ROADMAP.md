# 🗺️ Thoth IDE — Development Roadmap

This document tracks planned features, architectural milestones, and active development priorities for **Thoth IDE**.

---

## 🏛️ Phase 0: Foundation & Workbench Shell
*Goal: Bootable Electron + Eclipse Theia desktop app with a clean monorepo structure.*

- [ ] Initialize monorepo workspace (`yarn` / `npm` workspaces + TypeScript config).
- [ ] Scaffold base `@theia/electron` desktop application (`thoth-app`).
- [ ] Configure development scripts (hot-reload frontend, watch backend, Electron launch).
- [ ] Establish JRE discovery & bundling strategy for running `eclipse.jdt.ls` out of the box.
- [ ] Set up linting, formatting, and baseline build verification.

---

## 🔌 Phase 1: Thoth Extension Manager & Modular Core
*Goal: A dedicated extension manager orchestrating internal UI/theme modules and external `.vsix` language/tooling plugins.*

- [x] Design extension manifest & capability model (UI extensions vs. Language/Tooling extensions).
- [x] Implement `@thoth/extension-manager` backend & frontend services with lifecycle/error isolation.
- [x] Build Subordinate **Conflict Resolution Engine** for overlapping parser rules & file extensions.
- [x] Build Subordinate **Compiler Detection Engine** scanning `PATH` & toolchain env vars (`JAVA_HOME`, `NODE_HOME`, etc.).
- [x] Prepare **License Gating** (`ThothLicenseGateService` & tier policies) for future commercial/pro extensions.
- [x] Build theme-consistent Extension Sanctuary Modal & sidebar panel.
- [ ] Add signed license-key activation & remote entitlement verification for gated extensions.
- [ ] Integrate Open VSX registry client for discovering and installing `.vsix` plugins.
- [ ] Add curated "Java Core Pack" auto-provisioning on first launch.

---

## ☕ Phase 2: Industry-Grade Java Experience
*Goal: Full-featured Java editing, building, testing, and debugging.*

- [ ] Integrate `redhat.java` (`eclipse.jdt.ls`) for IntelliSense, code actions, refactoring, and `.class` decompilation.
- [ ] Integrate `vscjava.vscode-java-debug` (`java-debug` DAP) with breakpoints, watch expressions, and call stacks.
- [ ] Integrate `vscjava.vscode-java-test` for running/debugging JUnit 4/5 and TestNG suites.
- [ ] Wire Maven (`pom.xml`) and Gradle (`build.gradle` / `.kts`) project import, dependency trees, and task runners.
- [ ] Add multi-JDK / toolchain switcher per workspace.
- [ ] Ensure integrated terminal, Git integration, and search/replace work seamlessly with Java projects.

---

## 🎨 Phase 3: The Thoth Aesthetic & Flashy UI
*Goal: Transform the workbench into an exuberant, mythological Egyptian forge.*

- [ ] **Core Theme (`@thoth/theme-obsidian-gold`):** Deep obsidian/lapis surfaces, burnished gold & turquoise accents, custom Monaco syntax token palette.
- [ ] **Typography & Iconography:** Custom UI/code font pairing and Egyptian-inspired file/folder/action SVG icon pack.
- [ ] **Shader & FX Layer (`@thoth/shader-fx`):** WebGL / Three.js overlay system for subtle animated backgrounds, glowing borders, and particle bursts.
- [ ] **Reactive Mythos Widgets (`@thoth/widgets-mythos`):**
  - [ ] Animated Thoth splash screen on startup.
  - [ ] "Scales of Ma'at" status indicator reacting to compiler errors, warnings, and clean builds.
  - [ ] Custom styled notifications, progress bars, and command palette.
- [ ] Theme intensity controls (e.g., *Full Mythos FX* vs. *Focused Scribe* mode for low-power/battery use).

---

## 🔮 Phase 4: Mythological Dev Tools & Release Automation
*Goal: Unique Java visualizations, performance polish, and automated releases.*

- [ ] Interactive Java package/class dependency & call-hierarchy visualizer styled as an Egyptian constellation/scroll.
- [ ] Live JVM memory / thread / profiler dashboard panel.
- [ ] Performance profiling (startup time, `jdt.ls` memory limits, WebGL GPU frame budgeting).
- [ ] Cross-platform packaging (Windows `.exe`/NSIS, macOS `.dmg`, Linux `.AppImage`/`.deb`).
- [ ] GitHub Actions CI/CD pipeline for automated builds and `CHANGELOG.md`-driven releases.
