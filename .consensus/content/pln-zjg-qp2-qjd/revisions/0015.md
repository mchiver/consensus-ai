# basic-script

The BASIC engine of WebStarter becomes a project of its own, in the repository `basic-script`, so that WebStarter, Consensus and any other codebase can use it. This plan says what is moved, what has to change for the engine to stand alone, and what has to be added to it for the Plugins plan.

The work is done in two repositories, and neither is this one: `basic-script`, which is new and empty, and WebStarter.

## What there is today

All of it is in WebStarter, version 0.7.0.

- **The engine:** nine files in `lang/basic`, about 10,000 lines: the lexer, the parser, the built-in functions, classes, the compiler, the boundary to the host, objects, and the virtual machine. It uses nothing of WebStarter, of a browser or of Node. Each file is a plain browser script that adds to one global object, `WSBasic`, and the files are loaded in a fixed order.
- **For editors:** five more files in the same folder (`outline`, `help`, `assist`, `writing`, `design`). They say what an editor can tell about a program while it is written, and how a form designer changes a Page or Control block. Programs run without them.
- **Tests:**
  - 21 test files and three helpers in `tests/basic`, with 1,275 small programs and the output each must give.
  - Two test files for the editor files, in `tests/unit`.
  - One page and its scenarios in `tests/browser`, which run the engine in a real browser.
