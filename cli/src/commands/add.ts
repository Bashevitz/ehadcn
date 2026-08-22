import { Command } from "commander";
import fs from "fs-extra";
import path from "path";
import ora from "ora";
import chalk from "chalk";
import { execSync } from "child_process";
import { fileURLToPath } from "url";
import { LOCAL_REGISTRY_URL } from "../constants.js";
import { detectPackageManager } from "../utils/detect-package-manager.js";
import type { ComponentSchema, ComponentsConfig } from "../types.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface Aliases {
  ui: string;
  components: string;
  utils: string;
  hooks: string;
  lib: string;
}

function resolveAliasPath(alias: string, cwd: string): string {
  const relative = alias.replace(/^@\//, "src/").replace(/^~\//, "src/");
  return path.resolve(cwd, relative);
}

function transformImportPaths(content: string, aliases: Aliases): string {
  return content
    .replace(
      /@\/registry\/[^/]+\/blocks\/[^/]+\/components\//g,
      `${aliases.components}/`,
    )
    .replace(/@\/registry\/[^/]+\/blocks\//g, `${aliases.components}/`)
    .replace(/@\/registry\/[^/]+\/ui\//g, `${aliases.ui}/`)
    .replace(/@\/registry\/[^/]+\/ui(?=['"\n\r;])/g, aliases.ui)
    .replace(/@\/registry\/[^/]+\/lib\/utils/g, aliases.utils)
    .replace(/@\/registry\/[^/]+\/lib\//g, `${aliases.lib}/`)
    .replace(/@\/registry\/[^/]+\/hooks\//g, `${aliases.hooks}/`)
    .replace(/@\/registry\/[^/]+\/hooks(?=['"\n\r;])/g, aliases.hooks)
    .replace(/@\/registry\/[^/]+\//g, `${aliases.components}/`)
    .replace(/@\/lib\/utils/g, aliases.utils);
}

function extractDependenciesFromContent(content: string): string[] {
  const deps: string[] = [];

  const uiRegex = /@\/registry\/[^/]+\/ui\/([a-zA-Z0-9_-]+)/g;
  let match: RegExpExecArray | null;
  while ((match = uiRegex.exec(content)) !== null) {
    if (match[1] && !deps.includes(match[1])) {
      deps.push(match[1]);
    }
  }

  const hookRegex = /@\/registry\/[^/]+\/hooks\/([a-zA-Z0-9_-]+)/g;
  while ((match = hookRegex.exec(content)) !== null) {
    if (match[1] && !deps.includes(match[1])) {
      deps.push(match[1]);
    }
  }

  return deps;
}

function resolveBlockFileDest(
  file: { path: string; type?: string; target?: string },
  cwd: string,
  aliases: Aliases,
): string {
  if (file.target) {
    const target = file.target.replace(/^[.\\/]+/, "");
    if (target === "app" || target.startsWith("app/")) {
      return path.resolve(cwd, "src", target);
    }
    return path.resolve(cwd, file.target);
  }
  const targetComponentsDir = resolveAliasPath(aliases.components, cwd);
  return path.join(targetComponentsDir, path.basename(file.path));
}

async function fetchComponent(
  componentName: string,
  style: string = "default",
): Promise<ComponentSchema> {
  const cleanName = componentName
    .replace(/\.json$/, "")
    .replace(/^registry:/, "")
    .trim();

  const targetUrl = `${LOCAL_REGISTRY_URL}/styles/${style}/${cleanName}.json`;
  try {
    const response = await fetch(targetUrl);
    if (response.ok) {
      return (await response.json()) as ComponentSchema;
    }
  } catch {}

  const possiblePaths = [
    path.resolve(
      process.cwd(),
      "registry",
      "styles",
      style,
      `${cleanName}.json`,
    ),
    path.resolve(
      process.cwd(),
      "..",
      "registry",
      "styles",
      style,
      `${cleanName}.json`,
    ),
    path.resolve(
      __dirname,
      "..",
      "..",
      "..",
      "registry",
      "styles",
      style,
      `${cleanName}.json`,
    ),
    path.resolve(
      __dirname,
      "..",
      "..",
      "registry",
      "styles",
      style,
      `${cleanName}.json`,
    ),
    path.resolve(
      process.cwd(),
      "registry",
      "styles",
      "default",
      `${cleanName}.json`,
    ),
    path.resolve(
      process.cwd(),
      "..",
      "registry",
      "styles",
      "default",
      `${cleanName}.json`,
    ),
    path.resolve(
      __dirname,
      "..",
      "..",
      "..",
      "registry",
      "styles",
      "default",
      `${cleanName}.json`,
    ),
    path.resolve(
      __dirname,
      "..",
      "..",
      "registry",
      "styles",
      "default",
      `${cleanName}.json`,
    ),
    path.resolve(process.cwd(), "registry", `${cleanName}.json`),
    path.resolve(process.cwd(), "..", "registry", `${cleanName}.json`),
  ];

  for (const p of possiblePaths) {
    if (await fs.pathExists(p)) {
      return (await fs.readJson(p)) as ComponentSchema;
    }
  }

  if (style !== "default") {
    const defaultUrl = `${LOCAL_REGISTRY_URL}/styles/default/${cleanName}.json`;
    try {
      const response = await fetch(defaultUrl);
      if (response.ok) {
        return (await response.json()) as ComponentSchema;
      }
    } catch {}
  }

  throw new Error(
    `Component "${componentName}" not found in registry (tried ${targetUrl})`,
  );
}

async function resolveAllComponents(
  initialComponents: string[],
  style: string,
  spinner: ora.Ora,
): Promise<Map<string, ComponentSchema>> {
  const resolved = new Map<string, ComponentSchema>();
  const visited = new Set<string>();
  const queue = [...initialComponents];

  while (queue.length > 0) {
    const rawName = queue.shift()!;
    const cleanName = rawName
      .replace(/\.json$/, "")
      .replace(/^registry:/, "")
      .trim();

    if (visited.has(cleanName)) {
      continue;
    }
    visited.add(cleanName);

    spinner.text = `Fetching ${chalk.cyan(cleanName)} from registry...`;
    const schema = await fetchComponent(cleanName, style);
    resolved.set(cleanName, schema);

    const directDeps = schema.registryDependencies || [];
    for (const dep of directDeps) {
      const cleanDep = dep
        .replace(/\.json$/, "")
        .replace(/^registry:/, "")
        .trim();
      if (!visited.has(cleanDep)) {
        queue.push(cleanDep);
      }
    }

    if (schema.files) {
      for (const file of schema.files) {
        if (file.content) {
          const contentDeps = extractDependenciesFromContent(file.content);
          for (const dep of contentDeps) {
            if (!visited.has(dep)) {
              queue.push(dep);
            }
          }
        }
      }
    }
  }

  return resolved;
}

export const add = new Command()
  .name("add")
  .description(
    "Add components from your local registry and automatically download their dependencies",
  )
  .argument(
    "<components...>",
    "Name of the component(s) to add (e.g., button dialog sidebar)",
  )
  .option("-o, --overwrite", "Overwrite existing files", true)
  .action(async (components: string[], _options: { overwrite?: boolean }) => {
    const cwd = process.cwd();
    const spinner = ora(
      `Resolving ${chalk.cyan(components.join(", "))} and dependencies...`,
    ).start();

    try {
      let style = "default";
      let aliases: Aliases = {
        ui: "@/components/ui",
        components: "@/components",
        utils: "@/lib/utils",
        hooks: "@/hooks",
        lib: "@/lib",
      };

      const configPath = path.join(cwd, "components.json");
      if (await fs.pathExists(configPath)) {
        const config: ComponentsConfig = await fs.readJson(configPath);
        if (config.style) {
          style = config.style;
        }
        if (config.aliases) {
          if (config.aliases.ui) aliases.ui = config.aliases.ui;
          if (config.aliases.components) {
            aliases.components = config.aliases.components;
            if (!config.aliases.ui) {
              aliases.ui = `${config.aliases.components}/ui`;
            }
          }
          if (config.aliases.utils) aliases.utils = config.aliases.utils;
          if (config.aliases.hooks) aliases.hooks = config.aliases.hooks;
          if (config.aliases.lib) aliases.lib = config.aliases.lib;
        }
      }

      const targetUiDir = resolveAliasPath(aliases.ui, cwd);
      const targetComponentsDir = resolveAliasPath(aliases.components, cwd);
      const targetHooksDir = resolveAliasPath(aliases.hooks, cwd);
      const targetLibDir = resolveAliasPath(aliases.lib, cwd);

      const resolvedComponents = await resolveAllComponents(
        components,
        style,
        spinner,
      );

      const npmDependencies = new Set<string>();
      const npmDevDependencies = new Set<string>();

      for (const [, schema] of resolvedComponents) {
        if (schema.dependencies) {
          for (const dep of schema.dependencies) {
            if (dep) npmDependencies.add(dep);
          }
        }
        if (schema.devDependencies) {
          for (const devDep of schema.devDependencies) {
            if (devDep) npmDevDependencies.add(devDep);
          }
        }
      }

      const pkgJsonPath = path.join(cwd, "package.json");
      let existingDeps: Record<string, string> = {};
      let existingDevDeps: Record<string, string> = {};
      if (await fs.pathExists(pkgJsonPath)) {
        const pkgJson = await fs.readJson(pkgJsonPath);
        existingDeps = pkgJson.dependencies || {};
        existingDevDeps = pkgJson.devDependencies || {};
      }

      const getBasePkgName = (pkg: string) =>
        pkg.replace(/@latest$/, "").replace(/@[\^~]?\d+.*$/, "");

      const missingDeps = Array.from(npmDependencies).filter(
        (dep) =>
          !existingDeps[getBasePkgName(dep)] &&
          !existingDevDeps[getBasePkgName(dep)],
      );
      const missingDevDeps = Array.from(npmDevDependencies).filter(
        (dep) =>
          !existingDevDeps[getBasePkgName(dep)] &&
          !existingDeps[getBasePkgName(dep)],
      );

      const packageManager = detectPackageManager(cwd);

      if (missingDeps.length > 0) {
        spinner.text = `Installing required packages: ${chalk.cyan(missingDeps.join(", "))}...`;
        let installCmd = `npm install ${missingDeps.join(" ")}`;
        if (packageManager === "pnpm")
          installCmd = `pnpm add ${missingDeps.join(" ")}`;
        if (packageManager === "yarn")
          installCmd = `yarn add ${missingDeps.join(" ")}`;
        if (packageManager === "bun")
          installCmd = `bun add ${missingDeps.join(" ")}`;
        execSync(installCmd, { stdio: "ignore", cwd });
      }

      if (missingDevDeps.length > 0) {
        spinner.text = `Installing dev packages: ${chalk.cyan(missingDevDeps.join(", "))}...`;
        let installCmd = `npm install -D ${missingDevDeps.join(" ")}`;
        if (packageManager === "pnpm")
          installCmd = `pnpm add -D ${missingDevDeps.join(" ")}`;
        if (packageManager === "yarn")
          installCmd = `yarn add -D ${missingDevDeps.join(" ")}`;
        if (packageManager === "bun")
          installCmd = `bun add -d ${missingDevDeps.join(" ")}`;
        execSync(installCmd, { stdio: "ignore", cwd });
      }

      spinner.text = "Writing component files...";
      await fs.ensureDir(targetUiDir);
      await fs.ensureDir(targetHooksDir);
      await fs.ensureDir(targetLibDir);
      await fs.ensureDir(targetComponentsDir);

      const writtenFiles: string[] = [];

      for (const [, schema] of resolvedComponents) {
        const isBlock = schema.type === "registry:block";

        for (const file of schema.files) {
          const fileName = path.basename(file.path);
          let destPath: string;

          if (isBlock || file.path.startsWith("blocks/")) {
            destPath = resolveBlockFileDest(file, cwd, aliases);
          } else if (file.target) {
            destPath = path.resolve(cwd, file.target);
          } else if (
            file.type === "registry:hook" ||
            file.path.startsWith("hooks/")
          ) {
            destPath = path.join(targetHooksDir, fileName);
          } else if (
            file.type === "registry:lib" ||
            file.path.startsWith("lib/")
          ) {
            destPath = path.join(targetLibDir, fileName);
          } else if (
            file.type === "registry:ui" ||
            file.path.startsWith("ui/")
          ) {
            destPath = path.join(targetUiDir, fileName);
          } else if (
            file.type === "registry:example" ||
            file.path.startsWith("examples/")
          ) {
            destPath = path.join(targetComponentsDir, fileName);
          } else {
            destPath = path.join(targetUiDir, fileName);
          }

          const transformedContent = transformImportPaths(
            file.content,
            aliases,
          );
          await fs.outputFile(destPath, transformedContent);
          writtenFiles.push(path.relative(cwd, destPath));
        }
      }

      const allComponentNames = Array.from(resolvedComponents.keys());
      const dependentComponentNames = allComponentNames.filter(
        (name) => !components.includes(name),
      );

      if (dependentComponentNames.length > 0) {
        spinner.succeed(
          chalk.green(
            `Successfully added ${chalk.bold(components.join(", "))} and dependencies (${chalk.cyan(
              dependentComponentNames.join(", "),
            )})!`,
          ),
        );
      } else {
        spinner.succeed(
          chalk.green(
            `Successfully added ${chalk.bold(components.join(", "))}`,
          ),
        );
      }

      console.log(
        chalk.gray(
          `\nFiles created/updated:\n  ${writtenFiles.join("\n  ")}\n`,
        ),
      );
    } catch (error: any) {
      spinner.fail(chalk.red(`Failed to add component: ${error.message}`));
      process.exit(1);
    }
  });
