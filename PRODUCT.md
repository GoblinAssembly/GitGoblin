# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The primary users are Windows developers moving from Fork. They already understand branches, worktrees, the Git index, and commits. They use GitGoblin to review edits and assemble focused commits as they move between tasks.

## Product Purpose

GitGoblin aims to replace Fork for daily Git work. A developer can open a repository, identify the active branch and worktree, inspect the changes, stage the intended files or lines, and create a local commit with confidence about its contents and destination.

## Positioning

The Git workspace works independently. Optional local T3 Code pairing brings agent conversations alongside the same Git review workspace. T3 Code owns conversations and agent execution. Git owns the worktree and index, which are shared by conversations using that worktree.

## Operating Context

GitGoblin is a Windows-first desktop app. Tauri hosts a Nuxt/Vue frontend and a Rust backend for native Git operations. Developers review local changes, compare branches, and inspect history in GitGoblin. Ordinary code editing takes place in an external editor.

## Capabilities and Constraints

- Git operations use the active repository and worktree. Local review distinguishes unstaged changes, staged changes, and committed branch comparisons.
- Staging supports files, hunks, and lines. GitGoblin uses reviewed file contents and fingerprints to detect stale changes before applicable mutations.
- The app preserves existing Git configuration. Relevant mutations require confirmation when an associated agent is known to be active.
- Local T3 pairing is optional. Pairing credentials are stored in the operating system credential store. Git cannot attribute worktree edits to individual conversations or agents.

## Evidence on Hand

- [Product specification](docs/SPEC.md) describes workflows, scope, and acceptance criteria.
- [Implementation status](docs/STATUS.md) records supported capabilities and verification gaps.
- [Example workspace](app/lib/demo.ts) provides illustrative branches, worktrees, changes, and history for UI review. A disposable repository is needed to verify real Git mutations.

## Product Principles

- Make the active repository, branch, and worktree legible wherever they determine the outcome of a Git action.
- Keep staged contents and the commit destination clear before submission.
- Preserve the user’s place during refresh and retain work in progress through recoverable failures.
- Make daily Git work complete on its own, with agent collaboration available through optional pairing.
