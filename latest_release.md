## What's Changed

### ✨ New Features
- **Several parts on one material**: press **+ Add part** to cut other programs from the same piece. Each part has its own count, letter and color.
- **Fill the rest**: one part takes all the room the counted parts leave.
- **Parts nest in each other's hollows** when that fits more, with nothing to switch on.
- **Fit to the parts**: AutoFit works out the smallest material that holds the counts you set.
- **Turn parts to fit** can be switched off to keep every part the way it was drawn, for grain direction.
- **Select several parts** by tapping them; a toolbar by the selection has Rotate, Duplicate, Omit, Cut only this and Remove.
- **Turn a part by hand** with its round handle, or tap the angle and type one.
- **A part you place by hand stays**, and the rest are arranged round it. **Reset layout** arranges everything again.
- **Zoom** on the drawing with the wheel or − and +; tap the percentage to go back to 100%.
- **The edge margin is drawn** as a band along the sides of the material.
- A better layout found in the background is offered under the drawing, with **Apply** and **Dismiss**.

![AutoFit with two programs on one material](https://raw.githubusercontent.com/siganberg/ncsender-plugin-autofit/main/docs/images/layout.png)

![The toolbar by a selected part](https://raw.githubusercontent.com/siganberg/ncsender-plugin-autofit/main/docs/images/toolbar.png)

### 🔧 Improvements
- The settings are grouped in one panel: Material, Spacing, Options and Parts.
- A count that does not fit is not accepted, and a part cannot be left overlapping another.
- The dialog keeps a margin round it, and has a layout for upright screens.
- Laser programs follow ncSender's Laser Mode.
- **Save to File Manager** is gone: Generate loads the program, ready to run.

Thanks to Tony Muka and stmoha, whose pull request this release is built on.
