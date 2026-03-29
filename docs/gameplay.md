# Gameplay Reference

## Goal

Connect each pair of matching colored dots with a path. The level only completes when:

- every pair is connected
- every non-wall cell is occupied by either a dot or a path

## Movement Rules

| Rule | Implemented behavior |
| --- | --- |
| Drag start | Only from a colored endpoint |
| Movement | Four cardinal directions only |
| Self-crossing | Invalid |
| Wrong endpoint | Invalid |
| Lift before completion | In-progress path disappears |
| Crossing other completed paths | New completed path wins and invalidates older conflicting paths |

## Board Constructs

| Construct | Behavior |
| --- | --- |
| Wall | Occupies a cell and is impassable |
| Bridge | Occupies a cell visually but does not count as filled space; exactly one horizontal and one vertical path may cross there |

## Screen Behavior

| Screen | Behavior |
| --- | --- |
| Title | Shows `Dots`, `start game`, `how to play`, `level select`, and `by Pwner Studios` |
| How To Play | Brief rules card: connect matching dots, fill every open cell, bridges let paths cross |
| Level Select | Scrollable list of all levels; locked levels show a lock icon and cannot be opened |
| Level | Grid-first layout with only `Reset` and `Main menu` below the board; tutorial labels appear above the board only on levels `1`, `5`, and `8` |

## Progression

- `level 1` through `10` form the onboarding section
- `level 11` through `50` are the main climb
- `level 51` through `100` are extra high-difficulty filler after the peak
- `start game` opens the next unbeaten level
- locked levels require the previous level to be completed
- beating a level unlocks the next one
- after a win, the app auto-advances to the next level when one exists
