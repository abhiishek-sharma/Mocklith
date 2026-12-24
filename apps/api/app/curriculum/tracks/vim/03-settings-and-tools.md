---
title: Settings, plugins and developer tools
level: intermediate
---

## Your settings file and key mappings
Vim without settings is rough. With thirty lines, it fits you. The danger lies on the other side: a file of a thousand lines copied from the internet, in which you cannot explain anything. Build your own, line by line, and add a line only when something bothers you.

### Where it lives

| Editor | File |
|---|---|
| Vim | `~/.vimrc` or `~/.vim/vimrc` |
| Vim on Windows | `_vimrc` in your home folder |
| Neovim | `~/.config/nvim/init.lua` or `init.vim` |
| Neovim on Windows | `init.lua` in `~/AppData/Local/nvim` |

`:e $MYVIMRC` opens it in Vim, and `:source $MYVIMRC` loads it again. If you have no such file, Vim loads a small set of defaults, such as syntax colors. As soon as you create your own file, it does not, so many people load those defaults in the first line.

### A file to start with

```vim
source $VIMRUNTIME/defaults.vim
set number relativenumber      " line numbers and distances
set ignorecase smartcase       " capital letters make a search exact
set hlsearch                   " mark all matches
set hidden                     " keep changed buffers in the background
set expandtab shiftwidth=4 softtabstop=4
set splitright splitbelow      " new windows right and below
set undofile undodir=~/.vim/undo
set scrolloff=4                " keep lines visible around the cursor
filetype plugin indent on      " settings for each language

let mapleader = " "
nnoremap <leader>w :write<CR>
nnoremap <leader><space> :nohlsearch<CR>
```

`undofile` keeps the undo history after you close a file. Create the folder first with `mkdir -p ~/.vim/undo`.

An option that is on or off has the forms `:set number`, `:set nonumber` and `:set number?`, which shows the current state. `:set tabstop=8` gives a value. `:verbose set shiftwidth?` also tells you **which file** set it last, and this is the best tool against "my setting has no effect". `:setlocal` changes only the current buffer.

### The same in Lua for Neovim

```lua
vim.g.mapleader = " "
vim.opt.number = true
vim.opt.relativenumber = true
vim.opt.ignorecase = true
vim.opt.smartcase = true
vim.opt.expandtab = true
vim.opt.shiftwidth = 4
vim.opt.undofile = true

vim.keymap.set("n", "<leader>w", "<cmd>write<cr>", { desc = "Save" })
```

`vim.opt` sets options, `vim.g` sets global variables, and `vim.keymap.set` makes a mapping for a mode, here `n` for normal.

### Mappings

A **mapping** gives a key a new meaning. `nnoremap` has three parts: `n` for normal mode, `nore` for "not recursive", and `map`. Not recursive means that the keys on the right side have their original meaning, even if you mapped them too. With the plain `nmap`, two mappings can call each other in a circle. Always use the `nore` form, except when the right side must call another mapping, as some plugins need.

| Command | Mode |
|---|---|
| `nnoremap` | normal |
| `inoremap` | insert |
| `xnoremap` | visual |
| `onoremap` | after an operator |
| `cnoremap` | command line |

The **leader** is a key that you choose as the first key of your own shortcuts. The space bar is popular, since it does little in normal mode. Set it before the mappings that use it.

Do not map over keys that you do not know yet. `:help key` tells you what a key does, and `:nmap <leader>` lists your mappings.

### Settings for one kind of file

A file `~/.vim/after/ftplugin/yaml.vim` runs for each YAML buffer after the settings that come with Vim. Put `setlocal shiftwidth=2` in it. In Neovim, the folder is `~/.config/nvim/after/ftplugin`. In the main file you can use an **autocommand**, which runs a command at an event:

```vim
augroup my_settings
  autocmd!
  autocmd FileType gitcommit setlocal spell textwidth=72
  autocmd BufWritePre *.py :%s/\s\+$//e
augroup END
```

The second one removes spaces at line ends before each save, and the flag `e` hides the error when there are none. `autocmd!` first empties the group. Without it, each time you load the file, the commands would be added once more and run twice.

> When Vim behaves strangely, start it with `vim --clean file`. This ignores your settings and plugins. If the problem is gone, the cause is in your files.

### Exercise

Make a mapping: `<leader>d` puts a copy of the current line below it, and the cursor stays in the same column. Then find out what it is mapped to.

### Solution

```vim
nnoremap <leader>d :t.<CR>
:nmap <leader>d
```

`:t.` copies the current line to below the current line. With `yyp`, the text would land in your registers and replace what you copied before. The command also leaves them unchanged.

### Key points

- Settings live in `~/.vimrc` for Vim and in `~/.config/nvim/init.lua` for Neovim.
- Use `nnoremap` and its relatives, so that a mapping cannot call itself.
- `:verbose set option?` shows who set an option.
- `vim --clean` tells you whether a problem comes from your own setup.

### Questions

Question: What is the difference between `nmap` and `nnoremap`?
Answer: With `nmap`, the keys on the right side are looked up in your mappings again, so mappings can call each other or loop. `nnoremap` uses the original meaning of the keys. I use the `nore` form unless I need to call another mapping on purpose.

