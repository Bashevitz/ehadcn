export function patchViteConfig(content: string): string {
  let updated = content;

  // Add path import if missing
  if (!updated.includes('from "path"') && !updated.includes("from 'path'")) {
    updated = `import path from "path"\n` + updated;
  }

  // Add tailwindcss import if missing
  if (!updated.includes('@tailwindcss/vite')) {
    updated = `import tailwindcss from "@tailwindcss/vite"\n` + updated;
  }

  // Add tailwindcss() to plugins
  if (!updated.includes('tailwindcss()')) {
    if (updated.includes('plugins:')) {
      updated = updated.replace(/plugins:\s*\[([\s\S]*?)\]/, (_match, p1) => {
        const trimmed = p1.trim();
        if (!trimmed) return `plugins: [tailwindcss()]`;
        return `plugins: [${trimmed}, tailwindcss()]`;
      });
    } else {
      updated = updated.replace(/export default defineConfig\(\{/, `export default defineConfig({\n  plugins: [tailwindcss()],`);
    }
  }

  // Add resolve.alias if missing
  if (!updated.includes('@/*') && !updated.includes('"@"') && !updated.includes("'@'")) {
    if (updated.includes('resolve:')) {
      updated = updated.replace(/resolve:\s*\{/, `resolve: {\n    alias: {\n      "@": path.resolve(__dirname, "./src"),\n    },`);
    } else {
      updated = updated.replace(/export default defineConfig\(\{/, `export default defineConfig({\n  resolve: {\n    alias: {\n      "@": path.resolve(__dirname, "./src"),\n    },\n  },`);
    }
  }

  return updated;
}

export function patchTsConfig(content: string): string {
  try {
    const json = JSON.parse(content);
    if (!json.compilerOptions) {
      json.compilerOptions = {};
    }
    if (!json.compilerOptions.baseUrl) {
      json.compilerOptions.baseUrl = '.';
    }
    if (!json.compilerOptions.paths) {
      json.compilerOptions.paths = {};
    }
    if (!json.compilerOptions.paths['@/*']) {
      json.compilerOptions.paths['@/*'] = ['./src/*'];
    }
    return JSON.stringify(json, null, 2) + '\n';
  } catch {
    return content;
  }
}
