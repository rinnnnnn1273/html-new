html.new with Brave Search
The split icon beside Full view opens a second pane with its own tabs. Star a search or URL to bookmark it on this device. The sidebar button shows bookmarks and recent addresses in the current tab. Wikipedia articles open in reading view when their text is available. Bookmarks are stored in this browser on the hosting origin. Avoid saving private links.

Quick start
Upload just brave.svg to the root of the main branch of rinnnnnn1273/html-new. Once published, open https://cdn.jsdelivr.net/gh/rinnnnnn1273/html-new@main/brave.svg#/browser
Without a Worker the app still searches Wikipedia and the catalogue. Paste full public links, such as a TikTok /@name/video/ID or Snapchat /spotlight/ID link, to try a player. Short redirect links may require the original site. TikTok feeds, Snapchat chat and sign-in use the official sites via an explicit link. Other sites may decline framing. There is no proxy.

Connect Brave
1. Use a Brave Search API plan with web and image access at https://api-dashboard.search.brave.com/. Review cost and set a spending cap before sharing. Anyone can call a public search endpoint. The origin check and rate limit are not access controls or a guaranteed cost cap.
2. On a computer with current Node.js and npm, open a terminal in this extracted folder. Use a new Cloudflare Worker name in wrangler.jsonc if html-new-search is already in use. Run these commands separately.
   npx wrangler@latest login
   npx wrangler@latest deploy
   npx wrangler@latest secret put BRAVE_API_KEY
   Paste your key only at the secret prompt. Do not send it in chat or save it to GitHub.
3. Copy your new https://...workers.dev address. Open it and confirm configured is true. In html.new go to Settings, Brave Search, paste that address and select Connect. This tests the connection for this visit. Run a search to check your subscription.
4. To connect everyone by default, use the same terminal and replace the sample address below with your Worker URL.
   node configure.mjs https://html-new-search.your-subdomain.workers.dev
   Upload publish/brave.svg to GitHub in place of brave.svg. If the CDN has cached the previous version, use your new commit ID instead of main in the link.

Only the Worker sends your secret to Brave. Searches go to your Worker and Brave. The Worker accepts web and image search terms only, with UK English results, strict SafeSearch and a per-IP rate limit of 12 calls per minute per Cloudflare location. The Cloudflare setup is separate from the existing html-new Worker. Switching internal tabs reloads content and can use more search requests.
