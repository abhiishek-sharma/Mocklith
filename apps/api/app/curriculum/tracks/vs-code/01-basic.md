---
title: The basics
level: basic
---

## Finding anything without the mouse
VS Code can be driven from the keyboard, and a few shortcuts cover most of the day. Ctrl+Shift+P opens the Command Palette, which lists every command and shows its shortcut, so you learn them as you go. Ctrl+P opens a file by part of its name. F12 goes to the definition of a symbol, Shift+F12 lists where it is used, and F2 renames it everywhere the language support can see. On a Mac, use Cmd in place of Ctrl for these. Rename with F2 is safer than find and replace, because it follows the meaning of the code and leaves other things with the same name alone. Always open the project's folder, not a single file, or these features have little to work with.

```text
Ctrl+Shift+P    all commands
Ctrl+P          open a file by name
Ctrl+Shift+F    search in all files
F12             go to definition
Shift+F12       find all references
F2              rename a symbol
```

### Key points

- Rename uses the editor's understanding of the code, so it changes only the places that refer to that symbol.

### Questions

Question: Why is renaming a symbol with F2 safer than find and replace?
Answer: Rename uses the editor's understanding of the code, so it changes only the places that refer to that symbol. Find and replace works on plain text and also changes comments, strings or other symbols with the same name.

## User settings and workspace settings
Settings exist at several levels. User settings apply to everything you open. Workspace settings live in `.vscode/settings.json` inside the project and win over user settings when both set the same thing. Commit the workspace file, so the whole team formats and checks code in the same way. Put only project rules there. Your font size and color theme are personal and belong in user settings. If a setting seems to have no effect, look for the same setting at another level, or for a value set for one language only, since a language specific value wins over a general one.

```json
{
  "editor.formatOnSave": true,
  "files.exclude": { "**/__pycache__": true },
  "[python]": {
    "editor.tabSize": 4
  }
}
```

### Key points

- Rules that keep the team's code the same, such as format on save or indentation, belong in the project.

### Questions

Question: Which settings belong in the project's settings file, and which should stay in your user settings?
Answer: Rules that keep the team's code the same, such as format on save or indentation, belong in the project. Personal taste such as theme and font size stays in user settings, because the project file applies to everyone who opens it.
