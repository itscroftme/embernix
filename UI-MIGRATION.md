# Embernix UI Foundation — checkpoint 1

This is a partial migration of the original source, using Base UI with locally owned, shadcn-style wrappers. It does not claim to install the shadcn CLI or migrate every component.

## Install and validate

Run from the project root:

```sh
npm install
npm run typecheck
npm run build
npm run dev
```

The original package-lock.json is retained and must be refreshed by npm install (do not use npm ci until then). The new dependency is @base-ui/react ^1.0.0. No dependency installation, full typecheck, or browser test was performed in the packaging environment.

## Changed
- Shared admin selector and editor segmented controls, retaining existing call signatures.
- Catalog sorting, pricing filter and featured-only switch.
- Shared UI wrappers and portal styling.
- Removed obsolete admin validation-input styling.

## Verify locally
- Admin select default/controlled values, empty required selection, disabled options, FormData and reset; keyboard navigation and focus inside native dialogs (portal stacking may require follow-up).
- Editor section switching and catalog sort/filter behavior; mobile popup positioning and switch accessibility.
- Checkout, payment, auth, database and existing navigation regression tests.

## Remaining
Buttons, inputs, dialogs, menus, tooltips, search comboboxes, remaining switches and checkboxes, loading states, broader CSS cleanup and full regression testing. Existing implementations are retained rather than blindly replaced.

## Checkpoint 2
- Shared native React 19 wrappers: UIButton, UIInput, UIDialog. Existing DOM, refs, class names, native validation and form actions are retained; these are not Base UI replacements.
- Migrated 130 button, 80 input and 13 dialog instances in 27 component files using TypeScript JSX parsing.
- Resources, Legal and Account disclosure panels use UIDropdown with ArrowUp/ArrowDown/Home/End navigation. Existing outside-click and Escape handlers remain.
- No new dependencies beyond checkpoint 1. Run npm install, npm run typecheck, npm run build, npm run dev. Check form submission, dialog focus/close, keyboard navigation and selectors inside modal dialogs. Run existing regression tests; source-string tests may require adaptation to wrappers.
- Protected checkout, payment, authentication, upload, rich editor and mega-menu files were excluded from this migration. Other native controls in app routes and specialized components remain unchanged.
- Syntax parsing passed for 203 TS/TSX files in app/components/lib. Full typecheck, browser tests and build have not been run; do not deploy until validated.
