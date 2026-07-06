# Design System: Google Material 3 (Quản lý Trọ)
**Project ID:** 4393915999616819665

## 1. Visual Theme & Atmosphere
A clean, grid-aligned interface that strictly follows Google's Material Design 3 (M3) specifications. The atmosphere is highly organized, professional, and accessible. It uses tonal containment, clear elevation hierarchies, and smooth micro-interactions to make room rental management feel natural, reliable, and modern.

## 2. Color Palette & Roles
- **Primary Color** (#0061A4) — Google Material Blue. Used for primary branding, high-emphasis actions, active states, and key component outlines.
- **Primary Container** (#D1E4FF) — Soft blue container fill for highlighted elements, active tabs, and primary alerts.
- **On Primary Container** (#001D36) — Deep contrast blue text for content inside primary containers.
- **Secondary Color** (#535F70) — Charcoal slate for secondary buttons, utility components, and neutral interactions.
- **Tertiary Color** (#6B5778) — Subdued plum for specialized actions, accents, and status badges (e.g. pending/draft).
- **Surface** (#F8F9FF) — The default canvas background. High accessibility, off-white with a cold blue tint.
- **Surface Container Low** (#F3F3FA) — Card background surfaces.
- **On Surface** (#191C20) — The primary text color. Off-black for optimal readability.
- **Outline** (#73777F) — The boundary stroke for text fields, inactive cards, and dividers.

## 3. Typography Rules
- **Display & Headlines:** Google Sans — Geometric, friendly, and clean sans-serif. Used for prominent headers and section titles with tight tracking.
- **Body & Labels:** Google Sans Text — Optimized for screen readability at smaller sizes. Confident line heights and maximum readability.
- **Mono / Numbers:** Google Sans Mono — For financial amounts (rent, deposit), dates, and timestamps to ensure tabular alignment.

## 4. Component Stylings
* **Buttons:** Fully rounded (pill-shaped) or rounded-12. Primary button uses solid #0061A4 background with white text; secondary button uses outline/ghost borders. Active tap shrinks button slightly.
* **Cards & Containers:** Rounded corners (12px or 16px) according to M3 standard card specs. Standard elevation uses a soft surface tint tinting or subtle bottom shadows.
* **Inputs & Fields:** Outlined text fields with a 1px border (#73777F) and 8px/12px rounded corners. Floating/raised label on focus, with active outline shifting to #0061A4.
* **FAB (Floating Action Button):** Located at the bottom right where applicable, rounded-12/ROUND_TWELVE, filled with primary/secondary container.

## 5. Layout & Spacing
Layout strictly aligns to a 12-column grid system. Spacing units follow 8dp rhythm values (8px, 16px, 24px, 48px). Dynamic padding adjusts according to viewport. Mobile collapse is immediate below 768px.
