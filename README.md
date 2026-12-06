# AutoFit Plugin for ncSender

AutoFit fills your material with as many copies of a part as fit, and works around knots, cracks and other bad areas. It uses the whole screen, with the parts in a column at the left, the material in the middle and the machine controls at the right.

## Usage

1. Set X0 Y0 at the front left corner of the material, or at the center of a round one, and load the program for **one** part. To cut several different parts from the same material, see [Several parts](#several-parts). With nothing loaded, AutoFit still opens, empty: choose the parts with **+ Add part**.
2. Open **AutoFit** and choose the shape of the material: rectangle, circle or stepped (an L, for example). Type its size on the drawing. For a stepped shape, type the length of each side or drag the corners, and drag a **+** to cut a step. All sides run along X or Y.
3. For a knot, tap its spot on the preview and press **Mark bad area here**. To check the spot first, press **Move spindle here**, fine-tune with the jog buttons, then press **Mark bad area at spindle**. The parts rearrange around it. Make it larger or smaller, or drag it.
4. Drag a part to move it. Point at a part and press the **⋯** over its number to omit it, cut only that one or rotate it (see [Omitting a part](#omitting-a-part)); tap a part to select it and rotate it. To look closely, turn the mouse wheel to zoom in where the pointer is (or use **+**, **−** and **Fit** on the drawing) and drag the background to move around. While zoomed in, the size fields are hidden: press **Fit** to bring them back.
5. **Sort by Tool** cuts every part with one tool before changing to the next. Off, each part is finished before the next one starts. **Save to File Manager** also keeps the new program in the AutoFit folder.
6. Press **Generate**. The new program is loaded and ready to run.

## Several parts

The program that is loaded is the first part. Press **+ Add part** to choose more programs. The list is ncSender's File Manager: open the folders, sort by name, size or date, or search (it says `Showing 3 of 41 files`). Click a file to add it; click it again to add one more. **Upload** brings in programs from the computer you are using ncSender on: they are saved in the folder that is highlighted (click a folder to choose it) and added as parts. A name already taken gets ` (2)`, nothing is overwritten. (ncSender's own upload also loads the file as the program to run, so AutoFit saves the file itself.) Files can also be dropped on the list. Each program gets a card in the column at the left, with its own color and letter on the material; the column scrolls when there are more than will fit, and has room for nine at a glance on a 900 pixel high screen:

- **Quantity** (the number with **−** and **+**, and next to the name how many are on the material, like `4 of 4`, or `4 fit` on Fill): how many of that part to cut. At **0** the part stays in the list but none of it is cut, so it can be left out for a while without removing it. Its card is dimmed and says `off`.
- **Size** (the percent field, with **▲** and **▼**): cuts the part a little bigger or smaller. The arrows (and the up and down keys) change it by 1%, with Shift by 0.1%. A part at 95% can make room for another one, and the preview shows the result right away. The toolpath is scaled about the middle of the part, sideways only; depths, feeds and speeds stay as they are, and so does the bit, so the cut is exactly as wide as before. A program with arcs in the XZ or YZ plane cannot be scaled.
- **Fill**: this part takes its share of the room that is left after the counted parts are placed. Any number of parts can be on Fill; they get the same number of each. A part whose count you had set keeps that count while it is on Fill, so turned off again it goes back to the number it had before. One that does not fit even once is left out and the others carry on.
- **✕** removes the program. Even the last one can go: AutoFit is then empty again. A red count, like `3 of 5`, means there was no room for all of them. Larger parts are placed first.

At the top of the column is the total only, how many parts are on the material of all that were asked for, like `15 of 18`. How many there are of each part is on its own card. A part on Fill was asked for as many as fit, so it never falls short.

**Fewer parts than fit keep the same layout.** AutoFit first finds the layout that holds the most parts, with every part on Fill. When fewer are asked for, they are taken out of that layout, and the rest stay where they were, so asking for one part less never turns a rectangular grid into a staggered one, or the other way round. Only when more of a part is asked for than that layout holds, the counted parts are placed first, the largest first, and the parts on Fill take what is left.

**The room that comes free is kept in one piece.** The parts that are left out are taken from the far end, away from the X0 Y0 corner, so the empty room is one block that reaches an outside edge of the material, ready for another cut later. When one program is cut back and others are not, the parts of the others that stood in that block move into the places freed by the cut-back program, instead of leaving holes in the middle.

**Every part on the material says which it is.** The first line is its place among the parts of its own program, like `B-3` (with one program, just the number), and the second is its place among all of them, like `14 of 36`. The numbers go from the lower right to the upper left, row by row from the bottom, each row from its right end, so they are easy to follow on the material. They match the `(Part n of count)` comments in the new program. A part that is omitted keeps its number. Small parts show less: just the first line, or only the letter, when there is no room for more.

With one program, AutoFit works as before, on Fill. All programs must use the same workspace (G54, G55, ...), or none may name one. They can mix inches and millimeters. Adding a program that is already in the list adds one more of it.

With **Sort by Tool** on, a tool the programs share is changed to once. If they cannot be ordered that way (one program has no tool change, uses a tool twice, or two programs want the same tools in a different order), they are cut one program after the other. A program with no tool change is meant for the tool already in the machine, so it goes first. The new program is named after the first program that is cut, for example `coaster_plus2_autofit_9.nc`, and its header lists the sources, quantities and sizes, so opening AutoFit on it again brings the same list back (a file that could not be saved in File Manager cannot be found again).

**Laser mode** is for a laser or any cutter with no width to speak of. No bit width is added to the outlines, so only **Gap** is left between parts: with a Gap of 0 they share an edge. AutoFit starts with it on when ncSender's own **Laser Mode** is on. The switch in AutoFit can still be turned off for that run only. When ncSender's Laser Mode is off, the switch is as you left it, remembered between runs. Between parts the head is **not** lifted: a laser is focused once, before the first cut, and a lift to the safe height after the first part would leave every later part cut out of focus. Z stays where the program put it until the end, where the head is lifted once after the last part (the program's own end follows). The header of the new program says `(Laser: Z stays where it is between the parts)`. This holds for a program that sets Z once, before its first cut. A program that plunges for every part (a router program, say) is lifted after each part as usual, since it has to travel above the material, and so is the head in front of a tool change. Apart from this, laser mode only decides where the parts go.

**Nest** lets parts lie in each other's hollows. Normally a part is placed by its convex outline, as if it had a string pulled tight round it, so a notched or L-shaped part leaves the wood in its notch unused. With Nest on, AutoFit uses the part's real outer outline (the cut that runs round it; holes inside it are not used) and tries to put one part into the notch of the next, and the next one after that, as close together as they go. It works with a bit, where the width of the bit stays between the parts, and with a laser. With a laser and a Gap of 0, parts touch along their edges. The switch is remembered between runs and has no effect on parts that are convex all round, like a rectangle or a circle. A part whose outline has no closed loop, or is too detailed, is placed as before, and AutoFit says so under the drawing. Nest only decides where the parts go; the G-code for each part is not changed. A good fit is searched for, not proven: how much is gained depends on the shape, and a part you drag into a hollow stays where you put it.

**Gap** is the space left between two cuts. **Edge** is the space kept free along the sides of the material. The bit's width is already counted in both.

## Omitting a part

To leave one part out of the program while the whole layout stays where it is, for example to run the program again and skip the parts that did not come out well: point at the part and press the **⋯** that appears over its number in the middle (on a touch screen, tap the part first: the dots stay on the selected part), right click it, press and hold on it, or select it and press **Omit** under the drawing. Dragging from the dots still moves the part. Its menu has **Omit this part** (and **Put this part back**), **Cut only this part**, which omits all the others, **Put all omitted parts back**, and **Rotate**. An omitted part stays in place as a dashed outline with its number struck out, and every other part keeps its place and its number, so the numbers written on the material still fit. The program leaves it out, and its `(Part n of count)` comments skip its number. Its card says how many are omitted. An omitted part still counts towards the quantity asked for, so it is not made up elsewhere. Use **Arrange again**, or change a quantity, size or the material, to start over.

## Moving the spindle

Tap a spot on the preview and press **Move spindle here**, or drag the spindle marker. Z lifts to the safe height first, then the machine travels there. A machine that isn't homed lifts to the program's own travel height above Z0. The jog buttons are for fine adjustment, and **Stop** appears while the machine travels.

## Good to know

- Cuts stay 3 mm away from bad areas.
- Up to 500 parts are placed at a time.
- Programs with macros, relative starts, several workspaces in one program or a rotary axis are refused.
- Parts are packed toward X0 Y0, so the leftover stays in one piece.
- The buttons and switches at the bottom are kept away from the middle of the screen: ncSender puts the tab that opens its on-screen keyboard there, above the dialog, and a tap on a button under it would go to the tab. If a tap is still taken by something else, the line under the drawing says what.
- For the next board, open AutoFit again and press **Clear bad areas**.
- A part you moved or removed stays that way until you press **Arrange again** or change the material, gap, edge, or any quantity, size or program.

## License

Dual license (GPL-3.0 + Commercial). See [LICENSE](LICENSE), or contact support@franciscreation.com for commercial licensing.
