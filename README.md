# Commonplace — Frontend Blog Application

A responsive, beginner-friendly blog interface built with plain HTML, CSS, and JavaScript.

## Pages

- **Discover** (`index.html`): featured story, latest stories, and newsletter sign-up.
- **Sign in** (`login.html`): local demo account sign-in.
- **Create account** (`register.html`): stores a demo account in browser storage.
- **My writing** (`dashboard.html`): filter published stories and drafts; delete stories.
- **Write a story** (`create-blog.html`): write, publish, or save a draft.

## Run it locally

Open `index.html` in a browser, or use a small local web server from this folder, for example:

```sh
npx serve .
```

## Beginner notes

- **HTML** provides each page's structure and accessible form labels.
- **CSS** handles the layout, colors, responsive breakpoints, and illustrations.
- **JavaScript** handles the menu, account demo, story editor, filters, and browser storage.
- Accounts and posts are saved only in the current browser using `localStorage`. This is a frontend demonstration; it does not have a secure server or real multi-user authentication.

## Module objectives covered

1. The README explains how to open and run the local project.
2. The project uses HTML, CSS, and JavaScript without a framework.
3. The layout adapts for mobile and desktop screens.
4. All five requested pages are included.
