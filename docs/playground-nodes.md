# Playground Studio · Creating a game

Open **Playground Studio** in Mission Control. The editor opens on the next Monday. Select a day and choose **New blank game**. This replaces that day locally. Undo restores it.

## Build your first puzzle

1. From the starting stamp, add **Move**. Set the number of steps to 2.
2. Add **Reflect**, **Switchboard**, then **Finish**. New blocks connect to the selected block's first free output.
3. Select **Switchboard** and set Lights required to 3. Name the game and add a hint in the inspector.
4. In Playtest choose a stamp, find it in the shuffled row, move two places right with wraparound, then reflect across the centre. Light the resulting stamp and its two right neighbours, wrapping when necessary. Check lights.
5. Try another board or switch to the phone width. Use **Export game** for a local JSON copy, even if some wires are incomplete. **Import game** replaces the selected day locally. Keep project files private until release.

## Make different paths

Load the branching example to see two paths meet at Finish. Split paths sends the first N starting stamps to A and the rest to B, in Sun, Moon, Heart, Club, Star order. The starting stamp determines the matching outcome. Changing the position affects the challenges along the way.

Use a node's output button and then the destination title, or set the output in the top bar. Drag the grip to arrange blocks. Delete removes connected wires. Undo and redo cover up to 50 changes within the current week. Export unfinished projects before leaving.

- Find the stamp asks for one position after any moves and reflections.
- Remember shows a pattern of 2 to 5 stamps. Players hide it and repeat it in order.
- Switchboard asks for 1 to 4 consecutive stamps. Selection order is free.
- Finish submits all successful rounds together for server verification.

Use up to 20 blocks and 1 to 5 challenges on each path. Every stamp must reach Finish. Loops, unreachable blocks and unfinished moves are rejected. Difficulty is a label for custom games. Use pattern length, movement and path depth to tune the challenge.

## Release

Use distinct titles for custom games. Run 700 checks, save the draft, then use its version in Test Playground for a private run. Approve the unchanged draft and publish before Monday at 7 AM IST. Preview and solver runs do not award streaks or create matches. Only published versions or rollbacks enter the public schedule.
