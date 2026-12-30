# basic-script NPM

We need to publish these projects on NPM:
- `basic-script` to `@mchiver/basic-script`
- `basic-script-access` to `@mchiver/basic-script-access`

Then the `WebStarter` and `Consensus` projects need to be updated to use the NPM packages.


## Where it stands

- Both packages are marked `private` in their `package.json`, so npm refuses to publish either as it is.
- Both are named without a scope. Nothing was ever published under the old names, so there is nothing on npm to retire.
- The hosts install them from GitHub by tag: WebStarter `github:mchiver/basic-script#v1.2.0`; Consensus the tag archives of `v1.2.0` and `v0.1.0`. `basic-script-access` installs the engine the same way, for its tests only.
- `basic-script` would publish 1,294 files, 315 KB packed and 1.06 MB unpacked. 396 KB of that is the conformance programs. `basic-script-access` would publish 7 files, 8 KB packed.
- Whether the scope `@mchiver` exists on npm, and who holds it, is not checked.


## Steps

Both packages first appear on npm as 0.1.0. The engine's numbers ran ahead to 1.2.0 too early and begin again; the old tags go, so that the repositories say the same as npm.

The order is the owner's: the tags first, then the hosts repaired, then the publish. Each step is built, tested and shown before its commit, tag, push or publish, and each of those waits for the owner's word.

From the removal of the old tags in step 2 until steps 4 and 5 are done, a fresh `npm install` of WebStarter or Consensus can fail, because they name tags that are gone. What is already installed keeps running. The owner accepted this.

### 1. The scope

The owner confirms that the scope `@mchiver` is theirs on npm (a user or an organisation of that name) and that the login used for publishing may publish to it. It is needed before step 6; the steps before it do not touch npm.

### 2. The engine: @mchiver/basic-script 0.1.0, and its tags

- `package.json`: the name `@mchiver/basic-script`, the version `0.1.0`, `private` removed, `publishConfig` with `access: public` (a scoped package is private on npm unless it says so), and `repository`, `homepage` and `keywords` so the page on npm points home.
- The command stays `basic-script`, so `npx @mchiver/basic-script file.bas` runs it and an installed copy is still called `basic-script`.
- The Readme and the documents name the scoped package and `npm install @mchiver/basic-script`. The Readme says in one line that the numbering began again at 0.1.0.
- What the package ships: the engine, the command and the documents of the language. The conformance programs stay in the repository, and so does the document on the designer. The package no longer offers `PROGRAMS`; the repository's own tests find the programs by their folder.
- Checked by: the tests of the repository, then `npm pack`, the packed file installed into an empty folder, and a script run there through `require` and through the command.
- Committed and pushed. Then the five old tags (`v0.9.0`, `v0.10.0`, `v1.0.0`, `v1.1.0`, `v1.2.0`) are removed, here and on GitHub, and `v0.1.0` is put on the new commit and pushed. Each tag is listed with its commit before it goes, so any could be put back.
- The rename is done here and not at the publish, so that the commit tagged `v0.1.0` is the very one that is published.
- **Built** (2026-12-21): commit `8088975`, tagged `v0.1.0` and pushed. The package is 18 files, 176 KB packed. The tags removed, each with the commit it was on: `v0.9.0` `38ee331`, `v0.10.0` `8728f9d`, `v1.0.0` `cfbaae5`, `v1.1.0` `9f5baee`, `v1.2.0` `4b0597d`.

### 3. The access objects: @mchiver/basic-script-access 0.1.0, and its tag

- `package.json`: the name `@mchiver/basic-script-access`, the version stays `0.1.0`, `private` removed, `publishConfig` with `access: public`, `repository`, `homepage` and `keywords`.
- It is still handed the engine and never requires it. It declares the engine as a peer dependency: `@mchiver/basic-script`, "0.1.x". Below 1.0.0 npm takes a step of the middle number as breaking, so each such step of the engine needs a release of this package too.
- Its tests install the engine from the engine's new tag `v0.1.0`, until npm holds it.
- The Readme, the document and the error sentence that names the two packages use the scoped names.
- Checked the same way as step 2, with the packed engine beside it.
- Committed and pushed. Then the tag `v0.1.0` is moved to the new commit, by a forced push of that one tag; its old commit is noted first.
- **Built** (2026-12-21): commit `dc7d562`, pushed, and the tag `v0.1.0` moved to it from `6e37bd6`. The package is 7 files, 8 KB packed.

### 4. WebStarter repaired

- `package.json` depends on `@mchiver/basic-script`, from the tag `v0.1.0` on GitHub for now.
- `tools/vendor.js` copies the engine from `node_modules/@mchiver/basic-script`; the folder it copies to, `vendor/basic-script/`, keeps its name, so no page changes.
- The test that formats every conformance program is removed, since the package no longer brings them. Formatting stays proven over WebStarter's own scripts, which are far fewer than the 1,275 programs.
- Checked by: `npm install`, the vendor tool, and the tests, with the two tests that already fail named as such.
- **Built** (2026-12-21), commit `7692358`, pushed: 299 of 300 unit tests pass. The one that fails, "formatting changes nothing that a program does: the sample and the Studio, in every layout", failed the same way before the change. The browser scenarios were not run.

### 5. Consensus repaired

- `package.json` depends on `@mchiver/basic-script` and `@mchiver/basic-script-access`, each from its tag `v0.1.0` on GitHub for now.
- `src/Plugins.js` requires the scoped names. The guide page Plugins and the guide for plugin authors name them.
- Checked by: `npm install`, the plugin tests, and a plugin turned on in the Sidecar.
- Recorded in the document Changes.
- **Built** (2026-12-21), commit `a081f02`, pushed: the 35 tests of the plugin files and of the operations pass. The plugin in the running Sidecar is not tried yet; it needs a restart first.

### 6. Publishing

- Nothing is committed to either package between its tag and its publish. Each is packed once more and what it ships is listed.
- The engine first, then the access package. The owner publishes each from their own terminal, at the commit tagged `v0.1.0`, with the one command they are given. No credential for npm is kept for the agent or at GitHub.
- After each: `npm view` shows the version, and an install by name into an empty folder runs a script.
- **Done** (2026-12-21): the owner published both. npm shows `@mchiver/basic-script` 0.1.0 (18 files) and `@mchiver/basic-script-access` 0.1.0 (7 files, the engine as its peer at 0.1.x). Installing the access package alone by name into an empty folder brought the engine with it; a script there read a file through the gate, was refused a write, and ran through the command. The packages answered on the registry some three minutes after the publish.

### 7. The hosts name npm

- WebStarter, Consensus and the tests of the access package change their dependency from the GitHub tag to the exact version `0.1.0` on npm. No code changes; the lock files do.
- Checked by: `npm install` and the same tests as in steps 3, 4 and 5.
- **Built** (2026-12-21), committed and pushed (the access package `3307a9b`, WebStarter `86eac0e`, Consensus `b5028cf`): in all three the lock file holds the registry's address. The access package 17 of 17 tests, WebStarter 299 of 300 (the same one fails as before the plan), Consensus the 35 plugin and operation tests. npm kept the GitHub address in a lock file when only the line in `package.json` changed, so the lock entries were removed first and resolved anew.


## Decided without a thread

Small matters, each changed by a word in chat.

- From here on a tag and the version on npm of the same number are the same commit; the Readmes name npm only.
- The hosts pin exact versions, as they pin exact tags today.
- The command keeps the name `basic-script`.
- The licence stays MIT; the file `license.md` ships as it does now.
