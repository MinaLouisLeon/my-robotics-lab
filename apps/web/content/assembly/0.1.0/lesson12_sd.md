# Lesson 12 · SD card 💾

## 🎯 Goal
Check the **microSD slot** on the TFT shield: the screen keeps its pictures and fonts on the card.

## 🧰 Parts
| Part | Where |
|---|---|
| microSD card, 2–32 GB, formatted **FAT32** | in the TFT shield's slot |

## 💡 New ideas
| Idea | What it means |
|---|---|
| **SPI** | A fast four-wire link (D11, D12, D13 and a chip select). The card's chip select is **D10**. |
| **FAT32** | The way files are laid out on the card, the same as on a PC. v1 expects FAT32. |
| **Write, read back** | The only proof a card works: write a file, read it again, compare. |
| **8.3 names** | Short file names, like `ICJTEST.TXT`: 8 letters, a dot, 3 letters. |

## 🧩 Step by step
Push the card into the slot on the shield's edge until it clicks. Then open the Uno's sketch:

<!-- sketch:uno_sd -->

## ▶ Try it
Press **Run**. The Uno prints the card type, `Format: FAT32` and the size, writes `ICJTEST.TXT`, reads it back, lists the root folder (with `ICJTEST.TXT  31 bytes`), deletes the file and prints `PASS`.

Click **Card in** next to *microSD* to take the card out (it changes to *No card*), then **Stop** and **Run** again: it prints `FAIL: no card`.

**Pass (real robot):** card type, FAT32 and size printed, `Write + read back: OK`, then `PASS`.

After it passes, put the card in the PC and run `python tools/prepare_card.py E:` (your card's drive) to make the `/ICODE/` files the screen firmware needs. Until the display files are installed, the screen shows "SD card: check files": **that is expected**.

## 🔍 If it fails
- **No card:** push it in fully. Cards above 32 GB don't work.
- **No FAT16/FAT32 partition:** format the card as FAT32 (cards above 32 GB need a FAT32 tool).
- **It says it cannot write:** the card's lock switch (on full-size adapters) is on.

## 🌟 What you learned
- SPI: one link, a chip-select pin for each chip.
- Test storage by writing and reading back.
