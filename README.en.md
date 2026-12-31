# PinBridge · Connector checks for JLCEDA Pro

[中文](README.md) · [PCB generation and continuity demo · 02:22](https://fngjuny.github.io/PinBridge/demo/?v=pcb) · [Multi-model demo](https://fngjuny.github.io/PinBridge/demo/?v=agent) · [Release history](CHANGELOG.md)

PinBridge compares connectors across two boards. An optional model selects candidates from a natural-language request. Local rules cross-check pin roles, power labels and ambiguous connections. After review, PinBridge can generate an independent adapter schematic and a two-layer board using eligible single-row project footprints or generic 2.54 mm headers. Review-only boards block Gerber export. The paired Agent checks schematic connectivity, PCB copper and both DRC results.

[Watch Codex and local Qwen3 · 04:31](https://fngjuny.github.io/PinBridge/demo/?v=dual) · [Download MP4](https://github.com/fngjuny/PinBridge/releases/download/v0.10.0-eda/dual-0100.mp4) · [Chinese subtitles](https://github.com/fngjuny/PinBridge/releases/download/v0.10.0-eda/dual-0100.srt). Archived Codex footage and a new Qwen3 panel run show model selection, a failed first scan, two decisions, and local DRC repair on the same public example.

[Watch 0.10.0 · AI decisions and DRC repair · 03:03](https://fngjuny.github.io/PinBridge/demo/?v=repair) · [Download the fault reproduction kit](https://github.com/fngjuny/PinBridge/releases/download/v0.10.0-eda/Demo-0100.zip). Chinese narration and captions. Real Codex and JLCEDA checks on a public example with two deliberately injected faults.

[Watch the 0.9.0 footprint and PCB layer walkthrough · 02:17](https://fngjuny.github.io/PinBridge/demo/?v=pads) · [Four-pin demo files](https://github.com/fngjuny/PinBridge/releases/download/v0.9.0-eda/Demo-090.zip). The video uses synthetic connectors, real EDA checks on the generated adapter, and simulated source warnings and errors.

In 0.10.0, follow-up constraints can narrow the permitted wiring options. Explicit opt-in enables an automatic adapter build for one turn. To reproduce recovery, run `node tools/repair-demo.js` from source. Add `--live` with JLCEDA Pro configured to check the faulty and restored copies. Recovery only restores missing or shortened traces and missing vias from the generated baseline. [Public test evidence](docs/验收.md).

[0.10.0 model comparison](docs/models.md) · [Raw evidence](evidence/models/0.10.0). Codex and local Qwen3-4B-Instruct-2507 both selected P2 → J9 in full mode. The local checks confirmed all six paths and both EDA DRC results. Qwen3 needed a server-side template on this CPU. The default run timed out.

## Try the six-pin example

1. Download the [0.10.0 extension and Windows Agent](https://github.com/fngjuny/PinBridge/releases/download/v0.10.0-eda/PinBridge-Agent-Windows-x64.zip). Extract it, import the .eext file into JLCEDA Pro, and open PinBridge from a schematic. The separate [desktop EXE](https://github.com/fngjuny/PinBridge/releases/tag/v0.5.0) is still at 0.5.0 and unsigned.
2. Select the built-in sample and run local rules. AI is optional. To enable it, allow external interactions, run Start-Agent.cmd and pair the extension. Choose a signed-in Codex CLI or configure an OpenAI-compatible endpoint. Review [what leaves the machine](SECURITY.md) before enabling AI.
3. Ask for the six-pin SPI pair. Confirm that P2 pins 1 to 6 map to J9 pins 2, 1, 4, 3, 6, 5. CN3 and P10 have conflicting supply labels and must be blocked.

4. Generate and unzip the [sample project](https://github.com/fngjuny/PinBridge/releases/download/v0.8.0-eda/PinBridge-6pin-PCB.zip). Open adapter/PinBridge.eprj3 in JLCEDA Pro or board-check.html in a browser. The offline worksheet covers all 66 pad pairs. Simulations never count as physical measurements.

## Reproduce offline

Use Node.js 22.2 or newer from the repository root. No third-party npm dependencies are required.

```sh
node --test
node tools/review.js
node src/cli.js --case B --engine rules
node src/cli.js --case C --engine rules --negative
```

Expect eight offline acceptance checks to pass, a rewire recommendation for B and an SDA break detected at J2.4 in the fault copy for C. The DPAPI test runs on Windows when PB_TEST_DPAPI is set to 1.

The template requires 2–40 pins per side, equal counts and a unique mapping. The four-wire planner targets I²C. Hardware testing is pending. A passing schematic check does not establish safe power, mechanical compatibility or communication.

[Model results](docs/models.md) · [API](docs/api.md) · [Contributing](CONTRIBUTING.md) · [Private reporting](https://github.com/fngjuny/PinBridge/security/advisories/new) · [MIT](LICENSE)
