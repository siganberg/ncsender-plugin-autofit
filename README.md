# AutoFit Plugin for ncSender

AutoFit fills your material with as many copies of a part as fit, and works around knots, cracks and other bad areas. It uses the whole screen, with the parts in a column at the left, the material in the middle and the machine controls at the right.

## Usage

1. Set X0 Y0 at the front left corner of the material, or at the center of a round one, and load the program for **one** part. To cut several different parts from the same material, see [Several parts](#several-parts). With nothing loaded, AutoFit still opens, empty: choose the parts with **+ Add part**.
2. Open **AutoFit** and choose the shape of the material: rectangle, circle or stepped (an L, for example). Type its size on the drawing. For a stepped shape, type the length of each side or drag the corners, and drag a **+** to cut a step. All sides run along X or Y.
3. For a knot, tap its spot on the preview and press **Mark bad area here**. To check the spot first, press **Move spindle here**, fine-tune with the jog buttons, then press **Mark bad area at spindle**. The parts rearrange around it. Make it larger or smaller, or drag it.
4. Drag a part to move it; what you move, turn or omit by hand stays (see [Keeping the layout](#keeping-the-layout)). Point at a part and press the **⋯** over its number to omit it, cut only that one or rotate it (see [Omitting a part](#omitting-a-part)); tap a part to select it and rotate it. To look closely, turn the mouse wheel to zoom in where the pointer is (or use **+**, **−** and **Fit** on the drawing) and drag the background to move around. While zoomed in, the size fields are hidden: press **Fit** to bring them back.
5. **Sort by Tool** cuts every part with one tool before changing to the next. Off, each part is finished before the next one starts. **Save to File Manager** also keeps the new program in the AutoFit folder.
6. Press **Generate**. The new program is loaded and ready to run. Open AutoFit on it again later and the parts are where they were cut.

## Several parts

The program that is loaded is the first part. Press **+ Add part** to choose more programs. The list is ncSender's File Manager: open the folders, sort by name, size or date, or search (it says `Showing 3 of 41 files`). Click a file to add it; click it again to add one more. **Upload** brings in programs from the computer you are using ncSender on: they are saved in the folder that is highlighted (click a folder to choose it) and added as parts. A name already taken gets ` (2)`, nothing is overwritten. (ncSender's own upload also loads the file as the program to run, so AutoFit saves the file itself.) Files can also be dropped on the list. Each program gets a card in the column at the left, with its own color and letter on the material; the column scrolls when there are more than will fit, and has room for nine at a glance on a 900 pixel high screen:

- **Quantity** (the number with **−** and **+**, and next to the name how many are on the material, like `4 of 4`, or `4 fit` on Fill): how many of that part to cut. At **0** the part stays in the list but none of it is cut, so it can be left out for a while without removing it. Its card is dimmed and says `off`.
- **Size** (the percent field, with **▲** and **▼**): cuts the part a little bigger or smaller. The arrows (and the up and down keys) change it by 1%, with Shift by 0.1%. A part at 95% can make room for another one, and the preview shows the result right away. The toolpath is scaled about the middle of the part, sideways only; depths, feeds and speeds stay as they are, and so does the bit, so the cut is exactly as wide as before. A program with arcs in the XZ or YZ plane cannot be scaled.
- **Fill**: this part takes its share of the room that is left after the counted parts are placed. Any number of parts can be on Fill; they get the same number of each. A part whose count you had set keeps that count while it is on Fill, so turned off again it goes back to the number it had before. One that does not fit even once is left out and the others carry on. The **+** and **−** of a part on Fill ask for more or fewer than fit equally (see below).
- **✕** removes the program. Even the last one can go: AutoFit is then empty again. A red count, like `3 of 5`, means there was no room for all of them. Larger parts are placed first.

At the top of the column is the total only, how many parts are on the material of all that were asked for, like `15 of 18`. How many there are of each part is on its own card. A part on Fill was asked for as many as fit, so it never falls short.

**Fewer parts than fit keep the same layout.** AutoFit first finds the layout that holds the most parts, with every part on Fill. When fewer are asked for, they are taken out of that layout, and the rest stay where they were, so asking for one part less never turns a rectangular grid into a staggered one, or the other way round. Only when more of a part is asked for than that layout holds, the counted parts are placed first, the largest first, and the parts on Fill take what is left.

**More or fewer than fit equally.** A part on Fill is shown as how many fit when every part on Fill gets the same number, like `2 fit`. Press **+** on it for one more than that and **−** for one fewer: the card then says `2 fit +1` or `2 fit −1` (the number in the field is the sum, 3 or 1, and typing a number there does the same). The equal layout does not move. A part asked for in addition is put in the room that is left, one at a time, and when several programs ask for more they take turns in the order of the list, so none of them is served before another. A part asked for fewer takes out the part that is farthest from X0 Y0 first, so the room that comes free is in one piece. When there is no room for an extra part the card says `2 fit +1, no room` in red (or `room for +1` when only some of them fit) and no part is added until there is room: a smaller size, a bigger material, fewer of another part. Press **−** until the card says `2 fit` again to be back at the equal layout. The extra and missing parts are written into the header of the program together with the number that fit equally, so opening AutoFit on it again brings them back as they were. Turning Fill off or on starts again from what fits equally, and adding a program that is on Fill again adds one more than fits equally.

**The room that comes free is kept in one piece.** The parts that are left out are taken from the far end, away from the X0 Y0 corner, so the empty room is one block that reaches an outside edge of the material, ready for another cut later. When one program is cut back and others are not, the parts of the others that stood in that block move into the places freed by the cut-back program, instead of leaving holes in the middle.

**Every part on the material says which it is.** The first line is its place among the parts of its own program, like `B-3` (with one program, just the number), and the second is its place among all of them, like `14 of 36`. The numbers go from the lower left to the upper right, row by row from the bottom, each row from its left end, so they are easy to follow on the material. **They are also the order of cutting**: part 1 is cut first and the last number last, and they match the `(Part n of count)` comments in the new program. If a job stops part way, the stock that is left is one piece at the far end, away from X0 Y0, not holes scattered over the material. A part that is omitted keeps its number. Small parts show less: just the first line, or only the letter, when there is no room for more.

With one program, AutoFit works as before, on Fill. All programs must use the same workspace (G54, G55, ...), or none may name one. They can mix inches and millimeters. Adding a program that is already in the list adds one more of it.

Programs that never change tool (a laser file, or a program for one bit) are cut part by part in number order, whichever program a part is of, so the order on the material holds across them. A program's own start-up lines (power, speed) are repeated when the next part is of another program that says something different. Programs that do change tool follow the rules below, each program's parts in number order.

With **Sort by Tool** on, a tool the programs share is changed to once. If they cannot be ordered that way (one program has no tool change, uses a tool twice, or two programs want the same tools in a different order), they are cut one program after the other. A program with no tool change is meant for the tool already in the machine, so it goes first. The new program is named after the first program that is cut, for example `coaster_plus2_autofit_9.nc`, and its header lists the sources, quantities and sizes, and the whole layout, so opening AutoFit on it again brings the same list and the same layout back (a file that could not be saved in File Manager cannot be found again).

**Laser mode** is for a laser or any cutter with no width to speak of. No bit width is added to the outlines, so only **Gap** is left between parts: with a Gap of 0 they share an edge. AutoFit starts with it on when ncSender's own **Laser Mode** is on. The switch in AutoFit can still be turned off for that run only. When ncSender's Laser Mode is off, the switch is as you left it, remembered between runs. Between parts the head is **not** lifted: a laser is focused once, before the first cut, and a lift to the safe height after the first part would leave every later part cut out of focus. Z stays where the program put it until the end, where the head is lifted once after the last part (the program's own end follows). The header of the new program says `(Laser: Z stays where it is between the parts)`. This holds for a program that sets Z once, before its first cut. A program that plunges for every part (a router program, say) is lifted after each part as usual, since it has to travel above the material, and so is the head in front of a tool change. Apart from this, laser mode only decides where the parts go.

**Nest** lets parts lie in each other's hollows. Normally a part is placed by its convex outline, as if it had a string pulled tight round it, so a notched or L-shaped part leaves the wood in its notch unused. With Nest on, AutoFit uses the part's real outer outline (the cut that runs round it; holes inside it are not used) and tries to put one part into the notch of the next, and the next one after that, as close together as they go. It works with a bit, where the width of the bit stays between the parts, and with a laser. With a laser and a Gap of 0, parts touch along their edges. The switch is remembered between runs and has no effect on parts that are convex all round, like a rectangle or a circle. A part whose outline has no closed loop, or is too detailed, is placed as before, and AutoFit says so under the drawing. Nest only decides where the parts go; the G-code for each part is not changed. A good fit is searched for, not proven: how much is gained depends on the shape, and a part you drag into a hollow stays where you put it.

**Gap** is the space left between two cuts. **Edge** is the space kept free along the sides of the material. The bit's width is already counted in both.

## Omitting a part

To leave one part out of the program while the whole layout stays where it is, for example to run the program again and skip the parts that did not come out well: point at the part and press the **⋯** that appears over its number in the middle (on a touch screen, tap the part first: the dots stay on the selected part), right click it, press and hold on it, or select it and press **Omit** under the drawing. Dragging from the dots still moves the part. Its menu has **Omit this part** (and **Put this part back**), **Cut only this part**, which omits all the others, **Put all omitted parts back**, **Rotate**, and **Select several parts**. An omitted part stays in place as a dashed outline with its number struck out, and every other part keeps its place and its number, so the numbers written on the material still fit. The program leaves it out, and its `(Part n of count)` comments skip its number. Its card says how many are omitted. An omitted part still counts towards the quantity asked for, so it is not made up elsewhere. **Arrange again** starts over and brings the omitted parts back (**Undo arrange** goes back).

## Selecting several parts

To act on more than one part at a time, pick them: hold **Shift** (or Ctrl) and click the parts one by one, drag a box round several parts (start it on a spot of the drawing that is not on a part), or press **Select parts** under the drawing (or **Select several parts** in a part's menu) to pick by tapping. In Select mode a tap on a part picks it or lets it go, and a drag draws a box that picks every part whose middle is inside it. Picked parts are outlined in white and a little stronger in color. The buttons under the drawing then act on all of them:

- **Cut only these** (**Cut only this** for one): every part that is not picked is left out, and the picked ones are put back if they were left out. Nothing moves and the numbers stay, as in Omitting a part, so this is a way to cut a few of them, or the failed ones, again.
- **Omit** and **Put back**: leave the picked parts out of the program, or bring them back.
- **Rotate**: turns each picked part a quarter turn, where it can be turned. A part that needs room to turn is moved to the nearest free spot, or stays as it was when there is none.
- **All** picks every part, **Done** ends Select mode (the parts stay picked, so the buttons can still be used, until something else is chosen) and **Clear** lets them all go.

The line under the drawing says how many parts are picked and how many of them are left out. A plain click on one part, without Shift, is the ordinary selection again.

## Turning a part

**Rotate** turns the selected part a quarter turn (the button under the drawing, or in the part's menu). To turn it by any angle, select the part: a round handle (↻) on a short stem appears just outside it. Drag the handle round the part. The part faces the pointer as much as it did when you took the handle, so the further out the pointer is, the finer the turn: take it out to the edge of the drawing to line a hollow of one part up with the bulge of the next to a tenth of a degree. **Shift** turns in steps of 15°. The turn catches a little at every quarter turn, so a part is easy to square again, and **Straighten** (under the drawing, while a part is turned) goes back to the nearest quarter turn and moves the part out of the way if it has to. The line under the drawing says the angle while you turn. A circle has no handle, and neither does a program that cannot be turned (one with arcs outside the flat XY plane).

A turn is never refused. A part turned by hand stays where it is even when it lies on another part, on a bad area or over the edge of the material, and is shown **red**, together with what it lies on. **Generate** tells you once how many parts are red and makes the program when you press it again. Whether two parts are in each other's way is decided by their real outlines, as with Nest (and also when Nest is off, for parts you place by hand), so a part in a hollow of another is not in the way as long as the Gap is kept. A turn is a change like moving a part: with Auto-arrange on it stays until Arrange again, or a change of count, size or material, lays everything out afresh; with it off the other parts are laid out round it.

The cut of a turned part is the program turned about the part's middle, arcs included, and made of the same kind of moves, so a program of many small relative moves does not drift. The angle is written into the layout in the program's header, so opening AutoFit on it again brings it back.

## Keeping the layout

The program AutoFit makes carries its layout in its header: the material, Gap and Edge, the count and size of every program, the bad areas, and where every part is, omitted ones too. Open AutoFit on it again, the same day or after a restart, and the parts are exactly where they were cut. Nothing is laid out again, so parts that have been cut stay in their proper place while you make a tweak: omit the ones that came out well, mark a new bad area, add one more part or cut only the failed ones.

The **Auto-arrange** switch at the top (next to Gap and Edge) says what a change does:

- **On**: a count, a size, Fill, the material, Gap or Edge that changes lays all the parts out again. This is how a program that AutoFit did not make starts.
- **Off**: the layout stays as it is. Moving, turning or omitting a part changes only that part. A count that goes down takes away the highest numbered parts of that program; a count that goes up, or Fill, adds parts in the room that is left; a part that no longer fits (a bigger size, a smaller material, a new bad area on it) is put somewhere else and the rest do not move. Turning Fill off keeps the parts that are there. **Generate** turns Auto-arrange off, so AutoFit opens with the layout that was cut.

**Arrange again** lays every part out afresh whatever the switch says, brings omitted parts back and leaves Auto-arrange as it is. **Undo arrange** (it appears after Arrange again, or after turning Auto-arrange on, which also arranges once) goes back to the layout from before. If one of the programs the result was made from cannot be found, or a part no longer fits where it was, AutoFit says so under the drawing and lays out what it has to.

## Moving the spindle

Tap a spot on the preview and press **Move spindle here**, or drag the spindle marker. Z lifts to the safe height first, then the machine travels there. A machine that isn't homed lifts to the program's own travel height above Z0. The jog buttons are for fine adjustment, and **Stop** appears while the machine travels.

## Good to know

- Cuts stay 3 mm away from bad areas.
- Up to 500 parts are placed at a time.
- Programs with macros, relative starts, several workspaces in one program or a rotary axis are refused.
- Parts are packed toward X0 Y0, so the leftover stays in one piece.
- The buttons and switches at the bottom are kept away from the middle of the screen: ncSender puts the tab that opens its on-screen keyboard there, above the dialog, and a tap on a button under it would go to the tab. If a tap is still taken by something else, the line under the drawing says what.
- For the next board, open AutoFit again and press **Clear bad areas**.
- With Auto-arrange on, a part you moved or removed stays that way until you press **Arrange again** or change the material, gap, edge, or any quantity, size or program. With it off, it stays until you press **Arrange again**.

## License

Dual license (GPL-3.0 + Commercial). See [LICENSE](LICENSE), or contact support@franciscreation.com for commercial licensing.
