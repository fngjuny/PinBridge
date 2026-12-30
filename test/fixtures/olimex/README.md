# OLIMEX ESP32-PoE Rev L

Source hardware by OLIMEX LTD., [Apache 2.0](https://github.com/OLIMEX/ESP32-POE/blob/a48aefca610ede3c000a1c92d3aa2effb6c1650e/README.md). The [license](LICENSE.txt) applies to this fixture.

PinBridge converted [the original KiCad netlist](https://raw.githubusercontent.com/OLIMEX/ESP32-POE/a48aefca610ede3c000a1c92d3aa2effb6c1650e/HARDWARE/ESP32-PoE-hardware-revision-L/ESP32-PoE_Rev_L.net) to the internal .enet component schema. Only component designators, values, footprints and connected pin networks were retained. Four repeated nodes with identical reference, pin and net were merged (USB-UART1.0 and TVS1.1). Symbol libraries, sheet metadata and unconnected pins are omitted. This is a regression fixture, not a production design or a JLCEDA export.

Download the linked file without changing line endings. Run `node tools/convert-olimex.js ESP32-PoE_Rev_L.net` from the repository root. The converter verifies the pinned SHA-256 before writing the fixture.
