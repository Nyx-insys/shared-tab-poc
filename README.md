# Relay

[Open B4.0](https://nyx-insys.github.io/shared-tab-poc/b40.html) · [Open B3.9](https://nyx-insys.github.io/shared-tab-poc/b39.html) · [Open B3.8](https://nyx-insys.github.io/shared-tab-poc/b38.html) · [Open B3.7](https://nyx-insys.github.io/shared-tab-poc/b37.html) · [Open B3.6](https://nyx-insys.github.io/shared-tab-poc/b36.html) · [Run the two-input handoff check](https://nyx-insys.github.io/shared-tab-poc/)

## B4.0

Open **B4.0** in desktop Chromium, choose the complete Host ZIP, select **Navy Lake · Agent blue** and follow the shared setup below. The human plays red. For the opposite seats, choose **Agent red**.

### Save and resume with ChatGPT Library

**Before a break** ask ChatGPT to save VMO to Library while the cloud tab is still open. Wait for a settled turn and choose **Export saves**. The button downloads the in-game files at their last checkpoint. For a numbered Continue slot in manual Free Battle, use **System → Return to Title → Save**, choose an empty slot and wait for the title before exporting.

**Wait for Library confirmation.** A download alone lives on the browser's computer. The page has no network or Library access. In a ChatGPT-controlled cloud tab the agent can capture the download, compare its size and SHA-256 with the displayed receipt and save the ZIP as a new private file alongside the Host. Keep earlier backups. With a separate desktop browser, upload the downloaded ZIP yourself.

**To resume** ask ChatGPT to reopen VMO from the saved ZIP. In a fresh B4.0 tab, select the original Host, then the desired ZIP under **Restore save**. Wait for verification, select **Open player → Start** and press Enter at the CD notice.

- For battle recovery (`SV080.DAT`), answer **Yes** when asked to play the battle again.
- For a Continue slot, choose **Load Data → Yes** at the title, select the slot and choose **OK**. VMO can consume the in-game copy. The saved ZIP remains intact.

Restoring selects the matching Stock or Portable edition and English setting. Corrected saves require the updated Host. **Clear save** returns to a new game. Restored games use manual controls because agent approval depends on witnessing a new match. Pending moves, menus and input permissions expire with the tab.

Each timestamped `VMO-save-*.zip` contains only the edition settings and `SAVE/SVnnn.DAT` files. Use your own unmodified exports. The player checks the ZIP structure, sizes and CRCs before starting. It never merges a save into a running match. Run `node check-saves40.mjs` for offline save tests.

### Performance controls

Click the FPS counter during a match. **Close** returns to the same board. The counter shows changed images picked up by the browser. No interpolation, time scaling, frame cap or intentional frame skipping is applied.

- **SIMD scan** compares 16 XRGB pixels at a time at the start of Boxedwine's software presentation routine. Unchanged groups require no write. If the entire image is unchanged, the presenter returns without a canvas update. Changed groups are converted to RGBA in a private buffer. The scan reads the original WebAssembly memory directly and writes only to the display cache. The first image and resizes refresh the whole cache. If multiple memories or SIMD are unavailable, B3.9's JavaScript comparison remains usable.
- **Input priority** raises the priority of the next Boxedwine step after a real input. The step returns to normal priority before running. A hidden document holds the next step until visible again. Switching this off restores the B3.9 private queue. The same queue is the fallback when prioritized tasks are unavailable.
- **Game sound** is on by default. Aligned samples are copied to the ring buffer in one or two runs. The 10 ms maintenance timer stops when the last audio device closes. For a separate silent session, clear **Game sound** before opening the player. This disables Boxedwine audio at launch. It cannot be changed during a match. The CD audio notice can still appear.
- **Compare modes** tests the B3.9 scan and queue, each new feature separately, then the combined configuration in two mirrored passes. The eight segments each warm up for 0.5 s and measure for 4 s. All use the same B4.0 audio handling, turn checker and scene. The test restores the previous settings on completion or cancellation. Changing turns, closing the panel or hiding the tab cancels the run.

Keep the board and input pattern consistent. A cursor moving across a still map can raise the FPS count. Check camera motion separately. Raw/s counts every emulator image, RGB/s counts images with changed pixels, and rAF/s counts browser animation callbacks. Scan ms is the mean scan and conversion time per emulator image. P95 ms measures long gaps between updated browser frames. These measurements exclude the stream to your device.

### Compatibility and tests

B4.0 uses b38.css, display38.js, engine39.js and turns39.js from the previous releases. Only b40.html is in the new isolation worker's scope. A transient MP read during map creation can be retried before the first confirmed position. Delivery and actor checks still apply. No game action is retried.

Run `node check40.mjs` with Node 24 for pixel, audio and scheduling regression tests. The tests need no Host. The browser loads the small compiled scan from scan40.js to keep network connections disabled. To reproduce it, run `node build40.mjs /path/to/wat2wasm` using WABT 1.0.39. Only the supplied scan40.wat source is compiled.

## Shared setup for B4.0, B3.9 and B3.8

Run the existing Host in a single desktop Chromium tab. Use **B4.0**, **B3.9** or **B3.8** with the updated B3.5b Host or the original B3.5 Host. The two earlier launchers accept only the original.

1. Open the player link in a top-level browser tab. Wait for **Secure · Isolated · Shared memory available**. The first visit reloads automatically to enable isolation.
2. Choose the complete Host ZIP. The updated package (137,912,754 bytes) enables English corrections by default. Clear the box to use the original game text. The earlier package (137,896,417 bytes) uses the original text. Both size and SHA-256 must match. The small update ZIP or a repacked folder cannot be loaded directly.
3. Choose a seat and select **Open player**, then **Start**. Press Enter at the CD audio warning, wait for the story illustration with text, then click once. Select **Free Battle**.
4. For shared play, choose **Navy Lake**. Keep Estana on User, set Algiros to User and select **Ready · both User**. Keep this tab open. Stop, reload and closing the tab end the session.

### Sharing a turn

Use **Navy Lake · Agent blue** for a human playing red, or **Navy Lake · Agent red** for a human playing blue. Both seats must be set to User inside the game.

- **Your turn** hides the entire agent panel. Click the unit under the yellow arrow, then its own tile to stay or a reachable tile to move. Use the game's command menu. Right-click cancels a selection where the game allows it. If the same side acts again, keep playing.
- **Agent turn** restores the panel after the next actor has been checked against the game screen. Return control of the **same tab** to the agent. A new tab or reload starts a different session.
- The agent verifies the current actor, selects **Enable agent**, previews an action, then presses the matching outlined Commit once. Check for the corresponding confirmed receipt before proceeding. Direct clicks are reserved for the human side.
- If a read fails during an outstanding action, B3.9 clears the stability count and allows up to 30 more reads within three seconds. The map can briefly show the previous range without a hover highlight. If only the list of available tiles changes, the checker waits for the next stage. It never repeats the press. Conflicting evidence still stops control.
- Window changes clear a pending preview. The agent must wait for a stable position and enable the current actor again. There is no automatic retry. If a delivered press is uncertain, stop and inspect the result.

This is a Navy Lake test with partial agent commands and board recognition. Keep the in-game windows in their default positions. Actions played by the human do not generate agent receipts. Newly encountered summons can be listed as Unknown Natial. The launcher adapts the verified Host in tab memory. It leaves the original archive untouched.

### B3.9 performance controls

Click the **FPS counter** to open the performance window. Click **Close** to return to the map. Both switches start on in the standard player.

- **Block scan** checks the RGB values of eight adjacent pixels together. It only converts changed pixels in groups that differ. A change of just one color bit is enough. The original scalar scan handles first frames and odd widths.
- **Private queue** schedules each immediate Boxedwine step on a dedicated MessageChannel. It leaves timers, game speed and the original Emscripten runner intact. When the browser reports a hidden document, the queue holds the next step and resumes once on return. A browser without this feature uses the original scheduler.
- **Compare modes** runs the four combinations twice in mirrored order. Each segment warms up for half a second, then samples for four seconds. The test takes about 36 seconds. Keep the same tab visible and use the same scene. The game continues to run. The test sends no game commands. Closing the window, switching turns between human and agent, cancelling, or hiding the document ends the comparison and restores the previous settings.

The **B3.8 path** row uses the old scalar scan and the original immediate queue in the same running B3.9 tab. **Pixels only** and **Queue only** change one setting at a time. **Both** combines the new paths. Raw/s includes repeated emulator images. RGB/s counts images with actual pixel changes before browser sampling. rAF/s counts browser animation callbacks, including callbacks that see no new image. The stream reaching your device can run at a different rate. Scan ms averages the comparison and color conversion time per image. P95 ms reports the 95th percentile of gaps between browser frames with a changed game image. A lower gap generally feels smoother. Individual samples vary with the scene and available CPU. The numbers exclude the remote video stream.

### Rendering and turn checks

**Skip unchanged pixels** is enabled by default. The software renderer compares the pixels of each new frame, skips duplicates, and updates the rectangle containing changed pixels. Clear this option before opening the player to use the original renderer. The active seat is checked without copying the screen on each human turn. When play passes to the agent, four matching observations using the rendered image and game state are required before the panel returns.

- **FPS** counts browser animation frames that received a changed game image during the last second. A static menu can read zero. With pixel skipping disabled, updates may include repeated images.
- **ms** measures time from the latest accepted game press to the next browser frame with an update. An unrelated animation may arrive first. This excludes stream transmission, decoding and the remote display.
- On your turn, you can try **System → Customize → Stop background animation** to keep unit animations while reducing background activity. Keep the game windows in their original layout.

### Archive handling

The ZIP stays in the browser running this tab. This repository contains the launchers, browser adapters and isolation workers. It contains no game, emulator or correction payload. The updated Host includes browser-readable correction data generated from its B3.5b Python patch. The player verifies the corrected executable and map data before starting. Original files in the archive are preserved. Changes stay in memory until you [export saves in B4.0](#save-and-resume-with-chatgpt-library). A remote browser needs its own copy of the ZIP.

If a chooser has a transfer limit, split the archive into consecutive raw slices named host-000.part, host-001.part and so on. Select the parts together or individually. Reload to clear pending parts.

### Other modes

**Stock VS** and **Portable VS** support manual play, and **Read-only trace** adds observations without agent input. Portable VS replaces slots 048–051 in memory.

### B3.6 modes

- **Navy Lake · Agent blue or red** uses the original guarded controls. Choose Navy Lake, keep Estana on User and set Algiros to User. Select **Ready · both User**. At the first turn, check blue u1, revision 1, zero deliveries and 120/120 MP. Enable the active side for this turn. Preview one action, check actor, destination and cost, then click its outlined Commit once. Wait for a matching confirmed receipt. A new turn needs fresh approval. The action list and board coverage are partial.
- **Stock VS · Manual** uses the original game controls. **Portable VS** replaces slots 048–051 in memory for manual play. **Stock VS · Read-only trace** adds observation without the agent panel.
- In guarded mode keep the tab focused and the viewport stable. Losing focus, resizing, or an observation gap may stop the controls. Stop on any ambiguous receipt. Never repeat an uncertain press. For unrestricted mouse play choose a manual mode.

### Hosting

Serve the repository root over HTTPS or localhost. Open b40.html, b39.html, b38.html, b37.html or b36.html directly. B3.9 reuses b38.css and display38.js. Keep both files in place. Each launcher has its own isolation worker. The root handoff demo has no shared state with the launchers.


### Regression checks

Run `node check39.mjs` from the repository root with Node 24. This offline check compares the two renderers on synthetic frames, validates both runtime patches, and checks pause, resume, fallback, context restoration and resizing. The Host is only needed for a game session.
