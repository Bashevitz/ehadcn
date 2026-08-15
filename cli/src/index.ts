#!/usr/bin/env node

import { Command } from 'commander';
import fs from 'fs-extra';
import path from 'path';
import ora from 'ora';
import chalk from 'chalk';
import inquirer from 'inquirer';
import { execSync } from 'child_process';

const program = new Command();
const LOCAL_REGISTRY_URL = process.env.LOCAL_REGISTRY_URL || 'http://localhost:3000'

const BASE_PACKAGES = ['clsx',
    'tailwind-merge',
    'lucide-react',
    'class-variance-authority',
    'cmdk',
    'date-fns',
    'embla-carousel-react',
    'input-otp',
    'lucide-react',
    'react-day-picker',
    'react-resizable-panels',
    'recharts',
    'tailwind-merge',
    'tailwindcss',
    '@tailwindcss/vite',
    'tw-animate-css'
];

interface RegistryFile {
  path: string;
  content: string;
  type: string;
}

interface ComponentSchema {
  name: string;
  dependencies?: string[];
  files: RegistryFile[];
}

// Helper to detect user's package manager (npm, pnpm, yarn, bun)
function detectPackageManager(cwd: string): 'npm' | 'pnpm' | 'yarn' | 'bun' {
  if (fs.existsSync(path.join(cwd, 'pnpm-lock.yaml'))) return 'pnpm';
  if (fs.existsSync(path.join(cwd, 'yarn.lock'))) return 'yarn';
  if (fs.existsSync(path.join(cwd, 'bun.lockb'))) return 'bun';
  return 'npm';
}

program
  .name('ehadcn')
  .description('CLI to initialize and pull components from your local registry')
  .version('1.0.0');