- **Documents:** three specifications, the implementation notes, and the language reference (`docs/language.md`, about 4,500 lines). The reference is one document for two things: the language, and WebStarter's pages, controls and application objects. Its examples are run by the tests.
- **A command-line runner:** `tools/basic.js`.
- **Who uses it in WebStarter:** three plugins load the files by their path (`script.basic`, `page.code`, and the Studio's `page.design`), and three tools know the folder `lang` (the Dev server, the export, the list of applications).

## What changes so that it stands alone

- **A package.** `basic-script` gets a `package.json` with a name and a version, its own tests (`node --test`), its own readme, and the line-ending rules the test programs need. It has no dependency.
- **The language alone.** The nine files of the engine move, and nothing else. The five editor files, `design` among them, stay in WebStarter with their tests, until a studio is built as a project of its own. They use six functions of the engine (`lex`, `parse`, `compile`, `builtins`, `keywords`, `isKeyword`) and what those return, so the package counts these as part of what it offers and does not change them lightly. Page and Control blocks remain part of the language, since the engine reads them. What draws them stays in WebStarter.
- **A new name.** The engine is called `BasicScript` in code and in its messages, in place of `WSBasic` and "WebStarter BASIC". The name is changed in step 1, after the tests have passed with the files unchanged, as a commit of its own. WebStarter then changes once, in step 2.
- **The files move as they are.** Nothing in them is changed by the move, so that the tests they came with prove the move. Their history is not carried over: the first commit names the WebStarter commit they were taken from.
- **Two ways in.**
  - A browser loads the files as plain scripts, in order, as today.
  - Node gets one entry, `require( 'basic-script' )`. It loads the same files into a closed space of their own and hands back the engine. Nothing is put on Node's globals, and the engine's files cannot see Node.
  - The list of the files and their order is written once and read by both. Today it is written in four places.
- **The language reference is split.** What is about the language moves with the engine. What is about pages, controls and the application stays in WebStarter as a document of its own. The tests that run the examples are split along the same line.
- **How a codebase takes it.** As a package taken straight from the git repository, at a version: one line in its `package.json`. Nothing is published to a registry. Consensus then requires it. WebStarter runs without npm, so it copies the files into its `vendor` folder with the step it already has for its libraries, and commits the copies.
- **WebStarter takes the engine from the repository,** and the nine files are removed from its folder `lang/basic`. The five editor files stay there. Its plugins and tools that load the engine point at the new place. Nothing else of WebStarter changes, and its tests and its export must pass as before.

## What Plugins needs of it

The Plugins plan (in Drafts) settles that a plugin's code is BASIC script run inside Consensus, that a script may refuse a moment, and that reaching the machine or the internet is the engine's to offer and to gate.

**What the engine already does.** Tried in Node on 2026-12-20, with the engine as it is in WebStarter:

- Several files are one program, and see each other's procedures, classes and public variables. Two programs see nothing of each other.
- A procedure is called by its name if it is there, with values handed to it, and its result comes back.
- A script is stopped at a limit of statements, and cannot trap that. Endless recursion and a runaway string end in errors of their own.
- A script cannot name Node, and the names by which JavaScript is usually escaped (`constructor`, `prototype`) are hidden from it.
- An error says which script and which line.

**What is missing.** Six things:

1. **A limit on time, for each call.** Today a runtime has one limit of statements, counted for each call apart, and a host may stop everything from outside. There is no limit of time, so a script that waits on its host waits for ever. Each call gets a limit of time, a host may set both limits for one call, and a script cannot trap either.
2. **Read-only handing.** Today a script can change a plain object it is handed. A function inside a handed object is called when it is read, and whatever it returns is the script's to use. The engine gets a way for a host to hand a value as data: copied, with nothing in it that can be changed or called. The readme says it plainly: what a host hands a script is what the script has.
3. **The walls tested.** A test file that tries to get out of a script by every way that can be thought of: the hidden names, errors and their causes, promises, and every kind of value that crosses the boundary. Then one reading of the boundary by someone looking for a way out.
4. **Access to the machine and the internet** is no part of the language. Three objects, `Files`, `Programs` and `Web`, are kept in a repository of their own, `basic-script-access`, which a host takes if it wants them:

   ```vb
   text = Files.Read("notes.txt")
   Files.Write "notes.txt", text
   result = Programs.Run("git status")
   page = Web.Get("https://example.com/")
   Web.Post "https://example.com/hook", text
   ```

   Visual Basic's own file statements stay refused, as they are today. The language ships none of this, so a host with no use for it (a spreadsheet, say) cannot turn it on by mistake. More kinds of access (a database, mail) may be added to that repository later, each on the owner's word. Files and programs need Node. Web addresses work in a browser too.
5. **The gate.** The engine carries the question and nothing more: an object that acts outside asks the engine first, the engine asks its host, and the script waits for the answer.
   - The host is told the kind of act (reading a file, writing a file, running a program, sending to an address), its target (the path, the command, the address), and the script and line it comes from.
   - The host answers yes or no, at once or later.
   - On no, the act fails with Visual Basic's error 70, Permission denied, which a script can trap.
   - A host that gives the engine no gate has none, and everything proceeds. `basic-script-access` does not hand its objects to such a host.
   - What the person is shown and may answer ("this time", "always") is the host's.
   - The engine remembers nothing. How fine the question is, and how long an answer holds, is the host's. For Consensus that is the Plugins plan's.
6. **The reference says all of this:** the limits, the access and the gate.

## Steps

Four steps, each built on the owner's word. Commits in `basic-script` and in WebStarter are the owner's.

1. **The move.** The files, their tests, their documents and the runner in `basic-script`, with the package, the entry for Node and the readme. Every test passes there, first with the files unchanged and then under the new name. WebStarter is not touched.
2. **WebStarter takes it.** WebStarter uses the engine from the repository and its own copy of the nine files is removed. The editor files stay where they are. Its tests and its export pass.
3. **Limits and walls.** Items 1 to 3 above. After this step the first step of Plugins can be built.
4. **Access and the gate.** Items 4 to 6 above. After this step the second step of Plugins can be built.

## Not in this plan

- **Forms, a designer and a studio.** `basic-script` is the language and nothing more. A studio may be a project of its own later.
- **A limit on memory.** A script can still use a great deal of it within its limits of statements and time.
- **A debugger, and other script languages.** They are WebStarter's later work.
- **Using the engine in Consensus.** That is the Plugins plan.

## Decided by the agent

- The move changes no file of the engine. Changes come after the tests have passed in the new place.
- The history of the files stays in WebStarter.
- Node gets the engine through `index.js`, which runs the nine files without adding anything to the globals of the program. They run in the program's own space, not in a closed one. A closed space was tried at the move: 121 of the 1,867 tests failed, because the arrays and errors the engine gives back were then of another kind than the host's, and objects a host hands over were read differently. It also walled off little, since every object a host hands to a script comes from the host's side. Weighed again in step 3: it stays so. The walls are held where a script names a member, and a closed space would only make every object of the host one of another kind, which the engine had to learn to read safely in any case.
- The repository holds `engine` (the nine files), `bin` (the runner), `docs`, `tests` and `index.js`. A codebase that takes the package gets all but the tests, and of the tests the conformance programs.
- The tests reach the engine through `index.js`, so what is tested is what a codebase gets.
- The browser tests need Playwright, the package's one development dependency. It has no other dependency.
- The language reference speaks of the host, the program that runs the scripts, where it spoke of the application. Its two sections on pages and on what scripts see of the application stayed in WebStarter, which keeps the whole document until step 2.
- The engine says the same version as the package, and a test holds the two together.
- A version is a tag in the repository, `v` and the number. The first is `v0.9.0`.
- WebStarter names the package among its development dependencies and copies the nine files to `vendor/basic-script/`, which its plugins and its tests load. The engine's tests, runner and documents are no longer in WebStarter. The package hands over the conformance programs too, the programs alone without what each must print, and the tests of WebStarter's code formatter read them from there. WebStarter keeps no copy.
- WebStarter's `docs/language.md` keeps pages, controls and what scripts see of the application, and links to the package's reference for the language.
- The version is 0.9.0 at the move, 0.10.0 with the limit of time and the conformance programs, and 1.0.0 when the walls have been tested. A codebase names the version it takes.
- The gate is `host.allow( act )` of the Runtime, with `act = { kind, target, script, line }`, and the kinds are `file.read`, `file.write`, `program.run` and `web.send`. Only the answer true allows. The engine asks every time and remembers nothing: remembering an answer is the host's.
- The access objects are `Files.Read` and `Files.Write`, `Programs.Run`, `Web.Get` and `Web.Post`. A host installs the ones it chooses. In a browser only `Web` exists. They were built inside `basic-script` as version 1.1.0 and moved out the same day.
- `basic-script-access` is handed the engine by the host and has no dependency of its own. It begins at version 0.1.0.
- Both repositories are public and MIT, the owner's word.
- The time a script waits for the gate's answer does not count against its limit of time.
- `Files` does not confine a script to a folder: the gate is told the whole path and the host's answer confines. `Web` asks again for each address an answer points on to.
- A host's own objects go behind the same gate with `runtime.ask( kind, target )`.
- The version with the gate is 1.1.0, and without the access objects 1.2.0, the owner's choice of number.
- A limit of time is `maxMs`, and its error is 1002. A call or a run may bring its own `maxSteps` and `maxMs`.
- Read-only handing is `BasicScript.data( value )`: a frozen copy without functions. A script that writes to it gets error 440.
- The reading of the boundary found four things, all repaired and tested: an object of another JavaScript realm showed what every object inherits; a function showed its caller; the name `constructor` reached into the member tables of `Collection`, `Dictionary` and `Err`; and the table of hidden names did not hold `__proto__`, which was hidden only because it begins with an underscore. None of them was a way out. The reading covered the boundary file whole and every place that calls it, not every line of the engine.
- A refused act is error 70. A host with no answer refuses.
- The engine keeps no answers. Remembering is the host's.
