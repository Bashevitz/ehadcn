import { Command } from "commander";
import fs from "fs-extra";
import path from "path";
import ora from "ora";
import chalk from "chalk";
import inquirer from "inquirer";
import { execSync } from "child_process";
import { detectPackageManager } from "../utils/detect-package-manager.js";
import { patchViteConfig, patchTsConfig } from "../utils/patch-config.js";
import {
  getPackageJson,
  getViteConfig,
  getTsConfig,
  getTsConfigApp,
  getTsConfigNode,
  getComponentsJson,
  getIndexHtml,
  getMainTsx,
  getThemeProviderTsx,
  getAppTsx,
  getIndexCss,
  getUtilsTs,
  getUseMobileTs,
  getViteEnv,
} from "../templates.js";

interface InitOptions {
  tailwind?: boolean;
  yes?: boolean;
}

export const init = new Command()
  .name("init")
  .description(
    "Initialize a Vite project with Tailwind CSS, TypeScript, and ehadcn structure",
  )
  .argument(
    "[projectName]",
    "Name of the project directory to create or initialize",
  )
  .option(
    "-t, --tailwind",
    "Automatically download and configure Tailwind CSS for Vite (default: true)",
    true,
  )
  .option("--no-tailwind", "Skip Tailwind CSS configuration and download")
  .option("-y, --yes", "Skip prompts and accept defaults")
  .action(async (projectNameArg?: string, options: InitOptions = {}) => {
    console.log(chalk.bold("\nWelcome to local ehadcn setup!\n"));

    let projectName: string = projectNameArg ?? "";
    if (!projectName && !options.yes) {
      const answers = await inquirer.prompt([
        {
          type: "input",
          name: "projectName",
          message:
            'What is your project named? (use "." for current directory)',
          default: "my-app",
        },
      ]);
      projectName = answers.projectName;
    } else if (!projectName) {
      projectName = "my-app";
    }

    const installTailwind = options.tailwind !== false;
    const cwd = process.cwd();
    const targetDir =
      projectName === "." ? cwd : path.resolve(cwd, projectName);
    const cleanProjectName: string =
      projectName === "." ? path.basename(targetDir) : projectName;

    const isExistingProject = await fs.pathExists(
      path.join(targetDir, "package.json"),
    );

    const spinner = ora(
      isExistingProject
        ? "Configuring existing project with Tailwind CSS and ehadcn..."
        : "Creating Vite project with Tailwind CSS and ehadcn...",
    ).start();

    try {
      await fs.ensureDir(targetDir);
      await fs.ensureDir(path.join(targetDir, "src", "lib"));
      await fs.ensureDir(path.join(targetDir, "src", "hooks"));
      await fs.ensureDir(path.join(targetDir, "src", "components", "ui"));

      if (!isExistingProject) {
        // --- NEW PROJECT SCAFFOLDING ---
        spinner.text = "Writing configuration and project files...";
        await fs.outputFile(
          path.join(targetDir, "package.json"),
          getPackageJson(cleanProjectName),
        );
        await fs.outputFile(
          path.join(targetDir, "vite.config.ts"),
          getViteConfig(),
        );
        await fs.outputFile(
          path.join(targetDir, "tsconfig.json"),
          getTsConfig(),
        );
        await fs.outputFile(
          path.join(targetDir, "tsconfig.app.json"),
          getTsConfigApp(),
        );
        await fs.outputFile(
          path.join(targetDir, "tsconfig.node.json"),
          getTsConfigNode(),
        );
        await fs.outputFile(
          path.join(targetDir, "components.json"),
          getComponentsJson(),
        );
        await fs.outputFile(
          path.join(targetDir, "index.html"),
          getIndexHtml(cleanProjectName),
        );
        await fs.outputFile(
          path.join(targetDir, "src", "vite-env.d.ts"),
          getViteEnv(),
        );
        await fs.outputFile(
          path.join(targetDir, "src", "main.tsx"),
          getMainTsx(),
        );
        await fs.outputFile(
          path.join(targetDir, "src", "components", "theme-provider.tsx"),
          getThemeProviderTsx(),
        );
        await fs.outputFile(
          path.join(targetDir, "src", "App.tsx"),
          getAppTsx(),
        );
        await fs.outputFile(
          path.join(targetDir, "src", "index.css"),
          getIndexCss(),
        );
        await fs.outputFile(
          path.join(targetDir, "src", "lib", "utils.ts"),
          getUtilsTs(),
        );
        await fs.outputFile(
          path.join(targetDir, "src", "hooks", "use-mobile.tsx"),
          getUseMobileTs(),
        );

        const packageManager = detectPackageManager(targetDir);
        spinner.text = `Downloading & installing dependencies with ${packageManager}...`;

        let installCommand = "npm install";
        if (packageManager === "pnpm") installCommand = "pnpm install";
        if (packageManager === "yarn") installCommand = "yarn install";
        if (packageManager === "bun") installCommand = "bun install";

        execSync(installCommand, { stdio: "ignore", cwd: targetDir });
      } else {
        // --- EXISTING PROJECT CONFIGURATION ---
        const packageManager = detectPackageManager(targetDir);
        const pkgJsonPath = path.join(targetDir, "package.json");
        const pkgJson = await fs.readJson(pkgJsonPath);

        // 1. Install missing dependencies & Tailwind CSS
        if (installTailwind) {
          const devDepsToInstall: string[] = [];
          const depsToInstall: string[] = [];

          const requiredDev = [
            "@tailwindcss/vite",
            "tailwindcss",
            "@types/node",
          ];
          const requiredDeps = [
            "clsx",
            "tailwind-merge",
            "class-variance-authority",
            "lucide-react",
            "tw-animate-css",
            "ehadcn",
            "@fontsource-variable/geist",
          ];

          for (const dep of requiredDev) {
            if (
              !pkgJson.devDependencies?.[dep] &&
              !pkgJson.dependencies?.[dep]
            ) {
              devDepsToInstall.push(dep);
            }
          }

          for (const dep of requiredDeps) {
            if (
              !pkgJson.dependencies?.[dep] &&
              !pkgJson.devDependencies?.[dep]
            ) {
              depsToInstall.push(dep);
            }
          }

          if (devDepsToInstall.length > 0) {
            spinner.text = `Downloading & installing Tailwind CSS for Vite (${devDepsToInstall.join(", ")})...`;
            let cmd = `npm install -D ${devDepsToInstall.join(" ")}`;
            if (packageManager === "pnpm")
              cmd = `pnpm add -D ${devDepsToInstall.join(" ")}`;
            if (packageManager === "yarn")
              cmd = `yarn add -D ${devDepsToInstall.join(" ")}`;
            if (packageManager === "bun")
              cmd = `bun add -d ${devDepsToInstall.join(" ")}`;
            execSync(cmd, { stdio: "ignore", cwd: targetDir });
          }

          if (depsToInstall.length > 0) {
            spinner.text = `Downloading & installing UI dependencies (${depsToInstall.join(", ")})...`;
            let cmd = `npm install ${depsToInstall.join(" ")}`;
            if (packageManager === "pnpm")
              cmd = `pnpm add ${depsToInstall.join(" ")}`;
            if (packageManager === "yarn")
              cmd = `yarn add ${depsToInstall.join(" ")}`;
            if (packageManager === "bun")
              cmd = `bun add ${depsToInstall.join(" ")}`;
            execSync(cmd, { stdio: "ignore", cwd: targetDir });
          }
        }

        // 2. Patch/Configure vite.config.ts
        const viteConfigPath = path.join(targetDir, "vite.config.ts");
        if (await fs.pathExists(viteConfigPath)) {
          const currentViteConfig = await fs.readFile(viteConfigPath, "utf-8");
          await fs.outputFile(
            viteConfigPath,
            patchViteConfig(currentViteConfig),
          );
        } else {
          await fs.outputFile(viteConfigPath, getViteConfig());
        }

        // 3. Patch/Configure tsconfig
        const tsConfigAppPath = path.join(targetDir, "tsconfig.app.json");
        const tsConfigPath = path.join(targetDir, "tsconfig.json");
        if (await fs.pathExists(tsConfigAppPath)) {
          const content = await fs.readFile(tsConfigAppPath, "utf-8");
          await fs.outputFile(tsConfigAppPath, patchTsConfig(content));
        }
        if (await fs.pathExists(tsConfigPath)) {
          const content = await fs.readFile(tsConfigPath, "utf-8");
          await fs.outputFile(tsConfigPath, patchTsConfig(content));
        }

        // 4. Write components.json if not present
        const componentsJsonPath = path.join(targetDir, "components.json");
        if (!(await fs.pathExists(componentsJsonPath))) {
          await fs.outputFile(componentsJsonPath, getComponentsJson());
        }

        // 5. Add the theme provider and entry point when they are missing
        const mainTsxPath = path.join(targetDir, "src", "main.tsx");
        if (!(await fs.pathExists(mainTsxPath))) {
          await fs.outputFile(mainTsxPath, getMainTsx());
        }
        const themeProviderPath = path.join(
          targetDir,
          "src",
          "components",
          "theme-provider.tsx",
        );
        if (!(await fs.pathExists(themeProviderPath))) {
          await fs.outputFile(themeProviderPath, getThemeProviderTsx());
        }

        // 6. Write utils and hooks
        await fs.outputFile(
          path.join(targetDir, "src", "lib", "utils.ts"),
          getUtilsTs(),
        );
        await fs.outputFile(
          path.join(targetDir, "src", "hooks", "use-mobile.ts"),
          getUseMobileTs(),
        );

        // 7. Write index.css if not present or append Tailwind setup
        const cssPath = path.join(targetDir, "src", "index.css");
        if (!(await fs.pathExists(cssPath))) {
          await fs.outputFile(cssPath, getIndexCss());
        } else {
          const existingCss = await fs.readFile(cssPath, "utf-8");
          if (
            !existingCss.includes('@import "tailwindcss"') &&
            !existingCss.includes("@import 'tailwindcss'")
          ) {
            await fs.outputFile(cssPath, getIndexCss());
          }
        }
      }

      const packageManager = detectPackageManager(targetDir);
      spinner.succeed(
        chalk.green(
          `Successfully initialized project at ${chalk.cyan(targetDir)}`,
        ),
      );
      console.log(chalk.bold("\nNext steps:"));
      if (projectName !== ".") {
        console.log(chalk.cyan(`  cd ${projectName}`));
      }
      console.log(
        chalk.cyan(
          `  ${packageManager === "npm" ? "npm run dev" : packageManager + " dev"}`,
        ),
      );
      console.log(chalk.cyan(`  ehadcn add button\n`));
    } catch (error: any) {
      spinner.fail(chalk.red(`Initialization failed: ${error.message}`));
      process.exit(1);
    }
  });
