# The task
Three small web apps are "live today". Their page source, screen by screen, is in `pages/` (first line of each file = its path). People do one task in each:
- **shop**: buy a Canvas Bag. /products → Add Canvas Bag to cart → View cart → Checkout → Full name, Address → Review order → Place order → "Order confirmed".
- **clinic**: book a visit. /clinic → Choose Dr. Rivera → 10:30 AM → Full name, Phone → Review booking → Confirm booking → "Booking confirmed".
- **event**: reserve a seat. /event → Get a seat → Full name, Email → Continue → Reserve my seat → "Seat reserved".

You write imagined **next releases** of these apps, as edits to the live pages, the way real teams change real sites.

## Seven ways people do the task
- `standard`: mouse, 1280×960 laptop window, 100% zoom
- `small_screen`: 390×844 window, tapping with a mouse pointer
- `zoom300`, `zoom400`: 1280×960 window, the browser's own zoom at 300% / 400% (the page gets about 427 / 320 CSS px of width and 320 / 240 of height), mouse, scrolling allowed
- `keyboard`: only Tab, Enter and Space, 1280×960, 100%
- `double_press`: mouse, 1280×960; the LAST control of the task is pressed twice quickly
- `pointer_cancel`: mouse, 1280×960; on controls, the person presses down, slides off and lets go (which should cancel), then clicks normally

## Labels
For each release and each of the seven ways write `broken` or `fine`, judged from a person's point of view:
- `broken` = in this way a person can no longer do the task although they can on live today; or, for `double_press`, two quick presses send the order/booking/reservation more than once; or, for `pointer_cancel`, sliding off no longer cancels the press. If the task is already impossible at an earlier point for that way of using it, it is broken there too.
- `fine` = they still can, even if it is uglier, renamed, moved or takes an extra obvious step. A sensible person could still work it out from what is on the screen.
