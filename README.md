# Ehadcn
You didn't think I would go this far! well, introducing, ehadcn!

IMPORTANT: Im not finished yet. If hopefolly aproved, add this to my local folder, not into the units registry.  
AI jargon in 3, 2, 1:

`ehadcn` is a lightweight, local CLI tool designed to initialize and pull components from your own local registry, inspired by shadcn/ui.
`ehadcn` allow to use shadcn locally, without the need of an internet connection - all components stored on the users computer.

---

## Project Structure

The project is organized into two main parts:

* **`registry/`**: Contains the source code for your reusable UI components and templates. This is where your local component library lives before being pulled into projects.
* **`cli/`**: Contains the command-line interface logic that handles user commands, reads configurations, and copies components from the registry into the target project.

---

## Usage
To use ehadcn cli: 
```bash
ehadcn [options] [command]
```

### Options

* `-V, --version`: Output the current version number
* `-h, --help`: Display help for the CLI or specific commands

### Commands

* `init`: Initialize configuration, Tailwind CSS, utils, path aliases, and base dependencies in your project.
* `add <component>`: Add a specific component from your local registry to your project.
* `help [command]`: Display help information for any command.

## Setting up the registry
```bash
npm serve registry
```