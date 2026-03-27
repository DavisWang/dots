# Dots

## Overview

- Dots is a touch native browser 2d grid based puzzle game where the objective is to connect two dots of the same color to each other for M pairs of colored dots on an NxN grid without any of the paths crossing each other or occupying the same cell on the grid. Additionally, the M paths in aggregate must cover the entire NxN grid.  
- Dots is intended to be played on an iPhone or an iPad.  
- The game is level based and start out simple with a small NxN grid with M pairs of dots, as the user progresses through levels, N increases, and M increases.

## Levels Mechanics

- As the user progresses through levels, new game mechanics are introduced that provide more interesting game play, such as bridges and walls.  
- Walls occupy a cell on the grid and is impassable by paths  
- Bridges occupy a cell on the grid and enable two paths to cross, one over the bridge and another under. Bridges are straight and is one cell large. The bridge direction is left to right or up to down.  
- A user taps and drag their finger to draw paths on the 2d grid, the path can only be in one of 4 cardinal directions, and cannot cross any other path or itself. A path is established if it connects between two same colored dots, if however, an established path crosses one or more existing established paths, then the newest established path takes precedence and old established paths are invalidated and removed from the grid.  
- If the user lifts their finger while drawing the path and the path is not connected to the corresponding same colored dot, the path is invalidated and removed from the grid. The path can only connect between same colored dots and attempts to connect to a different colored dot is treated as an invalid path.  
- Each cell on the grid can be occupied or unoccupied. If occupied, either by a dot or by a segment of a path, or a construct like a wall. Bridges in a cell do not count as occupied.  
- Win condition:  
  - The level is completed if all same colored dots are connected to each other via established paths, and there are no unoccupied cells on the grid.  
- TODO: More mechanics can be introduced in the future.

## Graphics/UI

- The feel of the game is mellow and chill, the graphics and UI clean and simple.    
- The game panel is black in background color and the dots are high contrast bright colors chosen specifically so they stand out both against the dark background, but also against each other.  
- The game panel should cover the entirety of the browser page.  
- To the extent technically possible, accidental browser based actions such as highlighting elements, triggering the iOS copy/paste pop up, zooming and panning of the page, should be disabled or otherwise made difficult for the user to trigger.

## Music/FX

- Set up scaffolding to enable music at a later time.  
- Tap and drags on a dot should be accompanied by a mellow “pop” sound.   
- Connecting to a same color dot should also be accompanied by a mellow, but different “pop” sound.  
- Use your creative liberty on other aspects of the game for sound FX, do not go overboard. This is supposed to be a mellow and chill game.

## Key Screens

- Title Screen  
  - Contains a banner of the name of the game: Dots  
  - Has two buttons: start game, and level select  
    - Start game starts the game on the next unbeaten level, or, if the user has beaten all levels, on the last level.  
    - Level select brings the player to the level select screen  
  - Has a footer: “by Davis Wang”   
- Level Select screen  
  - The level select screen contains a scrollable list of all available levels, the user can select a level to play, the user cannot play level N if they have not completed level N-1, these are locked levels. Locked levels have a lock to denote that they are not currently playable.  
- Level screen  
  - The main interface in which the user plays the game.   
  - The majority of the screen is taken up by the grid, the playing surface. There are two other buttons on the bottom: Reset, and Main menu.  
    - Reset clears all currently drawn paths  
    - Main menu takes the player to the title screen.  
  - The space the grid occupies will be a fixed size that satisfies the requirement that each cell on the grid is a sufficiently large touch target. This means that as N increases, each cell of the grid becomes smaller, this making the touch target smaller as well.

## Level Generation

- A level generator is necessary to programmatically generate levels that are both interesting and solvable. The latter requirement is paramount. Any generated level must be solvable.  
- The rough procedure to generate a level is as follows:  
  - M pairs of dots are randomly placed on a NxN grid  
  - Constructs such as walls and bridges are randomly placed on the grid.  
  - Then, simulations are done to ensure that the level can be beatable.  
  - N and M should be parameterizeable and be used as input to calculate an internal difficulty score for each level.  
  - There should be a practical cap for N, as the higher N is, the smaller the touch target is, harming player experience.  
  - N cannot be smaller than 3\. M cannot be smaller than 2\.  
  - The absolute difference between N and M must not exceed 1\.  
  - Levels are named as “level x” where x is an integer starting from 1 and levels sorted by their internal difficulty score in ascending order.

## 