Question: You set `shiftwidth=2`, but in Python files it is 4. How do you find the reason?
Answer: `:verbose set shiftwidth?` in such a buffer shows the value and the file that set it last. Usually it is a file type plugin, which runs after the settings file. I put my value into `after/ftplugin/python.vim`, which runs later.

Question: Why should autocommands be in a group with `autocmd!`?
Answer: Each time the settings file is loaded, its autocommands are added again. The line `autocmd!` first removes the old ones of the group, so that each command runs only once for an event.

## Plugins and language servers
A **plugin** is a folder with Vim script or Lua files that adds commands. Some save you hours. Others bring a new set of keys that you never learn. Before you install one, use the built-in way for some weeks, so that you know what you are replacing.

### Installing without a manager

Vim and Neovim load every folder that lies in the right place. For Vim:

```bash
mkdir -p ~/.vim/pack/tools/start
cd ~/.vim/pack/tools/start
git clone https://git.example.com/some-plugin.git
vim -c "helptags ALL" -c q
```

`pack` and `start` are fixed names, and `tools` is any name you like. Everything under `start` is loaded at each start. Under `opt`, it waits until you type `:packadd name`. In Neovim, the folder is `~/.local/share/nvim/site/pack`. To update, run `git pull` in the folder.

A **plugin manager** does this for you from a list in your settings: it installs, updates, removes, loads some plugins only when needed, and writes the exact versions into a lock file. With more than five plugins, use one, and commit the lock file with your settings.

### Kinds of plugins that are worth it

| Need | What the plugin does |
|---|---|
| open files by typing some letters | fuzzy finder |
| change quotes and brackets around text | adds an operator for "surroundings" |
| comment lines | an operator such as `gc` |
| see changed lines, stage parts | Git support |
| completion, errors, rename | language server client |
| exact syntax colors | a parser for each language |

The commenting operator `gc` is already part of newer versions of Neovim, so `gcc` comments a line there without a plugin.

### What a language server gives you

Vim knows text. A **language server** knows code. It is a separate program that reads your project and answers questions: where is this defined, who uses it, what is wrong in this line? Editors talk to it through a common protocol, **LSP**. The server for a language is the same one that other editors use, so Vim is not behind them here.

Neovim has the client built in. In version 0.11 and later, a short piece of Lua is enough after you have installed the server itself:

```lua
vim.lsp.config("pyright", {
  cmd = { "pyright-langserver", "--stdio" },
  filetypes = { "python" },
  root_markers = { "pyproject.toml", ".git" },
})
vim.lsp.enable("pyright")
```

`cmd` starts the server, `filetypes` says for which buffers, and `root_markers` are names that mark the top folder of the project. Vim itself needs a plugin as the client.

These keys are set in Neovim when a server is attached:

| Keys | Effect |
|---|---|
| Ctrl+] | go to the definition |
| `K` | show the documentation |
| `grn` | rename the symbol |
| `grr` | list its uses |
| `gra` | offered fixes and actions |
| `[d`, `]d` | previous, next problem |
| Ctrl+X Ctrl+O | completion while typing |

Many settings files map `gd` to the definition as well. When nothing works, `:checkhealth vim.lsp` shows whether a server is running and for which folder. The usual causes: the server is not installed, it is not in `PATH`, or no root marker was found.

### Formatting without a plugin

Any program that reads text and writes text can format a buffer. The operator `!` sends lines through a command and replaces them by its output:

```vim
:%!jq .
:%!sort
:'<,'>!column -t
```

The first formats a JSON file, the second sorts all lines, and the third aligns the selected lines as a table. If the command fails, its error text lands in your buffer. Press `u`.

### Safety

A plugin runs with your rights and can read every file that you can. Take plugins from known, maintained projects, read the list of changes before you update, and do not install one for something that three lines in your settings can do.

### Exercise

You get a JSON file in a single line. Make it readable in Vim, find the key `email` in it, and save. Which commands do you use, and what do you do if the data is broken?

### Solution

```vim
:%!jq .
/"email"
:w
```

If the JSON is broken, the buffer shows an error message from `jq` with a line and column. `u` brings the text back. `:%!python3 -m json.tool` works on machines without `jq`.

### Key points

- Plugins are folders below `pack/name/start`, and a manager automates this.
- A language server brings definitions, uses, errors and rename that understand code.
- Neovim has a built-in client, while Vim needs a plugin for it.
- `:%!command` filters the buffer through any program.

### Questions

Question: What is a language server, and why is it useful for Vim?
Answer: It is a separate program that understands a language and answers an editor's questions over the Language Server Protocol, such as definitions, references, errors and renames. With a client, Vim or Neovim gets the same code knowledge as large editors, because they can use the same servers.

Question: The language server gives no answers in one project. How do you look for the cause?
Answer: In Neovim, `:checkhealth vim.lsp` shows whether a server is attached. I check that the server is installed and found in `PATH`, that the file type is right, and that the project has one of the root markers. Then I read the log of the server.

