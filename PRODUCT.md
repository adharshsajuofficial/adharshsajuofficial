# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Node.js (ES modules), no framework. Cards are static SVGs drawn by `profile/render.mjs`. Public GitHub data is fetched by `profile/fetch.mjs`. The only hand-edited source of profile facts is `profile/config.json`.

## Users

People opening Adharsh's GitHub profile — recruiters, hiring managers, and other engineers — deciding whether to look at the work, the stack, and how to get in touch.

## Product Purpose

A GitHub profile README that shows who Adharsh is, what he is building, and how to reach him, using only facts he supplied or that the GitHub API returns. Success means a visitor can read the work and follow a real link without meeting invented numbers.

## Positioning

The profile is a contribution graph that learned to talk: every card is made of squares, and the numbers on the stats, languages, and streak cards are computed from fetched GitHub data or clearly labeled sample data.

## Operating Context

The README renders on GitHub, where each card is an image. A local preview page shows the same cards in light and dark at GitHub's README column width. A daily GitHub Action refreshes fetched numbers. Adharsh edits `profile/config.json` when the facts change.

## Capabilities and Constraints

- Cards: header, about, stack, stats, languages, streak, projects, three links, footer.
- No JavaScript, hover, or external files inside an SVG. Animation is CSS keyframes only. `prefers-reduced-motion` shows the finished card still.
- JetBrains Mono is embedded in each SVG, subset to that card's characters.
- Each project and each social link is its own card, wrapped in a link in the README, because SVG images cannot contain links.
- Light and dark are separate files, switched with `<picture>` and `prefers-color-scheme`.
- Display only GitHub, LinkedIn, and email. No Instagram.
- Do not invent counts, dates, or language shares. Missing fetch data uses sample data and a "Sample data" label on the cards that use it.
- Do not push from this workspace; Adharsh publishes the repo.

## Brand Commitments

- Header name: ADHARSH. GitHub username: adharshsajuofficial. Location: Kodungallur, India.
- Role: Aspiring Forward Deployed Engineer building impactful solutions to real-world problems.
- Photo: `avatar.jpg.png`, cropped to the face and redrawn as a 40×40 grid of rounded squares.
- Palette, type, card sizes, and motion are pinned in the build brief: cream and near-black grounds, accent red `#E1141A`, JetBrains Mono, squares rather than another motif.
- Voice is specific and factual: commit messages, repository names, test counts he stated, no hype pasted on top.

## Evidence on Hand

- Portrait photo at `avatar.jpg.png`.
- Biographical copy, stack, project descriptions, repository URLs, and links in the build brief, stored in `profile/config.json`.
- Test counts he stated (ProofBill 43/43, MaintainerShield 39) are part of those descriptions.
- GitHub totals are absent until `GITHUB_TOKEN` is set. Sample data must stay labeled.

## Product Principles

- Facts stay traceable to the config file or the GitHub API.
- The contribution square is the only drawing unit.
- A card is readable in its resting state; motion replays the build and then gets out of the way.
- GitHub's image constraints are part of the design, not an afterthought.
- The config file is the only biography someone should have to edit.
