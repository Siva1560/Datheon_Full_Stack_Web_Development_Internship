# Task 2: Nudge, a Smart Task Manager

A task manager that runs entirely in the browser and saves every change to `localStorage`, so tasks survive page reloads.

**Live demo:** https://siva1560.github.io/Datheon_Full_Stack_Web_Development_Internship/task-2-task-manager/

## Features
- Add, edit, delete and complete tasks (with undo for deletes)
- Categories (Work, Personal, Study, Other), due dates and priorities
- Filter by All, Active or Completed, plus search
- Smart quick add: typing `Submit report friday #work !` fills in the category, date and priority
- Drag-and-drop reordering, kanban board, month calendar and an insights page with charts
- Focus timer, progress ring and streak counter
- Light and dark themes, responsive layout, "Try with sample data" button

## Tech used
HTML5, CSS3 (custom properties, Flexbox, Grid, animations), JavaScript ES6+, DOM manipulation, `localStorage`.

## How it works
All tasks live in one `tasks` array. Every action updates the array, saves it to `localStorage` and re-renders the page from it.

## Run it
Open `index.html` in a browser.

## Files
```
index.html   pages, header and footer
style.css    styling, themes, animations
app.js       state, storage, parser, rendering, routing
```
