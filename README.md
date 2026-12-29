# Relay

[Open B3.7](https://nyx-insys.github.io/shared-tab-poc/b37.html) · [Open B3.6](https://nyx-insys.github.io/shared-tab-poc/b36.html) · [Run the two-input handoff check](https://nyx-insys.github.io/shared-tab-poc/)

## B3.7

Use **Navy Lake · Agent blue** for a human playing red, or **Navy Lake · Agent red** for a human playing blue. Both seats must be set to User inside the game.

- **Your turn** hides the entire agent panel. Click the unit under the yellow arrow, then its own tile to stay or a reachable tile to move. Use the game's command menu. Right-click cancels a selection where the game allows it. If the same side acts again, keep playing.
- **Agent turn** restores the panel after the next actor has been checked against the game screen. Return control of the **same tab** to the agent. A new tab or reload starts a different session.
- The agent verifies the current actor, selects **Enable agent**, previews an action, then presses the matching outlined Commit once. Check for the corresponding confirmed receipt before proceeding. Direct clicks are reserved for the human side.
- Window changes clear a pending preview. The agent must wait for a stable position and enable the current actor again. There is no automatic retry. If a delivered press is uncertain, stop and inspect the result.

This is a Navy Lake test with partial agent commands and board recognition. Keep the in-game windows in their default positions. Actions played by the human do not generate agent receipts. Newly encountered summons can be listed as Unknown Natial. The launcher adapts the verified Host in tab memory. It leaves the original archive untouched.

### Starting either version

The launcher runs an existing B3.5 Host bundle in a single browser tab. This repository contains the loader and isolation worker. Bring your own unmodified Host archive. No Python server, account, download service or tunnel is needed to play.

1. Open the player link directly in a recent desktop Chromium tab. A service worker sets the isolation headers on the first reload. Wait for **Secure · Isolated · Shared memory available**.
2. Select the original Host ZIP (137,896,417 bytes). File selection is local to the browser running this page. In a remote browser the file must be available to that remote browser. The page checks SHA-256 before parsing the archive or executing its scripts. Repacked ZIPs, saves, individual executables and other editions will fail verification.
3. Choose a mode and select **Open player**, then **Start**. Press Enter on the CD audio warning, wait through the logo and click once when the illustrated story text appears. Select **Free Battle**.
4. Keep this same tab open. **Stop**, reload or closing the tab ends the session. A fresh launch needs the archive again.

### B3.6 modes

- **Navy Lake · Agent blue or red** uses the original guarded controls. Choose Navy Lake, keep Estana on User and set Algiros to User. Select **Ready · both User**. At the first turn, check blue u1, revision 1, zero deliveries and 120/120 MP. Enable the active side for this turn. Preview one action, check actor, destination and cost, then click its outlined Commit once. Wait for a matching confirmed receipt. A new turn needs fresh approval. The action list and board coverage are partial.
- **Stock VS · Manual** uses the original game controls. **Portable VS** replaces slots 048–051 in memory for manual play. **Stock VS · Read-only trace** adds observation without the agent panel.
- In guarded mode keep the tab focused and the viewport stable. Losing focus, resizing, or an observation gap may stop the controls. Stop on any ambiguous receipt. Never repeat an uncertain press. For unrestricted mouse play choose a manual mode.

### Archive handling

The browser reuses the supplied runtime, launch scripts and compressed game entries. The layout matches the fingerprint of this one pinned build. Game and runtime files stay out of the repository. The page uses a file input with no form submission. Its content policy blocks network connections through fetch, XHR and WebSocket. Once loaded, the emulator reads its archives from memory. The isolation worker handles only navigations to the launcher. There is no save synchronization.

If a browser file chooser has a per-transfer limit, the loader also accepts consecutive raw slices named host-000.part, host-001.part and so on. Select the parts together or individually. The complete reassembled file must pass the same byte count and digest. Reload to clear pending parts.

### Hosting

Publish these files unchanged together at one HTTPS path, or serve this directory on localhost. Use the explicit b37.html or b36.html path. Both use b36.css. Each launcher has its own isolation worker. The separate handoff demo at the repository root remains independent. Its tab code is local to that page load. It does not synchronize sessions across devices.
