# AutoFit Plugin for ncSender

AutoFit fills your material with as many copies of a part as fit, and works around knots, cracks and other bad areas.

## Usage

1. Set X0 Y0 at the front left corner of the material, or at the center of a round one, and load the program for **one** part.
2. Open **AutoFit** and choose the shape of the material: rectangle, circle or stepped (an L, for example). Type its size on the drawing. For a stepped shape, type the length of each side or drag the corners, and drag a **+** to cut a step. All sides run along X or Y.
3. For a knot, tap its spot on the preview and press **Mark bad area here**. To check the spot first, press **Move spindle here**, fine-tune with the jog buttons, then press **Mark bad area at spindle**. The parts rearrange around it. Make it larger or smaller, or drag it.
4. Drag a part to move it. Tap a part to rotate or remove it.
5. **Sort by Tool** cuts every part with one tool before changing to the next. Off, each part is finished before the next one starts. **Save to File Manager** also keeps the new program in the AutoFit folder.
6. Press **Generate**. The new program is loaded and ready to run.

**Gap** is the space left between two cuts. **Edge** is the space kept free along the sides of the material. The bit's width is already counted in both.

## Moving the spindle

Tap a spot on the preview and press **Move spindle here**, or drag the spindle marker. Z lifts to the safe height first, then the machine travels there. A machine that isn't homed lifts to the program's own travel height above Z0. The jog buttons are for fine adjustment, and **Stop** appears while the machine travels.

## Good to know

- Parts with a notch (an L, a pushstick) are packed by the outline of their cut, so one copy can reach into another's notch. Round and convex parts, and programs whose outline can't be worked out, are packed as before.
- Cuts stay 3 mm away from bad areas.
- Up to 500 parts are placed at a time.
- Programs with macros, relative starts, several workspaces or a rotary axis are refused.
- Parts are packed toward X0 Y0, so the leftover stays in one piece.
- For the next board, open AutoFit again and press **Clear bad areas**.
- A part you moved or removed stays that way until you press **Arrange again** or change the material, gap or edge.

## License

Dual license (GPL-3.0 + Commercial). See [LICENSE](LICENSE), or contact support@franciscreation.com for commercial licensing.
