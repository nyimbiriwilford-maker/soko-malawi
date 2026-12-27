Mobile header (mobile view only): remove the circular box styling around the search and notification icons — present both as plain professional icons on the same row (no boxes/borders).

Mobile header (mobile view only): remove the search box below (Row 2) entirely — keep the plain search + notification icons on the same row; the search icon navigates to /search.

Do research on what can be all terms and conditions of this app that a user can agree to first on login before creating an account. On the login page, write those terms for users to agree.

When creating an account with email and password, add a second field to repeat the password (Confirm Password). Enforce a strong password: at least 8 characters including an uppercase letter, a lowercase letter, a number and a special character. Apply the same when resetting the password.

Add real-time password strength validation: as the user types, show a live strength meter and a checklist of the strong-password requirements.

On the page where a user is required to enter the code sent to their email, remove the field that asks for a username.

When the password matching fails while typing in the second password (Confirm Password) field, the field should turn red.

On the signup form, the Continue button should be disabled (inactive) until the Terms & Privacy checkbox is checked. Also, when a person tries to sign up with an email that is already registered, they should be denied with an error message.

When a user signs up with an email that is already registered, show a clear message like "An account already exists with this email. Please sign in instead." instead of the generic "Something went wrong. Please try again."

While testing: make the Continue (proceed) button on the signup form visibly inactive/disabled until the Terms & Privacy checkbox is ticked.

On the login form, detect a valid email address as it is typed. When a valid email is entered (for new or existing users), prompt the user with "Continue as {name}?" (name derived from the email) and they must confirm before proceeding to enter their password.

On the login page, detect the Google account linked to the device/phone (Google One Tap) and prompt the user to continue with Google authentication using the detected email. Uses VITE_GOOGLE_CLIENT_ID.

The login page is not auto-detecting the Google account even though VITE_GOOGLE_CLIENT_ID was placed in Vercel. Diagnose why and make One Tap fire reliably (redeploy required for VITE_ vars; authorized JavaScript origins in Google Cloud Console; user signed into Google; Supabase provider client id must match).

Remove the challs (Calls) category in notifications — just make the call category not visible.

On the home page remove the first status card button to post status. Make the post option for status be found in the post button in bottom nav for mobile view and in header post button for desktop view.

Animate the post status option to look different with status-related animation.

It is not looking professional. Make it look professional with a smooth professional icon.

The icon should be the same as the one placed in the top nav in mobile view for consistency.

Make the popup when clicking the bottom nav in mobile adjust to a proper size based on device. Don't let it get hidden at the top by the top header.

The popup on my short phone is still long and gets hidden by the top header. Make the option sizes adaptive to shrink based on mobile size so the whole popup is visible with no information hidden.

On home page statuses section: on landing/refresh do not show the status create button — only show posted status cards. Show the create card when scrolling back to it, or when no status is posted, or when only one person has posted (mobile fits two status cards: first = create, second = the posted one). Goal: maximise posted statuses visibility on mobile.

On the status page, don't show distance on the status feed card. Also generate reels from the most-viewed status videos. Reels should be placed randomly inside the status section — while scrolling a person should find the reels card, and tapping it should play reels of different current status videos. Make the reels section look professional, use SokoMw theme.

On the same home page. Don't change anything — just change the arrangement. Statuses should come just after the top banner section, followed by the shop categories section.

On the same place a proper transition and distance from where status section ends to where categories section starts.

Reduce the distance from status to categories. make it match with the other spacings

JOBS ARE POSTED IN ADMIN ONLY, BUT WHEN POSTING JOB. IN JOB POST IN ADMIN, IT IS NOT WELL STAYLED. FIX IT. STYLE IT PROPELY

Task: in the chat list (/chats), make the main avatar show the product or service being discussed.

First find how each conversation links to an item (listing id, buyer request id, service id or shop). No database, table or policy changes. Do not guess an item from message text.

1. Item picture as the main avatar, same size as now, rounded 12px corners.
2. The person's avatar as a 22px circle on its bottom-right corner.
3. Item title in one small line under the person's name.
4. Item without a picture: show an icon (listing: Package, service: Wrench, request: Search).
5. No linked item: keep the person's avatar as it is now.
6. Load item details in one batch query per type, not one per chat.
7. Also hide the SokoBot launcher on /chats and /chat/ pages.

Run `npx vite build`. Tell me which chat types can't be linked to an item. Do not commit or push.

Task: add three filters to the chat list (/chats): Products, Services, and Looking For, ordered as All, Unread, Products, Services, Looking For, Buying, Selling. Use only the existing linked item source for the filters; listings and shops are Products, services are Services, and buyer requests are Looking For. Unlinked chats must not be inferred from message text or names, and remain only in All, Unread, Buying, or Selling. Keep the current pill style, make the row horizontal and non-wrapping on phones with no visible scrollbar, and show a short empty message for each filter. No database changes. Run `npx vite build`. Do not commit or push.

Task: On the /chats list, show a small green "Online" under each conversation date when the other person is online. Use the existing usePresence.js hook; do not create a realtime channel per chat or change the database. Keep it live and respect any existing online-visibility setting. On desktop, allow the filter buttons to wrap; on phones, keep them in one horizontal scrolling row. Run `npx vite build`. Do not commit or push.
Bug: on /chats, "Online" appears for a short time then disappears while the other user still has the app open. Trace usePresence.js and all callers before changes: shared channel lifecycle, channel replacement, background timer/heartbeat expiry, multi-connection leave/rejoin, reconnect tracking, and the pre-subscription send call. Make the smallest fix. Keep users Online while connected, go offline shortly after closing, respect hidden online status. No database changes. Do not commit or push.

Task: On /chats, match the list Online indicator to the chat header (same green, weight and dot), directly under the date, right aligned with a 4px gap, without moving name/item/message. Going offline must update live in the list and thread. Desktop chat filters wrap, mobile filters stay sideways scrolling. In an open chat, show each date label once. No database changes. Run `npx vite build`. Do not commit or push.
