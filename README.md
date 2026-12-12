# Star Collector: Night Circuit

Night Circuit is a three-stage browser platformer. Collect every star in a sector to light its constellation and open the exit gate. Finish all three sectors to set a personal best.

![Crown of Night, showing the Sunset pilot, sentries, and the partially lit constellation](assets/gameplay.png)

## Play locally

From the project directory, start a static server with Python 3:

```sh
python -m http.server 8000
```

Open [localhost:8000](http://localhost:8000) in a browser with a keyboard. No build step is required. The page loads Phaser 3.90.0 from jsDelivr, so an internet connection is required.

| Control | Action |
| --- | --- |
| **A / D** or **← / →** | Move left or right |
| **Space**, **W**, or **↑** | Jump |
| **S** or **↓** | Drop quickly while airborne |
| **Esc** | Pause or resume |

Choose Violet, Mint, or Sunset in the skin picker. The browser remembers your skin, sound setting, and best time. A fall or sentry collision resets the current sector; the run clock and retry count carry over.

## Sectors

- **Dusk Relay:** A steady climb above a continuous floor for learning the jump timing.
- **Glass Ravine:** Gaps, staggered landings, and a patrolling sentry. A fast drop lets you land before drifting into its path.
- **Crown of Night:** The route climbs to the right, then doubles back above two sentries to reach the final gate.

## Source

`levels.js` defines each sector's geometry, star positions, and sentry routes. `game.js` handles the Phaser scene, movement, collisions, and run state. The backgrounds and portal effects are drawn in code, while the page and controls are styled in `styles.css`. The game can be hosted on a static server such as GitHub Pages.

Based on Phaser's [Making your first Phaser 3 game](https://phaser.io/tutorials/making-your-first-phaser-3-game) tutorial. The original pilot, star, and bomb sprites are from the tutorial.
