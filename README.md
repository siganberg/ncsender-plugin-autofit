# AutoFit Plugin for ncSender

AutoFit lays your parts out on the material, fits as many as there is room for, and works around knots, cracks and other bad areas.

## Usage

1. Set X0 Y0 at the front left corner of the material, or at the center of a round one, and load the program for one part. With nothing loaded AutoFit still opens, empty.
2. Open **AutoFit**. Under **Material**, choose rectangle, circle or stepped (an L, for example) and type its size on the drawing. For a stepped shape, type the length of each side or drag the corners, and drag a **+** to cut a step.
3. Under **Parts**, set how many of each part to cut, or switch on **Fill the rest**. Press **+ Add part** to cut other programs from the same material.
4. For a knot, tap its spot on the drawing and press **Mark bad area here**. To check the spot first, press **Move spindle here**, fine-tune with the jog buttons, then press **Mark bad area at spindle**. The parts rearrange around it.
5. Press **Generate**. The new program is loaded and ready to run. Open AutoFit on it again later and the parts are where they were cut.

## Parts

Each program in the list is a part, with its own letter and color on the material.

- **Count** (**−** and **+**): how many to cut. A count that does not fit is not accepted. At 0 the part stays in the list but is not cut.
- **Fill the rest**: this part gets as many as fit in the room the other parts leave. Only one part can be on it; switch it off to set a count.
- **✕** removes the part from the list.
- Picking a program AutoFit made adds the program it was made from; the list is never replaced.

## Material and spacing

- **Size**: **I type the size** uses the size on the drawing. **Fit to the parts** works out the smallest material that holds the counts you set.
- **Gap between parts** is the space left between two cuts (the dark band round each part). **Edge margin** is the space kept free along the sides (the orange band). The bit's width is already counted in both.

## Options

- **Turn parts to fit**: parts may be turned when that fits more. Off keeps every part the way it was drawn, for grain direction.
- **Cut by tool**: every part is cut with one tool before the next tool change. Off, each part is finished before the next one starts.

Parts are also placed in each other's hollows when that fits more, and laser programs follow ncSender's Laser Mode. There is no switch for either.

## Working on the drawing

- **Tap a part** to select it; tap more parts to select several, and tap off the parts to clear. A toolbar by the selection has **Rotate**, **Duplicate**, **Omit**, **Cut only this** and **Remove**.
- **Drag a part** to move it, or its round handle to turn it. Tap the angle by the handle to type one. A part cannot be left overlapping another.
- A part you placed by hand stays there, and the rest are arranged round it. **Reset layout**, at the top left of the drawing, lets them go and arranges everything again; **Undo reset** goes back.
- **Zoom** with the mouse wheel or **−** and **+**. Tap the percentage to go back to 100%. Zoomed in, drag with the right button (or a finger) to move around.

## Moving the spindle

Tap a spot on the drawing and press **Move spindle here**, or drag the spindle marker. Z lifts to the safe height first, then the machine travels there. A machine that isn't homed lifts to the program's own travel height above Z0. The jog buttons are for fine adjustment, and **Stop** appears while the machine travels.

## Good to know

- Cuts stay 3 mm away from bad areas.
- Up to 500 parts are placed at a time.
- Programs with macros, relative starts, several workspaces in one program or a rotary axis are refused.
- Parts are packed toward X0 Y0, so the leftover stays in one piece.
- When AutoFit finds a layout that holds more, it says so under the drawing: **Apply** uses it, **Dismiss** keeps yours.

## Development

```
node --test tests/core.test.cjs
```

## License

Dual license (GPL-3.0 + Commercial). See [LICENSE](LICENSE), or contact support@franciscreation.com for commercial licensing.