Question: How do you decide whether to add a plugin?
Answer: I ask what I do often that is slow today and whether Vim already has a way. If a plugin still wins, I look at whether it is maintained, how many keys it brings, and what it costs at startup. I add one at a time, so that I notice what it does.

## Searching, building and debugging from Vim
You do not want to leave the editor for each search or build and then type file names and line numbers by hand. Vim collects places in a list and jumps to them. This list, the **quickfix list**, connects Vim with every tool that prints `file:line: message`.

### Searching a project

```vim
:vimgrep /\<total\>/ **/*.py
:grep total src -r
:copen
```

`:vimgrep` uses Vim's own search and works everywhere, but it is slow on many files, because it loads each one. `:grep` starts an outside program. Tell Vim to use a fast one:

```vim
set grepprg=rg\ --vimgrep
set grepformat=%f:%l:%c:%m
```

Then `:grep total` searches the whole project. The backslash protects the space, since `:set` would otherwise end at it.

Moving through the list:

| Command | Effect |
|---|---|
| `:copen`, `:cclose` | show and hide the list |
| `:cnext`, `:cprev` | next, previous entry |
| `:cfirst`, `:clast` | the ends |
| `:cnfile` | first entry in the next file |
| `:colder` | the list from the search before |
| Enter in the list | go to this entry |

In Neovim since 0.11, `]q` and `[q` step through it. In Vim, map two keys for it, because you will use them all day. There is also a **location list** with the same commands that start with `l`, such as `:lnext`. It belongs to one window, so it does not disturb your main list.

### Building

`:make` runs the program in the option `makeprg`, by default `make`, reads its output, and puts the errors into the list. Vim jumps to the first one.

```vim
:make
:make test
:set makeprg=npm\ run\ build
:compiler gcc
```

How Vim reads the output is set in `errorformat`. You seldom write it yourself. `:compiler name` sets both options for a known tool. The list of names comes when you press Ctrl+D after `:compiler` and a space.

So the loop is: change, `:make`, jump to an error, repair, `:cnext`. The same loop works with a linter as `makeprg`.

### Running one command

`:!pytest -x %` runs a command in the shell with the current file in place of `%`. `:r !date` reads the output into the buffer. `:terminal` opens a shell in a window. In it, normal keys go to the shell. Ctrl+W `N` in Vim, or Ctrl+\ Ctrl+N in Neovim, switches to normal mode, so that you can scroll and copy. In Vim, `i` returns to typing.

### Debugging

For programs that `gdb` can debug, such as C, C++ and Rust, Vim brings a debugger window:

```vim
:packadd termdebug
:Termdebug ./app
```

You get three windows: `gdb`, the output of the program, and your source with the current line marked. Put the cursor on a line and type `:Break` to stop there, and `:Run` to start. `:Over` goes to the next line, `:Step` goes into a call, `:Continue` runs on, and `:Evaluate` or `K` shows the value under the cursor. Compile with debug information, `-g`, or the source line cannot be shown.

For other languages, plugins use the **Debug Adapter Protocol**, the counterpart of LSP for debuggers. Setting it up takes an hour. Many Vim users debug with a language's own command line debugger in a second window, for example `python3 -m pdb app.py`, or use a graphical editor for this one task. Say so in an interview without shame. Choosing the right tool is a strength.

### Tags, an old and light way

`ctags -R .` writes a file `tags` with the places of all definitions. Then Ctrl+] on a name jumps to its definition and Ctrl+T comes back. It needs no running server and works with old languages and huge repositories, but it only knows names, not meaning.

### Exercise

Make a file `bad.c` with an error, for example `int main(void) { return x; }`. Build it from inside Vim, so that the cursor lands on the error.

### Solution

```vim
:set makeprg=gcc\ -Wall\ -o\ bad\ %
:make
:copen
```

`gcc` prints `bad.c:1:25: error: 'x' undeclared`, and Vim's default `errorformat` understands this form. It puts the cursor on line 1, and the list shows the message. Repair it, `:w`, and `:make` again gives an empty list.

### Key points

- The quickfix list holds places from a search or a build, and `:cnext` steps through them.
- `:grep` with `grepprg` set to `rg --vimgrep` is the fast project search.
- `:make` runs `makeprg` and jumps to the first error.
- `:Termdebug` debugs native programs, and other languages need a plugin or their own debugger.

### Questions

Question: What is the quickfix list?
Answer: A list of positions in files, each with a message. Commands such as `:make`, `:grep` and `:vimgrep` fill it, and `:cnext`, `:cprev` and `:copen` move through it. It turns the output of any tool that prints file and line into places I can jump to and even edit in bulk with `:cdo`.

Question: How do you compile and repair errors without leaving Vim?
Answer: I set `makeprg` to the build command and run `:make`. Vim fills the quickfix list and jumps to the first error. After each repair I go on with `:cnext`, and at the end I run `:make` again.

Question: Your team uses a graphical debugger and you use Vim. How do you handle it?
Answer: For small checks I use the language's command line debugger, or a debug adapter plugin if it is set up. For a long session with many threads or complex data I open the graphical one. The aim is to find the bug, not to stay in one program.