// ==========================================
// INIT COMMAND
// ==========================================
program
  .command('init')
  .description('Initialize configuration, Tailwind CSS, utils, path aliases, and base dependencies')
  .action(async () => {
    console.log(chalk.bold('\nWelcome to local ehadcn setup!\n'));

    // 1. Ask configuration questions
    const answers = await inquirer.prompt([
      {
        type: 'input',
        name: 'tailwindCss',
        message: 'Where is your Tailwind CSS file?',
        default: 'src/index.css',
      },
      {
        type: 'input',
        name: 'componentsDir',
        message: 'Where would you like to store your components?',
        default: 'src/components',
      },
      {
        type: 'input',
        name: 'utilsDir',
        message: 'Where is your utility file (cn) located?',
        default: 'src/lib/utils.ts',
      },
    ]);

    const spinner = ora('Initializing project configuration...').start();

    try {
      const cwd = process.cwd();

      // 2. Create components.json configuration file
      const configData = {
        style: 'default',
        tailwind: {
          config: 'tailwind.config.js',
          css: answers.tailwindCss,
          baseColor: 'slate',
          cssVariables: true,
        },
        aliases: {
          components: answers.componentsDir,
          utils: path.dirname(answers.utilsDir),
        },
      };

      await fs.outputJson(path.join(cwd, 'components.json'), configData, { spaces: 2 });

      // 3. Create tailwind.config.js
      spinner.text = 'Configuring tailwind.config.js...';
      const tailwindConfigContent = `/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [],
}
`;
      await fs.outputFile(path.join(cwd, 'tailwind.config.js'), tailwindConfigContent);

      // 4. Configure/Inject Tailwind CSS directives into CSS file
      spinner.text = 'Configuring Tailwind directives in CSS...';
      const cssFilePath = path.join(cwd, answers.tailwindCss);
      const tailwindDirectives = `@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  :root {
    --background: 0 0% 100%;
    --foreground: 222.2 84% 4.9%;
    --card: 0 0% 100%;
    --card-foreground: 222.2 84% 4.9%;
    --popover: 0 0% 100%;
    --popover-foreground: 222.2 84% 4.9%;
    --primary: 222.2 47.4% 11.2%;
    --primary-foreground: 210 40% 98%;
    --secondary: 210 40% 96.1%;
    --secondary-foreground: 222.2 47.4% 11.2%;
    --muted: 210 40% 96.1%;
    --muted-foreground: 215.4 16.3% 46.9%;
    --accent: 210 40% 96.1%;
    --accent-foreground: 222.2 47.4% 11.2%;
    --destructive: 0 84.2% 60.2%;
    --destructive-foreground: 210 40% 98%;
    --border: 214.3 31.8% 91.4%;
    --input: 214.3 31.8% 91.4%;
    --ring: 222.2 84% 4.9%;
    --radius: 0.5rem;
  }
}

@layer base {
  * {
    @apply border-border;
  }
  body {
    @apply bg-background text-foreground;
  }
}
`;

      if (await fs.pathExists(cssFilePath)) {
        const existingCss = await fs.readFile(cssFilePath, 'utf8');
        if (!existingCss.includes('@tailwind base')) {
          await fs.outputFile(cssFilePath, tailwindDirectives + '\n' + existingCss);
        }
      } else {
        await fs.outputFile(cssFilePath, tailwindDirectives);
      }

      // 5. Update tsconfig.json paths
      spinner.text = 'Updating tsconfig.json paths...';
      const tsConfigPath = path.join(cwd, 'tsconfig.json');
      if (await fs.pathExists(tsConfigPath)) {
        try {
          const tsConfigContent = await fs.readFile(tsConfigPath, 'utf8');
          const cleanedJson = tsConfigContent.replace(/\/\*[\s\S]*?\*\/|([^:]|^)\/\/.*/g, '$1');
          const tsConfig = JSON.parse(cleanedJson);

          tsConfig.compilerOptions = tsConfig.compilerOptions || {};
          tsConfig.compilerOptions.paths = tsConfig.compilerOptions.paths || {};
          tsConfig.compilerOptions.paths['@/*'] = ['./src/*'];

          await fs.outputJson(tsConfigPath, tsConfig, { spaces: 2 });
        } catch (parseError) {
          console.log(chalk.yellow('\n⚠️ Could not automatically parse tsconfig.json.'));
        }
      }

      // 6. Update vite.config.ts path alias
      spinner.text = 'Configuring vite.config.ts...';
      const viteConfigTsPath = path.join(cwd, 'vite.config.ts');
      const viteConfigJsPath = path.join(cwd, 'vite.config.js');

      if (await fs.pathExists(viteConfigTsPath)) {
        let viteContent = await fs.readFile(viteConfigTsPath, 'utf8');
        if (!viteContent.includes("import path from 'path'")) {
          viteContent = `import path from 'path'\n` + viteContent;
        }
        if (!viteContent.includes('resolve:')) {
          viteContent = viteContent.replace(
            /defineConfig\(\s*\{/,
            `defineConfig({\n  resolve: {\n    alias: {\n      "@": path.resolve(__dirname, "./src"),\n    },\n  },`
          );
          await fs.outputFile(viteConfigTsPath, viteContent);
        }
      } else if (await fs.pathExists(viteConfigJsPath)) {
        let viteContent = await fs.readFile(viteConfigJsPath, 'utf8');
        if (!viteContent.includes("import path from 'path'")) {
          viteContent = `import path from 'path'\n` + viteContent;
        }
        if (!viteContent.includes('resolve:')) {
          viteContent = viteContent.replace(
            /defineConfig\(\s*\{/,
            `defineConfig({\n  resolve: {\n    alias: {\n      "@": path.resolve(__dirname, "./src"),\n    },\n  },`
          );
          await fs.outputFile(viteConfigJsPath, viteContent);
        }
      }

      // 7. Create utility file (cn helper)
      spinner.text = 'Creating utility file (cn)...';
      const utilsFullPath = path.join(cwd, answers.utilsDir);
      const utilsContent = `import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
`;
      await fs.outputFile(utilsFullPath, utilsContent);

      // 8. Ensure components directory exists
      await fs.ensureDir(path.join(cwd, answers.componentsDir, 'ui'));

      // 9. Install Tailwind CSS and shadcn base packages
      spinner.text = 'Installing Tailwind and base packages...';
      const packageManager = detectPackageManager(cwd);

      let installCommand = `npm install -D ${BASE_PACKAGES.join(' ')}`;
      if (packageManager === 'pnpm') installCommand = `pnpm add -D ${BASE_PACKAGES.join(' ')}`;
      if (packageManager === 'yarn') installCommand = `yarn add -D ${BASE_PACKAGES.join(' ')}`;
      if (packageManager === 'bun') installCommand = `bun add -d ${BASE_PACKAGES.join(' ')}`;

      execSync(installCommand, { stdio: 'ignore', cwd });

      spinner.succeed(chalk.green('Project initialized, Tailwind configured, and packages installed!'));
      console.log(chalk.gray('\nReady to add components via: ehadcn add <component>\n'));
    } catch (error: any) {
      spinner.fail(chalk.red(`Initialization failed: ${error.message}`));
      process.exit(1);
    }
  });

// ==========================================
// ADD COMMAND
// ==========================================
program
  .command('add')
  .description('Add a component from your local registry to your project')
  .argument('<component>', 'Name of the component to add (e.g., button)')
  .action(async (componentName: string) => {
    const spinner = ora(`Fetching ${chalk.cyan(componentName)} from local registry...`).start();

    try {
      const cwd = process.cwd();
      
      let targetComponentsDir = path.join(cwd, 'src', 'components', 'ui');
      const configPath = path.join(cwd, 'components.json');
      
      if (await fs.pathExists(configPath)) {
        const config = await fs.readJson(configPath);
        if (config.aliases && config.aliases.components) {
          const relativePath = config.aliases.components.replace(/^@\//, 'src/');
          targetComponentsDir = path.join(cwd, relativePath, 'ui');
        }
      }

      // 1. Fetch component manifest
      const targetUrl = `${LOCAL_REGISTRY_URL}/styles/default/${componentName}.json`;
      const response = await fetch(targetUrl);

      if (!response.ok) {
        throw new Error(`Component "${componentName}" not found in local registry (Status: ${response.status})`);
      }

      const componentData: ComponentSchema = await response.json();
      spinner.text = `Installing dependencies for ${componentName}...`;

      // 2. Automatically install component-specific dependencies if needed
      if (componentData.dependencies && componentData.dependencies.length > 0) {
        spinner.text = `Installing required packages: ${componentData.dependencies.join(', ')}...`;
        const packageManager = detectPackageManager(cwd);
        let installCommand = `npm install ${componentData.dependencies.join(' ')}`;
        if (packageManager === 'pnpm') installCommand = `pnpm add ${componentData.dependencies.join(' ')}`;
        if (packageManager === 'yarn') installCommand = `yarn add ${componentData.dependencies.join(' ')}`;
        if (packageManager === 'bun') installCommand = `bun add ${componentData.dependencies.join(' ')}`;

        execSync(installCommand, { stdio: 'ignore', cwd });
      }

      spinner.text = `Writing files to project...`;

      // 3. Write target component files
      await fs.ensureDir(targetComponentsDir);
      for (const file of componentData.files) {
        const fileName = path.basename(file.path);
        const destinationPath = path.join(targetComponentsDir, fileName);
        await fs.outputFile(destinationPath, file.content);
      }

      spinner.succeed(chalk.green(`Successfully added ${componentName} to ${path.relative(cwd, targetComponentsDir)}/`));
    } catch (error: any) {
      spinner.fail(chalk.red(`Failed to add component: ${error.message}`));
      process.exit(1);
    }
  });

program.parse();