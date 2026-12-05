# Linekeeper design assets

## Logo

Created with the built-in ChatGPT image-generation tool. The transparent PNG combines a receiver, protective loop and listening dot in forest green. The wordmark remains live interface text. The current dashboard and app render the symbol white directly on the forest background, with no tile.

Saved asset: [linekeeper-logo.png](../apps/dashboard/public/linekeeper-logo.png), with an identical documentation copy in `docs/assets/linekeeper-logo.png`.

Generation prompt:

> Use case: logo-brand. Asset type: production logo symbol for Linekeeper, an AI phone receptionist and personal calling assistant. Create one refined, distinctive, flat geometric symbol on a truly transparent background, square canvas. Forest green ink #173e2d only. Combine the idea of a rounded telephone receiver with a continuous protective loop or subtle lowercase L in one cohesive silhouette; one small detached round listening-signal dot is allowed. Calm, dependable, modern, understated, friendly. Strong legibility as a 24px dashboard icon, thick consistent forms, rounded joins, generous negative space. Centre the symbol with about 12 percent clear padding. Icon only. No text, letters as typography, words, slogan, numbers, watermark, mockup, page, border, square app tile, drop shadow, texture, thin details, gradients, 3D, fluorescent colors, or decorations. The word Linekeeper will be rendered separately in the interface.

## Original sage background (superseded)

Created with the built-in ChatGPT image-generation tool on 5 December 2026. Vedic Flow's background layout and BillSonic's UI theme files were reviewed for context. This project keeps its own green palette, a quiet central area and solid text surfaces. The image is decorative and hidden from accessibility readers.

Saved asset: [sage-background.png](../apps/mobile/assets/sage-background.png). Identical copies are in `apps/dashboard/public/sage-background.png` and `docs/assets/sage-background.png`.

This raster background was used in the earlier design and is retained as an asset. The current interfaces use the animated Mint sky treatment described below. The portal keeps white data cards and opaque text. No text or controls are baked into the image. The PNG is bundled locally rather than fetched from an image service at runtime.

Generation prompt:

> Use case: stylized-concept. Asset type: subtle full-screen background image for Linekeeper, a professional AI phone assistant Android app and browser dashboard. Generate a finished portrait wallpaper, 1024x1536. Muted forest green, eucalyptus, and sage palette; very soft diffuse light, almost monochromatic. Abstract out-of-focus organic contours inspired by overlapping translucent leaves and quiet rolling hills, with faint fine paper texture. Keep the entire central 75 percent exceptionally calm and smooth with low contrast and usable negative space. Gentle detail only near the outer corners and bottom edge. Professional, warm, understated; matte finish, no glossy neon. The image sits behind opaque UI cards and must never compete with text. No text, letters, numbers, symbols, phone, interface, objects, logos, religious motifs, sharp edges, busy patterns, bright highlights, or watermark. Make all edges feel softly continuous when cropped on wide screens.

## Interface cleanup and motion · 5 December 2026

The portal has four destinations: Calls, Tasks, Devices and Settings. It opens directly to an empty Calls screen when disconnected; workspace authentication stays in an optional modal. CSV import is part of Tasks. Repetitive overview panels, promotional slogans, icon tiles and the separate Campaigns destination were removed.

The mobile console is divided into a compact home, Settings, a separate call-audio test and four onboarding routes: Workspace, Receptionist, Calling rules and Android access. A fixed dot indicator shows position. The page frame remains still; content fades gently and only the progress capsule moves. Back/Continue sit together at the bottom. Dropdown sheets provide predefined language, call-limit, time, voice and SIM choices. Model/device options are under Advanced. Motion respects Android Reduce Motion.

The original transparent green logo is rendered white with a CSS colour filter on web and `tintColor` on Android; no tile is placed behind it. Allo replaces the earlier DM Sans/Fraunces pairing. The font files come from [Josh Puckett’s Allo 1.2.3](https://allo.joshpuckett.me/), distributed under the [retained SIL OFL](../licenses/Allo-OFL.txt). The portal self-hosts the variable WOFF2, with high roundness and optical sizing. Android loads derived static Regular, SemiBold and Bold TTF instances at ROND 100 using the font module already included in Expo SDK 58. Neither interface depends on a Google Fonts request. Tamil and other unsupported glyphs use platform fallback fonts; font script coverage is separate from spoken language support.

Design references reviewed:

- [Impeccable](https://github.com/pbakaus/impeccable): simplify repetition, improve hierarchy and make each screen serve its specific task.
- [Anthropic frontend-design](https://github.com/anthropics/skills/tree/main/skills/frontend-design): deliberate typography, restrained decoration and useful content.
- [Transitions.dev](https://github.com/Jakubantalik/transitions.dev): modal open/close recipe and motion tokens, with its reduced-motion guard preserved. The web modal CSS is adapted through the documented classes/orchestration; the terms are retained in `licenses/Transitions-dev.txt`.
- [Requested Skia demonstration](https://x.com/trpfsu/status/2119890022413263176) and [react-native-screen-transitions](https://github.com/eds2002/react-native-screen-transitions): reviewed for direction. Skia-based screen effects need additional native modules and a new APK; they are not claimed as part of the existing-runtime OTA.

The owner reviewed the Expo Go preview and approved OTA publication. Expo Go explicitly labels this as a UI-only preview, disables all device/call operations and does not save credentials. The custom APK is still required for the SIM runtime.

## Mint sky and Refero refinements · 5 December 2026

The palette comes from the owner’s [FeralUI Mint sky selection](https://feralui.dev/gradients): #EAFBF4, #A9E6D2, #64BFC2 and #3E7FA6, adapted to dark forest on Android. Native linear/radial gradients and native-driver transforms draw a visible moving green/teal/blue wash on screens and modal sheets. Motion pauses while backgrounded and respects Reduce Motion. The web uses one free [Hazeglow](https://hazeglow.dev/) WebGL canvas with the retained MIT licence and the same palette; it also respects reduced motion and background tabs. This does not claim Hazeglow has a native renderer or copy FeralUI’s shader implementation.

[Refero](https://github.com/navyansh1/Refero), the owner’s project, supplied the design patterns for filled pill buttons, rounded sheets, selected rows, short entrances, error pop-ups and a single confirmation-toast funnel. Reviewed source: FlowButton, EditItemSheet, ErrorSheet, SuccessSheet, MonthYearPicker and Toast. The patterns are adapted to Linekeeper’s existing native Animated/Modal APIs, without adding Refero’s Skia/Reanimated/audio dependencies to the APK. Feedback stays quiet during phone use.

Forms occupy a centered, bounded column, shifted up slightly after physical-phone review. Labels and entries remain left-aligned. Progress/branding stay fixed; bottom navigation remains reachable. Dropdowns and optional settings open in separate sheets. AM/PM labels map to the same stored 24-hour values. Field backgrounds use 95% alpha; text/icons keep full opacity. Outlines are 0.75 logical pixels with higher contrast. Icons are 44 on setup and 28 in actions. The capitalized Allo wordmark is live text.

[Kubai Icons](https://github.com/kubai087/kubai-icons) supplies MIT icons: animated duotone React components on web, static PNG renditions on native to preserve runtime compatibility. Licences are retained in licenses/. Phone screenshots were inspected after changing centering, borders, icon sizes, sheets, time labels and background strength.
