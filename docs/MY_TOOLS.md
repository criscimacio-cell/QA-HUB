# My tools: add your own tools to the Toolbox

Your own tools appear in **Toolbox → My tools** (a dropdown). They run unchanged: QA Companion opens or runs your files as they are; it does not copy or rewrite them.

They live **outside this repository**, in your data folder:

```
~/.local/share/qa-companion/my-tools/<tool-id>/qa-tool.json
```

(or `$QA_COMPANION_DATA_DIR/my-tools/` if you set it). That folder is never part of the code, never committed and never uploaded. The repository is public: do not put work tools, references or sample files in it.

Each tool is one folder. The folder name is the tool's id: lower-case letters, digits and `-` only (`hex-viewer`, `xml-splitter`). Other folders are ignored. After adding or changing a tool, reload the Toolbox page; no restart is needed.

If a `qa-tool.json` has a mistake, the tool still shows in the dropdown, marked "(needs attention)", with the reason.

## Three kinds

### page: an HTML tool

```json
{ "name": "Hex viewer and byte diff", "kind": "page", "entry": "index.html" }
```

- Opens inside the Toolbox (and in its own window from a link). Its scripts, forms, file pickers, downloads and saved settings (`localStorage`) work as when you open the file directly.
- It is served from a second local address, `http://127.0.0.1:8766` (the app's port + 1), so it cannot read QA Companion's data or call its API.
- All page tools share that one address, so they share `localStorage`. Two tools that use the same storage key would see each other's data.
- It cannot send data to the internet: the page is served with `connect-src 'self'`. A tool that loads libraries from a CDN still works (scripts are not blocked) but cannot call online APIs.

### script: a command-line program

```json
{
  "name": "XML splitter",
  "kind": "script",
  "command": [
    "python", "{tool_dir}/split_xml.py", "{input_xml}", "-o", "{work}/parts",
    {"if": "max_bytes", "args": ["-m", "{max_bytes}"]}
  ],
  "python_packages": [],
  "inputs": [
    {"id": "input_xml", "label": "XML file to split", "type": "file", "accept": ".xml"},
    {"id": "max_bytes", "label": "Maximum bytes per part", "type": "number", "optional": true}
  ],
  "timeout_seconds": 600
}
```

- QA Companion shows a form for `inputs`, runs `command` in a fresh work folder, and shows the exit code, the program's output and the files it wrote, each downloadable (or all as a zip).
- `command` is a list of arguments; it is **never passed to a shell**. Each value you type fills one argument, so characters like `;` or `|` are plain text.
- Placeholders: `{tool_dir}` (the tool's folder), `{work}` (this run's work folder, also the current directory), and `{<input id>}`.
- `{"if": "<input id>", "args": [...]}` adds those arguments only when that input is filled in.
- `"python"` as the program runs through `uv` with the packages in `python_packages` (downloaded once, then cached; needs internet the first time). Use a full path such as `"/home/you/venv/bin/python"` to use your own environment instead.
- Input types: `file` (uploaded into the work folder; `accept` filters the picker; `save_as` gives it the exact name the program expects), `folder` (a path on this computer, read where it is, not copied), `text`, `number`, `select` (with `options`). `optional` and `default` are allowed on all.
- `timeout_seconds`: 5 to 3600 (default 600). The program and its children are stopped when it runs out.
- Runs are kept in `my-tools-runs/` next to `my-tools/` and deleted after 7 days. Running again removes the previous run.

### server: a tool with its own local web server

```json
{
  "name": "PHP demo page",
  "kind": "server",
  "requires": ["php"],
  "command": ["php", "-S", "127.0.0.1:{port}", "-t", "{tool_dir}"],
  "port": 8771,
  "path": "/demo.php",
  "notes": "Needs PHP: sudo apt install php-cli"
}
```

- **Start** runs `command` (in `cwd`, or the tool folder) and waits up to 30 seconds for `port` to answer; the tool then shows in the Toolbox and in its own window. **Stop** stops it. If it exits at once, the last lines of its log are shown.
- If something already answers on `port` (you started it yourself), QA Companion uses it and will not stop it.
- Servers it started are stopped when QA Companion stops. Logs: `my-tools-runs/servers/<tool-id>.log`.
- `cwd` may start with `~`. Make the server listen on `127.0.0.1` so other devices cannot reach it.

## Other fields

- `description`: one line under the title. `notes`: shown in a box (what to install, where paths must point).
- `requires`: programs that must be installed; the tool is marked "(needs attention)" until they are.

## What QA Companion does not do

- It does not check what your tools do with your data. A server tool, or a script, runs with your user's permissions and can reach the network like any program you start yourself. Only page tools are kept off the network.
- It does not update, install or back up your tools. Backups made in Settings cover the database and attachments, not `my-tools/`; copy that folder yourself.
