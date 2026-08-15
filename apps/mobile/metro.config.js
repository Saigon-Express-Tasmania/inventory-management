// Monorepo-aware Metro config: apps/mobile needs to resolve
// @inventory/shared through the npm workspaces symlink at
// ../../node_modules/@inventory/shared -> ../../packages/shared.
const { getDefaultConfig } = require("expo/metro-config");
const path = require("node:path");

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

// Watch the whole monorepo (not just apps/mobile) so edits to
// packages/shared trigger a Fast Refresh.
config.watchFolders = [monorepoRoot];

// Let Metro find node_modules hoisted to the workspace root as well as
// apps/mobile's own.
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(monorepoRoot, "node_modules"),
];

// Required for Metro to follow the npm-workspaces symlink for
// @inventory/shared into packages/shared.
config.resolver.unstable_enableSymlinks = true;

module.exports = config;
